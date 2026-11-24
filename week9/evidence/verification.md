# Week 9 verification

- Fresh package directory: `reorg-lab/runs/week9-rehearsal-O7wlwk/package` (ignored runtime directory).
- No `node_modules` copied. `npm ci --ignore-scripts` installed 46 packages; the clean copy's tests passed 26/26.
- Existing tools: Node 22.23.2, CKB 0.208.0, dedicated PostgreSQL 17 cluster, pinned Cellora binary. This is same-machine reproduction.
- Test ports: RPC/P2P A 21114/21115, B 21214/21215, metrics 21100.
- Command from the clean package: `node src/cli.cjs run --config config.local.json`.
- Run directory: `artifacts/run-FecWi9`. CLI exited 0 and automatically generated `report.html`.
- Original terminal evidence: `evidence-service-1795537031914.json`, copied here as `cli-integration.json` without modification.
- One full trial, RPC-down control and stopped-worker control passed. Three cleanup events recorded PASS with empty failure arrays.
- The report was visually inspected in a browser using the real schema-v3 fixture before the new run. The final HTML was generated automatically from the new run by the same exporter.
- Regression coverage includes empty PASS stages, restart/database mismatch, control observation requirements, cleanup failure, hostile strings, output overwrite refusal and stale asynchronous imports.
- The dedicated PostgreSQL cluster and temporary report preview server were stopped after verification. Scenario child cleanup is recorded in the JSON.

The saved HTML presents reported evidence. It does not authenticate a run, independently query a chain or establish fresh-machine portability. Runtime timestamps and absolute local paths are retained in the original JSON/logs.
