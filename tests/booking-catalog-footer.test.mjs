import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {connectedDom} from './helpers/connected-dom.mjs';
import {createLocalDemoCatalog} from '../src/local-demo-catalog.js';
import {browsingSubset} from '../src/public-browsing.js';
import {mountPublicBookingCatalog} from '../src/public-booking-catalog.js';
import {footerBranchModel,updatePublicFooter} from '../src/public-navigation.js';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const app=read('src/app.js');
const extract=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)+a.length));

test('homepage renders the real local service cards with no saved branch',()=>{
 const catalog=createLocalDemoCatalog();
 const nodes={'#serviceGrid':{},'#categoryFilters':{}};
 const ctx={state:{catalog,branchId:'',lang:'en',category:'all'},browsingSubset,
  applySiteMedia(){},currentBranch:()=>null,$:sel=>nodes[sel],observeReveals(){},
  escapeHtml:String,escapeAttr:String,localized:x=>x.nameEn,categoryName:String,
  serviceMedia:()=>'/assets/fixture.webp',lineIcon:()=>'',t:x=>x,money:String};
 vm.runInNewContext(extract('function dedupeCatalogCards','function packageChoiceMissing')+extract('function renderServices','function renderTeam')+';renderServices();',ctx);
 assert.match(nodes['#serviceGrid'].innerHTML,/class="service-card/);
 assert.equal((nodes['#serviceGrid'].innerHTML.match(/data-add-id=/g)||[]).length,6);
 assert.match(nodes['#categoryFilters'].innerHTML,/data-category=/);
 assert.equal(ctx.state.branchId,'');
});

test('local preview preserves only explicitly verified multi-branch scopes and fails closed for unknown records',()=>{
 const catalog=createLocalDemoCatalog({
  services:[
   {id:'shared-new',active:true,catalogVisible:true,branchIds:['talkha','mashaya']},
   {id:'hair-001',active:true,catalogVisible:true,branchIds:['talkha','mashaya']},
   {id:'talkha-only',active:true,catalogVisible:true,branchIds:['talkha']},
  ],
  packages:[
   {id:'shared-package',active:true,branchIds:['talkha','mashaya'],includedServiceIds:['shared-new'],choiceGroups:[]},
   {id:'package-001',active:true,branchIds:['talkha','mashaya'],includedServiceIds:['hair-001'],choiceGroups:[]},
  ],
  staff:[{id:'new-worker',active:true,available:true,branchIds:['talkha','mashaya']}],
  offers:[],drinks:[],content:[],results:[],hairVideos:[],branches:[],reviews:[]
 },{verifiedMultiBranchIds:['shared-new','shared-package','new-worker']});
 assert.deepEqual(catalog.services.find(x=>x.id==='shared-new').branchIds,['talkha','mashaya']);
 assert.deepEqual(catalog.services.find(x=>x.id==='hair-001').branchIds,['talkha']);
 assert.deepEqual(catalog.services.find(x=>x.id==='talkha-only').branchIds,['talkha']);
 assert.deepEqual(catalog.packages.find(x=>x.id==='shared-package').branchIds,['talkha','mashaya']);
 assert.deepEqual(catalog.packages.find(x=>x.id==='package-001').branchIds,['talkha']);
 assert.deepEqual(catalog.staff[0].branchIds,['talkha','mashaya']);
});

test('opening the existing booking picker shows a bounded branchless service page',async ()=>{
 const {document:dom}=connectedDom('<details><summary>Catalog</summary><div id="choices"></div></details>');
 const target=dom.querySelector('#choices'),details=dom.querySelector('details');
 target.before=()=>{};target.after=()=>{};
 const catalog=createLocalDemoCatalog();
 const rows=browsingSubset(catalog.services,catalog);
 const calls=[];
 globalThis.document=dom;
 try{
  const picker=mountPublicBookingCatalog({target,getContext:()=>({branchId:'',lang:'en'}),getPage:async scope=>{
   calls.push(scope);
   return {items:rows.slice(scope.skip,scope.skip+scope.take),nextCursor:'page-2'};
  },onPage(){},markup:item=>'<button>'+item.id+'</button>'});
  assert.equal(details.open,false);
  assert.equal(calls.length,0);
  picker.open();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(details.open,true);
  assert.equal(calls.length,1);
  assert.equal(calls[0].branchId,'');
  assert.equal(calls[0].take,12);
  assert.equal((target.innerHTML.match(/<button>/g)||[]).length,12);
 }finally{delete globalThis.document;}
});

test('footer keeps each branch action bound to its own configured values and omits missing destinations',()=>{
 const branches=['talkha','mashaya'].map((id,index)=>({
  id,nameEn:id,addressEn:'Fixture '+id,phone:'+20100000000'+index,whatsapp:'20110000000'+index,
  mapsUrl:'https://maps.example.test/'+id
 }));
 const nodes={'[data-footer-about]':{},'.developer-credit':{},'#branchFooterGrid':{},'#socialLinks':{}};
 const root={querySelector:()=>({querySelector:sel=>nodes[sel]}),querySelectorAll:()=>[]};
 globalThis.localStorage={getItem:()=>null};
 try{
  updatePublicFooter({branches,settings:{}},'en',root);
  const groups=nodes['#branchFooterGrid'].innerHTML.split('<section class="footer-branch-contact">').slice(1);
  assert.equal(groups.length,2);
  for(const [index,branch] of branches.entries()){
   const info=footerBranchModel(branch,'en');
   for(const url of [info.call,info.whatsapp,info.map])assert(groups[index].includes('href="'+url+'"'));
   assert(!groups[index].includes(branches[1-index].mapsUrl));
  }
  const demo=createLocalDemoCatalog();
  updatePublicFooter(demo,'en',root);
  assert.equal((nodes['#branchFooterGrid'].innerHTML.match(/aria-disabled="true"/g)||[]).length,6);
  assert.doesNotMatch(nodes['#branchFooterGrid'].innerHTML,/href="(?:tel:|https:\/\/wa\.me)/);
 }finally{delete globalThis.localStorage;}
});

test('branch controls exist inside stage 2 and stage 1 has no branch banner',()=>{
 const {document}=connectedDom(read('index.html'));
 assert(document.querySelector('#bookingDialog [data-step="2"] #bookingBranchOptions'));
 assert.equal(document.querySelector('#bookingDialog .booking-branch-bar'),null);
 assert.equal(document.querySelector('#bookingDialog [data-step="1"] .booking-branches'),null);
});
