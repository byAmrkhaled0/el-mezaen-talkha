import {getBranchBookingCatalog,getBranchBookingSlots,createBranchBooking,findCustomerByPhone} from './admin-api.js';
import './branch-booking.css';
const node=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
const cairoTimeZone='Africa/Cairo';
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:cairoTimeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const arabicNumber=new Intl.NumberFormat('ar-EG',{useGrouping:false});
const arabicMinutes=new Intl.NumberFormat('ar-EG',{minimumIntegerDigits:2,useGrouping:false});
const periods=[
 {id:'morning',title:'صباحًا',icon:'☀︎',until:12},
 {id:'afternoon',title:'بعد الظهر',icon:'◐',until:18},
 {id:'evening',title:'مساءً',icon:'☾',until:24}
];
// Availability already returns Cairo wall time (HH:mm). Localize its fields without applying a second offset.
function cairoSlotLabel(value){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return value;
 const [hour,minute]=value.split(':').map(Number);
 return `${arabicNumber.format(hour%12||12)}:${arabicMinutes.format(minute)} ${hour<12?'ص':'م'}`;
}
export function mountBranchBooking({getContext,onCreated}){
 const dialog=node('dialog');dialog.className='branch-booking-dialog';dialog.id='branchBookingDialog';dialog.setAttribute('aria-labelledby','branchBookingTitle');
 dialog.innerHTML=`<header><div><small>حجز داخل الفرع</small><h2 id="branchBookingTitle">إضافة حجز</h2></div><button type="button" data-close aria-label="إغلاق">×</button></header><form><div class="branch-booking-body"><p>الحجز يتسجل مؤكدًا بعد مراجعة الموعد على السيرفر. التحصيل يتم من الشيك عند الدفع.</p><div class="branch-booking-fields"><label>الفرع<select name="branchId" required></select></label><label>التاريخ<input name="bookingDate" type="date" required></label><label>اسم العميل<input name="firstName" maxlength="50" required></label><label>اسم العائلة<input name="lastName" maxlength="50"></label><div class="full"><label for="branchBookingPhone">رقم الموبايل</label><div class="branch-booking-phone"><input id="branchBookingPhone" name="phone" type="tel" inputmode="tel" maxlength="18" required><button type="button" data-customer>بحث بالرقم</button></div></div></div><section><h3>الخدمات والباقات</h3><div class="branch-booking-picker"><select data-collection aria-label="نوع الأصناف"><option value="services">الخدمات</option><option value="packages">الباقات</option></select><input data-search type="search" placeholder="بداية اسم الخدمة أو الباقة" aria-label="بحث الخدمات والباقات"><button type="button" data-search-button>بحث</button></div><div data-catalog></div><button type="button" data-catalog-more hidden>تحميل أصناف أخرى</button><h3 class="branch-booking-cart-title">الخدمات المختارة</h3><div data-cart></div><p data-estimate></p></section><section><h3>العامل والموعد</h3><label>العامل<select name="staffId" aria-describedby="branchBookingWorkerHint"><option value="any">أي عامل مناسب</option></select></label><small id="branchBookingWorkerHint">حجز النهارده يحتاج حضور العامل في الفرع.</small><button type="button" data-staff-more hidden>تحميل عمال آخرين</button><div class="branch-booking-time" data-appointments><h4 id="branchBookingTimesTitle">المواعيد المتاحة</h4><p data-slot-status role="status" aria-live="polite"></p><div data-slot-grid role="group" aria-labelledby="branchBookingTimesTitle"></div><button type="button" data-slot-retry hidden>إعادة المحاولة</button></div></section><label>ملاحظات<textarea name="note" rows="2" maxlength="500"></textarea></label><p data-status role="status" aria-live="polite"></p></div><footer><div class="branch-booking-total"><small>الإجمالي التقديري</small><strong data-footer-total>—</strong><small data-selected-appointment role="status" hidden></small></div><div class="branch-booking-footer-actions"><button type="button" data-cancel>إلغاء</button><button type="submit" data-save disabled>تأكيد الحجز</button></div></footer></form>`;
 document.querySelector('#adminApp').append(dialog);const $=s=>dialog.querySelector(s),form=$('form'),branch=$('[name=branchId]'),day=$('[name=bookingDate]'),staff=$('[name=staffId]'),save=$('[data-save]'),status=$('[data-status]');
 const slotGrid = $('[data-slot-grid]'), slotStatus = $('[data-slot-status]'), retry = $('[data-slot-retry]');
 const selectedAppointment = $('[data-selected-appointment]');
 const pendingSlots = new Map();
 let cart=[],catalogBuffer=[],context=null,catalogCursor=null,staffCursor=null,cv=0,sv=0,busy=false,key='';
 let slotContext='', selectedTime='', desiredScope='', availabilityVersion=0, availabilityTimer;
 const valid=()=>dialog.open&&context?.uid===getContext().uid&&['admin','manager','cashier'].includes(getContext().role);
 const lines=()=>cart.map(item=>({id:item.id,kind:item.kind,qty:1,choices:item.choices}));
 const fingerprint=()=>JSON.stringify([branch.value,day.value,staff.value,lines()]);
 function clearAvailability() {
  clearTimeout(availabilityTimer);
  availabilityVersion++;
  desiredScope='';
  slotContext='';
  selectedTime='';
  selectedAppointment.hidden=true;
  selectedAppointment.textContent='';
  key='';
  save.disabled=true;
  slotGrid.replaceChildren();
  slotGrid.setAttribute('aria-busy','false');
  retry.hidden=true;
 }

 function refreshAvailability(force=false) {
  if(busy||!valid())return;
  const date=day.value;
  const ready=cart.length&&context.branchIds.includes(branch.value)&&staff.value&&
    /^\d{4}-\d{2}-\d{2}$/.test(date)&&date>=day.min&&day.checkValidity()&&
    cart.every(item=>(item.choiceGroups||[]).every(group=>group.required===false||item.choices[group.id]));
  const scope=ready?fingerprint():'';
  if(scope&&scope===desiredScope&&!force)return;
  clearAvailability();
  if(!ready){
   slotStatus.textContent='اختار الخدمات والتاريخ والعامل، وأكمل اختيارات الباقة المطلوبة.';
   return;
  }
  desiredScope=scope;
  const version=availabilityVersion;
  const payload={branchId:branch.value,staffId:staff.value,bookingDate:date,items:lines().map(item=>({...item,choices:{...item.choices}}))};
  slotStatus.textContent='جاري تحميل المواعيد…';
  slotGrid.setAttribute('aria-busy','true');
  availabilityTimer=setTimeout(()=>void slots(scope,version,payload),160);
 }

 async function slots(scope,version,payload) {
  const current=()=>valid()&&version===availabilityVersion&&scope===fingerprint();
  if(!current())return;
  let request=pendingSlots.get(scope);
  if(!request){
   request=Promise.resolve().then(()=>getBranchBookingSlots(payload));
   pendingSlots.set(scope,request);
  }
  try{
   const result=await request;
   if(!current())return;
   const times=result.slots||[];
   if(!times.length){
    slotStatus.textContent=result.productOnly?'الأصناف المختارة لا تحتاج موعدًا؛ أضفها من فاتورة جديدة.':({
     branch_closed:'الفرع مغلق في التاريخ ده؛ اختار يوم تاني.',
     staff_not_present:payload.staffId==='any'?'مفيش عامل متاح ومسجل حضور في الفرع حاليًا.':'العامل المختار مش متاح للحجز النهارده. اتأكد من تفعيل وربط حسابه وتسجيل حضوره في الفرع.',
     staff_unavailable:'العامل غير متاح في اليوم ده؛ اختار عامل أو تاريخ تاني.',
     no_slots:'مفيش فترة فاضية تكفي مدة الخدمات المختارة؛ جرّب عامل أو يوم تاني.'
    })[result.reason]||'مفيش مواعيد متاحة للاختيارات دي؛ جرّب عامل أو يوم تاني.';
    retry.hidden=Boolean(result.productOnly);
    return;
   }
   slotContext=scope;
   slotStatus.textContent='مدة الحجز '+Number(result.duration||0)+' دقيقة • اختار موعدًا متاحًا';
   renderSlotPeriods(times,scope,current);
  }catch{
   if(!current())return;
   slotStatus.textContent='تعذّر تحميل المواعيد. راجع الاتصال وحاول تاني.';
   retry.hidden=false;
  }finally{
   if(pendingSlots.get(scope)===request)pendingSlots.delete(scope);
   if(current())slotGrid.setAttribute('aria-busy','false');
  }
 }
 function renderSlotPeriods(times,scope,current){
  const grouped=periods.map(period=>({...period,times:[]}));
  for(const time of times){
   const hour=Number(String(time).slice(0,2));
   (grouped.find(period=>hour<period.until)||grouped.at(-1)).times.push(time);
  }
  const sections=[];
  function expand(active){
   for(const section of sections){
    const open=section===active;
    section.toggle.setAttribute('aria-expanded',String(open));
    section.grid.hidden=!open;
   }
  }
  for(const period of grouped){
   if(!period.times.length)continue;
   const section=node('div'),toggle=node('button'),grid=node('div');
   section.setAttribute('data-slot-period',period.id);
   toggle.type='button';
   toggle.setAttribute('data-period-toggle','');
   toggle.id='branchBookingPeriod-'+period.id;
   grid.id='branchBookingSlots-'+period.id;
   grid.setAttribute('data-period-slots','');
   grid.setAttribute('role','group');
   grid.setAttribute('aria-labelledby',toggle.id);
   toggle.setAttribute('aria-controls',grid.id);
   const icon=node('span',period.icon),count=node('small',arabicNumber.format(period.times.length)+' موعد'),chevron=node('span');
   icon.setAttribute('aria-hidden','true');
   chevron.setAttribute('aria-hidden','true');
   chevron.setAttribute('data-period-chevron','');
   toggle.append(icon,node('strong',period.title),count,chevron);
   const entry={toggle,grid};
   sections.push(entry);
   toggle.onclick=()=>expand(toggle.getAttribute('aria-expanded')==='true'?null:entry);
   for(const time of period.times){
    const label=cairoSlotLabel(time);
    const button=node('button',label);
    button.type='button';
    button.setAttribute('data-slot-value',time);
    button.setAttribute('aria-pressed','false');
    button.onclick=()=>{
     if(busy||!current()||slotContext!==scope||selectedTime===time)return;
     selectedTime=time;
     selectedAppointment.textContent='الموعد: '+label;
     selectedAppointment.hidden=false;
     key='';
     for(const option of slotGrid.querySelectorAll('[data-slot-value]'))option.setAttribute('aria-pressed',String(option===button));
     save.disabled=false;
    };
    grid.append(button);
   }
   section.append(toggle,grid);
   slotGrid.append(section);
  }
  expand(sections[0]);
 }
 function renderCart(){$('[data-footer-total]').textContent=cart.length?cart.reduce((sum,item)=>sum+Number(item.price||0),0).toLocaleString('ar-EG')+' ج.م':'—';const root=$('[data-cart]');root.replaceChildren();for(const item of cart){const card=node('article'),head=node('div'),remove=node('button','إزالة');remove.type='button';remove.onclick=()=>{cart=cart.filter(row=>row!==item);renderCart();for(const button of $('[data-catalog]').querySelectorAll('button'))if(button.dataset.itemId===item.id&&button.dataset.itemKind===item.kind)button.setAttribute('aria-pressed','false');refreshAvailability();};const info=node('div');info.append(node('strong',item.nameAr),node('small',Number(item.price||0).toLocaleString('ar-EG')+' ج.م'));head.append(info,remove);card.append(head);for(const group of item.choiceGroups||[]){const label=node('label',group.labelAr||'اختيار الباقة'),select=node('select');select.required=group.required!==false;select.append(new Option('اختر واحدًا',''));for(const option of group.options||[])select.append(new Option(option.labelAr||option.id,option.id));select.value=item.choices[group.id]||'';select.onchange=()=>{item.choices[group.id]=select.value;refreshAvailability();};label.append(select);card.append(label);}root.append(card);}$('[data-estimate]').textContent=cart.length?'الإجمالي المعروض: '+cart.reduce((sum,item)=>sum+Number(item.price||0),0).toLocaleString('ar-EG')+' ج.م • السعر النهائي من السيرفر':'';}
 function showCatalogBatch(){
  const root=$('[data-catalog]');
  for(const row of catalogBuffer.splice(0,8)){
   const button=node('button');button.type='button';button.dataset.itemId=row.id;button.dataset.itemKind=row.kind;button.setAttribute('aria-pressed',String(cart.some(value=>value.id===row.id&&value.kind===row.kind)));
   button.append(node('b',row.nameAr),node('small',Number(row.price||0).toLocaleString('ar-EG')+' ج.م • '+Number(row.duration||0)+' دقيقة'));
   button.onclick=()=>{if(!cart.some(value=>value.id===row.id&&value.kind===row.kind)){cart.push({...row,choices:{}});renderCart();refreshAvailability();}button.setAttribute('aria-pressed','true');};
   root.append(button);
  }
  $('[data-catalog-more]').hidden=!catalogBuffer.length&&!catalogCursor;
 }
 async function catalog(append=false){
  const stamp=++cv,scope=branch.value,collection=$('[data-collection]').value,search=$('[data-search]').value.trim();
  $('[data-catalog-more]').disabled=true;
  if(!append){catalogBuffer=[];catalogCursor=null;$('[data-catalog]').replaceChildren();$('[data-catalog-more]').hidden=true;}
  try{
   const result=await getBranchBookingCatalog({collection,branchId:scope,search,cursor:append?catalogCursor:null});
   if(!valid()||stamp!==cv||scope!==branch.value)return;
   catalogCursor=result.nextCursor;catalogBuffer=(result.items||[]).filter(value=>value.type!=='product').map(row=>({...row,kind:collection==='packages'?'package':'service'}));showCatalogBatch();
   if(!$('[data-catalog]').children.length)$('[data-catalog]').append(node('p','لا توجد أصناف مطابقة؛ جرّب بحثًا آخر.'));
  }catch(error){if(valid()&&stamp===cv)status.textContent=error.message;}
  finally{if(stamp===cv)$('[data-catalog-more]').disabled=false;}
 }
 async function workers(append=false){const stamp=++sv,scope=branch.value;if(!append)staff.replaceChildren(new Option('أي عامل مناسب','any'));try{const result=await getBranchBookingCatalog({collection:'staff',branchId:scope,cursor:append?staffCursor:null});if(!valid()||stamp!==sv||scope!==branch.value)return;staffCursor=result.nextCursor;for(const member of result.items||[])staff.append(new Option(member.nameAr,member.id));$('[data-staff-more]').hidden=!staffCursor;}catch(error){if(valid()&&stamp===sv)status.textContent=error.message;}}
 staff.onchange=day.onchange=()=>refreshAvailability();
 branch.onchange=()=>{cart=[];renderCart();refreshAvailability();void catalog();void workers();};
 $('[data-collection]').onchange=()=>void catalog();$('[data-search-button]').onclick=()=>void catalog();
 $('[data-catalog-more]').onclick=()=>{if(catalogBuffer.length)showCatalogBatch();else void catalog(true);};
 $('[data-staff-more]').onclick=()=>void workers(true);
 retry.onclick=()=>{if(!retry.hidden)refreshAvailability(true);};
 $('[data-customer]').onclick=async()=>{const phone=$('[name=phone]').value,uid=context.uid;try{const result=await findCustomerByPhone(phone);if(!valid()||uid!==context.uid||phone!==$('[name=phone]').value)return;if(result.customer){$('[name=firstName]').value=result.customer.firstName||'';$('[name=lastName]').value=result.customer.lastName||'';status.textContent='تم تحميل بيانات العميل';}else status.textContent='عميل جديد؛ أكمل اسمه لحفظه مع الحجز';}catch(error){if(valid())status.textContent=error.message;}};
 for(const control of form.querySelectorAll('input,textarea'))control.addEventListener('input',()=>key='');
 const close=()=>{if(!busy)dialog.close();};$('[data-close]').onclick=$('[data-cancel]').onclick=close;dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});dialog.addEventListener('close',()=>{cv++;sv++;clearAvailability();pendingSlots.clear();});
 form.onsubmit=async event=>{event.preventDefault();if(busy||!valid()||!form.reportValidity()||!selectedTime||slotContext!==fingerprint())return;busy=true;cv++;sv++;const uid=context.uid,payload={branchId:branch.value,bookingDate:day.value,bookingTime:selectedTime,staffId:staff.value,items:lines(),customer:{firstName:$('[name=firstName]').value,lastName:$('[name=lastName]').value,phone:$('[name=phone]').value,note:$('[name=note]').value},clientRequestId:key||=crypto.randomUUID()};const controls=[...form.querySelectorAll('input,select,textarea,button')].map(n=>[n,n.disabled]);controls.forEach(([n])=>n.disabled=true);status.textContent='جاري تأكيد الحجز…';try{const result=await createBranchBooking(payload);if(uid!==getContext().uid)return;status.textContent='تم حفظ الحجز '+result.bookingCode;cart=[];key='';dialog.close();await onCreated(result);}catch(error){if(uid===getContext().uid)status.textContent=error.message||'تعذر الحفظ؛ راجع السجل قبل إعادة المحاولة';}finally{busy=false;controls.forEach(([n,disabled])=>n.disabled=disabled);}};
 return {dispose(){cv++;sv++;clearAvailability();pendingSlots.clear();dialog.close();dialog.remove();},async open(){if(busy)return;context=getContext();if(!context.uid||!['admin','manager','cashier'].includes(context.role))throw Error('الحجز يحتاج حساب تشغيل معتمد');form.reset();cart=[];key='';renderCart();branch.replaceChildren(...context.branchIds.map(id=>new Option(id==='talkha'?'طلخا':'المشاية',id)));if(context.branchIds.includes(context.branchId))branch.value=context.branchId;day.value=context.date||today();day.min=today();status.textContent='';clearAvailability();dialog.showModal();refreshAvailability();await Promise.all([catalog(),workers()]);}};
}
