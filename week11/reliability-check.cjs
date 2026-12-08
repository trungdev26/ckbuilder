// Windows-only acceptance rehearsal; kills only node A from its own process-loss run.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process');
const {loadConfig}=require('../reorg-lab/src/config.cjs');
const {buildModel}=require('../reorg-lab/src/report.cjs');
const cli=path.resolve(__dirname,'../reorg-lab/src/cli.cjs');
const config=loadConfig(process.argv[2]);
const output=path.resolve(process.argv[3]);
fs.mkdirSync(output,{recursive:true});
const summaries=[];
async function run(label,trials,inject){
 const local=path.join(config.outputDir,`${label}.local.json`);
 fs.mkdirSync(config.outputDir,{recursive:true});
 fs.writeFileSync(local,JSON.stringify({...config,trials}));
 const child=spawn(process.execPath,[cli,'run','--config',local],{windowsHide:true,stdio:['ignore','pipe','pipe']});
 let stdout='',stderr='',runDir,fault,timerError;
 child.stdout.on('data',chunk=>{stdout+=chunk;const match=stdout.match(/Artifacts: (.+)\r?\n/);if(match)runDir=match[1].trim();});
 child.stderr.on('data',chunk=>{stderr+=chunk;});
 const timer=setInterval(()=>{
  if(!inject||fault||timerError||!runDir)return;
  try{
   const journal=fs.readdirSync(runDir).find(name=>/^service-journal-.*jsonl$/.test(name));
   if(!journal)return;
   const text=fs.readFileSync(path.join(runDir,journal),'utf8');
   if(!text.includes('"event":"committed"'))return;
   const trial=fs.readdirSync(runDir).find(name=>name.startsWith('service-run-1-'));
   assert(trial,'Own trial directory missing');
   const ownNode=path.join(runDir,trial,'a');
   const command=`$ErrorActionPreference='Stop'; $connections=@(Get-NetTCPConnection -LocalPort ${config.ports.rpcA} -State Listen); if($connections.Count -ne 1){throw 'Expected one RPC listener'}; $ownedNode=Get-CimInstance Win32_Process -Filter ('ProcessId='+$connections[0].OwningProcess); if($ownedNode.ExecutablePath -ne $env:REHEARSAL_CKB -or -not $ownedNode.CommandLine.Contains($env:REHEARSAL_NODE_DIR)){throw 'Process ownership mismatch'}; $record=@{pid=$ownedNode.ProcessId;executable=$ownedNode.ExecutablePath;commandLine=$ownedNode.CommandLine}; Stop-Process -Id $ownedNode.ProcessId -ErrorAction Stop; $record | ConvertTo-Json -Compress`;
   const killed=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],{encoding:'utf8',windowsHide:true,timeout:15000,env:{...process.env,REHEARSAL_CKB:config.ckbBin,REHEARSAL_NODE_DIR:ownNode}});
   assert.equal(killed.status,0,killed.stderr);
   fault={...JSON.parse(killed.stdout),trigger:'first trial committed observation',time:new Date().toISOString()};
   console.log(JSON.stringify({event:'injected_process_loss',pid:fault.pid}));
  }catch(error){timerError=error;}
 },100);
 let exit;
 try{exit=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>resolve(code));});}
 finally{clearInterval(timer);fs.unlinkSync(local);}
 assert(runDir,'No run directory');
 const destination=path.join(output,label);fs.mkdirSync(destination); // refuse accidental overwrite
 fs.writeFileSync(path.join(destination,'cli-output.txt'),stdout+stderr);
 const status=JSON.parse(fs.readFileSync(path.join(runDir,'result.json')));
 for(const name of ['console.log','result.json','report.html',status.report,...fs.readdirSync(runDir).filter(name=>name.endsWith('.jsonl'))]){
  if(name)fs.copyFileSync(path.join(runDir,name),path.join(destination,name));
 }
 if(fault)fs.writeFileSync(path.join(destination,'injection.json'),JSON.stringify(fault,null,2));
 if(timerError)throw timerError;
 const data=JSON.parse(fs.readFileSync(path.join(runDir,status.report)));
 const model=buildModel(data);
 assert.equal(data.results.length,trials);
 assert.equal(data.controls.rpcDown,'PASS');assert.equal(data.controls.serviceStopped,'PASS');
 assert(model.cleanupComplete,'Cleanup must pass even after process loss');
 const dbs=data.results.map(row=>row.stages.committed?.dbOid);
 assert.equal(new Set(dbs).size,trials,'Trials must use distinct databases');
 if(inject){assert(fault,'Fault was not injected');assert.equal(exit,1);assert.equal(status.exitCode,1);assert.equal(data.results[0].verdict,'ERROR');assert.equal(model.verdict,'ERROR');}
 else{assert.equal(exit,0);assert.equal(status.exitCode,0);assert.equal(model.verdict,'PASS');assert(data.results.every(row=>row.verdict==='PASS'));}
 const summary={label,exitCode:exit,reportedVerdict:model.verdict,trialVerdicts:data.results.map(row=>row.verdict),databaseOids:dbs,controls:data.controls,cleanupCount:model.cleanups.length,cleanupComplete:model.cleanupComplete,injectedPid:fault?.pid||null};
 summaries.push(summary);fs.writeFileSync(path.join(output,'summary.json'),JSON.stringify(summaries,null,2));
 console.log(JSON.stringify({event:'acceptance_passed',...summary}));
}
(async()=>{await run('repeated',3,false);await run('process-loss',1,true);await run('recovery',1,false);})().catch(error=>{console.error(error.stack);process.exitCode=1;});
