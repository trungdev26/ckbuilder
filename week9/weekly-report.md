# CKBuilder Weekly Report - Week 9

**Publication date:** 24 November 2026

**Participant:** Trung Pham

## 1. Covered this week

I continued CKB Reorg Lab by making completed runs easier to review. Week 8 produced JSON and logs, but checking a result still meant looking through many individual observations. This week I added an offline HTML report and rehearsed the CLI from a clean package directory.

The scenario is unchanged: test a separately running Cellora indexer and its PostgreSQL state across a real local CKB reorg.

## 2. Report viewer

The CLI now exports `report.html` beside each run's evidence. It presents four stages: payment commitment, canonical branch change, recommitment and worker restart. Each stage includes the relevant checkpoints, block hashes and Cell observations. Failure controls, cleanup, provenance and the original JSON remain available for inspection.

An existing evidence file can also be exported without starting CKB or PostgreSQL:

```powershell
npm run report -- --input evidence.json --output report.html
```

The HTML is self-contained and can import another local JSON file. It uses no external assets or network requests. The viewer presents the runner's recorded assertions; it does not independently verify the chain or authenticate an imported file.

## 3. Practical results

I copied the package into a new directory without `node_modules`, installed its dependencies and ran the scenario with isolated ports. The rehearsal used existing Node.js 22.23.2, CKB 0.208.0, the pinned Cellora binary and a dedicated PostgreSQL cluster.

| Check | Result |
|---|---|
| Commit, real reorg and indexer rollback | PASS |
| Recommit without duplicate affected output rows | PASS |
| Restart with the same database and index a new block | PASS |
| RPC unavailable, then recovery | PASS |
| Worker stopped during reorg, then recovery | PASS |
| Config, verdict, report and CLI tests | 26 passed |
| Automatic HTML export | Completed; CLI exited 0 |

This added **one full integration trial and two failure controls**. Cleanup recorded three PASS results with no failures. The test-owned PostgreSQL cluster was stopped afterward.

The RPC control observed `ERROR`; the stopped-worker control observed `INCONCLUSIVE`. Their overall PASS means those conditions were detected and recovery checked. It does not mean the unavailable service processed the reorg.

Evidence: [HTML report](./evidence/report.html), [integration JSON](./evidence/cli-integration.json), [console log](./evidence/cli-console.log), [offline tests](./evidence/offline-tests.txt), and [verification notes](./evidence/verification.md).

## 4. Challenges and learnings

Review found two misleading display cases. A PASS trial with empty stage objects could pass the initial viewer validation. Also, an earlier slow file import could overwrite the result of a later selection. I added regression tests and fixed both before the final run.

The main lesson was that a readable report needs failure semantics as well as a timeline. Missing evidence must not look successful, and a previous PASS must disappear when the next import is invalid.

## 5. Limits and next steps

This was a clean-directory test on the same Windows machine, not an independent fresh-machine reproduction. CKB, Cellora and PostgreSQL still require separate setup. The viewer supports the current schema and fixed Cellora scenario; there is no general application adapter or crash supervisor yet.

Next I plan to have another developer follow the setup instructions, record any missing prerequisites and tighten the demo around one reproducible recovery test.
