import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {connectedDom} from './helpers/connected-dom.mjs';
test('real admin form mounts and opens all four cashier steps without losing original controls',async()=>{
 const fixture=connectedDom(await readFile(new URL('../admin/index.html',import.meta.url),'utf8')),saved={document:globalThis.document,Option:globalThis.Option};globalThis.document=fixture.document;globalThis.Option=fixture.Option;
 try{
  const $=selector=>document.querySelector(selector),ids=['posBranch','posFirstName','posLastName','posPhone','posCustomer','posStaff','posPaid','posSubmit'],original=new Map(ids.map(id=>[id,$('#'+id)]));for(const node of original.values())assert.ok(node);
  $('#posFirstName').value='عميل';$('#posPhone').value='01012345678';
  let source=await readFile(process.env.QA_REFERENCE_SOURCE||new URL('../src/cashier-reference-ui.js',import.meta.url),'utf8');source=source.replace("import './cashier-reference.css';",'').replace(/from '(\.\/[^']+)'/g,(_,path)=>`from '${new URL('../src/'+path.slice(2),import.meta.url).href}'`);
  const {mountCashierReference}=await import('data:text/javascript;base64,'+Buffer.from(source+'\n//# sourceURL=cashier-reference-mount-fixture.js').toString('base64'));
  let expenseOpens=0;const originalExpenseForm=$('#expenseForm');
  const view=mountCashierReference({getCustomers:()=>[],getBookings:()=>[],getCatalog:()=>[],getDraft:()=>({firstName:$('#posFirstName').value,phone:$('#posPhone').value,items:[{id:'service',qty:1}]}),selectCustomer:()=>{},lookupCustomer:async()=>null,validatePhone:()=>true,onExpense:async()=>{expenseOpens++;},onClose:()=>{}});
  assert.ok(view);for(const [id,node]of original){assert.equal($('#'+id),node,id);assert.equal(node.isConnected,true,id);assert.equal(document.querySelectorAll('#'+id).length,1,id);}
  view.open();const drawer=$('#cashierPosDrawer');assert.equal(drawer.open,true);assert.equal(drawer.dataset.step,'0');
  const next=drawer.querySelector('.cashier-reference-footer').children.find(node=>node.className.includes('primary'));
  for(const index of [1,2,3]){next.onclick();assert.equal(drawer.dataset.step,String(index));}
  view.close();assert.equal(drawer.open,false);view.open();assert.equal(drawer.dataset.step,'0');assert.equal($('#posFirstName').value,'عميل');
  view.reset();assert.equal(document.querySelectorAll('#cashierPosDrawer').length,1);assert.ok($('#posAcquisitionSource'));assert.ok($('#posCustomerNotes'));
  const entry=$('#cashierExpenseEntry'),expenseDrawer=$('#cashierExpenseDrawer'),layout=$('#expenses .business-panels');assert.ok(entry);assert.equal(entry.type,'button');assert.equal(entry.closest('article'),$('#expenseFrom').closest('article'));assert.ok(!layout.children.some(node=>node.tagName==='BUTTON'));assert.equal(layout.children.length,1);assert.equal($('#expenseForm'),originalExpenseForm);assert.equal(expenseDrawer.contains(originalExpenseForm),true);await entry.onclick();assert.equal(expenseOpens,1);assert.equal(expenseDrawer.open,true);view.closeExpense();assert.equal(expenseDrawer.open,false);
 }finally{globalThis.document=saved.document;globalThis.Option=saved.Option;}
});

