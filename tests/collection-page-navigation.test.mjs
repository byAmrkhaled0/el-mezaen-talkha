import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {collectionPageNavigation} from '../src/collection-page-navigation.js';

const collections=['customers','content','reviews','offers','campaigns','walletTransactions','activityLogs','users','services','packages','staff','inventoryItems','drinks','categories','faqs','translations','coupons'];
const small=new Set(collections.slice(0,8));
const records=n=>Array.from({length:n},(_,i)=>({id:`row-${String(i).padStart(4,'0')}`,name:'اسم متساوٍ'}));
function fixture({collection='faqs',count=180,first=100}={}){
 const docs=records(count),calls=[],errors=[],renders=[];
 let scope='admin:talkha',branch='talkha',options={},fetchPage;
 const parent={previous:null,label:null,querySelector(selector){return selector.includes('previous')?this.previous:this.label;}};
 const next={parentElement:parent,before(previous,label){parent.previous=previous;parent.label=label;}};
 globalThis.document={querySelectorAll:()=>[next],createElement:()=>({dataset:{}})};
 const state={collections:new Map([[collection,docs.slice(0,first)]]),collectionCursors:new Map([[collection,count>first?String(first):null]])};
 fetchPage=async(name,size,cursor,branchId,filters)=>{calls.push({name,size,cursor,branchId,filters});const at=Number(cursor||0);return{items:docs.slice(at,at+size),nextCursor:at+size<count?String(at+size):null};};
 const nav=collectionPageNavigation({state,scope:()=>scope,getBranch:()=>branch,getOptions:()=>options,getPage:(...args)=>fetchPage(...args),render:name=>renders.push(name),onError:error=>errors.push(error)});
 nav.reset(collection,first);
 return{nav,state,docs,calls,errors,renders,next,parent,collection,ids:()=>state.collections.get(collection).map(x=>x.id),fetch:fn=>{fetchPage=fn;},context(value,newBranch='mashaya',filters={}){scope=value;branch=newBranch;options=filters;}};
}
for(const collection of collections)test(`pagination: ${collection} restores first page and stable next page`,async()=>{
 const f=fixture({collection,first:small.has(collection)?25:100});const initial=f.ids();
 assert.equal(f.parent.previous.disabled,true);
 await f.nav.navigate(collection,1);const second=f.ids();assert.equal(second.length,25);assert.equal(f.parent.previous.disabled,false);
 await f.nav.navigate(collection,-1);assert.deepEqual(f.ids(),initial);assert.equal(f.parent.label.textContent,'صفحة 1');assert.equal(f.parent.previous.disabled,true);
 await f.nav.navigate(collection,1);assert.deepEqual(f.ids(),second);
 assert.deepEqual(f.calls.map(x=>x.size),[25,initial.length,25]);assert.deepEqual(f.errors,[]);
});
for(const count of [0,1,25,99,100,101,125,130,500])test(`pagination: ${count} records, no skipped or duplicated IDs`,async()=>{
 const f=fixture({count});const seen=[...f.ids()];
 while(f.state.collectionCursors.get('faqs')){await f.nav.navigate('faqs',1);seen.push(...f.ids());}
 assert.deepEqual(seen,f.docs.map(x=>x.id));assert.equal(new Set(seen).size,count);assert.equal(f.next.hidden,true);
});
test('pagination: filtered first page remains 25 and sends filters on every navigation',async()=>{
 const f=fixture({first:25});f.context('search:A','talkha',{pageMode:'search',search:'اسم'});f.nav.reset('faqs',25);
 const initial=f.ids();await f.nav.navigate('faqs',1);await f.nav.navigate('faqs',-1);
 assert.deepEqual(f.ids(),initial);assert.ok(f.calls.every(x=>x.size===25&&x.filters.search==='اسم'&&x.branchId==='talkha'));
});
test('pagination: errors retain rows and cursor, release busy state and allow retry',async()=>{
 const f=fixture(),initial=f.ids(),cursor=f.state.collectionCursors.get('faqs');
 f.fetch(async()=>{throw Error('synthetic failure');});await f.nav.navigate('faqs',1);
 assert.deepEqual(f.ids(),initial);assert.equal(f.state.collectionCursors.get('faqs'),cursor);assert.deepEqual(f.errors,['synthetic failure']);assert.equal(f.next.disabled,false);assert.equal(f.parent.label.textContent,'صفحة 1');
 f.fetch(async()=>({items:f.docs.slice(100,125),nextCursor:'125'}));await f.nav.navigate('faqs',1);assert.equal(f.ids()[0],'row-0100');
});
test('pagination: rapid double next shares busy state without a duplicate call',async()=>{
 const f=fixture();let resolve,calls=0;f.fetch(()=>{calls++;return new Promise(r=>{resolve=r;});});
 const pending=f.nav.navigate('faqs',1);assert.equal(f.next.disabled,true);await f.nav.navigate('faqs',1);assert.equal(calls,1);
 resolve({items:f.docs.slice(100,125),nextCursor:'125'});await pending;assert.equal(f.next.disabled,false);assert.equal(f.parent.label.textContent,'صفحة 2');
});
for(const cause of ['branch','user','permission','search'])test(`pagination: stale ${cause} response cannot overwrite new context`,async()=>{
 const f=fixture();let resolve;f.fetch(()=>new Promise(r=>{resolve=r;}));const pending=f.nav.navigate('faqs',1);
 f.context(`${cause}:changed`);f.state.collections.set('faqs',[{id:'new-context'}]);f.state.collectionCursors.set('faqs','new-cursor');f.nav.reset('faqs',25);
 resolve({items:[{id:'old-context'}],nextCursor:'old-cursor'});await pending;
 assert.deepEqual(f.ids(),['new-context']);assert.equal(f.state.collectionCursors.get('faqs'),'new-cursor');assert.deepEqual(f.renders,[]);
});
test('pagination: reset during an outstanding request invalidates it even when scope text is unchanged',async()=>{
 const f=fixture();let resolve;f.fetch(()=>new Promise(r=>{resolve=r;}));const pending=f.nav.navigate('faqs',1);
 f.state.collections.set('faqs',[{id:'refreshed'}]);f.state.collectionCursors.set('faqs','fresh');f.nav.reset('faqs',100);
 resolve({items:[{id:'outdated'}],nextCursor:null});await pending;assert.deepEqual(f.ids(),['refreshed']);assert.equal(f.state.collectionCursors.get('faqs'),'fresh');
});
test('pagination: unsupported collection and previous on first page make no request',async()=>{
 const f=fixture();assert.equal(await f.nav.navigate('not-a-collection',1),false);await f.nav.navigate('faqs',-1);assert.equal(f.calls.length,0);
});

