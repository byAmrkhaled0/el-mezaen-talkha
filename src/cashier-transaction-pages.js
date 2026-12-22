import {createCursorPager} from './cursor-pager.js';
import {transactionCreatedDate,compareTransactionText} from '../functions/src/transaction-created-date.js';
import {renderWorkerNotificationIndicators} from './worker-notification-status.js';

export function mountTransactionPages({getPage,getBranch,offline,onRows,money,dateTime,paymentMethod,paymentLabel,getSession=()=>'',getWorkers,canNotifyWorker=()=>false,onOfflineRender}){
 const $=s=>document.querySelector(s),table=$('#cashierTransactionsTable');if(!table)return null;
 const period=$('#cashierTransactionScope');
 const isShift=()=>period?.value==='currentShift';
 let explicitScope=false, activeShiftId=null, resolvedSession=null, unsupportedSession=null;
 let automaticDate=transactionCreatedDate();
 function selectDefault() {
  if(!period||explicitScope)return;
  const session=getSession();
  period.value=resolvedSession===session&&activeShiftId&&!offline()&&unsupportedSession!==session?'currentShift':'date';
  if(date){
   date.disabled=isShift();
   if(date.value===automaticDate)date.value=transactionCreatedDate();
   automaticDate=transactionCreatedDate();
  }
 }
 const date=$('#cashierTransactionDate');if(date){date.value=transactionCreatedDate();date.max=date.value;}
 const pager=createCursorPager(({session,...options})=>getPage(options),{take:25,maxHistory:10000});
 let result=null,loading=false,error='',generation=0,timer,lastScope='',prepared=null,localPage=0,workerScope='';
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const context=()=>({branchId:getBranch(),search:$('#cashierTransactionSearch').value.trim().slice(0,80),source:$('#cashierTransactionType').value,paymentMethod:$('#cashierTransactionPayment').value,staffId:$('#cashierTransactionStaff').value,...(isShift()?{transactionScope:'currentShift'}:date?{createdDate:date.value}:{}),session:getSession()});
 const baseKey=({search,...scope})=>JSON.stringify(scope);
 const nameSearch=search=>Boolean(search)&&!/^(MZ|POS|TR)-/i.test(search)&&!/^[+0-9]/.test(search);
 const invalidate=()=>{if(prepared)prepared.cancelled=true;prepared=null;};
 function syncWorkers(rows=[]){
  if(!getWorkers)return;
  const select=$('#cashierTransactionStaff'),branch=getBranch(),scope=JSON.stringify([branch,getSession()]),same=scope===workerScope,selected=same?select.value:'all';
  const workers=new Map(same?[...select.options].filter(x=>x.value!=='all').map(x=>[x.value,x.textContent]):[]);
  for(const row of getWorkers())if(branch==='all'||row.branchId===branch||row.branchIds?.includes(branch))workers.set(row.id,row.nameAr||row.id);
  for(const row of rows)if(row.staffId)workers.set(row.staffId,row.staffNameAr||row.staffId);
  select.replaceChildren(...[['all','كل العاملين'],...workers].map(([id,name])=>{const option=document.createElement('option');option.value=id;option.textContent=name;return option;}));
  select.value=workers.has(selected)?selected:'all';workerScope=scope;
 }
 function render(){
  if(offline()&&!isShift())return false;if(!result&&!loading&&!error)return false;
  const rows=result?.items||[],offset=((result?.page||1)-1)*25;
  table.innerHTML=loading&&!result?'<tr><td colspan="8">جاري تحميل المعاملات…</td></tr>':rows.map((item,index)=>`<tr><td>${offset+index+1}</td><td><b>${esc(item.receiptNumber||item.code||item.id)}</b></td><td>${esc(dateTime(item.createdAt||(!date?item.bookingDate:'')))}</td><td>${esc(item.customerName||'عميل')}<small>${esc(item.staffNameAr||'')}</small></td><td><span class="status-pill">${item.source==='pos'?'شيك':'حجز'}</span></td><td>${esc(item.paymentMethod?paymentMethod(item.paymentMethod):paymentLabel(item.paymentStatus))}</td><td><b>${money(item.total)}</b></td><td><div class="transaction-row-actions"><button class="transaction-view-button" type="button" data-open-receipt="${esc(item.id)}" aria-label="&#1593;&#1585;&#1590; &#1575;&#1604;&#1593;&#1605;&#1604;&#1610;&#1577;" title="&#1593;&#1585;&#1590; &#1575;&#1604;&#1593;&#1605;&#1604;&#1610;&#1577;">&#9673;</button>${renderWorkerNotificationIndicators(item,{canNotify:canNotifyWorker(),escape:esc})}</div></td></tr>`).join('')||`<tr><td colspan="8">${error?'تعذر تحميل المعاملات. استخدم إعادة المحاولة.':isShift()?(result?.hasMore?'لا نتائج مطابقة هنا. تابع البحث بالصفحة التالية.':result?.shiftId?'لا توجد شيكات مطابقة في الوردية الحالية.':'لا توجد وردية مفتوحة لهذا الفرع.'):'لا توجد معاملات مطابقة لتاريخ الإنشاء والفلاتر المختارة.'}</td></tr>`;
  const prefix=isShift()?'الوردية الحالية — ':date?`تاريخ الإنشاء ${date.value} — `:'';
  $('#cashierTransactionsCount').textContent=prefix+(error||result?.warning||(loading&&prepared?'جاري تجهيز بحث الاسم من صفحات التاريخ المختار…':`${rows.length} عملية في الصفحة الحالية — الإجماليات من تقارير الفرع`));
  $('#cashierTransactionsPage').textContent=loading?'جاري التحميل…':`صفحة ${result?.page||1}`;
  $('#cashierTransactionsPrev').disabled=loading||!result?.canPrevious;
  $('#cashierTransactionsNext').textContent=error?'إعادة المحاولة':'التالي';$('#cashierTransactionsNext').disabled=loading||(!error&&!result?.canNext);
  return true;
 }
 async function prepareName(scope){
  const key=baseKey(scope);if(prepared?.key===key)return prepared.promise;
  invalidate();const entry={key,cancelled:false,promise:null};prepared=entry;render();
  entry.promise=(async()=>{
   const rows=[],ids=new Set(),cursors=new Set();let cursor,skip=0;
   do{
    const {session,search,...options}=scope;
    const page=await getPage({...options,search:'',take:25,skip,cursor});
    if(entry.cancelled||baseKey(context())!==key||offline())return null;
    if(page.compatibility||page.take!==25||page.createdDate!==scope.createdDate||page.hasMore&&!page.nextCursor)throw Error('تعذر تأكيد اكتمال نتائج التاريخ المختار. أعد المحاولة.');
    for(const row of page.items||[]){if(ids.has(row.id))throw Error('تكررت صفحة أثناء البحث؛ أعد المحاولة.');ids.add(row.id);rows.push(row);}
    cursor=page.nextCursor;if(cursor&&cursors.has(cursor))throw Error('تعذر متابعة صفحات البحث.');if(cursor)cursors.add(cursor);skip+=25;
   }while(cursor);
   return rows;
  })().catch(error=>{if(prepared===entry)prepared=null;throw error;});
  return entry.promise;
 }
 async function load(direction='reset'){
  clearTimeout(timer);
  selectDefault();
  syncWorkers();if(offline()){
   invalidate();
   if(isShift()){generation++;result=null;loading=false;error='عرض الوردية الحالية يحتاج اتصالًا';render();}
   else onOfflineRender?.();
   return;
  }
  if(date){date.max=transactionCreatedDate();if(!date.value)date.value=date.max;}
  const scope=context(),scopeKey=JSON.stringify(scope);if(scopeKey!==lastScope){result=null;lastScope=scopeKey;}
  const stamp=++generation;loading=true;error='';render();
  const current=()=>stamp===generation&&scopeKey===JSON.stringify(context())&&!offline();
  try{
   let value;
   if(date&&!isShift()&&nameSearch(scope.search)){
    const rows=await prepareName(scope);if(!rows||!current())return;
    const matches=rows.filter(row=>typeof row.customerName==='string'&&compareTransactionText(row.customerName,scope.search)>=0&&compareTransactionText(row.customerName,scope.search+'\uf8ff')<=0).sort((a,b)=>compareTransactionText(a.customerName,b.customerName)||compareTransactionText(a.id,b.id));
    localPage=direction==='next'?localPage+1:direction==='previous'?localPage-1:0;localPage=Math.max(0,Math.min(localPage,Math.max(0,Math.ceil(matches.length/25)-1)));
    value={items:matches.slice(localPage*25,(localPage+1)*25),page:localPage+1,canPrevious:localPage>0,canNext:(localPage+1)*25<matches.length};
   }else{invalidate();value=await pager[direction](scope);}
   if(!current()||!value)return;result=value;syncWorkers(value.items||[]);onRows(value.items||[]);
  }catch(e){
   if(current()&&!explicitScope&&isShift()&&e.code==='SHIFT_SCOPE_UNSUPPORTED'){
    unsupportedSession=getSession();
    result=null;
    return load();
   }
   if(current())error=e.message||'تعذر تحميل الصفحة';
  }
  finally{if(current()){loading=false;render();}}
 }
 const reset=()=>{generation++;result=null;loading=true;localPage=0;clearTimeout(timer);if(prepared?.key!==baseKey(context()))invalidate();if(offline()){void load();return;}render();timer=setTimeout(()=>void load(),300);};
 for(const id of ['cashierTransactionSearch','cashierTransactionType','cashierTransactionPayment','cashierTransactionStaff','cashierTransactionDate']){
  const input=$('#'+id);input?.addEventListener(id==='cashierTransactionSearch'?'input':'change',()=>{if(input===date)explicitScope=true;reset();});
 }
 if(period)period.addEventListener('change',()=>{explicitScope=true;if(date)date.disabled=isShift();reset();});
 $('#cashierTransactionsToday')?.addEventListener('click',()=>{explicitScope=true;if(period)period.value='date';date.disabled=false;date.value=transactionCreatedDate();reset();});
 $('#cashierTransactionsPrev').addEventListener('click',()=>void load('previous'));
 $('#cashierTransactionsNext').addEventListener('click',()=>void load(error?'reset':'next'));
 $('#cashierTransactionSearch').placeholder='بداية اسم العميل، موبايل كامل أو رقم الشيك';
 return {
  render,
  load:(direction='reset', shiftId=undefined)=>{
   if(shiftId!==undefined){activeShiftId=shiftId;resolvedSession=getSession();}
   if(direction==='reset')invalidate();
   return load(direction);
  },
  refreshShift:shiftId=>{
   if(resolvedSession!==getSession()||shiftId===activeShiftId)return;
   activeShiftId=shiftId;
   if(isShift()||(!explicitScope&&unsupportedSession!==resolvedSession)){result=null;void load();}
  },
  find:id=>result?.items?.find(item=>item.id===id),
  updateRow:(id,update)=>{const row=result?.items?.find(item=>item.id===id);if(!row)return false;update(row);render();return true;}
 };
}
