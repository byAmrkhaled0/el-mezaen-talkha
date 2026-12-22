import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const postcss=createRequire(import.meta.url)('postcss');
const sections=new Set(['adminApp','dashboard','pos','bookings','calendar','inventory','cash','dailyClosing','expenses','payroll','attendance','worker','revenue']);
function delta(file,marker){
 const raw=readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
 const begin='/* '+marker+'_BEGIN',end='/* '+marker+'_END */';
 assert.equal(raw.split(begin).length,2,'Exactly one candidate block');
 assert.equal(raw.split(end).length,2,'Exactly one block terminator');
 assert.ok(raw.trimEnd().endsWith(end),'Unexpected CSS after reviewed block');
 return raw.slice(raw.indexOf(begin));
}
export function validateErpLayout(css,kind){
 const root=postcss.parse(css),rules=[];root.walkRules(r=>rules.push(r));assert.ok(rules.length,'Empty layout');
 root.walkAtRules(a=>assert.equal(a.name,'media','No imports, fonts, layers or animations'));
 for(const rule of rules){
  assert.ok(rule.selectors.every(s=>kind==='admin'?s.startsWith('#adminApp ')&&[...s.matchAll(/#([\w-]+)/g)].every(m=>sections.has(m[1])):s.startsWith('body.worker-app ')&&(/#workerMain|\.worker-nav/.test(s))),'Unapproved selector scope');
  let parent=rule.parent,screen=false;while(parent){if(parent.type==='atrule'&&parent.name==='media'&&/^screen(?:$|\s)/.test(parent.params))screen=true;parent=parent.parent;}assert.ok(screen,'Print/global styles must remain unchanged');
  for(const d of rule.nodes.filter(n=>n.type==='decl')){
   assert.ok(!d.important,'No specificity escalation');
   assert.ok(!/url\(|animation|transition/.test(d.value),'No added resources or motion');
   assert.ok(!['visibility','opacity','pointer-events','content','order','direction','z-index','position','max-height','max-block-size','left','right','margin-left','margin-right'].includes(d.prop),'No hiding, reordering or physical RTL offsets');
   assert.ok(!(['overflow','overflow-x','overflow-y'].includes(d.prop)&&/hidden|clip/.test(d.value)),'No clipped data');
   assert.ok(!(d.prop==='text-overflow'&&d.value==='ellipsis'),'No truncated records');
   if(d.prop==='display')assert.ok(kind==='admin'&&d.value==='grid'&&rule.selectors.every(s=>s.includes(':not([hidden])')),'Keep native hidden/role behavior');
  }
 }
 return {rules:rules.length};
}
const admin=delta('admin-mobile-layout.css','ERP_OPERATIONAL_LAYOUT'),worker=delta('worker.css','ERP_WORKER_LAYOUT');
const cases=[
 ['Admin CSS has valid scoped screen-only rules',()=>validateErpLayout(admin,'admin')],
 ['Worker CSS has valid scoped screen-only rules',()=>validateErpLayout(worker,'worker')],
 ['All twelve intended Admin sections retained',()=>{for(const id of sections)assert.ok(admin.includes('#'+id));}],
 ['No FAQ or shared editor selectors introduced',()=>assert.doesNotMatch(admin,/#faqs|#editorDialog|#editorForm/)],
 ['Narrow mobile, tablet and desktop layouts are explicit',()=>{for(const width of ['375px','720px','1024px','721px'])assert.ok(admin.includes(width));}],
 ['Filters retain native hidden guard',()=>assert.match(admin,/\.toolbar:not\(\[hidden\]\)/)],
 ['Existing tables are not replaced or columns hidden',()=>assert.doesNotMatch(admin,/display:(?:block|none)|nth-child|table-layout:fixed/)],
 ['No new colors, theme roots or external assets',()=>{assert.doesNotMatch(admin+worker,/:root|data-theme|#[0-9a-f]{6}\b|@import|@font-face|https?:|url\(/i);}],
 ['Inventory and payroll grids can shrink to viewport',()=>assert.ok(admin.includes('minmax(min(100%,260px),1fr)'))],
 ['Dashboard icons retain their original reserved area',()=>assert.ok(admin.includes('.dashboard-summary-metrics .metric-card{padding-inline-end:56px}'))],
 ['POS icons retain room beside figures',()=>assert.ok(admin.includes('.transaction-kpi-grid .metric-card{padding-inline-end:48px}'))],
 ['Worker controls stay touch sized and text readable',()=>{assert.ok(worker.includes('min-block-size:48px'));assert.ok(worker.includes('font-size:16px'));}],
 ['Original Worker navigation state is not overridden',()=>assert.doesNotMatch(worker,/aria-current|display:|!important/)],
 ['Reject unscoped CSS',()=>assert.throws(()=>validateErpLayout(admin+'@media screen{body{color:red}}','admin'))],
 ['Reject hiding actions',()=>assert.throws(()=>validateErpLayout(admin+'@media screen{#adminApp #pos button{display:none}}','admin'))],
 ['Reject clipped transaction data',()=>assert.throws(()=>validateErpLayout(admin+'@media screen{#adminApp #pos td{overflow:hidden}}','admin'))],
 ['Reject changes affecting print',()=>assert.throws(()=>validateErpLayout(admin+'#adminApp #pos .admin-panel{padding:4px}','admin'))],
 ['Reject overriding native hidden',()=>assert.throws(()=>validateErpLayout(admin+'@media screen{#adminApp #pos .toolbar{display:grid}}','admin'))],
 ['Reject downloaded CSS dependencies',()=>assert.throws(()=>validateErpLayout(admin+'@import "https://example.invalid/unapproved.css";','admin'))]
];
export function checkErpLayoutCases(){const results=cases.map(([name,fn])=>{try{fn();return{name,status:'PASS'};}catch(e){return{name,status:'FAIL',error:e.message};}});return{kind:'Static CSS safety and design contracts; not browser/visual acceptance',passed:results.filter(r=>r.status==='PASS').length,failed:results.filter(r=>r.status==='FAIL').length,skipped:0,results};}
if(typeof process!=='undefined'&&process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)for(const [name,fn]of cases)test('ERP layout: '+name,fn);
