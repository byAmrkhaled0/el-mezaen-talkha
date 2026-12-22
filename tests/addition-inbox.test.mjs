import test from 'node:test';import assert from 'node:assert/strict';import {additionRoute,mountAdditionInbox} from '../src/addition-inbox.js';
class Node{constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.textContent='';this.attributes={};}append(...items){this.children.push(...items);}replaceChildren(...items){this.children=[...items];}setAttribute(key,value){this.attributes[key]=value;}querySelectorAll(selector){return this.children.flatMap(x=>[...(x.tagName===selector.toUpperCase()?[x]:[]),...x.querySelectorAll(selector)]);}}
const all=node=>[node,...node.children.flatMap(all)];
test('notification links encode exact addition request and branch',()=>{assert.equal(additionRoute('a/b?','talkha'),'admin=orderAdditions&request=a%2Fb%3F&branch=talkha');});
test('inbox reads bounded branch pages and discards stale responses after account or branch switch',async()=>{const saved=globalThis.document;globalThis.document={createElement:tag=>new Node(tag)};try{let ctx={uid:'a',allowed:true,branches:['talkha'],branchId:'talkha'},resolve;const notices=[],calls=[];const view=mountAdditionInbox({anchor:new Node('section'),context:()=>ctx,api:{get:options=>{calls.push(options);return new Promise(r=>resolve=r);}},onNotices:rows=>notices.push(rows),onOpen:()=>{}});const wait=view.poll(true);ctx={...ctx,uid:'b',branches:['mashaya'],branchId:'mashaya'};resolve({items:[{id:'private',status:'PENDING'}]});await wait;assert.ok(!notices.flat().some(row=>row.id==='private'));assert.deepEqual(calls,[{branchId:'talkha',take:25}]);}finally{globalThis.document=saved;}});
test('detail loads exact request, avoids confirmation writes on cancel, then refreshes decision',async()=>{const saved=globalThis.document,confirmation=globalThis.confirm;globalThis.document={createElement:tag=>new Node(tag)};try{const anchor=new Node('section'),calls=[],decisions=[];let status='PENDING';const ctx={uid:'manager',allowed:true,branches:['talkha'],branchId:'talkha',requestId:'target'};const row=()=>({id:'target',branchId:'talkha',bookingId:'receipt',customerName:'عميل',staffNameAr:'عامل',status,quotedTotal:80,items:[{nameAr:'دقن',qty:1,lineTotal:80}]});const view=mountAdditionInbox({anchor,context:()=>ctx,api:{get:async options=>{calls.push(options);return {items:[row()]};},decide:async value=>{decisions.push(value);status='APPROVED';}},onNotices:()=>{},onOpen:()=>{}});await view.load();assert.deepEqual(calls[0],{branchId:'talkha',requestId:'target'});const approve=all(anchor).find(x=>x.textContent==='موافقة وإضافة للشيك');globalThis.confirm=()=>false;await approve.onclick();assert.equal(decisions.length,0);globalThis.confirm=()=>true;await approve.onclick();assert.deepEqual(decisions,[{requestId:'target',action:'APPROVE'}]);assert.ok(!all(anchor).some(x=>x.textContent==='موافقة وإضافة للشيك'));}finally{globalThis.document=saved;globalThis.confirm=confirmation;}});
test('a detail route outside current account scope cannot fetch a request',async()=>{const saved=globalThis.document;globalThis.document={createElement:tag=>new Node(tag)};try{let calls=0;const anchor=new Node('section'),view=mountAdditionInbox({anchor,context:()=>({uid:'talkha',allowed:true,branches:['talkha'],branchId:'mashaya',requestId:'foreign'}),api:{get:async()=>{calls++;return {items:[]};}},onNotices:()=>{},onOpen:()=>{}});await view.load();assert.equal(calls,0);assert.ok(all(anchor).some(x=>x.textContent==='الفرع غير متاح لهذا الحساب'));}finally{globalThis.document=saved;}});

test('redrawing a pending request cannot send a second decision',async()=>{
 const saved=globalThis.document,confirmation=globalThis.confirm;
 globalThis.document={createElement:tag=>new Node(tag)};
 globalThis.confirm=()=>true;
 try{
  const anchor=new Node('section'),calls=[];
  const ctx={uid:'cashier',allowed:true,branches:['talkha'],branchId:'talkha',requestId:'target'};
  let release;
  const api={
   get:async()=>({items:[{id:'target',bookingId:'receipt',status:'PENDING',quotedTotal:30}]}),
   decide:value=>{calls.push(value);return new Promise(resolve=>{release=resolve;});},
  };
  const view=mountAdditionInbox({anchor,context:()=>ctx,api,onNotices:()=>{},onOpen:()=>{}});
  await view.load();
  const approve=all(anchor).find(x=>x.textContent==='موافقة وإضافة للشيك').onclick();
  await view.load();
  const reject=all(anchor).find(x=>x.textContent==='رفض الطلب');
  assert.equal(reject.disabled,true);
  await reject.onclick();
  assert.deepEqual(calls,[{requestId:'target',action:'APPROVE'}]);
  release();
  await approve;
 }finally{globalThis.document=saved;globalThis.confirm=confirmation;}
});
