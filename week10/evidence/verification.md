# Week 10 verification notes

## Setup

- Rehearsal directory: `reorg-lab/runs/week10-aa34abae/package with spaces` (ignored).
- Copied package source, lockfile and tests; did not copy `node_modules`.
- `npm ci --ignore-scripts --no-audit --no-fund` installed 46 packages and exited 0.
- CKB 0.208.0, AlwaysSuccess fixture and the prebuilt Cellora indexer were copied into that package's `tools/` directory. Config used relative paths. File sizes and SHA-256 hashes are in `setup-manifest.json`.
- PostgreSQL 17.4 was newly initialized under `reorg-lab/runs/week10-aa34abae/pgdata`, with SCRAM-SHA-256 authentication and loopback port 5436. `cluster-identity.json` records its system identifier and three scenario-created databases after the run. The initialization output is in `initdb.log`.
- CKB ports: 22114/22115 and 22214/22215; metrics: 22100.
- Existing PostgreSQL services and the earlier cluster were not changed.
- Initial environment probes found no running Docker Linux engine; WSL enumeration returned access denied in the restricted probe. No claim is made about WSL availability outside that probe.

## Checks

- Before starting the new cluster, invoked the real CLI doctor with a missing binary, the stopped cluster and a temporarily occupied RPC port. All returned 1 with the expected error and no scenario artifact directory. Results: `preflight-checks.json`.
- Ran the existing suite inside the new package: 26 tests passed, 0 failed. Output: `offline-tests.txt`.
- Started the dedicated cluster, ran doctor successfully, then `node src/cli.cjs run --config config.local.json` from the directory containing spaces.
- Terminal result: exit 0, one trial PASS, both controls PASS. Original evidence filename: `evidence-service-1796183051739.json`; copied without edits as `cli-integration.json`.
- The exporter created `report.html` automatically from this run. The unchanged report model accepted the copied JSON as PASS. No new browser visual check was needed because the viewer code did not change in Week 10.
- Verified three cleanup events, each PASS with an empty failures array. Stopped only this test's PostgreSQL cluster with `pg_ctl stop -D <exact Week 10 data directory> -m fast -w -t 30`; it exited 0.
- Checked published evidence files do not contain the generated database password. Local config and database files remain ignored.
- Generated the startup patch by comparing the saved pinned Cellora source with the earlier patched source; `git apply --check` against the former exited 0. The patch touches only `crates/indexer/src/main.rs`. The indexer was not rebuilt this week.

## Interpretation

The report records observations, not authenticated proof of execution. Absolute local paths and runtime timestamps are retained. This rehearsal does not establish independent reproduction, fresh-machine setup, Linux support, a reproducible Rust build or production readiness. Existing runtime binaries and installations were reused.

For an independent attempt, record the OS, Node/CKB/PostgreSQL versions, source revision, build output, actual setup blockers, CLI exit status and generated evidence. Do not submit database passwords or local configs. A failed setup is useful feedback and must not be reported as a passing integration.
