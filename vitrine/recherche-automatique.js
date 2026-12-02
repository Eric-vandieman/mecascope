'use strict';
(()=>{
 const form=document.getElementById('meca-auto-search');
 if(!form)return;
 const status=document.getElementById('meca-auto-status'),button=document.getElementById('meca-auto-submit');
 const results=document.getElementById('meca-auto-results'),summary=document.getElementById('meca-auto-summary');
 const count=document.getElementById('meca-auto-count'),targeted=document.getElementById('meca-auto-targeted');
 const warn=document.getElementById('meca-auto-warning'),sources=document.getElementById('meca-auto-sources');
 const historyList=document.getElementById('meca-auto-history-list');
 const historyRefresh=document.getElementById('meca-auto-history-refresh');
 let busy=false;
 let lastSearchId='';
 async function loadHistory(){
  if(!historyList)return;
  historyList.textContent='Chargement de vos recherches…';
  try{
   const data=await request({action:'history'});
   const previous=Array.isArray(data.recherches)?data.recherches:[];
   historyList.replaceChildren();
   if(!previous.length){historyList.textContent='Aucune recherche enregistrée pour ce compte.';return}
   for(const item of previous){
    const row=document.createElement('article');
    row.style.cssText='margin-top:9px;padding:12px;border-radius:9px;border:1px solid #53667c;background:#233446;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap';
    const info=document.createElement('div');
    const heading=document.createElement('strong');heading.textContent=[item.vehicule,item.piece].filter(Boolean).join(' · ');
    const detail=document.createElement('div');detail.className='meca-auto-small';
    detail.textContent=(item.statut||'À consulter')+' · '+(item.nombre_pistes||0)+' piste(s) · '+new Date(item.date_recherche).toLocaleDateString('fr-FR')+(item.variantes_a_confirmer?' · Compatibilité à confirmer':'');
    info.append(heading,detail);
    const open=document.createElement('button');open.type='button';open.textContent='Voir le bilan';open.style.cssText='padding:8px 12px;border-radius:7px;cursor:pointer;background:#ffb664;color:#25190e;border:0;font-weight:700';
    open.onclick=async()=>{
      open.disabled=true;
      try{const response=await request({action:'status',id:item.id});if(response.apercu)show(response.apercu)}
      catch(e){message(e.message)}
      finally{open.disabled=false}
    };
    row.append(info,open);historyList.append(row);
   }
  }catch(e){historyList.textContent=e.status===401?'Connectez-vous pour retrouver votre historique.':e.message}
 }
 historyRefresh?.addEventListener('click',loadHistory);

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
    lastSearchId=response.apercu.id||'';
    if(response.apercu.statut==='en_cours')message('Recherche en cours : consultez le bilan dans votre historique après la fin du traitement.');
    loadHistory().catch(()=>{});
    message(response.cache?'Résultat déjà disponible : aucune nouvelle recherche facturée par le moteur.':'Recherche terminée. Aucun paiement demandé.');
   }else message('La recherche a été enregistrée. Consultez à nouveau vos résultats.');
  }catch(error){
   if(error.status===401){
    status.replaceChildren(document.createTextNode('Connectez-vous à votre compte particulier pour rechercher une pièce. '));
    const a=document.createElement('a');a.textContent='Se connecter';a.href='/connexion.html';a.style.color='#ffca8e';status.append(a);
   }else message(error.message);
  }finally{busy=false;button.disabled=false}
 });
loadHistory().catch(()=>{});
})();