function i({devProvider:n,ask:e,settings:a}){return n||(a?.aiAgentEnabled===!0?e:async()=>({fallback:!0}))}async function u({report:n,insights:e,ask:a,scope:r,message:s,history:o}){const t=n||await e(r);return t.modelEnabled!==!0?{...t,mode:"local",proposal:null,message:`الموديل الحي متوقف حاليًا. دي توصيات محلية من تقرير الفترة المعروض، مش إجابة مولدة على السؤال.
`+(t.recommendations||[]).join(`
`)}:a({...r,message:s,history:o})}export{u as a,i as c};
