'use strict';
(function(){
 if(window.__mecaPrestigePublicCount)return;window.__mecaPrestigePublicCount=true;
 const url=new URL(location.href);
 if(url.searchParams.get('meca_exclure_mes_visites')==='1'){
  document.cookie='__Host-meca-sans-stats=1; Path=/; Max-Age=34560000; SameSite=Lax; Secure';
  url.searchParams.delete('meca_exclure_mes_visites');history.replaceState(history.state,'',url.pathname+url.search+url.hash);return;
 }
 if(navigator.webdriver===true)return;
 // Respecter les préférences antérieures, sans créer ni réutiliser un identifiant visiteur.
 try{if(localStorage.getItem('meca-proprietaire-sans-stats')==='1'||localStorage.getItem('meca-prestige-public-audience-v1')==='no')return}catch{}
 const category=(v)=>{v=String(v||'').toLowerCase();if(/^(facebook|fb|meta)$/.test(v))return 'facebook';if(/^(instagram|ig)$/.test(v))return 'instagram';if(/^(linkedin|tiktok|google)$/.test(v))return v;return null};
 let source=category(url.searchParams.get('utm_source'))||'direct';
 if(source==='direct'&&document.referrer){try{const host=new URL(document.referrer).hostname.toLowerCase();const is=d=>host===d||host.endsWith('.'+d);source=is('facebook.com')||is('fb.com')||is('fb.me')?'facebook':is('instagram.com')?'instagram':is('linkedin.com')||is('lnkd.in')?'linkedin':is('tiktok.com')?'tiktok':is('google.com')||is('google.fr')?'google':is('xn--mcascope-b1a.fr')||is('mecascope-site.vercel.app')?'mecascope':'other'}catch{source='other'}}
 let referrerHost='';
 try{const ref=new URL(document.referrer||'');if(['http:','https:'].includes(ref.protocol))referrerHost=ref.hostname.toLowerCase();}catch{}
 const tags=['sms','facebook','instagram','linkedin','tiktok','google','bing','whatsapp','email','forum','qr'];
 const utm=(url.searchParams.get('utm_source')||'').toLowerCase(),medium=(url.searchParams.get('utm_medium')||'').toLowerCase();
 const tag=tags.includes(utm)?utm:tags.includes(medium)?medium:'';
 let sent=false;
 function count(){if(sent||document.visibilityState!=='visible')return;sent=true;fetch('/api/unitaire',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'prestige-public-view',source,attribution:1,referrerHost,tag}),keepalive:true}).catch(()=>{})}
 count();document.addEventListener('visibilitychange',count);
})();
