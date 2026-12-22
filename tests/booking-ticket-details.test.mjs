import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {connectedDom} from './helpers/connected-dom.mjs';
import {translations} from '../src/i18n.js';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const app=read('src/app.js');
test('optional controls start closed, keep the same form fields, and preserve entered values',()=>{
 const {document}=connectedDom(read('index.html'));
 for(const id of ['customerNote','couponCode']){
  const field=document.querySelector('#'+id), group=field.closest('details');
  assert(group);
  assert.equal(group.hasAttribute('open'),false);
  assert(group.closest('#customerForm'));
  field.value='example';
  group.open=true;
  group.open=false;
  assert.equal(field.value,'example');
 }
 for(const key of ['bookingAddNote','bookingAddDiscount','bookingDiscountApplied','bookingDemoTitle']){
  assert(translations.ar[key]);assert(translations.en[key]);
 }
 assert.equal(document.querySelector('#successCode').getAttribute('dir'),'ltr');
 assert.equal(document.querySelectorAll('.booking-ticket .success-details dd').length,5);
 assert.equal(document.querySelectorAll('.booking-ticket .success-actions .btn').length,4);
});
test('coupon still validates, preserves the applied result and rejects stale branch responses',async()=>{
 const fields={'#couponCode':{value:'TEST'},'#applyCoupon':{},'#customerPhone':{value:'01000000000'}};
 const state={lang:'en',branchId:'talkha',cart:[{id:'s'}],coupon:null};
 let next, calls=0;
 const context={state,$:selector=>fields[selector],t:key=>key,showToast(){},updateSummary(){},
  cartItems:()=>[{id:'s',kind:'service',qty:1}],subtotal:()=>100,
  validateCoupon:async payload=>{calls++;assert.equal(payload.code,'TEST');return await next();}};
 const from=app.indexOf('async function applyCouponCode()');
 const to=app.indexOf('let bookingSubmitting',from);
 vm.runInNewContext(app.slice(from,to),context);
 next=async()=>({valid:true,discountAmount:10});
 await context.applyCouponCode();
 assert.equal(state.coupon.discountAmount,10);
 assert.equal(fields['#applyCoupon'].disabled,false);
 next=async()=>({valid:false});
 await context.applyCouponCode();
 assert.equal(state.coupon,null);
 let finish;
 next=()=>new Promise(resolve=>finish=resolve);
 const pending=context.applyCouponCode();
 state.branchId='mashaya';
 finish({valid:true,discountAmount:15});
 await pending;
 assert.equal(state.coupon,null);
 assert.equal(calls,3);
});
test('confirmation keeps a long reference, all three services and the demo marker after one submit',async()=>{
 const fields=new Map();
 const field=selector=>{
  if(!fields.has(selector))fields.set(selector,{value:'',textContent:'',classList:{toggle(name,enabled){this[name]=enabled;}},replaceChildren(){this.cleared=true;},reportValidity:()=>true});
  return fields.get(selector);
 };
 field('#customerNote').value='Use the existing note';
 const branch={id:'talkha',name:'Talkha'};
 const state={lang:'en',cart:[{id:'s1'},{id:'s2'},{id:'s3'}],coupon:{code:'TEST'},staffId:'any',branchId:branch.id,catalog:{branches:[branch],staff:[]}};
 let release, calls=0, step;
 const code='MZ-TK-PREVIEW-'+ 'A'.repeat(55);
 const saved=new Map();
 const ctx={state,$:field,navigator:{onLine:true},t:key=>key,showToast(){},console:{debug(){}},
  cartItems:()=>state.cart.map(item=>({...item,kind:'service',qty:1})),
  sessionStorage:{getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value),removeItem:key=>saved.delete(key)},
  crypto:{randomUUID:()=> 'booking-attempt'},createBooking:payload=>{
   calls++;
   assert.equal(payload.customer.note,'Use the existing note');
   assert.equal(payload.couponCode,'TEST');
   assert.equal(payload.items.length,3);
   return new Promise(resolve=>release=resolve);
  },money:String,currentBranch:()=>branch,branchName:value=>value.name,localized:value=>value.id,whatsappNumber:()=>'',trackEvent(){},saveCart(){},renderCart(){},goToStep:value=>step=value};
 const from=app.indexOf('let bookingSubmitting');
 vm.runInNewContext(app.slice(from,app.indexOf('$("#reviewForm").addEventListener',from)),ctx);
 const pending=ctx.submitBooking();
 await ctx.submitBooking();
 assert.equal(step,undefined);
 assert.equal(calls,1);
 release({bookingCode:code,total:120,preview:true});
 await pending;
 assert.equal(step,7);
 assert.equal(field('#successCode').textContent,code);
 assert.match(field('#successServices').textContent,/s1.*s2.*s3/);
 assert.equal(field('#successTotal').textContent,'120');
 assert.equal(field('#previewNotice').classList.show,true);
});