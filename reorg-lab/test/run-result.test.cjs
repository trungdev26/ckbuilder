const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {finalizeRun}=require('../src/cli.cjs');

test('missing terminal evidence overrides child exit zero and preserves journal',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'reorg-finalize-'));
 try{
  const journal=path.join(dir,'service-journal-partial.jsonl');fs.writeFileSync(journal,'{"event":"committed"}\n');
  const status=finalizeRun(dir,0);
  assert.equal(status.exitCode,1);assert.equal(status.report,null);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'interrupted.json'))).verdict,'ERROR');
  assert.equal(fs.readFileSync(journal,'utf8'),'{"event":"committed"}\n');
  assert(!fs.existsSync(path.join(dir,'report.html')));
 }finally{fs.rmSync(dir,{recursive:true});}
});

test('missing evidence preserves a nonzero child status',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'reorg-finalize-'));
 try{assert.equal(finalizeRun(dir,3).exitCode,3);}finally{fs.rmSync(dir,{recursive:true});}
});

test('valid report export cannot hide a nonzero child status',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'reorg-finalize-'));
 try{
  fs.copyFileSync(path.join(__dirname,'fixtures/integration-v3.json'),path.join(dir,'evidence-service-1.json'));
  const status=finalizeRun(dir,1);assert.equal(status.exitCode,1);assert.equal(status.htmlReport,'report.html');
 }finally{fs.rmSync(dir,{recursive:true});}
});

test('malformed terminal evidence fails export and the run',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'reorg-finalize-'));
 try{
  fs.writeFileSync(path.join(dir,'evidence-service-1.json'),'{}');
  const status=finalizeRun(dir,0);assert.equal(status.exitCode,1);assert.match(status.reportError,/schema/);
  assert(!fs.existsSync(path.join(dir,'report.html')));
 }finally{fs.rmSync(dir,{recursive:true});}
});
