# CKBuilder Weekly Report - Week 11

**Publication date:** 8 December 2026

**Participant:** Trung Pham

## 1. Covered this week

I continued CKB Reorg Lab with repeated runs and controlled process loss. The question was whether the CLI reports a failure clearly, cleans up its processes and can run again on the same ports afterward.

I reused the dedicated PostgreSQL cluster and prebuilt tools from Week 10. This week tests reliability on the same Windows host, not a new installation or another application adapter.

## 2. A missing-report exit-code bug

While checking terminal handling, I found that a scenario process could exit 0 without producing final evidence. The CLI wrote `interrupted.json` with `ERROR`, but still returned 0. A shell or CI job looking only at the exit code could mistake that for success.

I extracted the existing finalization code into a testable function and reproduced the mismatch: expected exit 1, observed 0. The fix makes missing terminal evidence override a zero child status. The partial journal is retained. A nonzero child status remains nonzero, and malformed evidence also fails the run.

The offline suite now contains **30 passing tests**, including four finalization checks. This is artifact-handling coverage; it does not simulate an operating-system crash.

## 3. Real-process rehearsal

The [acceptance script](./reliability-check.cjs) runs three phases using the same configured ports:

1. Three normal trials, each using a fresh database, followed by the mandatory RPC-down and stopped-indexer controls.
2. A separate run where the script waits for a committed observation, verifies node A's executable and run directory, then terminates that node. The CLI and scenario process stay alive so they can report the error and perform cleanup.
3. Another normal invocation after the failed run, checking that the ports can be reused.

| Phase | Observed outcome |
|---|---|
| Three consecutive normal trials | 3 PASS; distinct databases |
| Unexpected node A process loss | Trial ERROR, CLI exit 1 as expected |
| Healthy invocation after the failure | PASS, CLI exit 0 on the same ports |
| Failure controls across all three phases | 6 PASS |
| Normal cleanup across all phases | 11 PASS, no recorded failures |

The acceptance script exited 0 because all expected outcomes were observed. That does not turn the injected trial's ERROR into PASS. Its canonical-observation wait timed out with `fetch failed` after node loss. The later healthy invocation completed independently.

The failure controls have separate meanings from the injected process loss. Their PASS requires detecting unavailable evidence and then verifying recovery. It does not mean a stopped application processed a reorg.

Evidence: [phase summary](./evidence/rehearsal/summary.json), [offline tests](./evidence/offline-tests.txt), and [verification notes](./evidence/verification.md). Each phase directory includes its terminal JSON, HTML report, console log and observation journal.

## 4. Learnings and limits

A successful-looking terminal message is not enough. The exit status, terminal evidence, application observations and cleanup outcome need to agree. The process-loss case is useful because the expected outcome is an error, followed by successful cleanup and a subsequent healthy run.

This remains a controlled local check of the Cellora scenario. I did not kill the CLI itself, test power loss, build a crash supervisor or establish long-running reliability. The missing-report regression is an offline test, while the node termination is a real-process acceptance test; they cover different failure paths.

For Week 12 I plan to consolidate the setup guide, reports and demo into a reviewable release, and make the tested boundaries clear. Independent reproduction remains open.
