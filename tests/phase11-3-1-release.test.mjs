import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,mkdtempSync,mkdirSync,copyFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
const root=process.cwd();
const verify=(dir=root)=>{
 const command=process.env.PYTHON || 'python3',args=['scripts/verify-premium-assets.py',dir];
 return Object.assign(spawnSync(command,args,{encoding:'utf8'}),{qaCommand:command,qaArgs:args});
};

// Subprocess infrastructure failures must never pass a negative asset test.
function assertCheckerResult(result, expectedStatus, defect) {
 const diagnostic = JSON.stringify({command:result.qaCommand,args:result.qaArgs,pid:result.pid,status:result.status??null,signal:result.signal??null,error:result.error ? {code:result.error.code??null,message:result.error.message}:null,stderr:result.stderr??null,stdout:result.stdout??null});
 assert.equal(result.error,undefined,diagnostic);
 assert.equal(result.signal, null, diagnostic);
 assert.ok(Number.isInteger(result.pid) && result.pid > 0, diagnostic);
 assert.ok(Number.isInteger(result.status), diagnostic);
 assert.equal(result.status, expectedStatus, diagnostic);
 if (expectedStatus === 0) {
  assert.match(result.stdout, /PASS: \d+ premium assets decoded; dimensions and responsive pairs verified/, diagnostic);
 } else {
  const stderr = String(result.stderr).replaceAll('\\','/');
  assert.match(stderr, /verify-premium-assets\.py/, diagnostic);
  assert.doesNotMatch(stderr, /ModuleNotFoundError|ImportError|SyntaxError|can't open file/, diagnostic);
  assert.ok(stderr.includes('package-premium-2-1280.webp'), diagnostic);
  if(defect === 'empty') assert.match(stderr, /AssertionError: Empty asset:/, diagnostic);
  else if(defect === 'missing') assert.match(stderr, /AssertionError: Missing asset:/, diagnostic);
  else { assert.equal(defect,'corrupt'); assert.match(stderr, /PIL\.UnidentifiedImageError: cannot identify image file/, diagnostic); }
 }
}

test('all generated premium assets decode and responsive variants exist',()=>{const r=verify();assertCheckerResult(r,0);});
for(const defect of ['empty','corrupt','missing']) test(`asset gate rejects ${defect} file`,()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'premium-integrity-'));
 try{
  for(const item of JSON.parse(readFileSync('scripts/premium-assets.manifest.json','utf8'))){const target=path.join(dir,item.path);mkdirSync(path.dirname(target),{recursive:true});copyFileSync(item.path,target);}
  const target=path.join(dir,'public/assets/premium/package-premium-2-1280.webp');
  if(defect==='missing')rmSync(target);else writeFileSync(target,defect==='empty'?'':'not a valid webp');
  assertCheckerResult(verify(dir),1,defect);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('public runtime module graph cannot open legacy static FAQ',()=>{
 const seen=new Set();
 function visit(file){if(seen.has(file))return;seen.add(file);assert.notEqual(path.basename(file),'faq-chatbot.js');const source=readFileSync(file,'utf8');assert.doesNotMatch(source,/(?:import|open)[^\n]*faq-chatbot/);for(const match of source.matchAll(/(?:from\s*|import\s*\(?\s*)['"]([^'"]+)['"]/g)){if(!match[1].startsWith('.'))continue;const next=path.resolve(path.dirname(file),match[1]);if(existsSync(next)&&next.endsWith('.js'))visit(next);}}
 for(const name of ['app.js','public-assistant.js','ai-chat.js','catalog-page.js','branch-page.js'])visit(path.resolve(root,'src',name));
 assert.ok(seen.size>5);
});
