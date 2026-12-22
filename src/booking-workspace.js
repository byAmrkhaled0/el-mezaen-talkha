import {buildCalendarTimeline,groupCalendarBookings} from './booking-workspace-layout.js';

export function mountBookingWorkspace({getContext,getPage,loadCalendar,renderCalendar,formatDate,formatTime,escapeHtml,money,branchLabel,statusLabel,paymentLabel,cairoDateKey}){
 const $=selector=>document.querySelector(selector);
 const calendar=$('#bookingCalendar'),history=$('#bookingWorkspaceHistory'),status=$('#bookingWorkspaceStatus'),query=$('#calendarSearch');
 const branch=$('#calendarBranchFilter'),worker=$('#calendarStaffFilter'),date=$('#calendarDate'),range=$('#calendarView');
 const views=$('#bookingWorkspaceViews'),summary=$('#bookingWorkspaceSummary'),filterState=$('#bookingWorkspaceFilterState');
 let mode='schedule',version=0,timer,rows=[],trail=[],cursor=null,next=null,loadedScope='',selectedDay='',session='',scrollScope='';
 const requests=new Map();
 const historyScope=()=>JSON.stringify([getContext(),branch.value,worker.value,query.value.trim()]);
 const isActive=()=>Boolean(getContext());
 const text=escapeHtml;
 const historyEmptyState=(title,detail)=>`<div class="booking-history-empty" role="status"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></svg><strong>${title}</strong><small>${detail}</small></div>`;

 function showFilters(){
  const filters=[branch,worker,...(mode==='history'?[]:[$('#calendarPaymentFilter'),$('#calendarMobileStatus')])];
  const active=filters.filter(input=>input.value&&input.value!=='all').map(input=>input.selectedOptions?.[0]?.textContent||input.value);
  filterState.textContent=active.join(' · ');
 }

 function setMode(value){
  const leaving=mode!==value;
  mode=value;
  showFilters();
  if(leaving&&mode!=='history'){version++;clearTimeout(timer);loadedScope='';rows=[];}
  for(const button of views.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.workspaceView===mode));
  const historic=mode==='history';
  history.hidden=!historic;calendar.hidden=historic;summary.hidden=historic;
  $('#bookingWorkspaceDay').hidden=historic;
  for(const filter of ['#calendarPaymentFilter','#calendarMobileStatus','#calendarView'])$(filter).disabled=historic;
  if(historic){
   status.textContent='السجل يدعم الاسم من بدايته أو رقم الموبايل أو كود الحجز، مع الفرع والعامل. التاريخ والحالة والدفع متاحين في الجدول والقائمة.';
   if(leaving)history.innerHTML=historyEmptyState('ابحث في سجل الحجوزات','اكتب اسم العميل أو رقم الهاتف أو كود الحجز لعرض النتائج.');
  } else renderCalendar();
 }
 function clearHistory(){
  showFilters();
  version++;clearTimeout(timer);loadedScope='';rows=[];next=null;trail=[];cursor=null;
   history.innerHTML=historyEmptyState('ابحث في سجل الحجوزات','اكتب اسم العميل أو رقم الهاتف أو كود الحجز لعرض النتائج.');
 }
 async function search(target=null,previous=[]){
  if(mode!=='history'||!isActive())return;
  checkContext();
  clearTimeout(timer);
  const search=query.value.trim();
  if(search.length<2){clearHistory();return;}
  const scope=historyScope(),stamp=++version,key=JSON.stringify([scope,target]);
  const current=()=>mode==='history'&&stamp===version&&scope===historyScope();
  let request=requests.get(key);
  if(!request){
   const payload={branchId:branch.value||'all',staffId:worker.value||'all',source:'booking',search,take:25,...(target?{cursor:target}:{})};
   request=Promise.resolve().then(()=>getPage(payload));
   requests.set(key,request);
  }
  rows=[];loadedScope='';
  history.textContent='جارٍ البحث في السجل…';
  try{
   const page=await request;
   if(!current())return;
   rows=page.items;loadedScope=scope;cursor=target;trail=previous;next=page.hasMore?page.nextCursor:null;
   history.innerHTML=(rows.map(row=>`<article class="booking-workspace-history-row">
    <div><b>${text(row.customerName||'عميل')}</b><small>${text(row.code||row.id)} · ${text(row.phone||'')}</small>
    <span>${text(formatDate(row.bookingDate))} · ${text(formatTime(row.bookingTime))}</span>
    <small>${text(branchLabel(row.branchId))} · ${text(row.staffNameAr||'—')} · ${text(statusLabel(row.status))} · ${text(paymentLabel(row.paymentStatus))}</small></div>
    <div><button type="button" data-calendar-booking="${text(row.id)}">التفاصيل</button>${row.bookingDate?`<button type="button" data-workspace-original="${text(row.id)}">فتح في الجدول</button>`:''}</div></article>`).join('')||historyEmptyState('لا توجد حجوزات مطابقة','غيّر عبارة البحث أو الفرع أو العامل ثم حاول مرة أخرى.'))+
    `<div class="booking-workspace-pager">${trail.length?'<button type="button" data-workspace-prev>السابق</button>':''}${next?'<button type="button" data-workspace-next>التالي</button>':''}</div>`;
  }catch{
   if(current())history.innerHTML='<p>تعذّر تحميل السجل. راجع الاتصال أو الفلاتر.</p><button type="button" data-workspace-retry>إعادة المحاولة</button>';
  }finally{if(requests.get(key)===request)requests.delete(key);}
 }
 const find=id=>mode==='history'&&loadedScope===historyScope()?rows.find(row=>row.id===id):undefined;
 views.addEventListener('click',event=>{
  const value=event.target.closest('[data-workspace-view]')?.dataset.workspaceView;
  if(value)setMode(value);
 });
 function openSearch(){
  setMode('history');
  void search();
 }
 $('#bookingWorkspaceSearch').onclick=openSearch;
 query.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();openSearch();}});
 query.addEventListener('input',()=>{
  if(mode!=='history')return;
  clearHistory();
  timer=setTimeout(()=>void search(),280);
 });
 for(const input of [branch,worker])input.addEventListener('change',()=>{
  if(mode==='history'){clearHistory();void search();}
 });
 history.addEventListener('click',async event=>{
  if(event.target.closest('[data-workspace-next]')&&next)return search(next,[...trail,cursor]);
  if(event.target.closest('[data-workspace-prev]')&&trail.length)return search(trail.at(-1),trail.slice(0,-1));
  if(event.target.closest('[data-workspace-retry]'))return search();
  const id=event.target.closest('[data-workspace-original]')?.dataset.workspaceOriginal,row=find(id),identity=getContext();
  if(!row)return;
  branch.value=row.branchId;date.value=row.bookingDate;range.value='day';query.value='';
  selectedDay=row.staffId||'all';
  setMode('schedule');
  await loadCalendar();
  if(identity!==getContext()||mode!=='schedule'||date.value!==row.bookingDate||branch.value!==row.branchId)return;
  if(![...worker.options].some(option=>option.value===selectedDay))worker.append(new Option(row.staffNameAr||selectedDay,selectedDay));
  worker.value=selectedDay;
  renderCalendar();
 });
 $('#bookingWorkspaceDay').addEventListener('click',event=>{
  const shift=event.target.closest('[data-workspace-day]')?.dataset.workspaceDay;
  if(!shift)return;
  const day=new Date((date.value||cairoDateKey())+'T12:00:00Z');
  day.setUTCDate(day.getUTCDate()+Number(shift));
  date.value=day.toISOString().slice(0,10);
  void loadCalendar();
 });
 $('#bookingWorkspaceReset').onclick=()=>{
  query.value='';worker.value='all';$('#calendarPaymentFilter').value='all';$('#calendarMobileStatus').value='all';
  if(mode==='history')clearHistory();else renderCalendar();
 };
 function checkContext(){
  const value=getContext();
  if(value===session)return;
  session=value;
  clearHistory();
  if(!value)summary.replaceChildren();
 }
 const compactPageSize=24;
 let compactGroups=[],compactCard,compactScope='',openGroup=null,visibleCount=compactPageSize;
 function groupCards(group,first=0){
  return group.rows.slice(first,visibleCount).map(row=>compactCard(row,true)).join('');
 }
 function moreButton(group){
  return visibleCount<group.rows.length?`<button type="button" class="small-button" data-compact-more>عرض المزيد (${group.rows.length-visibleCount})</button>`:'';
 }
 calendar.addEventListener('toggle',event=>{
  const entry=event.target;
  if(!entry.matches?.('[data-compact-worker]')||!calendar.contains(entry))return;
  const group=compactGroups[Number(entry.dataset.compactWorker)];
  if(!group)return;
  const target=entry.querySelector('[data-compact-cards]');
  if(!entry.open){
   target.replaceChildren();
   if(openGroup===group.key){openGroup=null;visibleCount=compactPageSize;}
   return;
  }
  if(openGroup!==group.key){openGroup=group.key;visibleCount=compactPageSize;}
  if(!target.firstChild)target.innerHTML=groupCards(group)+moreButton(group);
 },true);
 calendar.addEventListener('click',event=>{
  const button=event.target.closest('[data-compact-more]');
  if(!button)return;
  const entry=button.closest('[data-compact-worker]'),group=compactGroups[Number(entry.dataset.compactWorker)];
  if(!group||!entry.open)return;
  const first=visibleCount;
  visibleCount+=compactPageSize;
  button.insertAdjacentHTML('beforebegin',groupCards(group,first));
  if(visibleCount>=group.rows.length){
   const last=button.previousElementSibling;
   last?.querySelector('[data-calendar-booking]')?.focus();
   button.remove();
  }else button.textContent=`عرض المزيد (${group.rows.length-visibleCount})`;
 });

 function renderCompact(rows,staff,card){
  const scope=JSON.stringify([getContext(),branch.value,date.value,worker.value]);
  compactGroups=groupCalendarBookings(rows,staff);
  compactCard=card;
  if(scope!==compactScope){compactScope=scope;openGroup=null;visibleCount=compactPageSize;}
  if(openGroup&&!compactGroups.some(group=>group.key===openGroup)){openGroup=null;visibleCount=compactPageSize;}
  calendar.innerHTML=`<div class="booking-compact-workers">${compactGroups.map((group,index)=>{
   const expanded=group.key===openGroup;
   return `<details name="calendar-worker" data-native-disclosure data-compact-worker="${index}" ${expanded?'open':''}>
    <summary><strong>${text(group.name||'بدون عامل')}</strong><small>${text(branchLabel(group.branch))}</small><b>${group.rows.length} حجز</b></summary>
    <div data-compact-cards>${expanded?groupCards(group)+moreButton(group):''}</div></details>`;
  }).join('')||'<p class="booking-board-empty">لا توجد حجوزات في العرض الحالي.</p>'}</div>`;
 }
 function render(rows,data,card,mobile){
  checkContext();
  showFilters();
  if(mode==='history')return true;
  const filtered=rows.filter(row=>mode!=='daily'||row.bookingDate===date.value);
  const loaded=data.from===date.value;
  status.textContent=(loaded?`${filtered.length} حجز في العرض الحالي`:'جارٍ تحميل الحجوزات…')+
   (data.bookingsLimited||data.rosterLimited?' · العرض وصل للحد الأقصى، ضيّق نطاق البحث.':'');
  const groups=[['pending'],['confirmed','arrived'],['completed'],['cancelled','rejected'],['no_show']];
  summary.innerHTML=loaded?groups.map(group=>{
   const entries=filtered.filter(row=>group.includes(row.status));
   return `<div><small>${text(statusLabel(group[0]))}</small><b>${entries.length}</b><small>${money(entries.reduce((sum,row)=>sum+Number(row.total||0),0))}</small></div>`;
  }).join(''):'';
  if(!loaded){calendar.replaceChildren();return true;}
  const staff=data.staff||[];
  const dayView=mode==='schedule'&&range.value!=='week';
  const rosterSize=staff.reduce((count,member)=>count+(member.branchIds||[]).filter(id=>branch.value==='all'||id===branch.value).length,0);
  if(dayView&&worker.value==='all'&&(rosterSize>8||new Set(filtered.map(row=>row.staffId)).size>8)){
   renderCompact(filtered,staff,card);
   return true;
  }
  if(mode==='daily'||mobile){
   calendar.classList.add('booking-calendar-list');
   calendar.innerHTML=[...filtered].sort((a,b)=>(a.bookingDate||'').localeCompare(b.bookingDate||'')||(a.bookingTime||'').localeCompare(b.bookingTime||'')).map(row=>card(row,true)).join('')||'<p class="booking-board-empty">لا توجد حجوزات في العرض الحالي.</p>';
   return true;
  }
  if(range.value==='week')return false;
  const timeline=buildCalendarTimeline(filtered,data.staff||[],data.schedule||[],date.value,branch.value,worker.value);
  if(timeline.columns.some(column=>column.tracks>3)){
   renderCompact(filtered,staff,card);
   return true;
  }
  if(!timeline.columns.length||timeline.end<=timeline.start){
   calendar.innerHTML=filtered.map(row=>card(row,false)).join('')||'<p class="booking-board-empty">لا توجد مواعيد أو ساعات عمل مهيأة لهذا العرض.</p>';
   return true;
  }
  const label=minute=>formatTime(String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0'));
  const pxPerMinute=1.25;
  const markers=[];
  for(let minute=timeline.start;minute<timeline.end;minute+=60)markers.push(`<span style="--top:${(minute-timeline.start)*pxPerMinute}px">${text(label(minute))}</span>`);
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
  const [h,m]=clock.split(':').map(Number),now=h*60+m,near=date.value===cairoDateKey()&&now>=timeline.start&&now<timeline.end;
  const key=JSON.stringify([getContext(),date.value,branch.value]);
  const previousScroll=calendar.querySelector('.booking-timeline-scroll');
  const restore=key===scrollScope&&previousScroll?[previousScroll.scrollTop,previousScroll.scrollLeft]:null;
  calendar.innerHTML=`<div class="booking-timeline-scroll" tabindex="0" aria-label="جدول العاملين حسب الوقت"><div class="booking-timeline" style="--columns:${timeline.columns.map(column=>`minmax(${Math.max(178,column.tracks*92)}px,1fr)`).join(' ')};--height:${(timeline.end-timeline.start)*pxPerMinute}px">
   <section class="booking-timeline-axis"><header>الوقت</header><div>${markers.join('')}</div></section>
   ${timeline.columns.map(column=>`<section class="booking-timeline-worker"><header>${text(column.name||'بدون عامل')}<small>${text(branchLabel(column.branch))}${column.off?' · غير متاح':''}</small></header><div class="booking-timeline-track">
   ${!column.off&&column.start!==null&&column.end>column.start?`<div class="booking-timeline-hours" style="--top:${(column.start-timeline.start)*pxPerMinute}px;--span:${(column.end-column.start)*pxPerMinute}px"></div>`:''}
   ${near?`<i class="booking-timeline-now" style="--top:${(now-timeline.start)*pxPerMinute}px" aria-hidden="true"></i>`:''}
   ${column.items.map(({row,start,duration,track})=>`<button type="button" class="booking-timeline-event" data-calendar-booking="${text(row.id)}" data-state="${text(row.status)}" data-short="${(duration||0)<25}" style="--top:${(start-timeline.start)*pxPerMinute}px;--span:${Math.max(44,(duration||0)*pxPerMinute)}px;--actual:${(duration||0)*pxPerMinute}px;--left:${track*100/column.tracks}%;--width:${100/column.tracks}%" title="${text([row.customerName||'\u0639\u0645\u064a\u0644',formatTime(row.bookingTime),duration?String(duration)+' \u062f':'',statusLabel(row.status),...(row.serviceNamesAr||[])].filter(Boolean).join(' \u00b7 '))}" aria-label="${text([row.customerName||'\u0639\u0645\u064a\u0644',formatTime(row.bookingTime),duration?String(duration)+' \u062f':'',statusLabel(row.status),...(row.serviceNamesAr||[])].filter(Boolean).join(' \u00b7 '))}"><b>${text(row.customerName||'عميل')}</b><small>${text(formatTime(row.bookingTime))}${duration?` · ${duration} د`:''} · ${text(statusLabel(row.status))}</small><span>${text((row.serviceNamesAr||[]).join(' + '))}</span></button>`).join('')}</div></section>`).join('')}
   </div></div>${timeline.unscheduled.map(row=>card(row,false)).join('')}`;
  const scroller=calendar.querySelector('.booking-timeline-scroll');
  if(scroller){
   if(restore){[scroller.scrollTop,scroller.scrollLeft]=restore;}
   else if(near)scroller.scrollTop=Math.max(0,(now-timeline.start-45)*pxPerMinute);
   scrollScope=key;
  }
  return true;
 }
 return {render,find,checkContext,isHistory:()=>mode==='history',setMode,showStatus(value){if(mode!=='history')status.textContent=value;}};
}