test('recent POS customer selection is immediate, deduplicated, and ignores stale lookup results',async()=>{
 const fixture=connectedDom(await readFile(new URL('../admin/index.html',import.meta.url),'utf8')),saved={document:globalThis.document,Option:globalThis.Option};globalThis.document=fixture.document;globalThis.Option=fixture.Option;
 try{
  const $=selector=>document.querySelector(selector);let bookingsReads=0,lookupCalls=0;const pending=[],selected=[];
  const source=(await readFile(new URL('../src/cashier-reference-ui.js',import.meta.url),'utf8')).replace("import './cashier-reference.css';",'').replace(/from '(\.\/[^']+)'/g,(_,path)=>`from '${new URL('../src/'+path.slice(2),import.meta.url).href}'`);
  const {mountCashierReference}=await import('data:text/javascript;base64,'+Buffer.from(source+String.fromCharCode(10)+'//# sourceURL=cashier-reference-customer-fixture.js').toString('base64'));
  const view=mountCashierReference({getCustomers:()=>[{id:'hash-a',firstName:'Demo',phone:'01000000001',fromRecent:true},{id:'hash-b',firstName:'Second',phone:'01000000002',fromRecent:true}],getBookings:()=>{bookingsReads++;return [{phone:'01000000001',status:'completed'}];},getCatalog:()=>[],getCustomerScope:()=> 'u1:talkha',getDraft:()=>({firstName:'Demo',phone:'01000000001',items:[{id:'service'}]}),selectCustomer:(customer,options)=>selected.push({customer,options}),lookupCustomer:phone=>{lookupCalls++;return new Promise(resolve=>pending.push({phone,resolve}));},validatePhone:()=>true});
  view.open();assert.equal(bookingsReads,1,'visit totals should scan loaded bookings once per render');
  const rows=[...document.querySelectorAll('#cashierPosDrawer .cashier-reference-customer')];
  rows[0].onclick();assert.equal(selected[0].customer.id,'','recent booking hash must not be treated as customer document ID');assert.equal(document.querySelector('#cashierPosDrawer .cashier-reference-customer').getAttribute('aria-pressed'),'true','selection feedback should be synchronous');assert.equal([...document.querySelectorAll('#cashierPosDrawer .cashier-reference-footer button.primary')][0].disabled,false);
  await Promise.resolve();assert.equal(lookupCalls,1);
  rows[1].onclick();await Promise.resolve();rows[1].onclick();await Promise.resolve();assert.equal(lookupCalls,2,'rapid duplicate selection should reuse the in-flight lookup');
  pending[0].resolve({id:'customer-a',firstName:'Demo',phone:'01000000001'});pending[1].resolve({id:'customer-b',firstName:'Second',phone:'01000000002'});await new Promise(resolve=>setImmediate(resolve));
  assert.equal(selected.at(-1).customer.id,'customer-b');assert.equal(selected.some(row=>row.customer.id==='customer-a'),false,'stale customer must not replace the latest selection');assert.deepEqual(selected.at(-1).options,{deferRender:true});
  view.close();view.dispose();
 }finally{globalThis.document=saved.document;globalThis.Option=saved.Option;}
});

test('POS services step renders all cached categories as compact accordions and requests category content only on expansion',async()=>{
 const fixture=connectedDom(await readFile(new URL('../admin/index.html',import.meta.url),'utf8')),saved={document:globalThis.document,Option:globalThis.Option};globalThis.document=fixture.document;globalThis.Option=fixture.Option;
 try{
  const source=(await readFile(new URL('../src/cashier-reference-ui.js',import.meta.url),'utf8')).replace("import './cashier-reference.css';",'').replace(/from '(\.\/[^']+)'/g,(_,path)=>`from '${new URL('../src/'+path.slice(2),import.meta.url).href}'`);
  const {mountCashierReference}=await import('data:text/javascript;base64,'+Buffer.from(source+String.fromCharCode(10)).toString('base64'));
  let customerPageRequests=0,view;const categories=[{id:'hair',nameAr:'الشعر',active:true,sortOrder:1},{id:'beard',nameAr:'اللحية',active:true,sortOrder:2}],requested=[];
  view=mountCashierReference({getCustomers:()=>[{id:'cust',firstName:'Demo',lastName:'User',phone:'01000000000'}],getBookings:()=>[],getCatalog:()=>[],getVisibleCatalog:()=>[{id:'cut',kind:'service',section:'service',categoryId:'hair',nameAr:'قص شعر',price:100}],getCategories:()=>categories,searchCustomers:async()=>{customerPageRequests++;return {items:[],page:1,canNext:false,canPrevious:false};},onCategorySelect:id=>{requested.push(id);view.update();},getDraft:()=>({firstName:'Demo',phone:'01000000000',items:[]}),selectCustomer:()=>{},lookupCustomer:async()=>null,validatePhone:()=>true});
  view.open();assert.equal(document.querySelector('#posSectionFilter').value,'service','invoice opens directly on the service category view');assert.equal(customerPageRequests,0,'opening the invoice does not issue an unsolicited remote customer page read');document.querySelector('#cashierPosDrawer .cashier-reference-customer').onclick();const next=[...document.querySelectorAll('#cashierPosDrawer .cashier-reference-footer button')].find(node=>node.className.includes('primary'));next.onclick();next.onclick();
  const details=[...document.querySelectorAll('#cashierPosDrawer .cashier-reference-category')];assert.equal(details.length,5,'all active service categories and the three supported catalog sections remain available without category-header pagination');assert.equal(details[0].dataset.nativeDisclosure,'true','global disclosure enhancer must leave category summary intact');assert.equal(details[0].querySelector('summary').hidden,false,'native icon/name/chevron remain visible');assert.equal(document.querySelectorAll('#cashierPosDrawer .admin-disclosure-button').length,0,'categories must not become generic ??? buttons');assert.equal(details[0].querySelectorAll('[data-pos-add]').length,0,'unexpanded category contents are not rendered from an unrelated catalog page');assert.equal(details[1].querySelectorAll('[data-pos-add]').length,0);assert.deepEqual(details.slice(2).map(node=>node.dataset.catalogSection),['package','product','drink'],'packages, products and drinks are available through the same accordion presentation');
  const {exposeAdminDisclosure}=await import('../src/admin-clarity.js');assert.equal(exposeAdminDisclosure(details[0]),null,'shared clarity enhancer must preserve native POS disclosure');
  details[0].open=true;details[0].setAttribute('open','');details[0].dispatchEvent({type:'toggle'});assert.deepEqual(requested,['hair'],'one user expansion initiates exactly one bounded category request');let afterRefresh=[...document.querySelectorAll('#cashierPosDrawer .cashier-reference-category')];assert.equal(afterRefresh[0].open,true,'a synchronous parent rerender preserves the expanded category');assert.ok(afterRefresh[0].children.length>1,'the expanded category renders its available items after the callback rerender');afterRefresh[0].open=false;delete afterRefresh[0].attributes.open;afterRefresh[0].dispatchEvent({type:'toggle'});assert.equal([...document.querySelectorAll('#cashierPosDrawer .cashier-reference-category')][0].open,false,'the next click collapses the category without requesting again');assert.deepEqual(requested,['hair']);
  view.dispose();
 }finally{globalThis.document=saved.document;globalThis.Option=saved.Option;}
});

