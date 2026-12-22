import fs from 'node:fs';
import vm from 'node:vm';
import {performance} from 'node:perf_hooks';

const baselinePath = process.env.PHASE1_POS_BASELINE;
const baselineSource = baselinePath ? fs.readFileSync(baselinePath, 'utf8') : '';
const candidateSource = fs.readFileSync(new URL('../src/admin.js', import.meta.url), 'utf8');
const section = (source, start, end) => {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  if (a < 0 || b <= a) throw new Error(`Benchmark source section missing: ${start}`);
  return source.slice(a, b);
};
const appFunctions = source => [
  section(source, 'async function showSection(', '\nlet campaignOptions'),
  section(source, 'function authorizedPosShift(', '\nfunction renderCashOperations('),
  section(source, 'async function prepareOfflinePos(', '\nasync function automaticallyPrepareOffline('),
  section(source, 'async function refreshCashierOperations(', '\nlet businessRequestVersion')
].join('\n');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const delay = (ms, requests, kind) => {
  const promise = wait(ms);
  requests.push({kind, promise});
  return promise;
};
const percentile = (values, p) => [...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1];
const summarize = values => ({medianMs:+percentile(values,.5).toFixed(2),p95Ms:+percentile(values,.95).toFixed(2)});

async function sample(source) {
  const requests=[];
  let interfaceAt=null, catalogAt=null;
  const branch='talkha', user={uid:'synthetic-manager'};
  const state={role:'manager',section:'bookings',hub:'',branchIds:[branch],permissions:new Set(['pos']),user,
    loadedAt:{cashier:0,cash:0,attendance:Date.now(),dashboard:Date.now()},cash:{state:null,shift:null},
    dashboard:{bookings:[],stats:{}},collections:new Map(),business:{},posOffers:[],posCart:[],posCatalogVersion:0};
  const elements=new Map();
  const element=selector=>{
    if(!elements.has(selector)){
      const classes=new Set();
      elements.set(selector,{value:branch,textContent:'',hidden:false,dataset:{},classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x),toggle:()=>{}},setAttribute(){},removeAttribute(){}});
    }
    return elements.get(selector);
  };
  const catalogRequests=[];
  const context={state,Date,performance,Promise,Set,Map,JSON,Math,Error,Event:class{},collectionRequestEpoch:0,navigator:{onLine:true},document:{dispatchEvent(){}},
    $:element,$$:()=>[],canOpenSection:()=>true,closeScanner(){},sectionHub:()=>'',commitAdminHistory(){},closeAdminMenu(){},syncExtraWorkspaceTabs(){},
    sectionTitles:{pos:'نقطة البيع'},branchWorkspace:{open:async()=>{}},loadCollection:()=>{const p=delay(140,requests,'collection');catalogRequests.push(p);return p;},
    loadPosOffers:()=>{const p=delay(170,requests,'offers');catalogRequests.push(p);return p;},loadCashierDashboard:()=>delay(100,requests,'cashier-dashboard'),
    loadCashOperations:async()=>{await delay(40,requests,'cash-operations');const result={state:{status:'OPEN'},shift:{id:'synthetic-shift',status:'OPEN',branchId:branch,cashierUid:user.uid},snapshot:{expectedCash:125},movements:[]};state.cash=result;return {branchId:branch,result,current:()=>true};},
    getCashOperations:async()=>{await delay(40,requests,'cash-operations-fallback');return {state:{status:'OPEN'},shift:{id:'synthetic-shift',status:'OPEN',branchId:branch,cashierUid:user.uid}};},
    cashBranch:()=>branch,renderCashOperations(){},renderAdminAlerts(){},alertBranch:()=>branch,scopeForAlerts:()=> 'current',
    offlineDesk:{context:async()=>{}},isOfflineMode:()=>false,cairoDateKey:()=> '2026-12-03',toast(){},cashRequestVersion:0,
    orderAdditionView:{poll:()=>delay(230,requests,'order-addition-poll')},serverTransactions:{load:()=>delay(190,requests,'transactions-page'),refreshShift(){}},
    setPosView(){},renderPos(){if(interfaceAt===null)interfaceAt=performance.now();},pageGuide:{refresh(){}},canEditSiteMedia:()=>false,canManageContent:()=>false,
    adminMobileViewport:{matches:false},CSS:{escape:value=>value},confirm:()=>true};
  vm.createContext(context);
  vm.runInContext(appFunctions(source),context);
  const start=performance.now();
  const opening=context.showSection('pos',{openingPosDraft:true});
  const catalogReady=Promise.all(catalogRequests).then(()=>{catalogAt=performance.now()-start;});
  await opening;
  const openMs=performance.now()-start;
  await catalogReady;
  await Promise.all(requests.map(item=>item.promise));
  return {openMs,catalogMs:catalogAt,totalMs:performance.now()-start,requestCount:requests.length};
}

if (!baselineSource) throw new Error('Set PHASE1_POS_BASELINE to the preserved pre-change src/admin.js snapshot.');
const runs=12, before=[], after=[];
for(let i=0;i<runs;i++) before.push(await sample(baselineSource));
for(let i=0;i<runs;i++) after.push(await sample(candidateSource));
const result={method:'VM execution of actual showSection/prepareOfflinePos source; synthetic local request delays: cash 40ms, catalog 140ms, offers 170ms, dashboard 100ms, addition poll 230ms, transaction page 190ms; 12 repetitions per source under identical fixed conditions; no real browser or Firebase billing claims.',
  baseline:{open:summarize(before.map(x=>x.openMs)),catalogReady:summarize(before.map(x=>x.catalogMs)),requestCount:before[0].requestCount},
  candidate:{open:summarize(after.map(x=>x.openMs)),catalogReady:summarize(after.map(x=>x.catalogMs)),requestCount:after[0].requestCount},
  delta:{openMedianMs:+(summarize(after.map(x=>x.openMs)).medianMs-summarize(before.map(x=>x.openMs)).medianMs).toFixed(2),openP95Ms:+(summarize(after.map(x=>x.openMs)).p95Ms-summarize(before.map(x=>x.openMs)).p95Ms).toFixed(2),requests:after[0].requestCount-before[0].requestCount},
  samples:{baseline:before,candidate:after}};
process.stdout.write(JSON.stringify(result,null,2)+'\n');