const adminSource=await fs.readFile(new URL('../src/admin.js',import.meta.url),'utf8');
const loadSource=adminSource.match(/async function loadCollection\([^]*?\n\}/)?.[0];
assert.ok(loadSource,'Actual admin loadCollection function must be found');
function loader(collection,filters={}){
 const calls=[],resets=[],errors=[],state={collections:new Map(),collectionCursors:new Map(),role:'manager'};
 const context=vm.createContext({state,collectionReadScope:name=>`admin:talkha:${name}`,collectionLoads:new Map(),collectionLoadVersions:new Map(),collectionCacheScopes:new Map(),collectionSearchOptions:()=>filters,collectionPaging:{reset:(...args)=>resets.push(args)},packageLoadFailed:false,$:()=>({value:'talkha'}),$$:()=>[],CSS:{escape:x=>x},renderCollection:()=>{},toast:e=>errors.push(e),getCollection:async(...args)=>{calls.push(args);return{items:records(Math.min(args[1],180)),nextCursor:'next'};}});
 vm.runInContext(loadSource,context);return{calls,resets,errors,state,context,run:refresh=>context.loadCollection(collection,refresh)};
}
for(const collection of collections)test(`admin loader: ${collection} passes actual first request size into pager reset`,async()=>{
 const f=loader(collection);await f.run();const expected=small.has(collection)?25:100;
 assert.equal(f.calls[0][1],expected);assert.equal(f.calls[0][3],'talkha');assert.deepEqual(f.resets[0],[collection,expected]);assert.equal(f.state.collections.get(collection).length,expected);assert.deepEqual(f.errors,[]);
});
test('admin loader: search switches first request and pager reset to 25',async()=>{
 const filters={pageMode:'search',search:'اسم'};const f=loader('faqs',filters);await f.run();assert.equal(f.calls[0][1],25);assert.equal(f.calls[0][4],filters);assert.deepEqual(f.resets[0],['faqs',25]);
});
test('admin loader: concurrent loads retain one request and the same size',async()=>{
 const f=loader('faqs');await Promise.all([f.run(),f.run()]);assert.equal(f.calls.length,1);assert.ok(f.resets.every(row=>row[1]===100));
});
test('admin loader: cache reuse does not fetch or reset an existing page',async()=>{
 const f=loader('faqs');await f.run();f.resets.length=0;await f.run();assert.equal(f.calls.length,1);assert.equal(f.resets.length,0);
});
test('admin loader: refresh after navigation requests original size and resets the pager',async()=>{
 const f=loader('faqs');await f.run();await f.run(true);assert.deepEqual(f.calls.map(x=>x[1]),[100,100]);assert.deepEqual(f.resets.at(-1),['faqs',100]);
});
test('admin loader: admin package verification query does not replace the initial paging size',async()=>{
 const f=loader('packages');f.context.state.role='admin';f.context.requiredPackageIds=null;f.context.newMashayaPackages=[{id:'qa-package'}];
 await f.run();assert.deepEqual(f.calls.map(x=>x[1]),[100,30]);assert.equal(f.calls[1][4].pageMode,'search');assert.deepEqual(f.resets[0],['packages',100]);
});
test('admin loader: failed initial request preserves existing rows and does not reset the pager',async()=>{
 const f=loader('faqs');f.state.collections.set('faqs',[{id:'old'}]);f.context.getCollection=async()=>{throw Error('synthetic failure');};
 await f.run();assert.equal(f.state.collections.get('faqs')[0].id,'old');assert.equal(f.resets.length,0);assert.equal(f.errors.length,1);
});
for(const reason of ['branch','user'])test(`admin loader: stale ${reason} request cannot replace new context`,async()=>{
 const f=loader('faqs');let resolve;f.context.getCollection=()=>new Promise(r=>{resolve=r;});const pending=f.run();await Promise.resolve();
 f.context.collectionReadScope=()=>`${reason}:new`;f.state.collections.set('faqs',[{id:'new-context'}]);f.state.collectionCursors.set('faqs','new-cursor');
 resolve({items:[{id:'stale'}],nextCursor:'stale'});await pending;assert.equal(f.state.collections.get('faqs')[0].id,'new-context');assert.equal(f.state.collectionCursors.get('faqs'),'new-cursor');assert.equal(f.resets.length,0);
});
