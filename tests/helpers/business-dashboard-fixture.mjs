import fs from 'node:fs';
import vm from 'node:vm';
import {calculatePayroll,calculateRevenueBreakdown,nextMonthKey,isValidDateKey} from '../../functions/src/core.js';
import {effectivePermissions,branchAllowed} from '../../functions/src/authorization.js';
import {monthLedgerPages} from '../../functions/src/month-ledger-pages.js';

export const currentSource=fs.readFileSync(new URL('../../functions/src/index.js',import.meta.url),'utf8');
export function sourceFunction(source,name){
 const m=new RegExp('(?:async )?function '+name+'\\(').exec(source);if(!m)throw Error('Missing '+name);
 const lineEnd=source.indexOf('\n',m.index),line=source.slice(m.index,lineEnd);
 return line.endsWith('}')?line:source.slice(m.index,source.indexOf('\n}',m.index)+2);
}
const field=(row,key)=>key==='__name__'?row.id:key.split('.').reduce((a,k)=>a?.[k],row);
export const fixtureData=(n=0)=>{
 const data={users:[],staff:[],revenueLedger:[],inventoryItems:[],expenses:[],drinks:[],payrollPayments:[],reviews:[],bookings:[]};
 for(const branchId of ['talkha','mashaya']){
  data.staff.push({id:'worker-'+branchId,branchIds:[branchId],nameAr:'Worker',baseSalary:1000,monthlyTarget:10000,targetBonusPercent:10,active:true});
  data.inventoryItems.push({id:branchId+'-p',branchId,category:'product',nameAr:'Product',costPrice:10,stockQty:4,minStock:5,active:true},{id:branchId+'-s',branchId,category:'supply',nameAr:'Supply',costPrice:3,stockQty:10,minStock:2,active:true},{id:branchId+'-d',branchId,category:'drink',costPrice:100,stockQty:100});
  data.expenses.push({id:branchId+'-purchase',branchId,dateKey:'2026-11-18',category:'inventory',amount:500},{id:branchId+'-expense',branchId,dateKey:'2026-11-18',category:'other',amount:90},{id:branchId+'-old',branchId,dateKey:'2026-10-18',category:'inventory',amount:900});
  data.drinks.push({id:branchId+'-drink',branchId,nameAr:'Drink',active:true});
  for(let i=0;i<n;i++)data.revenueLedger.push({id:branchId+'-'+String(i).padStart(5,'0'),branchId,dateKey:'2026-11-18',staffId:'worker-'+branchId,amount:100,workerBreakdown:{['worker-'+branchId]:100},revenueBreakdown:{services:100,drinks:0,products:0}});
 }
 return data;
};
export function businessFixture({source=currentSource,n=0,data=fixtureData(n),role='admin',branchId='talkha',permissions,branches=[branchId]}={}){
 const effective=permissions??[...effectivePermissions(role)];
 if(!(data.users||[]).some(row=>row.id==='u1'))data.users=[...(data.users||[]),{id:'u1',role,active:true,branchIds:[...branches],permissions:[...effective]}];
 const calls=[];let liveDisabled=false;
 class HttpsError extends Error{constructor(code,message){super(message);this.code=code}}
 const snap=(row,projection)=>({id:row.id,exists:true,ref:{path:'revenueLedger/'+row.id},data:()=>projection?Object.fromEntries(projection.filter(k=>k in row).map(k=>[k,row[k]])):{...row}});
 class Query{
  constructor(name,filters=[],orders=[],projection=null,take=Infinity,cursor=null){Object.assign(this,{name,filters,orders,projection,take,cursor})}
  copy(v){return Object.assign(new Query(this.name),this,v)}
  where(...filter){return this.copy({filters:[...this.filters,filter]})}
  orderBy(k,d='asc'){return this.copy({orders:[...this.orders,[k,d]]})}
  select(...projection){return this.copy({projection})}
  limit(take){return this.copy({take})}
  startAfter(cursor){for(const [k]of this.orders)if(k!=='__name__'&&!(k in cursor.data()))throw Error('Cursor field missing: '+k);return this.copy({cursor})}
  rows(){let rows=(data[this.name]||[]).filter(row=>this.filters.every(([k,op,v])=>{const x=field(row,k);return op==='=='?x===v:op==='>='?x>=v:op==='<'?x<v:op==='array-contains'?x?.includes(v):false}));
   const compare=(a,b)=>{for(const[k,d]of this.orders){const x=field(a,k),y=field(b,k);if(x!==y)return (x<y?-1:1)*(d==='desc'?-1:1)}return 0};rows.sort(compare);
   if(this.cursor){const row=(data[this.name]||[]).find(x=>x.id===this.cursor.id);rows=rows.filter(x=>compare(x,row)>0)}return rows.slice(0,this.take)}
  async get(){const rows=this.rows();calls.push({kind:'query',collection:this.name,documents:rows.length});return {docs:rows.map(x=>snap(x,this.projection))}}
  aggregate(fields){return {get:async()=>{const rows=this.rows();calls.push({kind:'aggregate',collection:this.name,documents:1});return {data:()=>Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f.kind==='count'?rows.length:rows.reduce((a,row)=>a+Number(field(row,f.field)||0),0)]))}}}}
 }
 const db={collection:name=>new Query(name),doc:path=>({path,async get(){const [name,id]=path.split('/');const row=(data[name]||[]).find(x=>x.id===id);calls.push({kind:'document',collection:name,documents:row?1:0});return row?snap(row):{exists:false,data:()=>undefined}}}),runTransaction:async fn=>fn({get:q=>q.get()}),getAll:async(...refs)=>{const actual=refs.filter(x=>x.path);calls.push({kind:'getAll',collection:'bookings',documents:actual.length});return actual.map(ref=>{const row=(data.bookings||[]).find(x=>x.id===ref.path.split('/')[1]);return row?snap(row):{exists:false}})}};
 const request={auth:{uid:'u1',token:{role,branchIds:branches,permissions:effective,auth_time:100}},data:{month:'2026-11',branchId}};
 const c={db,HttpsError,ADMIN_ROLES:['admin','manager','cashier','worker','media'],effectivePermissions,branchAllowed,calculatePayroll,calculateRevenueBreakdown,nextMonthKey,isValidDateKey,monthLedgerPages,FieldPath:{documentId:()=> '__name__'},AggregateField:{sum:field=>({kind:'sum',field}),count:()=>({kind:'count'})},cleanDoc:d=>({id:d.id,...d.data()}),businessDateParts:()=>({month:'2026-11'}),onCall:(_,fn)=>fn,adminOptions:{},linkedStaffId:async()=> 'worker',testAuth:{getAuth:()=>({getUser:async()=>({disabled:liveDisabled,customClaims:request.auth.token})})}};
 const names=['requireRole','permissionsFor','hasPermission','branchesFor','selectedReadBranches','canAccessBranch','requireBranchAccess','requirePermission','requireLiveStaff','itemInAllowedBranch','sanitizeText','scopedQueries','scopedArrayQueries','scopedRows','aggregateScoped','scopedPayrollPayment'];
 let functions=names.map(name=>sourceFunction(source,name)).join('\n');
 functions=functions.replace("const {getAuth}=await import('firebase-admin/auth');","const {getAuth}=testAuth;");
 const a=source.indexOf('export const getBusinessDashboard ='),b=source.indexOf('\n});',a)+4;
 vm.createContext(c);vm.runInContext(functions+'\n'+source.slice(a,b).replace('export const','globalThis.') ,c);
 return {request,calls,data,disableUser(){liveDisabled=true},async run(extra={}){request.data={month:'2026-11',branchId,...extra};return JSON.parse(JSON.stringify(await c.getBusinessDashboard(request)))}};
}
