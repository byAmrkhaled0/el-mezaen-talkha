import {createCursorPager} from './cursor-pager.js';
import {CASHIER_STEPS,cashierStepError,groupCashierCatalog} from './cashier-reference-model.js';
import {localPerformanceEnabled,recordLocalPerformance} from './local-performance.js';
import './cashier-reference.css';
const element=(tag,text,className)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(className)node.className=className;return node;};

const iconPaths={close:'M6 6l12 12M6 18 18 6',search:'M21 21l-4.5-4.5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',user:'M16 21H3v-2a6 6 0 0 1 12 0M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M20 9v6M17 12h6',phone:'M5 3H2v3c0 8.3 6.7 15 15 15h3v-3l-5-2-2 2a15 15 0 0 1-7-7l2-2-3-6Z',left:'m14 6-6 6 6 6',right:'m10 6 6 6-6 6',down:'m6 9 6 6 6-6',check:'m5 12 4 4L19 6',scissors:'M4 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM4 14a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM7 7l14 13M7 17 21 4',history:'M3 12a9 9 0 1 0 3-6M3 3v6h6M12 7v5l3 2',document:'M6 3h9l4 4v14H5V3h1ZM14 3v5h5M8 12h8M8 16h6',calendar:'M4 5h16v16H4ZM4 10h16M8 3v4M16 3v4',list:'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',chart:'M4 20V4M4 20h17M9 16v-5M14 16V7M19 16v-9',target:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12ZM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4',power:'M12 2v10M6 5a9 9 0 1 0 12 0',logout:'M9 3H3v18h6M9 12h12m-5-5 5 5-5 5',plus:'M12 5v14M5 12h14'};
function referenceIcon(name){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');for(const [key,value]of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.6','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false',class:'cashier-reference-icon'}))svg.setAttribute(key,value);const path=document.createElementNS(ns,'path');path.setAttribute('d',iconPaths[name]||iconPaths.document);svg.append(path);return svg;}
function referenceButton(node,name){node.prepend(referenceIcon(name));return node;}
export function decorateCashierMenu(){
 for(const button of document.querySelectorAll('#cashierSidebarItems>[data-extra-workspace]')){if(!button.querySelector('svg'))referenceButton(button,button.dataset.extraWorkspace==='attendance'?'calendar':'chart');}
 const icons={myAttendance:'calendar',branchOperations:'chart',teamAvailability:'user',targets:'target',customerRequests:'list',branchNeeds:'document',staff:'user',tasks:'list',attendance:'calendar',payroll:'document',revenue:'chart',expenses:'document',inventory:'list',drinks:'list',services:'scissors',packages:'document',schedule:'calendar',customers:'user',rewards:'target',workerRequests:'document'};
 for(const group of document.querySelectorAll('#cashierSidebarItems>.admin-workspace-group')){const summary=group.querySelector('summary');if(summary&&!summary.querySelector('svg'))referenceButton(summary,summary.textContent.includes('إدارة')?'document':'chart');for(const button of group.querySelectorAll('button[data-section]')){const name=icons[button.dataset.section]||'document';button.querySelectorAll('svg,.nav-icon,.sidebar-icon').forEach(icon=>icon.remove());referenceButton(button,name);}}
}
function decorateCashierShell(){for(const [selector,name]of [['#cashierSidebarItems>[data-section="pos"]','document'],['#cashierSidebarItems>[data-section="calendar"]','calendar'],['#cashierSidebarItems>[data-section="bookings"]','list'],['#cashierSidebarItems>[data-go="cash"]','chart'],['#cashierSidebarItems>[data-cashier-target]','target'],['.sidebar-end-shift','power'],['#logoutButton','logout']]){const button=document.querySelector(selector);if(!button||button.dataset.referenceIcon===name)continue;button.querySelectorAll('svg,.sidebar-icon,.nav-icon').forEach(icon=>icon.remove());referenceButton(button,name);button.dataset.referenceIcon=name;}for(const [selector,name]of [['[data-new-pos]','plus'],['[data-cashier-payments]','document'],['[data-cash-shortcut="CASH_IN"]','plus'],['[data-cash-shortcut="CASH_OUT"]','logout'],['[data-go="expenses"]','document'],['[data-cash-shortcut="ADVANCE"]','user']]){const button=document.querySelector('.transaction-actions '+selector);if(button&&!button.querySelector('svg'))referenceButton(button,name);}}

