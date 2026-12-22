import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../src/admin.js',import.meta.url),'utf8');
const start=source.indexOf('async function submitUserAccount(');
const end=source.indexOf('\nasync function loadDashboard(',start);
assert.ok(start>=0&&end>start);
function harness({refreshFails=false,createFails=false,verifyFails=false,cancel=false}={}){
  const events=[],button={disabled:false},session={uid:'admin-original'};
  const data={name:'Local Worker',role:'worker',username:'local.worker',password:'LocalTest123!',staffId:'staff-one'};
  // Match the browser form contract used by submitUserAccount's finally block.
  const form={querySelector:()=>button,elements:{password:{value:'LocalTest123!'}},reset:()=>events.push('reset')};
  const c={FormData:class{get(k){return data[k]??null}getAll(k){return k==='branchIds'?['talkha']:[]}},
    prompt:()=>cancel?null:'AdminLocal123!',verifyAdminPassword:async()=>{events.push('reauth');if(verifyFails)throw Error('REAUTH_FAILED')},
    createUserAccount:async()=>{events.push('create');if(createFails)throw Error('AUTH_CREATE_FAILED');return {ok:true,uid:'new-worker'}},
    renderPermissionPicker:()=>{},syncWorkerAccountFields:()=>{},
    loadCollection:async()=>{events.push('refresh');if(refreshFails)throw Error('REFRESH_FAILED')},renderUserAccounts:()=>{},
    toast:(message,error=false)=>events.push({message,error}),navigator:{},session};
  vm.createContext(c);vm.runInContext(source.slice(start,end),c);
  if(refreshFails){
    // Use the real loader: it handles read failures internally instead of rejecting.
    Object.assign(c,{$:()=>({value:'talkha'}),collectionReadScope:()=> 'users:talkha',
      collectionCacheScopes:new Map(),collectionLoads:new Map(),collectionLoadVersions:new Map(),
      state:{collections:new Map()},getCollection:async()=>{throw Error('REFRESH_FAILED')}});
    const a=source.indexOf('async function loadCollection('),b=source.indexOf('\nasync function loadPosOffers(',a);
    assert.ok(a>=0&&b>a);vm.runInContext(source.slice(a,b),c);
  }
  return {events,button,session,run:()=>c.submitUserAccount({preventDefault(){},currentTarget:form})};
}
test('real loader reports its read failure separately and creation still reports success',async()=>{
  const h=harness({refreshFails:true});await h.run();
  const messages=h.events.filter(e=>typeof e==='object');
  assert.equal(h.events.filter(e=>e==='create').length,1);
  assert.equal(messages.length,2);
  assert.equal(messages[0].error,true);
  assert.ok(messages[0].message.includes('users'));
  assert.equal(messages[1].error,false);
  assert.equal(h.button.disabled,false);
});
test('creation failure retains form data and does not reset or refresh',async()=>{
  const h=harness({createFails:true});await h.run();
  assert.ok(!h.events.includes('reset'));assert.ok(!h.events.includes('refresh'));
  assert.equal(h.events.at(-1).error,true);assert.equal(h.button.disabled,false);
});
test('cancel or failed reauthentication cannot invoke account creation',async()=>{
  for(const options of [{cancel:true},{verifyFails:true}]){const h=harness(options);await h.run();assert.ok(!h.events.includes('create'));assert.equal(h.button.disabled,false);}
});
test('normal success reauthenticates before creation and refreshes once',async()=>{
  const h=harness();await h.run();assert.deepEqual(h.events.slice(0,4),['reauth','create','reset','refresh']);
  assert.equal(h.events.at(-1).error,false);assert.equal(h.button.disabled,false);
});
