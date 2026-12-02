'use strict';
(()=>{
 const form=document.getElementById('meca-auto-search');
 if(!form)return;
 const status=document.getElementById('meca-auto-status'),button=document.getElementById('meca-auto-submit');
 const results=document.getElementById('meca-auto-results'),summary=document.getElementById('meca-auto-summary');
 const count=document.getElementById('meca-auto-count'),targeted=document.getElementById('meca-auto-targeted');
 const warn=document.getElementById('meca-auto-warning'),sources=document.getElementById('meca-auto-sources');
 let busy=false;
 function message(value){status.textContent=value}
 function show(data){
  results.hidden=false;
  count.textContent=String(data.nombre_pistes||0);
  targeted.textContent=String(data.nombre_cibles||0);
  const completed=data.statut==='terminee';
  summary.textContent=(completed?'Recherche terminée. ':'Recherche en cours. ')+(data.message||'');
  warn.textContent=data.variantes_a_confirmer
   ?'Identification à confirmer : plusieurs motorisations ou références peuvent correspondre. Ne commandez aucune pièce sans vérifier votre configuration.'
   :'Résultats indicatifs : la référence OEM, la compatibilité exacte, le stock et le prix doivent encore être vérifiés.';
  warn.classList.toggle('meca-auto-safe',!data.variantes_a_confirmer);
  sources.textContent=Array.isArray(data.sources)?'Moteurs consultés : '+data.sources.map(x=>String(x.nom||'Source')+' ('+(x.nombre||0)+' piste(s))').join(' · '):'';
  results.scrollIntoView({behavior:'smooth',block:'start'});
 }
 async function request(payload){
  const r=await fetch('/api/particulier-auth?action=recherche-auto',{method:'POST',credentials:'same-origin',cache:'no-store',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const data=await r.json().catch(()=>({}));
  if(!r.ok){const e=new Error(data.message||'Recherche indisponible');e.status=r.status;throw e}
  return data;
 }
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(busy||!form.reportValidity())return;
  busy=true;button.disabled=true;results.hidden=true;
  message('Recherche en cours. Analyse des sites de pièces et vérification des correspondances…');
  const payload=Object.fromEntries(new FormData(form));
  payload.action='search';
  try{
   const response=await request(payload);
   if(response.apercu){
    show(response.apercu);
    message(response.cache?'Résultat déjà disponible : aucune nouvelle recherche facturée par le moteur.':'Recherche terminée. Aucun paiement demandé.');
   }else message('La recherche a été enregistrée. Consultez à nouveau vos résultats.');
  }catch(error){
   if(error.status===401){
    status.replaceChildren(document.createTextNode('Connectez-vous à votre compte particulier pour rechercher une pièce. '));
    const a=document.createElement('a');a.textContent='Se connecter';a.href='/connexion.html';a.style.color='#ffca8e';status.append(a);
   }else message(error.message);
  }finally{busy=false;button.disabled=false}
 });
})();