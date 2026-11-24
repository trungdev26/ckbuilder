const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const cli=path.join(__dirname,'../src/cli.cjs');
test('report command works outside package without config or database',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'reorg-cli-'));
 try{
  const output=path.join(dir,'report.html');
  const run=spawnSync(process.execPath,[cli,'report','--input',path.join(__dirname,'fixtures/integration-v3.json'),'--output',output],{cwd:dir,encoding:'utf8'});
  assert.equal(run.status,0,run.stderr);assert.ok(fs.readFileSync(output,'utf8').includes('Reorg recovery report'));
  const repeat=spawnSync(process.execPath,[cli,'report','--input',path.join(__dirname,'fixtures/integration-v3.json'),'--output',output],{cwd:dir,encoding:'utf8'});
  assert.notEqual(repeat.status,0);assert.match(repeat.stderr,/exist/);
 }finally{fs.rmSync(dir,{recursive:true});}
});
test('malformed input exits nonzero and creates no report',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'reorg-cli-invalid-'));
 try{
  const input=path.join(dir,'invalid.json'),output=path.join(dir,'report.html');fs.writeFileSync(input,'{}');
  const run=spawnSync(process.execPath,[cli,'report','--input',input,'--output',output],{encoding:'utf8'});
  assert.notEqual(run.status,0);assert(!fs.existsSync(output));assert.match(run.stderr,/schema/);
 }finally{fs.rmSync(dir,{recursive:true});}
});
