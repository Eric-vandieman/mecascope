'use strict';
(()=>{
 const plans={
  webFrance:{name:'Recherche web automatique ciblée',price:'4,90 €',href:'/#demande',limit:'Jusqu’à 3 annonces en France, notées 4 ou 5 étoiles. Pas d’appels aux fournisseurs, ni de garantie de compatibilité ou de stock.'},
  webWorld:{name:'Recherche web automatique élargie',price:'9,90 €',href:'/#demande',limit:'Jusqu’à 10 annonces en France et à l’étranger, notées 3 à 5 étoiles. Les pistes proches nécessitent une confirmation auprès des vendeurs.'},
  humanTarget:{name:'Recherche humaine ciblée',price:'39,90 €',href:'/?humain=direct&formule=ciblee#demande',limit:'Investigation humaine principalement en France, jusqu’à 5 fournisseurs ou pistes, délai standard de 5 jours ouvrés. Tarif dû seulement si une pièce conforme est trouvée.'},
  expert:{name:'Investigation Expert',price:'69,90 €',href:'/?humain=direct&formule=expert#demande',limit:'Investigation humaine étendue à l’international, jusqu’à 15 fournisseurs ou pistes, délai standard de 7 jours ouvrés. Tarif dû seulement si une pièce conforme est trouvée.'}
 };
 function pick(v){
  const severe=v.rarity==='rare'&&v.web==='failed';
  const exhausted=v.calls==='many'||(v.web==='failed'&&v.calls==='some');
  const uncertain=v.identity==='unknown';
  let plan='webFrance';
  if((severe||exhausted)&&(v.international==='yes'||v.rarity==='rare')){
   plan='expert';
  }else if(uncertain||exhausted||v.calls==='many'||(v.web==='failed'&&v.identity!=='exact')){
   plan='humanTarget';
  }else if(v.rarity==='rare'&&v.international==='yes'){
   plan=v.web==='none'&&v.identity==='exact'?'webWorld':'expert';
  }else if(v.web==='failed'&&v.identity==='exact'){
   plan=v.international==='yes'?'webWorld':'humanTarget';
  }else if(v.identity==='partial'&&v.rarity==='unsure'&&v.web==='some'){
   plan=v.international==='yes'?'webWorld':'humanTarget';
  }else if(v.identity==='partial'&&v.calls==='some'){
   plan='humanTarget';
  }else if(v.identity==='exact'&&v.international==='yes'&&v.rarity==='unsure'){
   plan='webWorld';
  }
  if(v.international==='no'&&plan==='expert')plan='humanTarget';
  if(v.international==='no'&&plan==='webWorld')plan='webFrance';
  let reasons=[];
  if(v.identity==='exact')reasons.push('Vous disposez de références et de critères précis.');
  else if(v.identity==='partial')reasons.push('Certaines informations techniques sont encore incomplètes.');
  else reasons.push('L’identification de la pièce nécessite un accompagnement.');
  if(v.rarity==='rare')reasons.push('Vous pensez que la pièce est rare.');
  if(v.web==='failed')reasons.push('Vos recherches web n’ont pas abouti.');
  else if(v.web==='none')reasons.push('Vous n’avez pas encore exploré les annonces en ligne.');
  if(v.calls==='many')reasons.push('Vous avez déjà sollicité plusieurs fournisseurs sans succès.');
  if(v.international==='yes'&&(plan==='webWorld'||plan==='expert'))reasons.push('Vous acceptez les pistes internationales.');
  return {plan,reasons};
 }

 const params=new URLSearchParams(location.search);
 const root=document.querySelector('[data-meca-advisor]');
 const adviseOnHome=root?.dataset.mecaAdvisor==='accueil';
 const selectableIntake=!['humain','modifier','paiement','passif_humain','reprise'].some(key=>params.has(key));
 const directions=plan=>({webFrance:'web-france',webWorld:'web-monde',humanTarget:'humaine-france',expert:'expert'}[plan]);
 const focusBehavior=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
 if(root){
  const form=root.querySelector('#meca-pricing-advisor-form');
  const result=root.querySelector('#meca-advisor-result');
  const link=root.querySelector('#meca-advisor-result-cta');
  const homeDetails=adviseOnHome?root.closest('details'):null;
  if(homeDetails){
   homeDetails.hidden=!selectableIntake;
   if(selectableIntake){
    const alignAdvisor=()=>{
     if(location.hash==='#demande'){
      homeDetails.open=true;
      homeDetails.scrollIntoView({behavior:focusBehavior(),block:'start'});
     }
    };
    window.addEventListener('hashchange',alignAdvisor);
    if(document.readyState==='complete')alignAdvisor();
    else window.addEventListener('load',alignAdvisor,{once:true});
    document.addEventListener('click',e=>{
     if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return;
     const anchor=e.target.closest?.('a[href]');
     if(!anchor||anchor.target||anchor.hasAttribute('download'))return;
     const target=new URL(anchor.href,location.href);
     if(target.origin!==location.origin||target.pathname!==location.pathname||target.search!==location.search||target.hash!=='#demande')return;
     // Native hash changes handle history. Re-clicking the current fragment must
     // also return to the start, even if the user has scrolled into the intake.
     if(location.hash==='#demande'){e.preventDefault();alignAdvisor();}
    });
   }
  }
  let recommended='';
  form.addEventListener('submit',e=>{
   e.preventDefault();
   if(!form.reportValidity())return;
   const recommendation=pick(Object.fromEntries(new FormData(form))),p=plans[recommendation.plan];
   recommended=recommendation.plan;
   root.querySelector('#meca-advisor-result-title').textContent=p.name;
   root.querySelector('#meca-advisor-result-price').textContent=p.price;
   root.querySelector('#meca-advisor-result-why').textContent=recommendation.reasons.join(' ')+' Cette formule constitue le point de départ le plus cohérent au vu de vos réponses.';
   root.querySelector('#meca-advisor-result-limit').textContent=p.limit;
   link.href=p.href;
   link.textContent=(recommendation.plan==='expert'||recommendation.plan==='humanTarget')
    ?'Faire ma demande humaine avec Mécascope':'Faire ma recherche web avec Mécascope 2.0';
   result.hidden=false;result.scrollIntoView({behavior:focusBehavior(),block:'nearest'});
  });
  form.addEventListener('reset',()=>{recommended='';result.hidden=true});
  const showIntake=intake=>{
   if(!intake)return;
   homeDetails.open=false;
   intake.focus({preventScroll:true});
   const heading=intake.querySelector('.formhero-title')||intake;
   heading.scrollIntoView({behavior:focusBehavior(),block:'start'});
  };
  if(adviseOnHome)root.querySelector('[data-meca-advisor-skip]')?.addEventListener('click',()=>showIntake(document.getElementById('demande')));
  if(adviseOnHome)link.addEventListener('click',e=>{
   if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||!recommended)return;
   const intake=document.getElementById('demande');
   const handled=intake&&!intake.dispatchEvent(new CustomEvent('meca:advisor-selection',{
    cancelable:true,detail:{plan:directions(recommended)}
   }));
   if(!handled)return;
   e.preventDefault();
   showIntake(intake);
  });
 }
})();
