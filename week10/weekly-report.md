# CKBuilder Weekly Report - Week 10

**Publication date:** 2 December 2026

**Participant:** Trung Pham

## 1. Covered this week

This week I worked on reproducing CKB Reorg Lab's setup. Week 9 tested a clean npm directory, but still pointed at the original binaries and database cluster. I wanted to check which of those assumptions would get in the way when someone follows the instructions.

I kept the reorg scenario and its assertions unchanged. The work focused on setup, troubleshooting and another real integration run.

## 2. Isolated setup rehearsal

I created a new package directory whose path contains spaces, installed the pinned npm dependencies without copying `node_modules`, and copied CKB, the AlwaysSuccess fixture and Cellora into its own `tools` directory. Config referenced those tools through relative paths.

I also initialized a new PostgreSQL 17.4 cluster on loopback port 5436 with SCRAM password authentication. It had its own data directory and did not reuse the earlier cluster or its application databases. The nodes and indexer used a separate set of ports.

Docker's engine was unavailable during the initial probe. Native PostgreSQL was sufficient, so I did not change Docker settings or existing database services.

## 3. Practical results

| Check | Result |
|---|---|
| Missing CKB executable | Rejected with exit code 1 |
| Dedicated database stopped | Rejected with exit code 1 |
| RPC port already occupied | Rejected with exit code 1 |
| Existing offline test suite in the new directory | 26 passed |
| Commit, real reorg and indexer rollback | PASS |
| Recommit without duplicate affected output rows | PASS |
| Restart on the same database and ingest a new block | PASS |
| RPC-down and stopped-worker recovery controls | Both PASS |
| Automatic HTML export and normal cleanup | Completed |

The three preflight failures produced no scenario artifact directory. After starting the new cluster, the CLI completed **one full trial and two controls**, exited 0 and generated the HTML report. All three cleanup events passed with no recorded failures. I stopped the dedicated cluster afterward and retained its data locally.

The control observations remained `ERROR` for unavailable RPC and `INCONCLUSIVE` for a stopped worker. Their PASS means detection and recovery behaved as expected.

Evidence: [integration JSON](./evidence/cli-integration.json), [HTML report](./evidence/report.html), [run log](./evidence/cli-console.log), [preflight checks](./evidence/preflight-checks.json), [tests](./evidence/offline-tests.txt) and [setup manifest](./evidence/setup-manifest.json).

## 4. Documentation and learnings

The previous README asked for a matching Cellora binary without giving enough detail to recreate it. I added a [Windows setup guide](../reorg-lab/SETUP-WINDOWS.md) with the source pin, build instructions, dedicated PostgreSQL setup, expected results and troubleshooting. I also included the existing small Redis startup-timeout patch and checked that it applies to the saved pinned source. It changes startup only, not polling or rollback.

The database preflight error is still generic: `Preflight failed for psql.exe`. The guide now explains how to check the cluster, port, password and PostgreSQL PATH instead of treating every failure as a reorg problem.

I added `tools/` to the package's ignore rules so following the guide does not accidentally include copied binaries in a commit.

## 5. Limits and next steps

This is stronger self-reproduction, not independent reproduction. It still used the same Windows host, installed Node/PostgreSQL and prebuilt CKB/Cellora. I did not rebuild Cellora this week or verify a fresh machine or Linux environment.

Next I will focus on repeated-run reliability and interrupted-run behavior. An independent developer following the setup guide remains an open validation step.
