import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=fs.readFileSync(new URL('../src/admin.js',import.meta.url),'utf8');
const start=source.indexOf('async function openBranchBooking('),end=source.indexOf('\nasync function showSection(',start);
assert.ok(start>=0&&end>start);
const caller=source.slice(start,end).replace("import('./branch-booking.js')",'loadModule()');
const busy=source.slice(source.indexOf('async function withButtonBusy('),source.indexOf('\nfunction renderAdminSearch('));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
function fixture({role='admin',loader}={}){
  const calls={loads:0,mounts:0,opens:[],errors:[],calendar:0,disposed:0},fields={calendarBranchFilter:{value:'talkha'},calendarDate:{value:'2026-11-18'}};
  let options;const view={async open(){calls.opens.push(JSON.parse(JSON.stringify(options.getContext())))},dispose(){calls.disposed++}};
  const module={mountBranchBooking(value){calls.mounts++;options=value;return view}};
  const c={state:{role,user:{uid:'local'},section:'bookings',branchIds:['talkha','mashaya']},collectionRequestEpoch:1,
    $:s=>fields[s.slice(1)],canOpenSection:()=>['admin','manager','cashier'].includes(c.state.role),
    loadCalendar:async()=>calls.calendar++,toast:(message,error)=>{if(error)calls.errors.push(message)},
    loadModule:async()=>{calls.loads++;return loader?await loader(module,calls.loads):module}};
  vm.createContext(c);vm.runInContext('let branchBookingModule, branchBookingOpening=false, branchBookingView;\n'+busy+'\n'+caller,c);
  const button=()=>({innerHTML:'Book',disabled:false,attrs:new Map(),setAttribute(k,v){this.attrs.set(k,v)},removeAttribute(k){this.attrs.delete(k)}});
  return {c,calls,fields,module,button,open:b=>c.openBranchBooking(b),created:r=>options.onCreated(r),resetSession(){vm.runInContext('branchBookingView?.dispose();branchBookingView=null;',c);c.collectionRequestEpoch++;c.state.user={uid:'next'}}};
}
test('startup does not import or mount booking, and the delegated handler calls the guarded opener',()=>{
  const f=fixture();assert.equal(f.calls.loads,0);assert.equal(f.calls.mounts,0);
  assert.doesNotMatch(source,/import\s*\{\s*mountBranchBooking\s*\}\s*from/);
  assert.match(source,/return openBranchBooking\(publicBooking\)/);
});
for(const role of ['admin','manager','cashier'])test(`${role}: first and second opening reuse one module and one dialog`,async()=>{
  const f=fixture({role}),b=f.button();await f.open(b);await f.open(b);
  assert.equal(f.calls.loads,1);assert.equal(f.calls.mounts,1);assert.equal(f.calls.opens.length,2);
  assert.equal(f.calls.opens[0].uid,'local');assert.equal(f.calls.opens[0].role,role);assert.equal(f.calls.opens[0].branchId,'talkha');
  assert.equal(b.disabled,false);assert.equal(b.innerHTML,'Book');assert.equal(b.attrs.has('aria-busy'),false);
});
for(const role of ['worker','customer','media'])test(`${role}: permission check prevents loading or mounting`,async()=>{
  const f=fixture({role});await f.open(f.button());assert.equal(f.calls.loads,0);assert.equal(f.calls.mounts,0);
});
test('slow import shows busy state and rapid clicks do not duplicate import, mount or opening',async()=>{
  const p=deferred(),f=fixture({loader:()=>p.promise}),b=f.button(),other=f.button();const opening=f.open(b);
  assert.equal(b.disabled,true);assert.equal(b.attrs.get('aria-busy'),'true');await f.open(other);
  assert.equal(f.calls.loads,1);p.resolve(f.module);await opening;
  assert.equal(f.calls.mounts,1);assert.equal(f.calls.opens.length,1);assert.equal(b.disabled,false);
});
test('navigation away during import does not open a stale dialog; returning can open cached module',async()=>{
  const p=deferred(),f=fixture({loader:()=>p.promise}),b=f.button();const opening=f.open(b);f.c.state.section='pos';p.resolve(f.module);await opening;
  assert.equal(f.calls.mounts,0);assert.equal(b.disabled,false);f.c.state.section='bookings';await f.open(b);
  assert.equal(f.calls.loads,1);assert.equal(f.calls.opens.length,1);
});
test('branch change during loading cancels stale opening, then opens in the new branch',async()=>{
  const p=deferred(),f=fixture({loader:()=>p.promise}),b=f.button();const opening=f.open(b);f.fields.calendarBranchFilter.value='mashaya';p.resolve(f.module);await opening;
  assert.equal(f.calls.mounts,0);await f.open(b);assert.equal(f.calls.opens[0].branchId,'mashaya');
});
test('authentication changes during import do not mount a previous user dialog',async()=>{
  const p=deferred(),f=fixture({loader:()=>p.promise}),b=f.button();const opening=f.open(b);f.resetSession();p.resolve(f.module);await opening;
  assert.equal(f.calls.opens.length,0);await f.open(b);assert.equal(f.calls.loads,1);assert.equal(f.calls.opens[0].uid,'next');
});
test('same-user authentication epoch change cancels the pending opening',async()=>{
  const p=deferred(),f=fixture({loader:()=>p.promise});const opening=f.open(f.button());f.c.collectionRequestEpoch++;p.resolve(f.module);await opening;assert.equal(f.calls.mounts,0);
});
test('permission removal during import prevents opening',async()=>{
  const p=deferred(),f=fixture({loader:()=>p.promise});const opening=f.open(f.button());f.c.state.role='worker';p.resolve(f.module);await opening;assert.equal(f.calls.opens.length,0);
});
test('failed dynamic import clears busy state, reports error and retries successfully',async()=>{
  const f=fixture({loader:(m,n)=>{if(n===1)throw Error('Simulated module network failure');return m}}),b=f.button();await f.open(b);
  assert.equal(f.calls.mounts,0);assert.equal(f.calls.errors.length,1);assert.equal(b.disabled,false);assert.equal(b.attrs.has('aria-busy'),false);
  await f.open(b);assert.equal(f.calls.loads,2);assert.equal(f.calls.mounts,1);assert.equal(f.calls.opens.length,1);
});
test('new session disposes old view and creates one new view without reimporting module',async()=>{
  const f=fixture(),b=f.button();await f.open(b);f.resetSession();await f.open(b);assert.equal(f.calls.loads,1);assert.equal(f.calls.mounts,2);assert.equal(f.calls.disposed,1);assert.equal(f.calls.opens[1].uid,'next');
});
test('booking success retains the existing calendar refresh callback',async()=>{
  const f=fixture();await f.open(f.button());await f.created({branchId:'mashaya',date:'2026-11-19',bookingCode:'local'});
  assert.equal(f.fields.calendarBranchFilter.value,'mashaya');assert.equal(f.fields.calendarDate.value,'2026-11-19');assert.equal(f.calls.calendar,1);
});
test('native module open errors do not leave permanent busy state',async()=>{
  const f=fixture({loader:()=>({mountBranchBooking:()=>({open:async()=>{throw Error('Open failed')}})})}),b=f.button();await f.open(b);assert.equal(b.disabled,false);assert.equal(f.calls.errors.length,1);
});
test('built booking JS and CSS are deferred from the initial graph and included in offline resources',{skip:!process.env.ADMIN_LAZY_BUILD},()=>{
  const dir=process.env.ADMIN_LAZY_BUILD,m=JSON.parse(fs.readFileSync(dir+'/.vite/manifest.json','utf8')),seen=new Set();
  function add(k){if(seen.has(k))return;seen.add(k);for(const i of m[k].imports||[])add(i)}add('admin/index.html');
  const booking=m['src/branch-booking.js'];assert.ok(booking?.isDynamicEntry);assert.equal(seen.has('src/branch-booking.js'),false);
  for(const dependency of booking.imports||[])assert.ok(seen.has(dependency),`Booking must reuse existing dependency ${dependency}`);
  const html=fs.readFileSync(dir+'/admin/index.html','utf8');
  for(const file of [booking.file,...booking.css])assert.equal(html.includes('/'+file),false);
  const sw=fs.readFileSync(dir+'/sw.js','utf8'),core=JSON.parse(sw.match(/const OFFLINE_CORE = ([^;]+);/)[1]);
  for(const file of [booking.file,...booking.css]){assert.ok(core.includes('/'+file));assert.ok(fs.existsSync(dir+'/'+file));}
});
