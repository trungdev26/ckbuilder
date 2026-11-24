const fs = require('node:fs');
const path = require('node:path');
const MAX_BYTES = 2 * 1024 * 1024;

// Self-contained so browser imports use exactly the same validation as CLI export.
function buildModel(data) {
  const statuses = ['PASS', 'FAIL', 'ERROR', 'INCONCLUSIVE'];
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const requireValue = (condition, message) => { if (!condition) throw new Error(message); };
  requireValue(object(data) && data.schemaVersion === 3, 'Unsupported evidence schema; expected schemaVersion 3');
  requireValue(Array.isArray(data.results) && data.results.length > 0 && data.results.length <= 10, 'Expected 1..10 trial results');
  requireValue(Array.isArray(data.evidence) && data.evidence.length <= 10000 && data.evidence.every(object), 'Invalid evidence event list');
  requireValue(object(data.controls) && object(data.provenance), 'Missing controls or provenance');
  const events = data.evidence;
  const trials = data.results.map(result => {
    requireValue(object(result) && Number.isInteger(result.run) && statuses.includes(result.verdict) && object(result.stages), 'Invalid trial result');
    const stages = ['committed', 'reorg', 'recommit', 'restart'].filter(key => object(result.stages[key])).map(key => ({ key, value: result.stages[key] }));
    if (result.verdict === 'PASS') {
      requireValue(stages.length === 4, 'Passing trial is missing a required stage');
      const hash = value => typeof value === 'string' && /^0x[0-9a-f]{64}$/i.test(value);
      const checkpoint = value => object(value) && Number.isSafeInteger(value.height) && value.height >= 0 && hash(value.hash);
      const { committed: c, reorg: r, recommit: m, restart: n } = result.stages;
      requireValue(hash(result.txHash) && checkpoint(c.checkpoint) && hash(c.oldBlockHash) && typeof c.dbOid === 'string' && c.dbOid.length > 0 && typeof c.oldHeight === 'string' && /^0x[0-9a-f]+$/i.test(c.oldHeight), 'Incomplete committed stage');
      requireValue(BigInt(c.checkpoint.height) >= BigInt(c.oldHeight) && c.input === 'consumed' && c.output === 'live', 'Invalid committed stage');
      requireValue(checkpoint(r.checkpoint) && hash(r.canonicalAtOldHeight) && r.canonicalAtOldHeight !== c.oldBlockHash && r.input === 'live' && r.output === null && Number.isInteger(r.reorgLogRows) && r.reorgLogRows > 0, 'Incomplete or inconsistent reorg stage');
      requireValue(checkpoint(m.checkpoint) && hash(m.blockHash) && m.blockHash !== c.oldBlockHash && m.outputRows === 1, 'Incomplete recommit stage');
      requireValue(n.sameDatabase === true && n.outputRows === 1 && Number.isInteger(n.pidBefore) && Number.isInteger(n.pidAfter) && n.pidBefore !== n.pidAfter && hash(n.newBlock) && object(n.snapshot) && checkpoint(n.snapshot.checkpoint), 'Incomplete restart stage');
      requireValue(n.snapshot.serviceAlive === true && n.snapshot.servicePid === n.pidAfter && n.snapshot.databaseIdentity?.oid === c.dbOid && n.snapshot.checkpoint.hash === n.newBlock && n.snapshot.checkpoint.height > m.checkpoint.height, 'Inconsistent restart database or freshness');
    }
    return { run: result.run, verdict: result.verdict, error: result.error || null, txHash: result.txHash || null, stages };
  });
  requireValue(new Set(trials.map(t => t.run)).size === trials.length, 'Duplicate trial identifiers');
  const controls = [
    { key: 'rpcDown', label: 'RPC unavailable → restore', event: 'control_rpc_recovery', expected: 'ERROR' },
    { key: 'serviceStopped', label: 'Indexer stopped during reorg → restart', event: 'control_stopped_observation', expected: 'INCONCLUSIVE' },
  ].map(control => {
    const verdict = data.controls[control.key];
    requireValue(statuses.includes(verdict), `Missing or invalid control: ${control.key}`);
    const observation = events.find(row => row.event === control.event)?.observed;
    if (verdict === 'PASS') requireValue(object(observation) && observation.verdict === control.expected, `Missing or inconsistent control observation: ${control.key}`);
    return { ...control, expectation: verdict, observed: observation?.verdict || 'NOT RECORDED', reason: observation?.reason || '' };
  });
  const cleanups = events.filter(row => row.event === 'cleanup');
  const cleanupComplete = cleanups.length >= trials.length + 2 && cleanups.every(row => row.verdict === 'PASS' && Array.isArray(row.failures) && row.failures.length === 0);
  const reported = [...trials.map(row => row.verdict), ...controls.map(row => row.expectation)];
  const verdict = !cleanupComplete || reported.includes('ERROR') ? 'ERROR' : reported.includes('FAIL') ? 'FAIL' : reported.includes('INCONCLUSIVE') ? 'INCONCLUSIVE' : 'PASS';
  return { verdict, trials, controls, cleanupComplete, cleanups, environment: events.find(row => row.event === 'environment') || {}, provenance: data.provenance, events };
}

