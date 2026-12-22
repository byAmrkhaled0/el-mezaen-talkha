const minute=value=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value||'')?Number(value.slice(0,2))*60+Number(value.slice(3)):null;

export function buildCalendarTimeline(rows,staff,branches,date,branchFilter,staffFilter) {
 const day=new Date(date+'T12:00:00Z').getUTCDay();
 const columns=new Map();
 for(const member of staff){
  if(staffFilter!=='all'&&member.id!==staffFilter)continue;
  for(const branch of member.branchIds||[]){
   if(branchFilter!=='all'&&branchFilter!==branch)continue;
   const config=branches.find(value=>value.id===branch);
   const opens=minute(config?.openingTime),closes=minute(config?.closingTime);
   const shiftStart=minute(member.shiftStart),shiftEnd=minute(member.shiftEnd);
   const start=opens===null||shiftStart===null?null:Math.max(opens,shiftStart);
   const end=closes===null||shiftEnd===null?null:Math.min(closes,shiftEnd);
   const off=member.available===false||config?.active===false||Boolean(member.workDays&&!member.workDays.includes(day));
   columns.set(JSON.stringify([branch,member.id]),{name:member.nameAr,branch,start,end,off,items:[],tracks:1});
  }
 }
 const unscheduled=[];
 for(const row of rows){
  const start=minute(row.bookingTime);
  if(start===null){unscheduled.push(row);continue;}
  const key=JSON.stringify([row.branchId,row.staffId]);
  if(!columns.has(key))columns.set(key,{name:row.staffNameAr,branch:row.branchId,start:null,end:null,off:false,items:[],tracks:1});
  const duration=Number(row.duration);
  columns.get(key).items.push({row,start,duration:Number.isFinite(duration)&&duration>0?duration:null});
 }
 let first=1440,last=0;
 for(const column of columns.values()){
  if(column.start!==null&&column.end>column.start){first=Math.min(first,column.start);last=Math.max(last,column.end);}
  const ends=[];
  column.items.sort((a,b)=>a.start-b.start).forEach(item=>{
   // Two CSS pixels per minute; the independent minimum hit area must not cover another card.
   let track=ends.findIndex(end=>end<=item.start);
   if(track===-1)track=ends.length;
   ends[track]=item.start+Math.max(22,item.duration||0);
   item.track=track;
   first=Math.min(first,item.start);
   last=Math.max(last,ends[track]);
  });
  column.tracks=Math.max(1,ends.length);
 }
 return {columns:[...columns.values()],unscheduled,start:Math.floor(first/60)*60,end:Math.ceil(last/60)*60};
}

export function groupCalendarBookings(rows,staff){
 const names=new Map(staff.map(member=>[member.id,member.nameAr]));
 const groups=new Map();
 const chronological=(a,b)=>(a.bookingDate||'').localeCompare(b.bookingDate||'')||(a.bookingTime||'').localeCompare(b.bookingTime||'');
 for(const row of rows){
  const key=JSON.stringify([row.branchId,row.staffId||'none']);
  let group=groups.get(key);
  if(!group){
   group={key,branch:row.branchId,name:names.get(row.staffId)||row.staffNameAr,rows:[]};
   groups.set(key,group);
  }
  group.rows.push(row);
 }
 for(const group of groups.values())group.rows.sort(chronological);
 return [...groups.values()].sort((a,b)=>chronological(a.rows[0],b.rows[0]));
}
