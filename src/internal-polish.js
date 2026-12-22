const element=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};

function compactActions(){
 for(const row of document.querySelectorAll('.row-actions:not([data-actions-packed])')){
  row.dataset.actionsPacked='true';
 }
}
function extraFilters(){
 // Booking screens keep their controls together in their original toolbar.
 const metrics=document.querySelector('#cash .cashier-shift-breakdown');if(metrics&&!metrics.closest('details')){const details=element('details');details.open=true;details.className='filter-drawer shift-details';details.append(element('summary','تفاصيل مبيعات ومصروفات الوردية'));metrics.before(details);details.append(metrics);}
}
extraFilters();
let pending=false;
new MutationObserver(()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;compactActions()})}).observe(document.querySelector('#adminApp'),{childList:true,subtree:true});
