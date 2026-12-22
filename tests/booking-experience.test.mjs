import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {bookingScreen,nextBookingScreen,previousBookingScreen,mountBookingSummary,renderBookingStages} from '../src/booking-experience.js';
import {connectedDom} from './helpers/connected-dom.mjs';
const app=fs.readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
test('four appointment stages preserve the original input sections and recover legacy date/time destinations',()=>{
 assert.deepEqual(bookingScreen(2).visible,[2,3,4]);for(const step of [2,3,4])assert.equal(bookingScreen(step).step,2);
 assert.deepEqual([nextBookingScreen(1),nextBookingScreen(2),nextBookingScreen(5),nextBookingScreen(6)],[2,5,6,7]);
 assert.deepEqual([previousBookingScreen(6),previousBookingScreen(5),previousBookingScreen(2)],[5,2,1]);assert.equal(bookingScreen(7).position,4);
});
test('product-only cart skips appointment in both directions without hiding customer details or review',()=>{
 assert.deepEqual(bookingScreen(1,false).stages,[1,5,6]);assert.equal(nextBookingScreen(1,false),5);assert.equal(previousBookingScreen(5,false),1);assert.equal(bookingScreen(3,false).step,5);
});
function controller({appointment=true,branchId="talkha"}={}){
 const state={lang:'ar',step:1,branchId,cart:[{id:'service'}],date:'',time:''};let valid=true,submits=0,reviews=0,missing=false;
 const notice={hidden:true,textContent:"",scrollIntoView(){}};
 const context=vm.createContext({state,bookingSubmitting:false,availabilityLoading:false,nextBookingScreen,currentBranch:()=>state.branchId ? {id:state.branchId} : null,cartItems:()=>state.cart,needsAppointment:()=>appointment,packageChoiceMissing:()=>missing?{id:'choice',labelAr:'بديل'}:null,showToast(){},t:k=>k,CSS:{escape:x=>x},document:{querySelector:()=>null},$:selector=>selector==="#bookingValidation"?notice:{reportValidity:()=>valid,focus(){}},goToStep:step=>state.step=bookingScreen(step,appointment,true).step,renderFinalBookingReview:()=>reviews++,submitBooking:async()=>submits++});
 vm.runInContext(app.slice(app.indexOf('function clearBookingValidation()'),app.indexOf('function renderFinalBookingReview()'))+app.slice(app.indexOf('async function nextStep()'),app.indexOf('function setDateBounds()')),context);
 return {context,state,notice,formValid:value=>valid=value,missingChoice:value=>missing=value,submits:()=>submits,reviews:()=>reviews};
}
test('actual next handler keeps branch/cart/package, available-time and customer-form guards before submission',async()=>{
 const h=controller();h.state.cart=[];await h.context.nextStep();assert.equal(h.state.step,1);assert.equal(h.notice.hidden,false);assert.notEqual(h.notice.textContent,"");h.state.cart=[{id:'package'}];h.missingChoice(true);await h.context.nextStep();assert.equal(h.state.step,1);h.missingChoice(false);
 await h.context.nextStep();assert.equal(h.state.step,2);await h.context.nextStep();assert.equal(h.state.step,2);
 h.state.date='2026-11-01';h.state.time='12:00';h.context.availabilityLoading=true;await h.context.nextStep();assert.equal(h.state.step,2);h.context.availabilityLoading=false;
 await h.context.nextStep();assert.equal(h.state.step,5);h.formValid(false);await h.context.nextStep();assert.equal(h.state.step,5);assert.equal(h.submits(),0);
 h.formValid(true);await h.context.nextStep();assert.equal(h.state.step,6);assert.equal(h.reviews(),1);assert.equal(h.submits(),0);
 await h.context.nextStep();assert.equal(h.submits(),1);h.context.bookingSubmitting=true;await h.context.nextStep();assert.equal(h.submits(),1);
});
test('actual product handler verifies its branch then reaches data and review, and a legacy slot-conflict route reopens all appointment inputs',async()=>{
 const h=controller({appointment:false});await h.context.nextStep();assert.equal(h.state.step,2);await h.context.nextStep();assert.equal(h.state.step,5);await h.context.nextStep();assert.equal(h.state.step,6);assert.equal(h.submits(),0);assert.deepEqual(bookingScreen(3).visible,[2,3,4]);
});
test('summary toggle preserves its fields, desktop always expands and returning to mobile respects the choice',()=>{
 const {document:root}=connectedDom('<aside><button id="bookingSummaryToggle"></button><div id="bookingSummaryDetails"><strong id="summaryTotal">170</strong></div></aside>');let listener;const media={matches:true,addEventListener:(name,fn)=>listener=fn};
 const total=root.querySelector('#summaryTotal'),button=root.querySelector('#bookingSummaryToggle'),details=root.querySelector('#bookingSummaryDetails');mountBookingSummary(root,media);assert(details.hidden);
 button.dispatchEvent({type:'click'});assert(!details.hidden);button.dispatchEvent({type:'click'});assert(details.hidden);media.matches=false;listener();assert(!details.hidden);assert(button.hidden);assert.equal(root.querySelector('#summaryTotal'),total);media.matches=true;listener();assert(details.hidden);
});

