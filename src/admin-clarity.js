import {decorateBookingActionIcons} from './booking-action-icons.js';
let nextId=0;
function uniqueId(doc,prefix){let id;do{id=prefix+'-'+(++nextId);}while(doc.getElementById?.(id));return id;}
export function identifyAdminFields(root,doc=root.ownerDocument||document){
 for(const field of root.querySelectorAll('input,select,textarea')){
  if(!field.id&&!field.getAttribute('name'))field.setAttribute('id',uniqueId(doc,'admin-control'));
  if(!field.getAttribute('autocomplete')&&field.type!=='hidden')field.setAttribute('autocomplete','off');
 }
}
export function exposeAdminDisclosure(details,doc=details.ownerDocument||document){
 if(details.dataset.clarityReady||details.dataset.nativeDisclosure!==undefined||details.id==="offlineSalesDesk")return null;const summary=[...details.children].find(node=>node.tagName==='SUMMARY');if(!summary)return null;
 details.dataset.clarityReady='true';details.classList.add('admin-disclosure-content');if(!details.id)details.setAttribute('id',uniqueId(doc,'admin-disclosure'));
  const raw=summary.textContent.trim(),compactBookingActions=typeof details.matches==='function'&&details.matches('#adminApp #bookings .booking-primary-actions > .booking-row-menu'),shortLabel=raw==='\u0627\u0644\u0645\u0632\u064a\u062f \u0645\u0646 \u0627\u0644\u0625\u062c\u0631\u0627\u0621\u0627\u062a'?'\u0625\u062c\u0631\u0627\u0621\u0627\u062a \u0627\u0644\u062d\u062c\u0632':raw==='\u0627\u0644\u0639\u0627\u0645\u0644 \u0648\u0627\u0644\u062a\u0646\u0628\u064a\u0647'?'\u062a\u0639\u064a\u064a\u0646 \u0627\u0644\u0639\u0627\u0645\u0644 \u0648\u0625\u0631\u0633\u0627\u0644 \u062a\u0646\u0628\u064a\u0647':raw,label=summary.dataset.disclosureLabel||shortLabel;
  const button=doc.createElement('button');button.type='button';button.className='small-button admin-disclosure-button';if(compactBookingActions)button.classList.add('booking-actions-disclosure');button.setAttribute('aria-controls',details.id);button.dataset.adminDisclosure='';button.setAttribute('aria-label',raw);button.title=raw;
  const sync=()=>{const text=(details.open?'\u0625\u062e\u0641\u0627\u0621 ':'\u0639\u0631\u0636 ')+label;if(compactBookingActions){button.innerHTML='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg><span>\u0625\u062c\u0631\u0627\u0621\u0627\u062a</span>';const accessible=details.open?'\u0625\u062e\u0641\u0627\u0621 \u0625\u062c\u0631\u0627\u0621\u0627\u062a \u0627\u0644\u062d\u062c\u0632':'\u0639\u0631\u0636 \u0625\u062c\u0631\u0627\u0621\u0627\u062a \u0627\u0644\u062d\u062c\u0632';button.setAttribute('aria-label',accessible);button.title=accessible;}else if(button.textContent!==text)button.textContent=text;button.setAttribute('aria-expanded',String(Boolean(details.open)));};
 summary.hidden=true;details.before(button);button.onclick=()=>{details.open=!details.open;sync();};details.addEventListener('toggle',sync);sync();return button;
}
export function mountAdminClarity(doc=document){
 const app=doc.querySelector('#adminApp');if(!app)return null;const toggles=new Map();let pending=false,disposed=false;
 const sync=()=>{pending=false;if(disposed)return;for(const [details,button]of toggles)if(!details.isConnected){button.remove();toggles.delete(details);}for(const details of app.querySelectorAll('details')){const button=exposeAdminDisclosure(details,doc);if(button)toggles.set(details,button);}identifyAdminFields(app,doc);for(const dialog of doc.querySelectorAll('dialog'))identifyAdminFields(dialog,doc);decorateBookingActionIcons(doc);};
 const schedule=()=>{if(!pending&&!disposed){pending=true;requestAnimationFrame(sync);}};const observer=new MutationObserver(schedule);observer.observe(doc.body,{childList:true,subtree:true});sync();return {sync,dispose(){disposed=true;observer.disconnect();}};
}
