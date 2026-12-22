import {parsePage,encodeCursor,decodeCursor} from './cursor-pagination.js';

const MAX_SCAN_BATCHES=4;

function projectEligibleItem({collection,doc,section,branchId,offerAtBranch}){
 const x=doc.data();
 if(x.active===false||!x.nameAr)return null;
 if(collection==='offers'&&!offerAtBranch(x,branchId))return null;
 if(collection==='packages'&&['stopped','expired'].includes(x.status))return null;
 if(collection==='inventoryItems'&&x.category!=='product')return null;
 const kind=collection==='services'?(x.type==='product'?'product':'service'):({packages:'package',offers:'offer',inventoryItems:'inventory',drinks:'drink'})[collection];
 const group=['inventory','product'].includes(kind)?'product':['package','offer'].includes(kind)?'package':kind;
 if(section!=='all'&&group!==section)return null;
 const price=Number(kind==='inventory'?x.sellingPrice:kind==='offer'?x.newPrice:x.price);
 if(!Number.isFinite(price)||price<0)return null;
 return {id:doc.id,kind,section:group,branchId,categoryId:x.categoryId||'',nameAr:String(x.nameAr),price,duration:Number(x.duration)||0,category:kind==='package'?'ط¨ط§ظ‚ط©':kind==='offer'?'ط¹ط±ط¶':group==='product'?'ط¨ط¶ط§ط¹ط©':kind==='drink'?'ظ…ط´ط±ظˆط¨':x.categoryId||'ط®ط¯ظ…ط©',...(kind==='inventory'?{stockQty:Number(x.stockQty)||0}:{}),...(Array.isArray(x.choiceGroups)?{choiceGroups:x.choiceGroups}:{}),...(Array.isArray(x.drinkOptions)?{drinkOptions:x.drinkOptions}:{})};
}

export function posCatalogPages({db,HttpsError,offerAtBranch}){
 return async function read(data,branchId){
  try{
   const {take,skip,cursor}=parsePage(data,50),search=String(data.search||'').trim(),section=data.section||'all',category=data.category||'';
   const sections={all:['services','packages','offers','inventoryItems','drinks'],service:['services'],product:['services','inventoryItems'],package:['packages','offers'],drink:['drinks']};
   if(!sections[section]||search.length>80||typeof category!=='string'||category.length>100)throw Error('INVALID_PAGE');
   const scope=JSON.stringify([branchId,section,category,search]),token=cursor?decodeCursor(cursor,scope):null;
   const position=token?JSON.parse(token.value):{group:0,after:null};
   if(!position||typeof position!=='object'||!Number.isInteger(position.group)||position.group<0||position.group>=sections[section].length||position.after&&(!Array.isArray(position.after)||position.after.length!==2||position.after.some(v=>typeof v!=='string'||v.length>200)||position.after?.[1]?.includes('/')))throw Error('INVALID_CURSOR');

   let group=position.group,after=position.after,batches=0,hasMore=false;
   const items=[];
   while(group<sections[section].length&&batches<MAX_SCAN_BATCHES){
    const collection=sections[section][group],array=['services','packages','offers'].includes(collection);
    let query=db.collection(collection).where(array?'branchIds':'branchId',array?'array-contains':collection==='drinks'?'in':'==',collection==='drinks'?[branchId,'all']:branchId);
    if(collection==='services'&&section==='service'&&category&&category!=='all')query=query.where('categoryId','==',category);
    if(search)query=query.where('nameAr','>=',search).where('nameAr','<=',search+'\uf8ff').orderBy('nameAr');
    query=query.orderBy('__name__');
    if(after)query=search?query.startAfter(...after):query.startAfter(after[1]);

    // One look-ahead record lets the cursor remain after the last returned item.
    // Sparse eligibility is scanned in at most four bounded batches per request.
    const batchLimit=items.length<take?take-items.length+1:1;
    const snapshot=await query.limit(batchLimit).get();
    batches++;
    let lastConsumed=null,pageFull=false;
    for(const doc of snapshot.docs){
     const item=projectEligibleItem({collection,doc,section,branchId,offerAtBranch});
     if(item){items.push(item);lastConsumed=doc;if(items.length===take){pageFull=true;break;}}
     else lastConsumed=doc;
    }

    if(pageFull){
     if(snapshot.size<batchLimit){
      // The query ended within its limit; continue at the next source collection.
      group++;
      after=null;
      hasMore=false;
     }else{
      // The limit was reached, so more raw rows may remain after this cursor.
      after=[search?String(lastConsumed.data().nameAr||''):'',lastConsumed.id];
      hasMore=true;
     }
     break;
    }

    if(snapshot.size<batchLimit){
     group++;
     after=null;
     hasMore=false;
     continue;
    }

    if(lastConsumed)after=[search?String(lastConsumed.data().nameAr||''):'',lastConsumed.id];
    hasMore=true;
   }

   if(group<sections[section].length)hasMore=true;
   const nextCursor=hasMore?encodeCursor(scope,{id:'pos-catalog'},JSON.stringify({group,after})):null;
   return {items,take,skip,nextCursor,hasMore};
  }catch(error){if(error instanceof HttpsError)throw error;if(error instanceof SyntaxError||['INVALID_PAGE','INVALID_CURSOR','CURSOR_REQUIRED'].includes(error.message))throw new HttpsError('invalid-argument','ط¨طٹط§ظ†ط§طھ طµظپط­ط© ط§ظ„ط£طµظ†ط§ظپ ط؛ظٹط± طµط­ظٹط­ط©');throw error;}
 };
}
