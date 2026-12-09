'use strict';
(()=>{
 const url=new URL(location.href);
 const token=url.searchParams.get('passif_humain');
 const storageKey='meca2_home_prefill_v1';
 const afterReady=fn=>document.readyState==='loading'?document.addEventListener('DOMContentLoaded',fn,{once:true}):fn();
 if(token===null){
  // The existing human form reads the prefill synchronously in its deferred script.
  // Once read, keep the technical draft, not the prefilled personal contacts.
  if(url.searchParams.get('humain')==='direct'&&url.searchParams.get('reprise')==='passive'){
   afterReady(()=>{
    try{
     const item=JSON.parse(sessionStorage.getItem(storageKey)||'null');
     if(item?.source!=='recherche-passive'||!item.fields)return;
     for(const key of ['contact','email','phone'])delete item.fields[key];
     sessionStorage.setItem(storageKey,JSON.stringify(item));
    }catch{}
   });
  }
  return;
 }

 // The credential is a bearer token. Remove it before any UI loading/third-party
 // navigation. Dedicated header policy also applies to the lookup request.
 history.replaceState(null,'',url.pathname);
 document.documentElement.classList.add('meca-passif-resume-wait');
 const unavailable=message=>afterReady(()=>{
  document.documentElement.classList.remove('meca-passif-resume-wait');
  const status=document.getElementById('meca-passif-resume-status');
  if(status){
   status.hidden=false;status.textContent=message;
  }
 });
 try{
  const prev=JSON.parse(sessionStorage.getItem(storageKey)||'null');
  if(prev?.source==='recherche-passive')sessionStorage.removeItem(storageKey);
 }catch{}
 if(!/^[a-f0-9]{64}$/i.test(token)){
  unavailable('Ce lien de reprise est invalide. Vous pouvez lancer une nouvelle recherche ci-dessous.');
  return;
 }

 const string=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
 (async()=>{
  try{
   const r=await fetch('/api/particulier-auth?action=passif&operation=human-criteria&token='+encodeURIComponent(token),{
    credentials:'same-origin',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)
   });
   const data=await r.json().catch(()=>({}));
   if(!r.ok||data.ok!==true||!data.criteres||!data.contact){
    unavailable([400,401,403,404,410].includes(r.status)
     ?'Ce lien de reprise est invalide ou a expiré. Vous pouvez lancer une nouvelle recherche ci-dessous.'
     :'Le dossier est momentanément indisponible. Réessayez depuis votre lien initial.');
    return;
   }
   const fields={};
   for(const [key,max] of Object.entries({vehicleType:20,brand:75,model:90,year:4,engine:120,part:140,
    vin:17,ref:75,gearbox_ref:100,fuel:40,trim:150,gearbox:100,colourCode:40,notes:1800}))
    fields[key]=string(data.criteres[key],max);
   fields.notes=fields.notes||string(data.criteres.description_precise,1800);
   if(!fields.brand||!fields.model||!fields.part){
    unavailable('Les critères de ce dossier sont incomplets. Vous pouvez lancer une nouvelle recherche ci-dessous.');
    return;
   }
   fields.searchZone=(data.criteres.searchZone||data.criteres.zone)==='monde'?'monde':'france';
   fields.acceptCompatible=data.criteres.acceptCompatible==='oui'?'oui':'non';
   fields.contact=[string(data.contact.prenom,90),string(data.contact.nom,90)].filter(Boolean).join(' ');
   fields.email=string(data.contact.email,254);
   fields.phone=string(data.contact.telephone,24);
   // No marketing fields or existing payment authorization are restored.
   sessionStorage.setItem(storageKey,JSON.stringify({createdAt:Date.now(),source:'recherche-passive',fields}));
   fields.firstName=string(data.contact.prenom,90);
   fields.lastName=string(data.contact.nom,90);
   sessionStorage.setItem(storageKey,JSON.stringify({createdAt:Date.now(),source:'recherche-passive',fields}));
   location.replace('/demande-recherche.html?type=piece&reprise=passive');
  }catch{
   unavailable('Impossible de reprendre votre dossier pour le moment. Réessayez depuis votre lien initial.');
  }
 })();
})();
