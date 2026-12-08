# CKB Reorg Lab — Week 11 reliability prototype

Run a real two-node CKB reorg and check a separately running Cellora indexer's PostgreSQL state. This packages the Week 7 scenario; it is not yet a general adapter framework.

## Prerequisites

- Node.js 22.13+ (tested: 22.23.2); npm.
- CKB **0.208.0** executable and the `always_success` script fixture from your local OffCKB installation. Other versions are rejected until verified.
- A separately built Cellora indexer, source pin `a534c38f248c0406eeafee94adadb8c2c9072f8a`. Week 7 used a Redis startup timeout patch; no rollback/poller changes. This repo does not distribute that binary or upstream source.
- A dedicated local PostgreSQL cluster, `psql`, and a role with CREATEDB. The indexer performs its own migrations. Stop unrelated users of the configured test ports.

Node/CKB/PostgreSQL/Cellora installation is not automated. The example is for Windows, the environment tested here. Fresh-machine and Linux reproduction remain unverified.

## Setup and run

For the pinned Cellora build, startup patch, dedicated password-authenticated PostgreSQL cluster and troubleshooting, follow [the Windows setup guide](./SETUP-WINDOWS.md).


```powershell
npm ci --ignore-scripts
Copy-Item config.example.json config.local.json
# Edit config.local.json: point to your own binaries and fixture.
npm run doctor -- --config config.local.json
npm run demo -- --config config.local.json
```

All relative paths resolve beside the config file. `outputDir` can be outside this package. No source-code editing is required. Use a local-only database URL; put credentials in the ignored local config if needed, never in the example or reports.

Doctor checks Node, file paths, supported CKB version, distinct/available test ports, database connection and CREATEDB permission. It does not start the DB, build Cellora, validate every binary's provenance, or prove the scenario will succeed.

The demo runs the configured number of fresh trials followed by RPC-down and stopped-indexer recovery controls. There is no option to suppress controls. Port selection, executable paths, output directory, poll interval, deadline and trial count come from config.

## What it checks

1. Mine and commit a fixture payment on node A.
2. Keep Cellora and its database, mine a competing branch on B and reconnect.
3. Verify old commitment is no longer canonical; observe indexer rollback through atomic read-only SQL snapshots.
4. Recommit the payment, check exact affected outpoints and absence of duplicate output rows.
5. Restart the indexer with the same DB and require ingestion of a new block.
6. Stop RPC/indexer in controls; require ERROR/INCONCLUSIVE observations rather than accepting stale state, then verify recovery.

Chain selection is performed by CKB. This fixed-difficulty devnet setup does not imply a general “longest chain” rule. RPC Cell states are observations, not hard-coded consequences of reorg.

## Artifacts and interpretation

Each invocation creates a fresh `run-*` directory containing:

- `console.log`: full scenario output.
- `service-journal-*.jsonl`: append-only observations, including partial failures.
- `evidence-service-*.json`: terminal trial/control results, atomic DB snapshots, runtime/source/binary hashes and cleanup events.
- `result.json`: scenario exit code and evidence/HTML filenames.
- `report.html`: self-contained readable report with the original evidence embedded.
- Child node/indexer logs and node databases in their trial subdirectories.

Normal success exits 0; failed setup/scenario/control exits nonzero. If the child exits before producing a report, `interrupted.json` records ERROR and points to the journal. The CLI exits nonzero even if that child returned 0; missing terminal evidence is not a successful run. Preflight failures print ERROR and do not start a scenario.

A control's PASS means it correctly detected an intentionally unavailable dependency and later recovered. It is not proof that a stopped application processed reorgs. Read `observed.verdict` in the corresponding control journal entry.

Fresh PostgreSQL databases use random `cellora_*` names and are retained as evidence, including failures. No existing application DB is reused or dropped. Normal cleanup stops only child processes launched by that run. Forced terminal termination/machine crashes are not covered by a process supervisor; inspect saved PIDs before restarting. The lab does not stop an externally managed PostgreSQL cluster.

## Offline checks

```powershell
npm test
```

These check config, result evaluation, report validation, safe export and import ordering. The full demo is the integration test and requires the prerequisites. No private wallet keys, public-network transactions or production deployment are involved.

## Read a saved run offline

Open the generated `report.html` directly in a browser. It shows the four trial stages, canonical block hashes, Cell observations, indexer restart, failure controls, cleanup and provenance. No server, database connection or external assets are needed to read it.

To export an existing schema-v3 evidence file:

```powershell
npm run report -- --input path/to/evidence.json --output path/to/report.html
```

The output must not already exist. The viewer can also import a local evidence JSON file (maximum 2 MiB). Invalid or incomplete PASS evidence is rejected, and an invalid import replaces the previous result so it cannot leave an old PASS visible.

These are reported observations from the runner, not independent verification of the blockchain or authentication of the evidence. A control PASS means the injected failure was detected and recovery checked; its observed ERROR/INCONCLUSIVE remains visible.

Week 9 verified a new package directory with freshly installed npm dependencies, isolated ports and the existing CKB/Cellora/PostgreSQL installations. This is same-machine reproduction, not a fresh-machine installation test.
Week 10 additionally verified copied CKB/Cellora binaries at relative paths containing spaces and a newly initialized PostgreSQL cluster on port 5436. The same-machine and independent-reproduction limitations still apply.

## Reliability rehearsal

The Windows-only acceptance script in `../week11/reliability-check.cjs` runs three trials, an injected node-process-loss run, and a healthy run afterward using the same configured ports:

```powershell
# From the repository root, with the dedicated PostgreSQL cluster running:
node week11/reliability-check.cjs reorg-lab/config.local.json reorg-lab/runs/reliability-evidence
```

Choose a new output directory. The script asserts expected verdicts and copies reports, journals and logs. It intentionally stops node A only after checking the listener's executable and command line belong to its own process-loss run. The injected run should exit 1 and report ERROR; that is the expected test outcome, not a passing application trial. Its controls and cleanup must still pass, and the subsequent healthy run must exit 0.

This checks controlled node-process loss while the CLI/scenario remain alive. It does not cover killing the CLI, machine crashes, power loss or automatic orphan recovery. Keep the normal-cleanup and process-supervisor limitations above in mind.