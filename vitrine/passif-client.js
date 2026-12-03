'use strict';
(()=>{
 const panel=document.querySelector('#meca-passif-offer');
 const form=document.querySelector('#meca-passif-form');
 const feedback=document.querySelector('#meca-passif-feedback');
 if(!panel||!form)return;
 let activeId='';
 window.mecaPassiveShow=(data)=>{
  const id=String(data?.id||'');
  const eligible=data?.statut==='terminee'&&Number(data?.liens_disponibles||0)===0&&!!id;
  panel.hidden=!eligible;
  if(id!==activeId){form.reset();feedback.textContent='';activeId=id}
 };
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!activeId||!form.reportValidity())return;
  const btn=form.querySelector('button[type=submit]');btn.disabled=true;feedback.textContent='Enregistrement de votre demande passive…';
  const fields=Object.fromEntries(new FormData(form));
  try{
   const r=await fetch('/api/particulier-auth?action=passif',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'register',recherche_id:activeId,prenom:fields.prenom,nom:fields.nom,email:fields.email,telephone:fields.telephone,consent:fields.consent==='on'})});
   const data=await r.json().catch(()=>({}));
   if(!r.ok||!data.ok)throw Error(data.message||'Inscription indisponible');
   feedback.textContent=data.message;
   form.hidden=true;
  }catch(err){feedback.textContent=String(err.message||'Service momentanément indisponible')}finally{btn.disabled=false}
 });
})();
