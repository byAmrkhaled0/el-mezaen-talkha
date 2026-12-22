import {parsePage,encodeCursor,decodeCursor} from './cursor-pagination.js';
import {compareTransactionText,transactionDayBounds} from './transaction-created-date.js';
const shiftPrefix = (branchId,shiftId) => `${branchId}:${shiftId}:`;
export const bookingCreationShiftKey = (branchId,shiftId,epochMs,code) =>
 `${shiftPrefix(branchId,shiftId)}${String(epochMs).padStart(15,'0')}:${code}`;

async function shiftPage(db,cleanDoc,normalizePhone,data,branchId,shiftId,identity,filters) {
 const {take,skip,cursor,search,source,method,staffId}=filters;
 if(!identity?.uid||!branchId||data.createdDate!==undefined)throw Error('INVALID_PAGE');
 const empty={items:[],take,skip,hasMore:false,nextCursor:null,transactionScope:'currentShift',shiftId:shiftId||null};
 if(!shiftId){
  if(cursor)throw Error('INVALID_CURSOR');
  return empty;
 }
 if(source==='booking')return empty;
 const prefix=shiftPrefix(branchId,shiftId);
 const scope=JSON.stringify(['currentShift',branchId,shiftId,identity,search,source,method,staffId]);
 const byCode=/^(MZ|POS|TR)-/i.test(search);
 const phone=search&&!byCode&&/^[+0-9]/.test(search)?normalizePhone(search):null;
 const needsFilter=Boolean(search)||method!=='all'||staffId!=='all';
 const scanLimit=needsFilter?100:take;
 // The key is unique and includes the branch and creation order. One field can
 // handle range, ordering and cursor without a new composite per filter.
 let q=db.collection('bookings').where('creationShiftKey','>=',prefix).where('creationShiftKey','<',prefix+'\uf8ff').orderBy('creationShiftKey','desc');
 if(cursor){
  const token=decodeCursor(cursor,scope);
  if(typeof token.value!=='string'||!token.value.startsWith(prefix))throw Error('INVALID_CURSOR');
  q=q.startAfter(token.value);
 }
 const snapshot=await q.limit(scanLimit+1).get();
 const items=[];
 let lastScanned,hasMore=false;
 for(const doc of snapshot.docs){
  if(items.length===take||lastScanned&&doc===snapshot.docs[scanLimit]){hasMore=true;break;}
  const row=doc.data();
  lastScanned=doc;
  if(row.branchId!==branchId||row.source!=='pos'||!row.creationShiftKey?.startsWith(prefix))continue;
  if(method!=='all'&&row.paymentMethod!==method||staffId!=='all'&&row.staffId!==staffId)continue;
  if(search){
   const name=row.customerName||'';
   if(byCode?row.code!==search.toUpperCase():phone?row.phone!==phone:
     compareTransactionText(name,search)<0||compareTransactionText(name,search+'\uf8ff')>0)continue;
  }
  items.push(cleanDoc(doc));
 }
 return {...empty,items,hasMore,nextCursor:hasMore?encodeCursor(scope,lastScanned,lastScanned.data().creationShiftKey):null};
}

export function bookingPages({db,HttpsError,Timestamp,cleanDoc,normalizePhone}){
 return async function read(data,branches,identity,shiftId){
 try{
 const dated=data.createdDate!==undefined, shifted=data.transactionScope==="currentShift";
 const {take,skip,cursor}=parsePage(data,dated||shifted?25:100),search=String(data.search||'').trim().slice(0,80),source=data.source||'all',method=data.paymentMethod||'all',staffId=data.staffId||'all';
 if(!['all','pos','booking'].includes(source)||!['all','cash','card','vodafone_cash','instapay','other'].includes(method)||!/^[-_A-Za-z0-9]{1,100}$/.test(staffId))throw Error('INVALID_PAGE');
 if(data.transactionScope!==undefined&&!shifted)throw Error('INVALID_PAGE');
 if(shifted){
  if(branches.length!==1)throw Error('INVALID_PAGE');
  return await shiftPage(db,cleanDoc,normalizePhone,data,branches[0],shiftId,identity,{take,skip,cursor,search,source,method,staffId});
 }
 let query=db.collection('bookings');if(branches.length)query=query.where('branchId','in',branches);
 if(dated){if(!identity?.uid)throw Error('INVALID_PAGE');const {start,end}=transactionDayBounds(data.createdDate);query=query.where('createdAt','>=',Timestamp.fromMillis(start)).where('createdAt','<',Timestamp.fromMillis(end));}
 if(source==='pos')query=query.where('source','==','pos');if(source==='booking')query=query.where('source','in',['website','admin','booking','manual','branch']);
 if(method!=='all')query=query.where('paymentMethod','==',method);if(staffId!=='all')query=query.where('staffId','==',staffId);
 let field='createdAt',order='desc';
 if(search){if(/^(MZ|POS|TR)-/i.test(search))query=query.where('code','==',search.toUpperCase());else if(/^[+0-9]/.test(search)){query=query.where('phone','==',normalizePhone(search));}else{field='customerName';order='asc';query=query.where(field,'>=',search).where(field,'<=',search+'\uf8ff');}}
 // Dated name searches prepare complete date-scoped pages in the POS controller.
 // Never silently execute an unsupported two-range/name cursor query.
 if(dated&&field==='customerName')throw Error('INVALID_PAGE');
 const scope=JSON.stringify([branches,search,source,method,staffId,field,...(dated?[data.createdDate,identity]:[])]);query=query.orderBy(field,order).orderBy('__name__',order);
 if(cursor){const token=decodeCursor(cursor,scope);if(field==='createdAt'&&(!Array.isArray(token.value)||token.value[0]<-62135596800||token.value[0]>253402300799||token.value[1]<0||token.value[1]>=1e9))throw Error('INVALID_CURSOR');query=query.startAfter(field==='createdAt'?new Timestamp(...token.value):token.value,token.id);}
 const snapshot=await query.limit(take+1).get(),docs=snapshot.docs.slice(0,take),last=docs.at(-1),more=snapshot.size>take;
 const value=last?last.data()[field]:null;
 return {items:docs.map(cleanDoc),take,skip,hasMore:more,nextCursor:more?encodeCursor(scope,last,field==='createdAt'?[value.seconds,value.nanoseconds]:value):null,...(dated?{createdDate:data.createdDate}:{})};
 }catch(error){if(error instanceof HttpsError)throw error;if(['INVALID_PAGE','INVALID_CURSOR','CURSOR_REQUIRED'].includes(error.message)||error.message==='INVALID_PHONE')throw new HttpsError('invalid-argument','بيانات الصفحة أو رقم الموبايل غير صحيحة');throw error;}
 };
}
