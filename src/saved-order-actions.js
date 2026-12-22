const el=(tag,text='',cls='')=>{const node=document.createElement(tag);node.textContent=text;if(cls)node.className=cls;return node;};
export function renderSavedOrderActions(anchor,receipt){
 if(!anchor||!receipt)return;let panel=anchor.querySelector('#savedOrderActions');if(!panel){panel=el('article','','saved-order-actions');panel.id='savedOrderActions';anchor.prepend(panel);}panel.replaceChildren(el('strong','الشيك '+(receipt.code||receipt.id)+' محفوظ'));
 const workers=new Map((receipt.items||[]).filter(x=>x.workerId&&x.workerId!=='none').map(x=>[x.workerId,x.workerNameAr||'العامل']));if(receipt.staffId&&receipt.staffId!=='none'&&!workers.has(receipt.staffId))workers.set(receipt.staffId,receipt.staffNameAr||'العامل');
 for(const [staffId,name]of workers){const button=el('button','إرسال الطلب إلى '+name,'small-button');button.type='button';Object.assign(button.dataset,{notifyWorker:staffId,notifyBranch:receipt.branchId,notifyBooking:receipt.id||receipt.code});panel.append(button);}panel.append(el('small',workers.size?'الإرسال يحتاج تفعيل إشعارات الموبايل عند العامل.':'لم يتم اختيار عامل للشيك؛ عيّن العامل عند تجهيز الفاتورة.'));
 if(receipt.paymentStatus==='paid')panel.append(el('small','الشيك مدفوع؛ إضافات العامل مقفولة.'));
}