test('invoice payment stays disabled until the server price preview is ready',async()=>{
 const fixture=connectedDom(await readFile(new URL('../admin/index.html',import.meta.url),'utf8')),saved={document:globalThis.document,Option:globalThis.Option};globalThis.document=fixture.document;globalThis.Option=fixture.Option;
 try{
  const source=(await readFile(new URL('../src/cashier-reference-ui.js',import.meta.url),'utf8')).replace("import './cashier-reference.css';",'').replace(/from '(\.\/[^']+)'/g,(_,path)=>`from '${new URL('../src/'+path.slice(2),import.meta.url).href}'`);
  const {mountCashierReference}=await import('data:text/javascript;base64,'+Buffer.from(source+String.fromCharCode(10)).toString('base64'));let previews=0;
  const view=mountCashierReference({getCustomers:()=>[],getBookings:()=>[],getCatalog:()=>[],getDraft:()=>({firstName:'Demo',phone:'01000000000',items:[{id:'cut',kind:'service',qty:1}],existingOrder:false}),selectCustomer:()=>{},lookupCustomer:async()=>null,validatePhone:()=>true,getPricingContext:()=>({branchId:'talkha',items:['cut']}),previewOrder:async()=>{previews++;return {items:[],subtotal:100,total:100,manualDiscountAmount:0,couponDiscountAmount:0,walletRedemptionAmount:0};}});
  view.open({at:3});const submit=document.querySelector('#posSubmit');assert.equal(submit.disabled,true,'cannot submit until server pricing is available');await new Promise(resolve=>setTimeout(resolve,420));assert.equal(previews,1);assert.equal(submit.disabled,false,'valid server preview re-enables submission');view.dispose();
 }finally{globalThis.document=saved.document;globalThis.Option=saved.Option;}
});

test('reference invoice keeps the search visible while hiding both legacy section and category dropdowns',async()=>{
 const html=await readFile(new URL('../admin/index.html',import.meta.url),'utf8'),css=await readFile(new URL('../src/cashier-reference.css',import.meta.url),'utf8'),admin=await readFile(new URL('../src/admin.js',import.meta.url),'utf8');
 assert.match(html,/<input[^>]+id="posItemSearch"/);assert.match(html,/<select[^>]+id="posSectionFilter"/);assert.match(html,/<select[^>]+id="posCategoryFilter"/);
 assert.match(html,/<select id="posSectionFilter" hidden/);assert.match(html,/<select id="posCategoryFilter" hidden/);assert.match(await readFile(new URL('../src/admin.css',import.meta.url),'utf8'),/#adminApp \.pos-filters>select\{display:none!important\}/);
 const renderPos=admin.slice(admin.indexOf('function renderPos()'),admin.indexOf('\nfunction ',admin.indexOf('function renderPos()')+1));
 assert.match(renderPos,/for\s*\(const selector of \["#posSectionFilter",\s*"#posCategoryFilter"\]\)[\s\S]*?filter\.hidden\s*=\s*true[\s\S]*?filter\.setAttribute\("aria-hidden",\s*"true"\)/,'every runtime render must keep both legacy selects hidden and out of keyboard navigation');
 assert.doesNotMatch(renderPos,/\$\("#posCategoryFilter"\)\.hidden\s*=\s*section\s*!==\s*"service"/,'section changes must not reveal the category select');
 assert.match(css,/#cashierPosDrawer[^\n]*width:clamp\(360px,28vw,560px\)[^\n]*height:100dvh/);
});
