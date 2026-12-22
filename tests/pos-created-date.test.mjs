import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {connectedDom} from './helpers/connected-dom.mjs';
import {mountTransactionPages} from '../src/cashier-transaction-pages.js';
import {transactionCreatedDate,transactionCreatedTime,transactionDayBounds,compareTransactionText} from '../functions/src/transaction-created-date.js';

const html=fs.readFileSync(new URL('../admin/index.html',import.meta.url),'utf8');
const options={money:String,dateTime:String,paymentMethod:String,paymentLabel:String};
const pause=()=>new Promise(resolve=>setTimeout(resolve,340));
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
const row=(id,name='Same Customer')=>({id,code:'POS-'+id,customerName:name,source:'pos',createdAt:'2026-11-17T22:00:00.000Z',total:100,items:[{id:'service',workerId:'worker-a'}]});
test('POS timestamps display Cairo time even when a different display timezone would show yesterday',()=>{
 const value='2026-11-17T22:30:00Z',date=new Date(value);
 assert.equal(transactionCreatedTime(value),new Intl.DateTimeFormat('ar-EG',{timeZone:'Africa/Cairo',dateStyle:'medium',timeStyle:'short'}).format(date));
 assert.notEqual(transactionCreatedTime(value),new Intl.DateTimeFormat('ar-EG',{timeZone:'UTC',dateStyle:'medium',timeStyle:'short'}).format(date));
 assert.equal(transactionCreatedTime(undefined),'—');assert.equal(transactionCreatedTime('invalid'),'—');
});
function fixture(getPage,extra={}){
 const {document}=connectedDom(html),received=[],calls=[];let branch='talkha',session='user-a',isOffline=false;
 const saved=globalThis.document;globalThis.document=document;
 const ui=mountTransactionPages({...options,getPage:async data=>{calls.push(data);return getPage(data)},getBranch:()=>branch,getSession:()=>session,offline:()=>isOffline,onRows:rows=>received.push(rows),...extra});
 const $=id=>document.querySelector('#'+id);
 return {ui,$,calls,received,setBranch:value=>branch=value,setSession:value=>session=value,setOffline:value=>isOffline=value,restore:()=>globalThis.document=saved,event:(id,type='change')=>$(id).dispatchEvent({type})};
}
const result=(p,items,nextCursor=null)=>({items,take:25,createdDate:p.createdDate,nextCursor,hasMore:Boolean(nextCursor)});

