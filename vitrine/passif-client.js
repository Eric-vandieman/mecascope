'use strict';
(()=>{
 const panel=document.querySelector('#meca-passif-offer');
 const form=document.querySelector('#meca-passif-form');
 const feedback=document.querySelector('#meca-passif-feedback');
 const button=document.querySelector('#meca-passif-save');
 if(!panel||!form||!feedback||!button)return;

 // Keep the existing, distinguishable email-only pilot available where eligible.
 // It stays secondary to the new passive service, instead of showing two forms.
 const pilot=document.querySelector('#meca-auto-alert');
 const secondary=document.querySelector('#meca-auto-alert-secondary');
 if(pilot&&secondary){
  const sync=()=>{
   secondary.hidden=pilot.hidden;
   if(pilot.hidden)secondary.open=false;
  };
  new MutationObserver(sync).observe(pilot,{attributes:true,attributeFilter:['hidden']});
  sync();
 }

 let activeId='',generation=0;
 const registered=new Set();
 const validId=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
 const durations=new Set(['7','15','30','illimitee']);
 window.mecaPassiveShow=(data)=>{
  const id=typeof data?.id==='string'?data.id:'';
  const emptyCount=[0,'0'].includes(data?.liens_disponibles);
  const eligible=data?.statut==='terminee'&&emptyCount&&validId.test(id)
   &&data?.paiement_confirme!==true&&data?.paiement_rembourse!==true;
  const nextId=eligible?id:'';
  if(nextId!==activeId){
   generation++;
   activeId=nextId;
   button.disabled=false;
   form.reset();
   form.hidden=registered.has(nextId);
   feedback.textContent=form.hidden?'Votre recherche passive a déjà été enregistrée.':'';
  }
  panel.hidden=!eligible;
 };

 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!activeId||button.disabled||form.hidden||!form.reportValidity())return;
  const id=activeId,attempt=generation;
  const fields=Object.fromEntries(new FormData(form));
  if(!durations.has(fields.duree)){
   feedback.textContent='Choisissez la durée de la recherche.';
   return;
  }
  const telephone=String(fields.telephone||'').trim();
  if(!/^[+0-9().\s-]{9,24}$/.test(telephone)||telephone.replace(/\D/g,'').length<9||telephone.replace(/\D/g,'').length>15){
   feedback.textContent='Saisissez un numéro de téléphone valide pour que nous puissions vous appeler.';
   form.elements.telephone.focus();
   return;
  }
  button.disabled=true;
  feedback.textContent='Enregistrement de votre recherche passive…';
  try{
   const r=await fetch('/api/particulier-auth?action=passif',{
    method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'register',recherche_id:id,prenom:String(fields.prenom||'').trim(),
     nom:String(fields.nom||'').trim(),email:String(fields.email||'').trim(),telephone,
     consent:fields.consent==='on',duree:fields.duree,marketing:fields.marketing==='on'})
   });
   const data=await r.json().catch(()=>({}));
   if(!r.ok||data.ok!==true)throw Error(data.message||'La recherche passive est momentanément indisponible.');
   registered.add(id);
   if(attempt!==generation)return;
   form.reset();
   form.hidden=true;
   feedback.textContent=data.deja_inscrit?'Votre recherche passive est déjà enregistrée.':(data.message||'Votre recherche passive a été enregistrée gratuitement. Aucun paiement ne sera déclenché.');
  }catch(err){
   if(attempt===generation)feedback.textContent=String(err.message||'Impossible de joindre Mécascope. Réessayez dans quelques instants.');
  }finally{if(attempt===generation)button.disabled=false;}
 });
})();
