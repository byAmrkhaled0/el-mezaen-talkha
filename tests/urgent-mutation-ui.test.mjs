import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const source=await fs.readFile(new URL('../src/admin.js',import.meta.url),'utf8');
function actual(name){const result=source.match(new RegExp('(?:async )?function '+name+'\\([^]*?\\n\\}'));assert.ok(result,`Actual ${name} missing`);return result[0];}
function button(){return{disabled:false,innerHTML:'حفظ',attrs:{},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];}};}
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};}
test('actual shared mutation button lock prevents duplicate tasks and restores original UI',async()=>{
 const b=button(),pending=deferred();let calls=0;const ctx=vm.createContext({});vm.runInContext(actual('withButtonBusy'),ctx);
 const first=ctx.withButtonBusy(b,()=>{calls++;return pending.promise;});await ctx.withButtonBusy(b,()=>{calls++;});
 assert.equal(calls,1);assert.equal(b.disabled,true);assert.equal(b.attrs['aria-busy'],'true');pending.resolve('ok');assert.equal(await first,'ok');assert.equal(b.disabled,false);assert.equal(b.innerHTML,'حفظ');assert.equal(b.attrs['aria-busy'],undefined);
});
test('actual mutation button lock recovers after failure without swallowing it',async()=>{
 const b=button(),ctx=vm.createContext({});vm.runInContext(actual('withButtonBusy'),ctx);
 await assert.rejects(ctx.withButtonBusy(b,async()=>{throw Error('synthetic failure');}),/synthetic failure/);
 assert.equal(b.disabled,false);assert.equal(b.innerHTML,'حفظ');assert.equal(b.attrs['aria-busy'],undefined);
});
function expenseFixture(){
 const b=button(),form={dataset:{},values:{amount:'100',category:'inventory',inventoryItemId:'qa-stock',stockQuantity:'2',branchId:'talkha'},querySelector:()=>b,reportValidity:()=>true},calls=[],messages=[];let pending=deferred(),keys=0;
 const ctx=vm.createContext({state:{editingExpenseId:''},FormData:class{constructor(f){return Object.entries(f.values);}},crypto:{randomUUID:()=>`qa-idempotency-${++keys}`},recordExpense:payload=>{calls.push(payload);return pending.promise;},updateExpense:()=>{throw Error('Wrong path');},toast:x=>messages.push(x)});
 vm.runInContext(actual('submitExpense'),ctx);
 return{b,form,calls,messages,ctx,submit:()=>ctx.submitExpense({preventDefault(){},currentTarget:form}),fail:()=>pending.reject(Error('synthetic response lost')),retry(){pending=deferred();}};
}
test('actual expense submit prevents a double submit and retains the key after an ambiguous failure',async()=>{
 const f=expenseFixture(),first=f.submit();await f.submit();assert.equal(f.calls.length,1);assert.equal(f.form.dataset.submitting,'true');assert.equal(f.b.disabled,true);
 const key=f.calls[0].idempotencyKey;f.fail();await first;assert.equal(f.b.disabled,false);assert.equal(f.form.dataset.submitting,'');assert.equal(f.form.dataset.idempotencyKey,key);
 f.retry();const retry=f.submit();assert.equal(f.calls[1].idempotencyKey,key);assert.equal(f.calls[1].stockQuantity,'2');assert.equal(f.calls[1].amount,'100');f.fail();await retry;
});
test('actual expense edit keeps the existing update route and never calls creation',async()=>{
 const f=expenseFixture();f.ctx.state.editingExpenseId='existing-expense';let edits=0;f.ctx.updateExpense=async payload=>{edits++;assert.equal(payload.id,'existing-expense');throw Error('synthetic failure');};await f.submit();assert.equal(edits,1);assert.equal(f.calls.length,0);assert.equal(f.b.disabled,false);
});
test('actual expense native validation prevents mutation calls',async()=>{const f=expenseFixture();f.form.reportValidity=()=>false;await f.submit();assert.equal(f.calls.length,0);assert.equal(f.b.disabled,false);});
test('actual cash movement uses its retained retry key and one invocation under duplicate submissions',async()=>{
 const b=button(),f={dataset:{key:'qa-cash-key-existing'},values:{amount:'50',type:'CASH_OUT'},querySelector:()=>b},pending=deferred(),calls=[];
 const ctx=vm.createContext({FormData:class{constructor(form){return Object.entries(form.values);}},confirm:()=>true,money:x=>String(x),crypto:{randomUUID:()=>{throw Error('Must reuse key');}},cashBranch:()=> 'talkha',addCashMovement:p=>{calls.push(p);return pending.promise;},toast:()=>{}});
 vm.runInContext(actual('withButtonBusy')+'\n'+actual('submitCashMovement'),ctx);const event={preventDefault(){},currentTarget:f};const first=ctx.submitCashMovement(event);await ctx.submitCashMovement(event);assert.equal(calls.length,1);assert.equal(calls[0].branchId,'talkha');assert.equal(calls[0].idempotencyKey,'qa-cash-key-existing');pending.reject(Error('synthetic response lost'));await first;assert.equal(f.dataset.key,'qa-cash-key-existing');assert.equal(b.disabled,false);
});

const escape=x=>String(x).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function payroll(role,rows){const grid={innerHTML:''};const ctx=vm.createContext({state:{role,business:{payroll:rows}},$:()=>grid,money:x=>String(x),escapeHtml:escape,escapeAttr:escape,branchScopeLabel:x=>(x||[]).join(','),branchLabel:x=>x,dateTime:x=>String(x)});vm.runInContext(actual('renderPayroll'),ctx);ctx.renderPayroll();return grid.innerHTML;}
const row={id:'qa-worker',nameAr:'عامل "اختبار"',branchIds:['talkha'],netSalary:1000,active:true};
test('actual payroll selector has an escaped, worker-specific accessible name and retains all payment options',()=>{
 const html=payroll('admin',[row]);assert.match(html,/aria-label="طريقة صرف راتب عامل &quot;اختبار&quot;"/);assert.match(html,/data-payroll-method="qa-worker"/);for(const value of ['cash','vodafone_cash','instapay'])assert.ok(html.includes(`value="${value}"`));assert.match(html,/data-pay-salary="qa-worker"/);assert.match(html,/data-payroll-adjustment="qa-worker"/);
});
for(const role of ['manager','cashier','worker','customer','media'])test(`actual payroll presentation preserves lack of mutation controls for ${role}`,()=>{const html=payroll(role,[row]);assert.doesNotMatch(html,/data-pay-salary|data-payroll-method/);assert.match(html,/1000/);});
test('paid payroll retains settlement information and no pay-again action',()=>{const html=payroll('admin',[{...row,payment:{status:'paid',grossEntitlement:1000,advanceDeduction:100,netPaid:900,remainingAdvance:0,paidAt:'synthetic'}}]);assert.match(html,/1000/);assert.match(html,/900/);assert.doesNotMatch(html,/data-pay-salary/);});
test('inactive and empty payroll keep existing empty state',()=>{assert.match(payroll('admin',[]),/أضف بيانات الراتب/);assert.match(payroll('admin',[{...row,active:false}]),/أضف بيانات الراتب/);});
test('shared-branch payroll preserves funding selector and both branch choices',()=>{const html=payroll('admin',[{...row,branchIds:['talkha','mashaya']}]);assert.match(html,/data-payroll-funding="qa-worker"/);assert.match(html,/value="talkha"/);assert.match(html,/value="mashaya"/);});