function makeImporter(onData, onError) {
  let latest = 0;
  return async file => {
    const sequence = ++latest;
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error('Evidence exceeds 2 MiB limit');
      const text = await file.text();
      if (sequence !== latest) return;
      onData(JSON.parse(text.replace(/^\uFEFF/, '')), file.name);
    } catch (error) { if (sequence === latest) onError(error, file.name); }
  };
}

function viewer(initial) {
  const root = document.getElementById('report');
  const name = document.getElementById('source');
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  const badge = value => el('span', value, 'badge ' + (['PASS', 'FAIL', 'ERROR', 'INCONCLUSIVE'].includes(value) ? value.toLowerCase() : 'neutral'));
  const details = (label, value) => {
    const box = el('details'); box.append(el('summary', label), el('pre', JSON.stringify(value, null, 2))); return box;
  };
  function render(data, label) {
    try {
      const model = buildModel(data);
      const content = document.createDocumentFragment();
      const overview = el('section', undefined, 'overview');
      overview.append(el('p', 'LOCAL CKB · COMPLETED RUN', 'eyebrow'), el('h1', 'Reorg recovery report'), badge(model.verdict));
      overview.append(el('p', `${model.trials.length} trial(s) · ${model.controls.length} failure controls · cleanup ${model.cleanupComplete ? 'recorded' : 'incomplete or failed'}`));
      overview.append(el('p', 'Reported results from saved evidence. Import validation does not authenticate a run or independently verify the chain.', 'muted'));
      content.append(overview);
      const environment = el('section'); environment.append(el('h2', 'Run environment'), el('p', `${model.environment.ckb || 'CKB version not recorded'} · ${model.environment.node || 'Node version not recorded'}`));
      environment.append(el('p', `Poll ${model.environment.pollMs ?? '?'} ms · deadline ${model.environment.deadlineMs ?? '?'} ms · target ${model.environment.target || 'not recorded'}`)); content.append(environment);
      for (const trial of model.trials) {
        const section = el('section'); const header = el('div', undefined, 'row'); header.append(el('h2', `Trial ${trial.run}`), badge(trial.verdict)); section.append(header);
        if (trial.txHash) section.append(el('code', trial.txHash));
        if (trial.error) section.append(el('p', String(trial.error), 'error-text'));
        if (!trial.stages.length) section.append(el('p', 'No completed stages recorded. Inspect the event log.'));
        const timeline = el('div', undefined, 'timeline');
        const names = { committed: '1 · Payment committed', reorg: '2 · Canonical branch changed', recommit: '3 · Payment recommitted', restart: '4 · Worker restarted' };
        for (const stage of trial.stages) {
          const card = el('article'); card.append(el('h3', names[stage.key]));
          const v = stage.value, cp = v.checkpoint || v.snapshot?.checkpoint;
          if (cp) card.append(el('p', `Checkpoint height ${cp.height}`), el('code', cp.hash));
          if (v.input !== undefined) card.append(el('p', `Input: ${v.input ?? 'not present'} · Output: ${v.output ?? 'not present'}`));
          if (v.oldBlockHash) card.append(el('p', 'Original commitment block'), el('code', v.oldBlockHash));
          if (v.canonicalAtOldHeight) card.append(el('p', 'Canonical block at original height'), el('code', v.canonicalAtOldHeight));
          if (v.blockHash) card.append(el('p', 'New commitment block'), el('code', v.blockHash));
          if (v.sameDatabase !== undefined) card.append(el('p', `Same DB: ${v.sameDatabase} · PID ${v.pidBefore} → ${v.pidAfter}`));
          if (v.outputRows !== undefined) card.append(el('p', `Matching output rows: ${v.outputRows}`));
          card.append(details('Stage evidence', v)); timeline.append(card);
        }
        section.append(timeline); content.append(section);
      }
      const controls = el('section'); controls.append(el('h2', 'Failure controls'), el('p', 'Expectation PASS means the outage was detected and recovery was checked. It does not mean a stopped service processed the reorg.', 'muted'));
      for (const control of model.controls) {
        const card = el('article'); const row = el('div', undefined, 'row'); row.append(el('h3', control.label), badge(control.expectation)); card.append(row);
        card.append(el('p', 'Observed while unavailable: ' + control.observed), el('p', control.reason, 'muted')); controls.append(card);
      }
      content.append(controls);
      const audit = el('section'); audit.append(el('h2', 'Audit trail'), details('Cleanup results', model.cleanups), details('Source and binary provenance', model.provenance));
      const log = details(`Event log (${model.events.length} records)`, model.events); audit.append(log, details('Original JSON', data)); content.append(audit);
      root.replaceChildren(content); name.textContent = label;
    } catch (error) {
      root.replaceChildren(el('section', 'Cannot display report: ' + error.message, 'error-text')); name.textContent = label;
    }
  }
  const importFile = makeImporter((data, label) => render(data, label), (error, label) => {
    root.replaceChildren(el('section', 'Cannot import report: ' + error.message, 'error-text')); name.textContent = label;
  });
  document.getElementById('file').addEventListener('change', event => {
    const file = event.target.files[0]; if (!file) return;
    event.target.value = ''; importFile(file);
  });
  render(initial, 'Embedded evidence');
}

