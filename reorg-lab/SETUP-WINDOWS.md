# Reproduce CKB Reorg Lab on Windows

This guide covers the current Cellora scenario, not an arbitrary application. Week 10 verified relocated CKB/Cellora binaries, a fresh npm installation and a newly initialized PostgreSQL cluster on the same Windows host. A fresh-machine installation and an independent user's reproduction are still unverified.

## 1. Prepare the tools

From this repository's `reorg-lab` directory:

```powershell
npm ci --ignore-scripts
New-Item -ItemType Directory -Force tools | Out-Null
Copy-Item config.example.json config.local.json
```

Use Node **22.13+** (tested 22.23.2), Git and PostgreSQL **17** binaries. Native PostgreSQL is sufficient; Docker is not required. Install the Windows build toolchain required by Rust if you need to compile Cellora.

Put these files in `tools/`:

| File | Where it comes from |
|---|---|
| `ckb.exe` | CKB **0.208.0**; the rehearsal copied the OffCKB-installed executable |
| `always_success` | The OffCKB devnet script fixture, copied without modification |
| `cellora-indexer.exe` | Your build of the pinned source below, including the startup patch |

The test does not download or distribute these binaries. An arbitrary AlwaysSuccess implementation or another CKB version is not a verified replacement. Runtime hashes are recorded in the integration JSON so another run can be compared with this one.

### Build the matching Cellora indexer

In a separate working directory, clone [Cellora](https://github.com/Antismart/cellora) and pin the source:

```powershell
git clone https://github.com/Antismart/cellora.git
Set-Location cellora
git checkout --detach a534c38f248c0406eeafee94adadb8c2c9072f8a
# Replace this with the absolute path in your Reorg Lab checkout.
$labPatch = 'C:/your-checkout/reorg-lab/patches/cellora-redis-timeout.patch'
git apply --check $labPatch
git apply $labPatch
$env:SQLX_OFFLINE = 'true'
cargo build --locked -p cellora-indexer
```

Copy `target/debug/cellora-indexer.exe` to Reorg Lab's `tools/`. Keep the source's `.sqlx` metadata: the build uses it in offline SQLx mode.

The patch bounds the optional Redis startup connection at two seconds. Without it, the tested build could wait indefinitely when Redis was absent. It changes `main.rs` only; it does not modify rollback or polling logic. It also means this lab does **not** verify Redis event publication. The patch was checked against the saved pinned source in Week 10; compilation was performed in earlier work, not repeated this week.

Cellora has its own license, [FSL-1.1-ALv2 at the pinned revision](https://github.com/Antismart/cellora/blob/a534c38f248c0406eeafee94adadb8c2c9072f8a/LICENSE.md). Check its terms for your intended use. This repository includes the small startup patch, not the upstream source or binary.

## 2. Initialize a dedicated database cluster

Do not reuse an application database or change an existing PostgreSQL service. The following creates a new data directory under the ignored `runs/` directory and uses loopback port **5436**. Check that the port is free first. Choose a different port if another service owns it.

```powershell
$labPgBin = 'C:/Program Files/PostgreSQL/17/bin'
$env:PATH = "$labPgBin;$env:PATH"
$labRoot = Join-Path $PWD ('runs/setup-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $labRoot | Out-Null
$labData = Join-Path $labRoot 'pgdata'
$labPassword = [guid]::NewGuid().ToString('N')
$labPwFile = Join-Path $labRoot 'init-password.local'
[IO.File]::WriteAllText($labPwFile, $labPassword)
& "$labPgBin/initdb.exe" -D $labData -U cellora -A scram-sha-256 --pwfile $labPwFile --encoding=UTF8 --locale=C
if ($LASTEXITCODE -ne 0) { throw 'initdb failed; inspect its output before continuing' }
[IO.File]::Delete($labPwFile)
Add-Content -LiteralPath "$labData/postgresql.conf" -Value "`nlisten_addresses = '127.0.0.1'`nport = 5436`n"
& "$labPgBin/pg_ctl.exe" start -D $labData -l "$labRoot/postgres.log" -w -t 45
if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL did not become ready; inspect postgres.log' }
```

The `cellora` role created by `initdb` is the administrator of this disposable test cluster. Do not use this setup for production. Authentication requires a password; existing database services are unaffected. Keep the PostgreSQL bin directory on PATH so spawned processes can find its runtime DLLs.

## 3. Set local config and run

Return to `reorg-lab` if you changed directories. In the same PowerShell session as step 2:

```powershell
$labConfig = Get-Content config.local.json -Raw | ConvertFrom-Json
$labConfig.adminUrl = 'postgres://cellora:' + $labPassword + '@127.0.0.1:5436/postgres'
$labConfig.psqlBin = "$labPgBin/psql.exe"
$labConfig.ports = @{ rpcA=22114; p2pA=22115; rpcB=22214; p2pB=22215; metrics=22100 }
[IO.File]::WriteAllText((Join-Path $PWD 'config.local.json'), ($labConfig | ConvertTo-Json))
npm run doctor -- --config config.local.json
if ($LASTEXITCODE -ne 0) { throw 'Fix preflight before running the demo' }
npm test
npm run demo -- --config config.local.json
```

`config.local.json` contains the test password. Keep it local, do not paste it into reports or commit it. `tools/`, `runs/` and local configs are ignored. Paths in config resolve beside the config file, including paths with spaces.

Expected success: `doctor_passed`, followed by `run_finished` with `exitCode: 0` and `htmlReport: "report.html"`. Open that HTML file in the printed run directory. The JSON must show the trial and both controls passed, plus cleanup events with no failures.

The report's RPC control should show observed `ERROR`; its stopped-worker control should show observed `INCONCLUSIVE`. Overall control PASS means the injected failure was detected and recovery was checked. It does not mean unavailable dependencies processed a reorg.

## 4. Stop the cluster you created

After the run, in the setup session:

```powershell
& "$labPgBin/pg_ctl.exe" stop -D $labData -m fast -w -t 30
```

The scenario stops its own nodes/indexer during normal cleanup; it does not stop PostgreSQL. Data is retained for inspection. Do not delete directories or kill processes based only on port numbers. If the terminal or machine crashed, inspect the saved PIDs and process command lines before recovering that run.

## Troubleshooting

| Symptom | Check |
|---|---|
| `ckbBin must point to a file` | Copy the executable and check the path relative to the config, not the terminal's current directory |
| `Port ... is in use or unavailable` | Choose free distinct ports; do not stop an unrelated service |
| `Preflight failed for psql.exe` | Confirm the dedicated cluster is running, PATH includes PostgreSQL bin, and local config has the correct port/password; check its own server log |
| Indexer never advances | Confirm the source pin and Redis timeout patch; inspect the indexer's log and migrations |
| CLI exits nonzero | Inspect `result.json`, the journal and `console.log`; an interrupted run is not a PASS |
| Export refuses to overwrite | Choose a new HTML output path; existing evidence is preserved |

Week 10 observed the first three preflight failures with exit code 1 and no scenario artifact directory. The PostgreSQL preflight message is currently generic; the guide supplies the checks needed to distinguish connection/setup causes.
