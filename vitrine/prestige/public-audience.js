'use strict';
(function(){
 const key='meca-prestige-public-audience-v1', setting=document.getElementById('prestige-audience-settings');
 const read=()=>{try{return localStorage.getItem(key)}catch{return null}};
 const load=()=>{if(document.querySelector('script[data-prestige-audience]'))return;const s=document.createElement('script');s.dataset.prestigeAudience='1';s.src='/presence-live.js?v=20261222-prestige';document.head.append(s)};
 const excluded=()=>{try{return localStorage.getItem('meca-proprietaire-sans-stats')==='1'||document.cookie.split(';').some(c=>c.trim()==='__Host-meca-sans-stats=1')}catch{return false}};
 if(new URL(location.href).searchParams.get('meca_exclure_mes_visites')==='1'){load();return}
 let panel;
 function open(){
  if(panel?.isConnected)return;
  panel=document.createElement('aside');panel.setAttribute('aria-label','Mesure d’audience facultative');
  panel.style.cssText='position:fixed;bottom:12px;left:12px;right:12px;max-width:480px;z-index:5000;background:#fff;color:#26221e;border:1px solid #c5b28a;border-radius:10px;padding:14px;box-shadow:0 6px 24px #0002;font:14px system-ui';
  const p=document.createElement('p');p.style.margin='0 0 10px';p.textContent='Autorisez-vous la mesure de fréquentation de cette page, sans publicité ciblée ? Vous pouvez modifier votre choix à tout moment.';
  const actions=document.createElement('div');actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
  for(const [value,label] of [['no','Refuser'],['yes','Accepter']]){
   const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='font:inherit;padding:8px 14px;border:1px solid #8a795e;border-radius:6px;background:#fff;color:#29241d;cursor:pointer';
   b.onclick=()=>{const before=read();try{localStorage.setItem(key,value)}catch{}panel.remove();if(value==='yes'&&!excluded())load();else if(before==='yes')location.reload()};actions.append(b);
  }panel.append(p,actions);document.body.append(panel);
 }
 setting?.addEventListener('click',open);
 if(excluded()||navigator.webdriver===true)return;
 if(read()==='yes')load();else if(read()!=='no')open();
})();
