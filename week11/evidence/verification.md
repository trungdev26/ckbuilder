# Week 11 verification

## Scope

Existing Windows host, Node 22.23.2, CKB 0.208.0, prebuilt pinned Cellora binary with the previously documented Redis startup patch, and the dedicated Week 10 PostgreSQL 17.4 cluster on loopback 5436. No fresh-machine or independent-user reproduction is claimed.

The new local config used RPC/P2P 23114/23115 and 23214/23215, metrics 23100. All phases use those same ports. Configs and passwords are excluded from publication.

## Offline regression

Extracted the original finalization behavior without fixing it first. The missing-final-report test failed with expected exit 1 versus actual 0; the other three checks passed. After the fix, all 30 tests passed. `offline-tests.txt` records the final suite.

The four new checks cover missing terminal evidence after child exit 0, preserving a nonzero child status, not hiding a failed child behind an exportable report, and rejecting malformed terminal evidence. The missing-report check also verifies the partial journal remains unchanged and no HTML report is invented.

## Acceptance checks

Command from the workspace root:

```powershell
node week11/reliability-check.cjs reorg-lab/week11.local.json week11/evidence/rehearsal
```

The script's assertions require the following:

- Three healthy trials with distinct database OIDs, all four required stages, both controls passing and complete cleanup.
- A real node A process terminated only after observing commitment and verifying its executable path and command line match the test's own run directory. The process-loss trial must report ERROR and exit 1; its controls and cleanup must pass.
- A subsequent healthy invocation using the same ports must report PASS and exit 0.

Run reports, journals and console logs are copied without edits. `injection.json` identifies the process deliberately stopped; it contains no database URL. `summary.json` is written only after each phase meets its assertions. The acceptance driver itself exits 0 only after all three phases succeed.

Observed result: acceptance driver exit 0. Repeated phase: 3 PASS and 5 cleanup events. Process-loss phase: trial ERROR, CLI exit 1, both controls PASS, 3 cleanup events. Recovery phase: PASS, CLI exit 0, both controls PASS, 3 cleanup events. All 11 cleanup events passed with no recorded failures. The process-loss trial timed out waiting for a canonical observation after RPC fetch failed.

The dedicated PostgreSQL cluster was stopped after the rehearsal. `cleanup.json` records that no listeners remained on the tested ports. Source hashes are in `source-hashes.json`; each integration JSON separately records runner, adapter, evaluator and binary hashes. Published artifacts were checked against their original run files and scanned for the local test password. No viewer code changed and no new browser visual check was performed.

## Boundaries

The runner and CLI remain alive during fault injection. This does not prove cleanup after terminating the CLI, OS crashes or power loss. The finalization fix cannot execute if the CLI itself is killed. It is not an orphan-process supervisor.

Trials and controls are a small sample, not a soak test or production guarantee. The fault case is expected ERROR evidence, not a passing application trial. Imported/exported reports present saved observations and do not authenticate execution.
