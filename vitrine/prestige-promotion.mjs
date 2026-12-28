import {opening,OPENING_LABEL} from './prestige/opening.mjs?v=20270106';
// The home registration CTA lasts throughout January 6, Paris time.
export const PROMOTION_END = Date.parse('2027-01-07T00:00:00+01:00');
export function promotionState(now=Date.now()){
 return {beforeOpening:now<opening,showRegistration:now<PROMOTION_END};
}
export function updatePromotion(doc,now=Date.now()){
 const {beforeOpening,showRegistration}=promotionState(now);
 const banner=doc.getElementById('meca-prestige-news');
 if(banner){
   banner.querySelector('.meca-prestige-news-label').textContent=beforeOpening?'Préinscriptions ouvertes':'Le Cercle est ouvert';
   banner.querySelector('.meca-prestige-news-message strong').textContent=beforeOpening?'MS Prestige ouvre le '+OPENING_LABEL+'.':'MS Prestige est ouvert.';
   banner.querySelector('.meca-prestige-news-message > span').textContent=beforeOpening?'Rejoignez gratuitement le cercle automobile privé.':'Rejoignez gratuitement le cercle automobile privé.';
   const cta=banner.querySelector('.meca-prestige-news-cta');
   cta.textContent=beforeOpening?'Préinscrivez-vous gratuitement →':'Rejoignez le Cercle gratuitement →';
 }
 const registration=doc.getElementById('meca-home-prestige-cta'),inspection=doc.getElementById('meca-home-inspection-cta');
 if(registration&&inspection){registration.hidden=!showRegistration;inspection.hidden=showRegistration;}
}
if(typeof document!=='undefined'){
 let timer;
 const sync=()=>{clearTimeout(timer);const now=Date.now();updatePromotion(document,now);const next=[opening,PROMOTION_END].find(t=>t>now);if(next)timer=setTimeout(sync,Math.min(next-now+50,2147483647));};
 sync();document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});window.addEventListener('pageshow',sync);
}