test('progress marks the actual stages and hides appointments for product-only carts',()=>{
 const {document:root}=connectedDom('<ol><li data-booking-stage="1"><span></span><b></b></li><li data-booking-stage="2"><span></span><b></b></li><li data-booking-stage="5"><span></span><b></b></li><li data-booking-stage="6"><span></span><b></b></li></ol>');
 const list=root.querySelector('ol'),items=list.querySelectorAll('[data-booking-stage]');
 for (const item of items) {
  Object.defineProperty(item, 'classList', {value:{toggle(name, enabled){
   const names=new Set(item.className.split(/\s+/).filter(Boolean));
   if (enabled) names.add(name);
   else names.delete(name);
   item.className=[...names].join(' ');
  }}});
 }
 renderBookingStages(list,bookingScreen(2),'ar');
 assert.equal(items[0].querySelector('span').textContent,'✓');
 assert.equal(items[1].getAttribute('aria-current'),'step');
 assert.equal(items[1].querySelector('b').textContent,'الفرع والموعد');
 renderBookingStages(list,bookingScreen(5,false),'ar');
 assert.equal(items[1].hidden,true);
 assert.equal(items[2].querySelector('span').textContent,'2');
 assert.equal(items[2].getAttribute('aria-current'),'step');
 renderBookingStages(list,bookingScreen(7,false),'en');
 assert.equal(items[3].querySelector('span').textContent,'✓');
 assert.equal(items[3].querySelector('b').textContent,'Review');
});

test('an unassigned product order must choose its branch without exposing date or time steps',async()=>{
 const h=controller({appointment:false,branchId:''});
 await h.context.nextStep();
 assert.equal(h.state.step,2);
 assert.deepEqual(bookingScreen(2,false,true).visible,[2]);
 await h.context.nextStep();
 assert.equal(h.state.step,2);
 assert.equal(h.notice.hidden,false);
 h.state.branchId='mashaya';
 await h.context.nextStep();
 assert.equal(h.state.step,5);
});
test('actual cart commands append distinct services, preserve quantity and remove only the chosen line',()=>{
 const state={branchId:'mashaya',step:1,lang:'en',catalog:{},cart:[],coupon:{}};
 const items=new Map([['cut',{id:'cut',kind:'service',price:100,duration:30}],['beard',{id:'beard',kind:'service',price:50,duration:15}]]);
 let saves=0;
 const ctx={state,itemIndex:()=>items,hasBranchScope:()=>true,browsingSubset:items=>items,$:()=>({open:true}),saveCart:()=>saves++,trackEvent(){},renderCart(){},updateSummary(){},showToast(){},t:key=>key,needsAppointment:()=>true};
 const extract=(start,next)=>app.slice(app.indexOf(start),app.indexOf(next));
 vm.runInNewContext(extract('function addToCart','function changeCartQty')+extract('function removeFromCart','function renderCart'),ctx);
 assert.equal(ctx.addToCart('cut'),true);
 assert.equal(ctx.addToCart('beard'),true);
 assert.equal(ctx.addToCart('cut'),true);
 assert.equal(Array.from(state.cart,item=>item.id).join(','),'cut,beard');
 assert.equal(state.cart[0].qty,1);
 assert.equal(state.coupon,null);
 ctx.removeFromCart('cut');
 assert.equal(state.cart.length,1);
 assert.equal(state.cart[0].id,'beard');
 assert.equal(saves,4);
 assert.equal(state.branchId,'mashaya');
});
