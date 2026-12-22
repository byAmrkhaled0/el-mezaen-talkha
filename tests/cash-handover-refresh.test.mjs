import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../src/admin.js',import.meta.url),'utf8');
const slice=(start,end)=>{const from=source.indexOf(start),to=source.indexOf(end,from);assert.ok(from>=0&&to>from);return source.slice(from,to)};
const loader=slice('async function loadCashOperations(','\nfunction refreshCashHandover(');
const renderer=slice('function renderCashOperations() {','\nfunction renderShiftKpis');

function fixture({fails=false}={}){
  let reads=0,renders=0,handoverReads=0;
  const branch='talkha',user={uid:'synthetic-cashier'};
  const cash={state:{status:'OPEN',openShiftId:'shift-1'},shift:{id:'shift-1',branchId:branch,status:'OPEN',cashierUid:user.uid},snapshot:{expectedCash:125},movements:[]};
  const nodes=new Map([['#headerBranchFilter',{value:branch}],['.sidebar-end-shift',{textContent:''}]]);
  const context={
    state:{role:'cashier',branchIds:[branch],permissions:new Set(['pos']),user,cash:{},loadedAt:{cash:0}},
    cashRequestVersion:0,JSON,Date,console,performance,$:selector=>nodes.get(selector)||null,
    cashBranch:()=>branch,authorizedPosShift:()=>null,
    getCashOperations:async()=>{reads++;if(fails)throw Error('synthetic-read-failure');return cash;},
    renderCashOperations:()=>{renders++;},refreshCashHandover:()=>{handoverReads++;},
    alertBranch:()=>branch,scopeForAlerts:()=> 'synthetic',renderAdminAlerts:()=>{},serverTransactions:null,
    toast:()=>{},
  };
  vm.createContext(context);vm.runInContext(loader,context);
  return {context,counts:()=>({reads,renders,handoverReads})};
}

test('cash handover is refreshed once per explicit cash read, not by rendering',async()=>{
  assert.doesNotMatch(renderer,/syncCashHandover|getCashHandover/);
  const f=fixture();await f.context.loadCashOperations();
  assert.deepEqual(f.counts(),{reads:1,renders:1,handoverReads:1});
});

test('handover status still refreshes when cash-state loading fails',async()=>{
  const f=fixture({fails:true});await f.context.loadCashOperations();
  assert.deepEqual(f.counts(),{reads:1,renders:1,handoverReads:1});
});
