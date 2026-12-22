// Presentation/navigation only. Server pricing, eligibility and booking payloads stay in the existing flow.
export function bookingScreen(requested,appointment=true,branchStage=false) {
  let step=Math.max(1,Math.min(7,Math.floor(Number(requested)||1)));
  if([3,4].includes(step))step=2;
  if(step===2&&!appointment&&!branchStage)step=5;
  const stages=appointment||branchStage?[1,2,5,6]:[1,5,6];
  return {step,visible:step===2&&appointment?[2,3,4]:[step],stages,position:step===7?stages.length:stages.indexOf(step)+1};
}
export function nextBookingScreen(step,appointment=true,branchStage=false) {
  const view=bookingScreen(step,appointment,branchStage),index=view.stages.indexOf(view.step);
  return view.stages[index+1]||7;
}
export function previousBookingScreen(step,appointment=true,branchStage=false) {
  const view=bookingScreen(step,appointment,branchStage),index=view.stages.indexOf(view.step);
  return view.stages[Math.max(0,index-1)]||1;
}
export function mountBookingSummary(root=document,media=window.matchMedia('(max-width:820px)')) {
  const button=root.querySelector('#bookingSummaryToggle'),details=root.querySelector('#bookingSummaryDetails');
  if(!button||!details)return null;
  let expanded=false;
  const sync=()=>{button.hidden=!media.matches;details.hidden=media.matches&&!expanded;button.setAttribute('aria-expanded',String(!details.hidden));};
  button.addEventListener('click',()=>{expanded=!expanded;sync();});
  media.addEventListener('change',sync);sync();
  return {sync};
}

const stageLabels = {
  1: {ar:"الخدمات والباقات",en:"Services & packages"},
  2: {ar:"الفرع والموعد",en:"Branch & appointment"},
  5: {ar:"بياناتك",en:"Your details"},
  6: {ar:"المراجعة",en:"Review"}
};

export function renderBookingStages(list, view, lang) {
  for (const item of list.querySelectorAll("[data-booking-stage]")) {
    const stage = Number(item.dataset.bookingStage);
    const index = view.stages.indexOf(stage);
    const active = stage === view.step;
    const complete = index !== -1 && (view.step === 7 || index < view.position - 1);
    item.hidden = index === -1;
    item.classList.toggle("active", active);
    item.classList.toggle("done", complete);
    if (active) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
    item.querySelector("span").textContent = complete ? "✓" : String(index + 1);
    const label = stageLabels[stage][lang] || stageLabels[stage].en;
    item.querySelector("b").textContent = label;
    item.setAttribute("aria-label", complete ? label + (lang === "ar" ? "، اكتملت" : ", completed") : label);
  }
}
