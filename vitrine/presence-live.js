'use strict';
/* Mesure de fréquentation et présence, sans identifiant par onglet ni empreinte du navigateur. */
(function(){
 if(window.__mecaAudienceV2)return;
 window.__mecaAudienceV2=true;
 const optOutKey='meca-proprietaire-sans-stats',optOutCookie='__Host-meca-sans-stats';
 const browserKey='meca-presence-browser-v1';
 const excluded=()=>document.cookie.split(';').some(c=>c.trim()===optOutCookie+'=1')||
   localStorage.getItem(optOutKey)==='1';
 try{
  const url=new URL(location.href);
  if(url.searchParams.get('meca_exclure_mes_visites')==='1'){
   // Le choix s’applique aussi aux onglets déjà ouverts et au serveur.
   document.cookie=optOutCookie+'=1; Path=/; Max-Age=34560000; SameSite=Lax; Secure';
   try{localStorage.setItem(optOutKey,'1')}catch{}
   if(excluded()){
    const note=document.createElement('p');
    note.textContent='Visites exclues des statistiques sur ce navigateur.';
    note.setAttribute('role','status');
    note.style.cssText='position:fixed;bottom:1rem;left:1rem;right:1rem;z-index:9999;max-width:30rem;padding:1rem;border-radius:.5rem;background:#1a2934;color:white;font:16px system-ui;box-shadow:0 2px 8px #0005';
    document.body.append(note);
    setTimeout(()=>note.remove(),6500);
    url.searchParams.delete('meca_exclure_mes_visites');
    history.replaceState(history.state,'',url.pathname+url.search+url.hash);
   }
   return;
  }
  if(excluded()||navigator.webdriver===true)return;
  // Attribution limitée à un domaine et à des codes de campagne connus : aucun URL complet.
  let referrerHost='';
  try{const ref=new URL(document.referrer||'');if(['http:','https:'].includes(ref.protocol))referrerHost=ref.hostname.toLowerCase();}catch{}
  const sourceTag=(url.searchParams.get('utm_source')||'').toLowerCase();
  const mediumTag=(url.searchParams.get('utm_medium')||'').toLowerCase();
  const allowedTags=['sms','facebook','instagram','linkedin','tiktok','google','bing','whatsapp','email','forum','qr'];
  const source=allowedTags.includes(sourceTag)?sourceTag:allowedTags.includes(mediumTag)?mediumTag:'';
  const viewId=crypto.randomUUID();
  let activeSeconds=0,visibleSince=0;
  const stableId=()=>{
   let id=localStorage.getItem(browserKey);
   if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id||'')){
    id=crypto.randomUUID();
    localStorage.setItem(browserKey,id);
   }
   return id;
  };
  const idPromise=navigator.locks?.request
   ? navigator.locks.request(browserKey,stableId).catch(stableId)
   : Promise.resolve().then(stableId);
  let pageSent=false,pending=false,lastSent=0;
  let path;
  try{path=decodeURI(location.pathname)}catch{path=location.pathname}
  // N’envoyer que des chemins publics autorisés, sans paramètres ni fragments.
  if(!/^\/[^\s?#]{0,200}$/.test(path))return;
  const send=(action,visitor)=>fetch('/api/unitaire',{method:'POST',credentials:'same-origin',cache:'no-store',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action,visitor,path,measurement:2,viewId,referrerHost,source,activeSeconds}),keepalive:true});
  async function signal(force){
   if(document.visibilityState!=='visible'||navigator.onLine===false||excluded()){visibleSince=0;return;}
   const now=Date.now();
   if(visibleSince)activeSeconds=Math.min(1800,activeSeconds+Math.min(35,Math.max(0,Math.floor((now-visibleSince)/1000))));
   visibleSince=now;
   if(pending)return;
   if(!force&&pageSent&&Date.now()-lastSent<23000)return;
   pending=true;
   try{
    const id=await idPromise;
    if(excluded()||document.visibilityState!=='visible')return;
    if(!pageSent){
     pageSent=true;
     await send('visit',id).catch(()=>{});
    }
    const response=await send('presence',id);
    if(response.ok)lastSent=Date.now();
   }catch{}finally{pending=false}
  }
  const tick=force=>void signal(force).catch(()=>{});
  tick(true);
  setInterval(()=>tick(false),30000);
  document.addEventListener('visibilitychange',()=>tick(true));
  window.addEventListener('focus',()=>tick(false));
  window.addEventListener('online',()=>tick(true));
 }catch{}
})();
