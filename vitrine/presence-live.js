'use strict';
/* Compteur d'utilisateurs actifs. Ne modifie jamais les statistiques de pages vues. */
(function(){
 try{
  if(localStorage.getItem('meca-proprietaire-sans-stats')==='1')return;
  if(navigator.webdriver===true)return; // éviter de compter les scénarios automatiques
  const key='meca-presence-browser-v1';
  let visitor=localStorage.getItem(key);
  if(!/^[a-f0-9-]{36}$/i.test(visitor||'')){
   visitor=crypto.randomUUID();
   localStorage.setItem(key,visitor);
  }
  let pending=false;
  let lastSent=0;
  const signal=async(force)=>{
   if(document.visibilityState!=='visible'||!navigator.onLine||pending)return;
   if(!force&&Date.now()-lastSent<23000)return;
   pending=true;
   try{
    const response=await fetch('/api/unitaire',{method:'POST',credentials:'same-origin',cache:'no-store',
     headers:{'Content-Type':'application/json'},
     body:JSON.stringify({action:'presence',visitor,path:location.pathname}),keepalive:true});
    if(response.ok)lastSent=Date.now();
   }catch{}finally{pending=false}
  };
  signal(true);
  setInterval(()=>signal(false),30000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')signal(true)});
  window.addEventListener('focus',()=>signal(false));
  window.addEventListener('online',()=>signal(true));
 }catch{}
})();