export function mountCashierReference({getCustomers,getBookings,getCatalog,getVisibleCatalog=getCatalog,getCategories=()=>[],getCatalogStatus=()=>({}),onCategorySelect=()=>{},searchCustomers,isOffline=()=>false,getCustomerScope=()=>'',getDraft,selectCustomer,lookupCustomer,validatePhone,onClose,onError,onExpense,previewOrder,getPricingContext=()=>null}){
 const form=document.querySelector('#posForm'),host=document.querySelector('#pos');
 if(!form||host.querySelector('#cashierPosDrawer'))return;
 const $=selector=>document.querySelector(selector),original=[...form.children];
 const catalog=$('.pos-catalog-panel'),cart=$('#posCart'),extras=$('.pos-extra-details');
 const firstName=$('#posFirstName'),lastName=$('#posLastName'),phone=$('#posPhone');
 const nameFields=extras.querySelector('.pos-customer-fields'),staff=$('#posStaff').closest('label');
 const drawer=element('dialog',null,'cashier-reference-drawer');drawer.id='cashierPosDrawer';drawer.setAttribute('aria-labelledby','cashierReferenceTitle');
 const header=element('header',null,'cashier-reference-header'),title=element('h2','فاتورة جديدة');title.id='cashierReferenceTitle';
 const close=referenceButton(element('button',null,'cashier-reference-close'),'close');close.type='button';close.setAttribute('aria-label','إغلاق الفاتورة والاحتفاظ بالمسودة');const heading=element('div');heading.append(element('small','إنشاء سريع','cashier-reference-eyebrow'),title);header.append(heading,close);
 const nav=element('nav',null,'cashier-reference-steps');nav.setAttribute('aria-label','خطوات الفاتورة');
 const stepButtons=CASHIER_STEPS.map((label,index)=>{const b=element('button');b.type='button';b.append(element('span',String(index+1)),element('small',label));b.onclick=()=>{if(index<step)showStep(index);};nav.append(b);return b;});header.append(nav);
 const sections=CASHIER_STEPS.map((label,index)=>{const section=element('section',null,'cashier-reference-step');section.dataset.invoiceStep=String(index);section.setAttribute('aria-label',label);return section;});
 const feedback=element('p',null,'cashier-reference-feedback');feedback.id='cashierReferenceFeedback';feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
 const customerSearch=element('input');customerSearch.type='search';customerSearch.placeholder='بداية الاسم أو رقم الموبايل';customerSearch.setAttribute('aria-label','البحث عن العميل');
 const searchAction=referenceButton(element('button',null,'small-button'),'search');searchAction.type='button';searchAction.setAttribute('aria-label','بحث برقم الموبايل');
 const searchRow=element('div',null,'cashier-reference-search-row');searchRow.append(customerSearch,searchAction);
 const customerList=element('div',null,'cashier-reference-customers');
 const customerPages=element('nav',null,'catalog-pagination'),customerPrevious=element('button','السابق','small-button'),customerNext=element('button','التالي','small-button'),customerPageLabel=element('span');customerPrevious.type=customerNext.type='button';customerPages.append(customerPrevious,customerPageLabel,customerNext);customerPages.hidden=true;
 const customerPager=createCursorPager(options=>searchCustomers(options),{take:25,maxHistory:10000});let customerRemoteRows=null,customerTimer,customerRemoteScope='';
 async function loadCustomerPage(direction='reset'){const stamp=++searchVersion,scope=getCustomerScope(),value=customerSearch.value.trim();customerRemoteScope=scope;customerPrevious.disabled=customerNext.disabled=true;customerPages.hidden=false;customerPageLabel.textContent='جاري البحث…';try{const field=/^[+0-9٠-٩]/.test(value)?'phone':'firstName';const result=await customerPager[direction]({search:value,searchField:field,scope});if(!result||stamp!==searchVersion||scope!==getCustomerScope()||!drawer.open||isOffline())return;customerRemoteRows=result.items||[];customerPrevious.disabled=!result.canPrevious;customerNext.disabled=!result.canNext;customerPageLabel.textContent=`صفحة ${result.page}`;customerPages.dataset.singlePage=String(!result.canPrevious&&!result.canNext);customerPages.hidden=!result.canPrevious&&!result.canNext||!customerFields.hidden;renderCustomers();}catch(error){if(stamp===searchVersion){customerPageLabel.textContent=error.message||'تعذر البحث';customerRemoteRows=[];renderCustomers();}}}
 customerPrevious.onclick=()=>void loadCustomerPage('previous');customerNext.onclick=()=>void loadCustomerPage('next');

 const newCustomer=element('button','إضافة عميل','small-button cashier-reference-add-customer');newCustomer.type='button';
 const customerFields=element('div',null,'cashier-reference-new-customer');customerFields.hidden=true;
 const intakeCard=(label,icon)=>{const card=element('div',null,'cashier-reference-intake-card');card.append(referenceButton(element('h4',label),icon));return card;};
 const intakeSelect=(id,label,options)=>{const wrapper=element('label',label),field=element('select');field.id=id;for(const [value,text]of options){const option=element('option',text);option.value=value;field.append(option);}wrapper.append(field);return wrapper;};
 const sourceCard=intakeCard('مصدر العميل','list');sourceCard.append(intakeSelect('posAcquisitionSource','مصدر العميل',[['','اختر المصدر'],['walk_in','زيارة مباشرة'],['recommendation','ترشيح من عميل'],['facebook','فيسبوك'],['instagram','إنستجرام'],['website','الموقع'],['other','أخرى']]));
 const personalCard=intakeCard('البيانات الشخصية','user');personalCard.append(nameFields);
 const phoneCard=intakeCard('رقم الهاتف','phone');phoneCard.append($('#posPhone').closest('label'));
 const otherCard=intakeCard('تاريخ الميلاد','calendar'),birthLabel=element('label'),birthDate=element('input');birthDate.type='date';birthDate.id='posBirthDate';birthDate.min='1900-01-01';birthDate.max=new Date().toISOString().slice(0,10);birthDate.setAttribute('aria-label','تاريخ الميلاد');birthLabel.append(birthDate);
 const notesLabel=element('label','ملاحظات'),notes=element('textarea'),notesCount=element('small','0/200','cashier-reference-note-count');notes.id='posCustomerNotes';notes.maxLength=200;notes.rows=3;notes.placeholder='ملاحظات حول العميل…';notesCount.id='posCustomerNotesCount';notes.setAttribute('aria-describedby',notesCount.id);notes.oninput=()=>notesCount.textContent=`${notes.value.length}/200`;notesLabel.append(notes);otherCard.append(birthLabel,notesLabel,notesCount);
 customerFields.append($('#posBranch').closest('label'),personalCard,phoneCard,sourceCard,otherCard);
 // These original controls are in detached cards until the drawer is attached.
 // Keep their identities instead of querying the document during that interval.
 firstName.closest('label').firstChild.textContent='اسم العميل *';firstName.placeholder='اسم العميل';firstName.autocomplete='given-name';lastName.closest('label').firstChild.textContent='اسم العائلة (اختياري)';lastName.placeholder='الاسم الثاني';lastName.autocomplete='family-name';phone.autocomplete='tel-national';
 // Keep the original selector available offline without repeating the customer list.
 const legacyCustomerField=$('#posCustomer').closest('label');legacyCustomerField.hidden=true;extras.append(legacyCustomerField);
 sections[0].append(element('h3','اختار العميل'),searchRow,customerList,customerPages,customerFields);
 const profile=element('div',null,'cashier-reference-profile');sections[1].append(element('h3','ملف العميل'),profile);
 const selected=element('details',null,'cashier-reference-selected');selected.open=false;selected.append(element('summary','الخدمات المختارة وتوزيع العمال'),staff,cart);
 const selectedCustomer=element('div',null,'cashier-reference-selected-customer');sections[2].append(selectedCustomer,catalog,selected);
 const prepareWorker=element('button','تجهيز طلب للعامل بدون تحصيل','small-button');prepareWorker.type='button';prepareWorker.onclick=()=>{if(!getDraft().items.length){feedback.textContent='اختار خدمة أو باقة الأول';return;}if(!getDraft().items.some(item=>item.workerId&&item.workerId!=='none')&&$('#posStaff').value==='none'){feedback.textContent='حدد العامل المسؤول عن الخدمة الأول';return;}$('#posPaid').checked=false;showStep(3);feedback.textContent='الشيك غير مدفوع؛ احفظ الطلب ثم ابعته للعامل من زر التنبيه. التحصيل بعد الخدمة.';};selected.append(prepareWorker);
 const payments=element('section',null,'cashier-reference-options');payments.append(element('h3','الخصومات والمحفظة (اختياري)'));
 const checkout=$('.pos-checkout-bar'),payment=$('.pos-payment');
 // Move original controls rather than duplicate them: all validation and submit listeners remain in place.
 for(const node of original){if(!node.isConnected||node===extras||node===cart||node===checkout||node===payment||sections.some(s=>s.contains(node)))continue;payments.append(node);}
 sections[3].append(element('h3','مراجعة الفاتورة والدفع'),payment,payments);
 const review=element('div',null,'cashier-reference-payment-summary');sections[3].insertBefore(review,payment);
 const footer=element('footer',null,'cashier-reference-footer'),back=element('button','رجوع','small-button'),next=element('button','التالي','small-button primary');back.type=next.type='button';
 referenceButton(newCustomer,'user');referenceButton(back,'right');next.append(referenceIcon('left'));const runningTotal=element('output',null,'cashier-reference-running-total');runningTotal.setAttribute('aria-label','الإجمالي الجاري');footer.append(newCustomer,back,runningTotal,next,checkout);decorateCashierShell();
 extras.hidden=true;sections[1].append(extras); // Keep legacy selectors alive; names and staff now live in their explicit steps.
 form.append(...sections,feedback,footer);drawer.append(header,form);host.append(drawer);
 $('#adminApp').dataset.cashierReference='true';$('.pos-layout').hidden=true;
 for(const id of ['cashMovementDialog','openShiftDialog','closeShiftDialog','customerDrawer']){const dialog=$('#'+id);if(dialog){dialog.classList.add('cashier-side-dialog');$('.admin-main').append(dialog);}}
  let step=0,opener=null,searchVersion=0,selectedPhone='',disposed=false,hadCartItems=false;const pendingCustomerLookups=new Map();let activeCatalogGroup='';
 let pricePreview={scope:'',data:null,pending:false,error:''},priceVersion=0,priceTimer;
 const priceScope=()=>JSON.stringify(getPricingContext());
 const busy=()=>$('#posSubmit').getAttribute('aria-busy')==='true';
 function customerMode(editing){customerFields.hidden=!editing;searchRow.hidden=editing;customerList.hidden=editing;customerPages.hidden=editing||customerPages.dataset.singlePage==='true'||isOffline();newCustomer.textContent=editing?'اختيار عميل موجود':'إضافة عميل';referenceButton(newCustomer,editing?'list':'user');sections[0].querySelector('h3').textContent=editing?'إضافة عميل جديد':'اختار العميل';next.firstChild.textContent=editing?'إضافة والمتابعة':'التالي';}
 function currentCustomer(){return {firstName:$('#posFirstName').value,lastName:$('#posLastName').value,phone:$('#posPhone').value};}
 function showStep(index){
  if(getDraft().existingOrder&&index!==3)return;
  step=Math.min(3,Math.max(0,index));sections.forEach((section,i)=>section.hidden=i!==step);
  stepButtons.forEach((button,i)=>{button.disabled=i>step||Boolean(getDraft().existingOrder&&i!==3);button.dataset.state=i<step?'done':i===step?'active':'pending';button.setAttribute('aria-current',i===step?'step':'false');const circle=button.querySelector('span');circle.replaceChildren(i<step?referenceIcon('check'):document.createTextNode(String(i+1)));});
  runningTotal.hidden=step!==2;newCustomer.hidden=step!==0;back.hidden=step===0;back.disabled=Boolean(getDraft().existingOrder);next.hidden=step===3;checkout.hidden=step!==3;feedback.textContent='';
  if(step===1)renderProfile();if(step===2)renderCatalog();if(step===3)renderReview();
  drawer.dataset.step=String(step);sections[step].scrollTop=0;
  next.firstChild.textContent=step===0&&!customerFields.hidden?'إضافة والمتابعة':'التالي';
 }
 function renderCustomers(){
  if(drawer.open&&searchCustomers&&!isOffline()&&customerRemoteScope!==getCustomerScope()){customerRemoteRows=[];customerList.replaceChildren(element('p','جاري تحميل عملاء الفرع…'));void loadCustomerPage();return;}

  const query=customerSearch.value.trim().toLowerCase();customerList.replaceChildren();
  const bookings=getBookings(),completedVisits=new Map();
  for(const booking of bookings)if(booking.status==='completed'&&booking.phone)completedVisits.set(booking.phone,(completedVisits.get(booking.phone)||0)+1);
  const candidates=(customerRemoteRows||getCustomers()).filter(c=>customerRemoteRows!==null||!query||`${c.firstName||''} ${c.lastName||''} ${c.phone}`.toLowerCase().includes(query)).slice(0,30);
  for(const customer of candidates){const button=element('button',null,'cashier-reference-customer');button.type='button';const avatar=element('span',String(customer.firstName||'ع').slice(0,1),'cashier-reference-avatar');const palette=['#087f8d','#d97706','#7c3aed','#4f46e5','#e11d48','#059669'];avatar.style.backgroundColor=palette[[...(customer.phone||customer.firstName||'')].reduce((n,c)=>n+c.charCodeAt(0),0)%palette.length];const text=element('span');text.append(element('b',`${customer.firstName||''} ${customer.lastName||''}`.trim()||'عميل'),referenceButton(element('small',customer.phone),'phone'));const visits=Number.isFinite(Number(customer.completedVisits))?Number(customer.completedVisits):(completedVisits.get(customer.phone)||0);button.append(avatar,text,element('small',visits+' زيارة','cashier-customer-visits'));button.setAttribute('aria-pressed',String(selectedPhone===customer.phone));button.onclick=()=>{
   if(selectedPhone===customer.phone&&!customer.fromRecent)return;
   const request=++searchVersion,scope=getCustomerScope(),phoneValue=customer.phone;
   const localCustomer=customer.fromRecent?{...customer,id:''}:customer;
   selectedPhone=phoneValue;customerFields.hidden=true;feedback.textContent=customer.fromRecent?'جاري تحميل ملف العميل…':'';
   selectCustomer(localCustomer);next.disabled=false;renderCustomers();
   if(!customer.fromRecent||isOffline()||!lookupCustomer)return;
   const lookupKey=JSON.stringify([scope,phoneValue]);let lookup=pendingCustomerLookups.get(lookupKey);
   if(!lookup){lookup=Promise.resolve().then(()=>lookupCustomer(phoneValue));pendingCustomerLookups.set(lookupKey,lookup);lookup.finally(()=>{if(pendingCustomerLookups.get(lookupKey)===lookup)pendingCustomerLookups.delete(lookupKey);}).catch(()=>{});}
   lookup.then(fresh=>{
    if(!fresh||request!==searchVersion||!drawer.open||scope!==getCustomerScope()||selectedPhone!==phoneValue)return;
    selectCustomer(fresh,{deferRender:true});feedback.textContent='';renderCustomers();
   }).catch(error=>{
    if(request===searchVersion&&drawer.open&&scope===getCustomerScope()&&selectedPhone===phoneValue)feedback.textContent=error?.message||'تعذر تحميل ملف العميل؛ يمكنك المتابعة وسيتم التحقق عند الحفظ.';
   });
  };customerList.append(button);}
  if(!candidates.length)customerList.append(element('p','ابحث برقم موبايل كامل، أو أضف عميل جديد.','cashier-reference-hint'));
 }
 async function search(){
  const value=customerSearch.value.trim();const request=++searchVersion;
  try{let fullPhone=false;try{fullPhone=validatePhone(value);}catch{}if(!fullPhone&&searchCustomers&&!isOffline()){await loadCustomerPage();return;}if(!fullPhone)throw Error('اكتب رقم موبايل كامل أو ابحث من القائمة المتاحة أوفلاين');searchAction.disabled=true;const customer=await lookupCustomer(value);if(request!==searchVersion||!drawer.open)return;if(customer){selectCustomer(customer);selectedPhone=customer.phone;customerFields.hidden=true;renderCustomers();feedback.textContent='تم اختيار العميل';}else{newCustomer.click();$('#posPhone').value=value;feedback.textContent='الرقم جديد؛ كمل بيانات العميل';}}
  catch(error){if(request===searchVersion)feedback.textContent=error.message;}finally{if(request===searchVersion){searchAction.disabled=false;next.disabled=false;}}
 }
 function renderProfile(){
  const customer=currentCustomer(),identity=element('div',null,'cashier-reference-profile-identity'),avatar=element('span',String(customer.firstName||'ع').slice(0,1),'cashier-reference-avatar'),identityText=element('div');identityText.append(element('h3',`${customer.firstName} ${customer.lastName}`.trim()),referenceButton(element('small',customer.phone),'phone'));identity.append(avatar,identityText);profile.replaceChildren(identity);
  const rows=getBookings();let visitCount=0,lastVisit='',paidTotal=0,bookingCount=0;for(const row of rows){if(row.phone!==customer.phone)continue;bookingCount++;if(row.status==='completed'){visitCount++;const date=String(row.bookingDate||'');if(date>lastVisit)lastVisit=date;}if(row.paymentStatus==='paid')paidTotal+=Number(row.total||0);}const metrics=element('div',null,'cashier-reference-profile-metrics');
  for(const [label,value] of [['زيارات معروضة',visitCount],['آخر زيارة معروضة',lastVisit||'\u2014'],['مدفوعات السجلات المعروضة',paidTotal.toLocaleString('ar-EG')+' ج.م']]){const box=element('div');box.append(element('small',label),element('b',String(value)));metrics.append(box);}const hint=element('small','سجل الفرع المحمّل فقط');hint.className='cashier-reference-profile-scope';profile.append(metrics,hint);
  const savedCustomer=getCustomers().find(value=>String(value.phone||'')===String(customer.phone||''));
  const note=String(savedCustomer?.notes||$('#posCustomerNotes')?.value||'').trim(),notes=element('details');notes.append(referenceButton(element('summary','ملاحظات العميل ('+(note?1:0)+')'),'document'),element('p',note||'لا توجد ملاحظات مسجلة.'));profile.append(notes);
  const history=element('details');history.append(referenceButton(element('summary','سجل الزيارات المتاح'),'history'));history.addEventListener('toggle',()=>{if(!history.open||history.dataset.loaded)return;history.dataset.loaded='true';for(const row of getBookings().filter(row=>row.phone===customer.phone).slice(0,20)){const entry=element('article');const historyCopy=element('div');historyCopy.append(element('b',(row.serviceNamesAr||[]).join(' + ')||'زيارة'),element('small',(row.bookingDate||'')+' • '+(row.code||row.id)));entry.append(historyCopy,element('strong',Number(row.total||0).toLocaleString('ar-EG')+' ج.م'));history.append(entry);}if(!bookingCount)history.append(element('p','لا توجد زيارات في البيانات المحمّلة.'));});profile.append(history);
 }
 function renderCatalog(){
  const customer=currentCustomer(),avatar=element('span',String(customer.firstName||'\u0639').slice(0,1),'cashier-reference-avatar');
  const selectedName=element('b',`${customer.firstName} ${customer.lastName}`.trim());
  const selectedPhone=referenceButton(element('small',customer.phone),'phone');
  selectedCustomer.replaceChildren(avatar,selectedName,selectedPhone);runningTotal.textContent=$('#posTotal').textContent;
  const target=$('#posItems'),focused=target.contains(document.activeElement)?{id:document.activeElement.dataset.posAdd,kind:document.activeElement.dataset.posKind}:null,openGroups=new Set([...target.querySelectorAll('details[open]')].map(node=>node.dataset.group));
  const query=$('#posItemSearch').value.trim(),items=getVisibleCatalog()||[],draft=getDraft(),status=getCatalogStatus()||{};
  target.replaceChildren();
  const renderItem=item=>{const button=element('button',null,'pos-item cashier-reference-service');button.type='button';button.dataset.posAdd=item.id;button.dataset.posKind=item.kind;button.disabled=item.kind==='inventory'&&item.stockQty<=0;const chosen=draft.items.some(line=>line.id===item.id&&line.kind===item.kind),mark=element('span',null,'cashier-reference-service-mark');mark.append(chosen?referenceIcon('check'):element('span'));button.setAttribute('aria-pressed',String(chosen));button.append(mark,element('b',item.nameAr),element('strong',(item.startsFrom?'يبدأ من ':'')+Number(item.price||0).toLocaleString('ar-EG')+' ج.م'));return button;};
  const categoryRows=(getCategories()||[]).filter(category=>category.active!==false).sort((a,b)=>Number(a.sortOrder||0)-Number(b.sortOrder||0));
  const groups=[...categoryRows.map(category=>({key:'service:'+category.id,categoryId:category.id,section:'service',label:category.nameAr||category.id,icon:iconPaths[category.icon]?category.icon:'scissors'})),
   {key:'section:package',categoryId:'all',section:'package',label:'\u0627\u0644\u0628\u0627\u0642\u0627\u062a \u0648\u0627\u0644\u0639\u0631\u0648\u0636',icon:'document'},
   {key:'section:product',categoryId:'all',section:'product',label:'\u0627\u0644\u0645\u0646\u062a\u062c\u0627\u062a',icon:'list'},
   {key:'section:drink',categoryId:'all',section:'drink',label:'\u0627\u0644\u0645\u0634\u0631\u0648\u0628\u0627\u062a',icon:'document'}];
  for(const group of groups){
   const details=element('details',null,'cashier-reference-category');details.dataset.nativeDisclosure='true';details.dataset.group=group.key;details.dataset.categoryId=group.categoryId;details.dataset.catalogSection=group.section;details.open=openGroups.has(group.key);
   const summary=referenceButton(element('summary',group.label),group.icon);summary.append(referenceIcon('down'));details.append(summary);
   details.addEventListener('toggle',()=>{if(!details.open){if(activeCatalogGroup===group.key)activeCatalogGroup='';return;}if(activeCatalogGroup===group.key)return;activeCatalogGroup=group.key;for(const sibling of target.querySelectorAll('.cashier-reference-category[open]'))if(sibling!==details)sibling.open=false;if(!details.querySelector('[data-pos-add]')&&!details.querySelector('[aria-busy="true"]')){const loading=element('p','جاري تحميل العناصر…','cashier-reference-hint');loading.setAttribute('role','status');loading.setAttribute('aria-busy','true');details.append(loading);}onCategorySelect(group.categoryId,group.section,Boolean(status.failed));});
   const matches=items.filter(item=>item.section===group.section&&(group.section!=='service'||item.categoryId===group.categoryId)&&(!query||`${item.nameAr||''} ${item.category||''}`.toLocaleLowerCase('ar').includes(query.toLocaleLowerCase('ar'))));
   if(details.open)for(const item of matches)details.append(renderItem(item));
   if(details.open&&!matches.length){
    if(status.loading){const loading=element('p','\u062c\u0627\u0631\u064a \u062a\u062d\u0645\u064a\u0644 \u0627\u0644\u0639\u0646\u0627\u0635\u0631\u2026','cashier-reference-hint');loading.setAttribute('role','status');loading.setAttribute('aria-busy','true');details.append(loading);}
    else if(status.failed){const error=element('p',status.error||'\u062a\u0639\u0630\u0631 \u062a\u062d\u0645\u064a\u0644 \u0627\u0644\u0642\u0627\u0626\u0645\u0629. \u0623\u0639\u062f \u0627\u0644\u0645\u062d\u0627\u0648\u0644\u0629.','cashier-reference-hint'),retry=element('button','\u0625\u0639\u0627\u062f\u0629 \u0627\u0644\u0645\u062d\u0627\u0648\u0644\u0629','small-button');retry.type='button';retry.onclick=()=>onCategorySelect(group.categoryId,group.section,true);details.append(error,retry);}
    else if(status.hasNext)details.append(element('p','\u0644\u0627 \u062a\u0648\u062c\u062f \u0639\u0646\u0627\u0635\u0631 \u0641\u064a \u0647\u0630\u0647 \u0627\u0644\u0635\u0641\u062d\u0629. \u0627\u0633\u062a\u062e\u062f\u0645 \u0632\u0631 \u0627\u0644\u062a\u0627\u0644\u064a \u0644\u0639\u0631\u0636 \u0628\u0642\u064a\u0629 \u0627\u0644\u0639\u0646\u0627\u0635\u0631.','cashier-reference-hint'));
    else details.append(element('p','\u0644\u0627 \u062a\u0648\u062c\u062f \u0639\u0646\u0627\u0635\u0631 \u0645\u062a\u0627\u062d\u0629 \u0641\u064a \u0647\u0630\u0627 \u0627\u0644\u0642\u0633\u0645.','cashier-reference-hint'));
   }
   target.append(details);
  }
  if(!groups.length)target.append(element('p','\u0644\u0627 \u062a\u0648\u062c\u062f \u062a\u0635\u0646\u064a\u0641\u0627\u062a \u0645\u062a\u0627\u062d\u0629.','cashier-reference-hint'));
  if(focused?.id)[...target.querySelectorAll('[data-pos-add]')].find(button=>button.dataset.posAdd===focused.id&&button.dataset.posKind===focused.kind)?.focus({preventScroll:true});
 }
 function preparePricePreview(){
  if(!previewOrder||getDraft().existingOrder||isOffline())return;const scope=priceScope();if(pricePreview.scope===scope)return;const stamp=++priceVersion;clearTimeout(priceTimer);pricePreview={scope,data:null,pending:true,error:''};
  priceTimer=setTimeout(()=>Promise.resolve().then(()=>previewOrder()).then(data=>{if(disposed||stamp!==priceVersion||scope!==priceScope())return;pricePreview={scope,data,pending:false,error:''};if(step===3)renderReview();}).catch(error=>{if(disposed||stamp!==priceVersion||scope!==priceScope())return;pricePreview={scope,data:null,pending:false,error:error.message||'تعذر مراجعة السعر'};if(step===3)renderReview();}),350);
 }
 function renderReview(){preparePricePreview();const verified=pricePreview.scope===priceScope()?pricePreview.data:null,draft=getDraft();const waitingForPrice=Boolean(previewOrder&&!draft.existingOrder&&!isOffline()&&(!verified||pricePreview.pending||pricePreview.scope!==priceScope()));$('#posSubmit').disabled=busy()||waitingForPrice;$('#posSubmit').setAttribute('aria-describedby','cashierReferenceFeedback');$('#posPaid').disabled=Boolean(draft.existingOrder);if(draft.existingOrder)$('#posPaid').checked=true;$('#posSubmit').textContent=draft.existingOrder?(draft.paymentStatus==='paid'?'إكمال الحجز':'تحصيل الشيك'):$('#posPaid').checked?'تحصيل وحفظ':'حفظ بدون تحصيل';review.replaceChildren();
  let subtotal=0;for(const line of verified?.items||draft.items){const item=getCatalog().find(value=>value.id===line.id&&value.kind===line.kind),qty=Number(line.qty||1),unit=Number(line.unitPrice??item?.price??0),total=Number(line.lineTotal??unit*qty);subtotal+=total;const row=element('article',null,'cashier-review-line'),copy=element('div');copy.append(element('b',line.nameAr||item?.nameAr||line.id),element('small',qty+' × '+unit.toLocaleString('ar-EG')+' ج.م'));row.append(copy,element('strong',total.toLocaleString('ar-EG')+' ج.م'));review.append(row);}
  if(verified)$('#posTotal').textContent=Number(verified.total).toLocaleString('ar-EG')+' ج.م';const totals=element('div',null,'cashier-review-totals');const amounts=verified?[['قيمة البنود',verified.subtotal],['خصم يدوي',verified.manualDiscountAmount],['خصم الكوبون',verified.couponDiscountAmount],['استبدال الرصيد',verified.walletRedemptionAmount],['الإجمالي المستحق',verified.total]].map(([label,value])=>[label,Number(value||0).toLocaleString('ar-EG')+' ج.م']):[['قيمة البنود',subtotal.toLocaleString('ar-EG')+' ج.م'],['الإجمالي المعروض',$('#posTotal').textContent]];for(const [label,value]of amounts){const row=element('div');row.append(element('span',label),element('strong',value));totals.append(row);}review.append(totals,element('small',verified?'تمت مراجعة السعر من السيرفر':pricePreview.pending?'جاري مراجعة السعر النهائي…':pricePreview.error||'السيرفر يراجع السعر عند الحفظ.'));if(pricePreview.error){const retry=element('button','إعادة مراجعة السعر','small-button');retry.type='button';retry.onclick=()=>{pricePreview.scope='';renderReview();};review.append(retry);}
 }

 next.onclick=()=>{if(step===0&&!customerFields.hidden&&!birthDate.checkValidity()){birthDate.reportValidity();return;}const error=cashierStepError(step,getDraft(),validatePhone);if(error){feedback.textContent=error;if(step===0)customerMode(true);return;}showStep(step+1);};back.onclick=()=>showStep(step-1);
 newCustomer.onclick=()=>{searchVersion++;searchAction.disabled=false;next.disabled=false;if(!customerFields.hidden){customerMode(false);customerSearch.focus();return;}selectedPhone='';$('#posCustomer').value='';$('#posCustomer').dispatchEvent(new Event('change',{bubbles:true}));customerMode(true);$('#posFirstName').focus();renderCustomers();};
 customerSearch.oninput=()=>{searchVersion++;searchAction.disabled=false;next.disabled=false;customerRemoteRows=null;clearTimeout(customerTimer);if(searchCustomers&&!isOffline()){customerList.replaceChildren(element('p','جاري البحث في العملاء…'));customerTimer=setTimeout(()=>void loadCustomerPage(),300);}else{customerPages.hidden=true;renderCustomers();}};customerSearch.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();void search();}};searchAction.onclick=()=>void search();
 form.addEventListener('submit',event=>{if(!drawer.open)return;if(step===3&&previewOrder&&!getDraft().existingOrder&&!isOffline()&&(!pricePreview.data||pricePreview.scope!==priceScope()||pricePreview.pending)){event.preventDefault();event.stopImmediatePropagation();feedback.textContent=pricePreview.error||'انتظر مراجعة السعر من السيرفر';return;}if(step!==3){event.preventDefault();event.stopImmediatePropagation();next.click();return;}for(const gate of [0,2]){const error=cashierStepError(gate,getDraft(),validatePhone);if(error){event.preventDefault();event.stopImmediatePropagation();showStep(gate);if(gate===0)customerMode(true);feedback.textContent=error;break;}}},true);
 form.addEventListener('invalid',event=>{const index=sections.findIndex(section=>section.contains(event.target));if(index>=0){showStep(index);if(index===0)customerMode(true);}},true);
 form.addEventListener('input',()=>{if(step===3)renderReview();});form.addEventListener('change',()=>{if(step===3)renderReview();});
 function closeDrawer(){if(busy()){feedback.textContent='انتظر تأكيد الحفظ قبل الإغلاق';return;}drawer.close();}
 close.onclick=closeDrawer;drawer.addEventListener('cancel',event=>{if(busy())event.preventDefault();});drawer.addEventListener('close',()=>{searchVersion++;onClose?.();opener?.isConnected&&opener.focus();});
 const expenseForm=$('#expenseForm');let expenseDrawer;
 if(expenseForm){expenseDrawer=element('dialog',null,'editor-dialog cashier-side-dialog');expenseDrawer.id='cashierExpenseDrawer';expenseDrawer.setAttribute('aria-label','إضافة مصروف');const dismiss=element('button','×','dialog-close');dismiss.type='button';dismiss.setAttribute('aria-label','إغلاق المصروف');dismiss.onclick=()=>{if(!$('#expenseSubmit').disabled)expenseDrawer.close();};expenseDrawer.addEventListener('cancel',event=>{if($('#expenseSubmit').disabled)event.preventDefault();});const expenseArticle=expenseForm.closest('article'),expenseEntry=element('button','إضافة مصروف','small-button primary');expenseEntry.type='button';expenseEntry.id='cashierExpenseEntry';referenceButton(expenseEntry,'plus');const expenseLayout=expenseArticle.parentElement,expenseLog=$('#expenseFrom').closest('article'),expenseHeading=expenseLog.querySelector('.panel-head>div');expenseLayout.classList.add('cashier-expense-log');expenseHeading.classList.add('cashier-expense-log-heading');expenseHeading.append(expenseEntry);expenseEntry.onclick=async()=>{try{await onExpense();expenseDrawer.showModal();}catch(error){onError(error);}};expenseDrawer.append(dismiss,expenseArticle);$('.admin-main').append(expenseDrawer);const trigger=$('.transaction-actions [data-go="expenses"]');if(trigger){trigger.removeAttribute('data-go');trigger.onclick=async()=>{try{await onExpense();expenseDrawer.showModal();}catch(error){onError(error);}};}}
 function update(){if(disposed)return;decorateCashierShell();renderCustomers();const hasItems=Boolean(getDraft().items.length);if(hasItems&&!hadCartItems)selected.open=true;hadCartItems=hasItems;if(step===2)renderCatalog();if(step===1)renderProfile();if(step===3)renderReview();}
 return {open({at=0}={}){const startedAt=performance.now();opener=document.activeElement;onClose?.();customerRemoteRows=null;customerRemoteScope='';if(![...$('#posSectionFilter').options].some(o=>o.value==='all'))$('#posSectionFilter').add(new Option('كل الخدمات والباقات','all'));$('#posSectionFilter').value='service';$('#posCategoryFilter').value='all';showStep(at);next.disabled=false;update();if(!drawer.open)drawer.showModal();if(localPerformanceEnabled){const recordVisible=()=>recordLocalPerformance({kind:'interaction',name:'pos-invoice-drawer',phase:'visible',durationMs:performance.now()-startedAt});if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>requestAnimationFrame(recordVisible));else queueMicrotask(recordVisible);}},close(){if(drawer.open)drawer.close();},isOpen(){return drawer.open;},openExpense(){if(expenseDrawer&&!expenseDrawer.open)expenseDrawer.showModal();},closeExpense(){if(expenseDrawer?.open)expenseDrawer.close();},pricingTotal(){return pricePreview.scope===priceScope()?pricePreview.data?.total:null;},reset(){clearTimeout(priceTimer);priceVersion++;pricePreview={scope:'',data:null,pending:false,error:''};selectedPhone='';customerRemoteRows=null;clearTimeout(customerTimer);customerPages.hidden=true;customerSearch.value='';customerMode(false);showStep(0);},update,dispose(){disposed=true;clearTimeout(priceTimer);priceVersion++;searchVersion++;drawer.close();}};
}

export function decorateReceiptActions(root){
 if(!root)return;
 for(const button of root.querySelectorAll('button')){
  const action=button.dataset.bookingAction;
  const icon=button.hasAttribute('data-booking-pos')?'document':button.hasAttribute('data-reprint-booking')?'history':({confirmed:'check',rejected:'close',cancelled:'close',void:'close',refund:'history',checkout:'check',markPaid:'check',completed:'check',no_show:'user',arrived:'user'})[action]||'calendar';
  if(!button.querySelector('svg'))referenceButton(button,icon);
  button.classList.toggle('receipt-primary-action',['checkout','markPaid'].includes(action));
  button.classList.toggle('receipt-danger-action',['refund','void','cancelled','rejected'].includes(action));
 }
}