for(const [date,hours,start]of [['2026-01-15',24,'2026-01-14T22:00:00.000Z'],['2026-07-15',24,'2026-07-14T21:00:00.000Z'],['2026-04-24',23,'2026-04-23T22:00:00.000Z'],['2026-10-29',25,'2026-10-28T21:00:00.000Z']])test(`Cairo boundaries ${date}: ${hours} hours, inclusive start and exclusive end`,()=>{
 const bounds=transactionDayBounds(date);assert.equal(new Date(bounds.start).toISOString(),start);assert.equal(bounds.end-bounds.start,hours*3600000);
 assert.equal(transactionCreatedDate(bounds.start),date);assert.equal(transactionCreatedDate(bounds.end-1),date);assert.notEqual(transactionCreatedDate(bounds.start-1),date);assert.notEqual(transactionCreatedDate(bounds.end),date);
});
test('invalid calendar dates fail and dates never fall back to service appointment dates',()=>{
 for(const value of ['',null,{},'2026-02-30','2026-13-01','2026-2-01','0000-01-01'])assert.throws(()=>transactionDayBounds(value));
 assert.equal(transactionCreatedDate(undefined),'');assert.equal(transactionCreatedDate(null),'');assert.equal(transactionCreatedDate('invalid'),'');
 assert.ok(compareTransactionText('\u{10000}','\ue000')>0);
});
test('actual HTML has an accessible creation date and Today action; initial load requests only one page',async()=>{
 const f=fixture(async p=>result(p,[row('one')],'next'));
 try{assert.equal(f.$('cashierTransactionDate').value,transactionCreatedDate());assert.equal(f.$('cashierTransactionDate').getAttribute('aria-label'),'تاريخ إنشاء المعاملة');await f.ui.load();assert.equal(f.calls.length,1);assert.equal(f.calls[0].take,25);assert.equal(f.calls[0].createdDate,transactionCreatedDate());assert.equal(f.ui.find('one').items[0].id,'service');assert.ok(f.$('cashierTransactionsTable').innerHTML.includes('data-open-receipt="one"'));}finally{f.restore();}
});
test('changing filters preserves selected date, Today preserves all other filters',async()=>{
 const f=fixture(async p=>result(p,[]));
 try{f.$('cashierTransactionDate').value='2026-01-15';f.$('cashierTransactionStaff').value='worker-a';f.$('cashierTransactionType').value='pos';f.$('cashierTransactionPayment').value='cash';await f.ui.load();assert.equal(f.calls[0].createdDate,'2026-01-15');assert.equal(f.calls[0].staffId,'worker-a');assert.match(f.$('cashierTransactionsTable').innerHTML,/لا توجد معاملات مطابقة/);
 f.event('cashierTransactionsToday','click');await pause();assert.equal(f.calls.at(-1).createdDate,transactionCreatedDate());assert.equal(f.calls.at(-1).staffId,'worker-a');assert.equal(f.calls.at(-1).source,'pos');assert.equal(f.calls.at(-1).paymentMethod,'cash');}finally{f.restore();}
});
test('name search visits all server pages, sorts equal names by ID, and paging/prefix edits reuse the complete set',async()=>{
 const rows=Array.from({length:61},(_,i)=>row(String(60-i).padStart(3,'0')));
 const f=fixture(async p=>result(p,rows.slice(p.skip,p.skip+25),p.skip+25<rows.length?'cursor-'+(p.skip+25):null));
 try{f.$('cashierTransactionSearch').value='Same';await f.ui.load();assert.equal(f.calls.length,3);assert.ok(f.calls.every(p=>p.search===''));assert.deepEqual(f.received.at(-1).map(r=>r.id),Array.from({length:25},(_,i)=>String(i).padStart(3,'0')));
 f.event('cashierTransactionsNext','click');await tick();assert.equal(f.received.at(-1)[0].id,'025');assert.equal(f.calls.length,3);
 f.$('cashierTransactionSearch').value='Same C';f.event('cashierTransactionSearch','input');await pause();assert.equal(f.calls.length,3);assert.equal(f.received.at(-1)[0].id,'000');
 f.$('cashierTransactionSearch').value='same';f.event('cashierTransactionSearch','input');await pause();assert.equal(f.calls.length,3);assert.equal(f.received.at(-1).length,0);
 }finally{f.restore();}
});
test('rapid name typing is debounced and does not issue a request for every keystroke',async()=>{
 const f=fixture(async p=>result(p,[row('last-page')]));
 try{for(const text of ['S','Sa','Sam','Same']){f.$('cashierTransactionSearch').value=text;f.event('cashierTransactionSearch','input');}await pause();assert.equal(f.calls.length,1);assert.equal(f.received.at(-1)[0].id,'last-page');}finally{f.restore();}
});
test('prefix changes while preparation is pending share the in-flight preparation',async()=>{
 let resolve;const f=fixture(p=>new Promise(r=>resolve=()=>r(result(p,[row('one')]))));
 try{f.$('cashierTransactionSearch').value='S';const pending=f.ui.load();await tick();f.$('cashierTransactionSearch').value='Same';f.event('cashierTransactionSearch','input');await pause();assert.equal(f.calls.length,1);resolve();await pending;await tick();assert.equal(f.received.at(-1)[0].id,'one');}finally{f.restore();}
});
for(const change of ['date','branch','user'])test(`late response cannot replace the current ${change} context`,async()=>{
 const waits=[];const f=fixture(p=>new Promise(resolve=>waits.push({p,resolve})));
 try{const old=f.ui.load();await tick();if(change==='date')f.$('cashierTransactionDate').value='2026-01-15';if(change==='branch')f.setBranch('mashaya');if(change==='user')f.setSession('user-b');const latest=f.ui.load();await tick();waits[1].resolve(result(waits[1].p,[row('new')]));await latest;waits[0].resolve(result(waits[0].p,[row('old')]));await old;assert.deepEqual(f.received.map(rows=>rows[0]?.id),['new']);assert.equal(f.ui.find('old'),undefined);}finally{f.restore();}
});
test('partial preparation fails closed and retry starts fresh without presenting partial matches',async()=>{
 let fail=true;const f=fixture(async p=>{if(p.skip&&fail)throw Error('Injected page failure');return result(p,[row('r'+p.skip)],p.skip===0?'next':null);});
 try{f.$('cashierTransactionSearch').value='Same';await f.ui.load();assert.equal(f.received.length,0);assert.equal(f.$('cashierTransactionsNext').textContent,'إعادة المحاولة');assert.equal(f.$('cashierTransactionsNext').disabled,false);fail=false;f.event('cashierTransactionsNext','click');await tick();await tick();assert.equal(f.received.at(-1).length,2);}finally{f.restore();}
});
test('a limited legacy response cannot masquerade as complete historical name results',async()=>{
 const f=fixture(async p=>({...result(p,[row('legacy')]),compatibility:true}));
 try{f.$('cashierTransactionSearch').value='Same';await f.ui.load();assert.equal(f.received.length,0);assert.match(f.$('cashierTransactionsCount').textContent,/اكتمال/);}finally{f.restore();}
});
test('explicit operation refresh invalidates prepared rows and fetches changed transactions',async()=>{
 let version=1;const f=fixture(async p=>result(p,[row('v'+version)]));
 try{f.$('cashierTransactionSearch').value='Same';await f.ui.load();version=2;await f.ui.load();assert.equal(f.calls.length,2);assert.equal(f.ui.find('v2').id,'v2');assert.equal(f.ui.find('v1'),undefined);}finally{f.restore();}
});
test('offline changes issue no reads and use the existing cached-list renderer',async()=>{
 let rendered=0;const f=fixture(async()=>{throw Error('offline must not fetch')},{onOfflineRender:()=>rendered++});
 try{f.setOffline(true);await f.ui.load();f.$('cashierTransactionDate').value='2026-01-15';f.event('cashierTransactionDate');assert.equal(f.calls.length,0);assert.equal(rendered,2);}finally{f.restore();}
});
test('worker choices use branch-scoped staff and keep the existing primary-worker definition',async()=>{
 const f=fixture(async p=>result(p,[]),{getWorkers:()=>[{id:'worker-a',nameAr:'A',branchIds:['talkha']},{id:'worker-b',nameAr:'B',branchIds:['mashaya']}]});
 try{await f.ui.load();assert.ok(f.$('cashierTransactionStaff').options.some(o=>o.value==='worker-a'));assert.ok(!f.$('cashierTransactionStaff').options.some(o=>o.value==='worker-b'));f.setBranch('mashaya');await f.ui.load();assert.ok(!f.$('cashierTransactionStaff').options.some(o=>o.value==='worker-a'));assert.ok(f.$('cashierTransactionStaff').options.some(o=>o.value==='worker-b'));}finally{f.restore();}
});
test('dated API refuses old-backend and compatibility responses without falling back to incomplete history',async()=>{
 const source=fs.readFileSync(new URL('../src/admin-api.js',import.meta.url),'utf8');const block=source.slice(source.indexOf('export const getBookingPage='),source.indexOf('\nlet legacyBackendUntil'));
 let response,fallbacks=0;const sandbox={readCall:async()=>response,collectionReadCompatible:async()=>{fallbacks++;return 'legacy'}};vm.createContext(sandbox);vm.runInContext(block.replace('export const getBookingPage=','globalThis.getBookingPage='),sandbox);
 for(const value of [{items:[],take:25},{items:[],take:25,createdDate:'2026-01-16'},{items:[],take:25,createdDate:'2026-01-15',compatibility:true},{items:[],take:0,createdDate:'2026-01-15'}]){response=value;await assert.rejects(sandbox.getBookingPage({createdDate:'2026-01-15'}));}
 assert.equal(fallbacks,0);response={items:[],take:25,createdDate:'2026-01-15'};assert.deepEqual(await sandbox.getBookingPage({createdDate:'2026-01-15'}),response);assert.equal(await sandbox.getBookingPage({}),'legacy');assert.equal(fallbacks,1);
});