function createHtml(data) {
  buildModel(data);
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; img-src 'none'; base-uri 'none'; form-action 'none'"><title>CKB Reorg Lab · Report</title><style>
*{box-sizing:border-box}body{margin:0;background:#10151c;color:#e6edf3;font:15px/1.6 system-ui,sans-serif}nav{padding:18px max(22px,calc((100% - 1120px)/2));border-bottom:1px solid #303b49;display:flex;gap:20px;align-items:center;flex-wrap:wrap}nav strong{margin-right:auto}label{padding:8px 14px;background:#24374b;border:1px solid #52677d;border-radius:8px;cursor:pointer}input{max-width:220px}main{max-width:1160px;margin:28px auto;padding:0 20px}section{background:#17212c;border:1px solid #303b49;padding:24px;margin-bottom:20px;border-radius:12px}h1{font-size:32px;line-height:1.2}h2{font-size:22px;margin:0 0 12px}h3{font-size:16px;margin:0 0 12px}p{margin:10px 0}code,pre{font:12px/1.6 ui-monospace,monospace;overflow-wrap:anywhere;white-space:pre-wrap}code{display:block;color:#94c7ed}pre{max-height:440px;overflow:auto;padding:14px;background:#0e1720;border-radius:8px}.muted,#source{color:#a5b4c3}.eyebrow{font-size:12px;letter-spacing:.12em;color:#94c7ed}.row{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}.timeline{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-top:20px}article{padding:18px;border:1px solid #374555;border-radius:8px;margin:12px 0;background:#131d28}.timeline article{margin:0;border-top:3px solid #6999c4}.badge{display:inline-block;padding:3px 10px;border-radius:6px;font-size:12px;font-weight:700;letter-spacing:.05em}.pass{background:#163b30;color:#98e2b7}.fail,.error{background:#4c252d;color:#ffb1b8}.inconclusive,.neutral{background:#453b24;color:#f4d98e}.error-text{color:#ffb1b8}summary{cursor:pointer;margin-top:12px;color:#bfd2e4}#source{font-size:12px;overflow-wrap:anywhere}footer{max-width:1120px;margin:20px auto 36px;padding:0 20px;color:#a5b4c3}@media(max-width:700px){.timeline{grid-template-columns:1fr}section{padding:18px}h1{font-size:26px}}
</style></head><body><nav><strong>CKB / Reorg Lab</strong><label>Import evidence <input id="file" type="file" accept=".json,application/json"></label><span id="source"></span></nav><main id="report"></main><footer>Offline viewer · no RPC calls · no uploaded data · schema v3</footer><script>const buildModel=${buildModel.toString()};const makeImporter=${makeImporter.toString()};(${viewer.toString()})(${json});</script></body></html>`;
}

function readEvidence(file) {
  if (fs.statSync(file).size > MAX_BYTES) throw new Error('Evidence exceeds 2 MiB limit');
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}
function exportReport(data, destination) {
  const html = createHtml(data);
  fs.writeFileSync(path.resolve(destination), html, { flag: 'wx', encoding: 'utf8' });
  return path.resolve(destination);
}
module.exports = { buildModel, makeImporter, createHtml, readEvidence, exportReport };
