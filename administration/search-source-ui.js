'use strict';
(()=>{
 const node=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e};
 const verifiedHost=url=>url.protocol==='https:'&&url.hostname==='www.facebook.com'&&!url.port&&!url.username&&!url.password;
 const safe=(input,manual)=>{try{
  const url=new URL(input);
  if(!verifiedHost(url))return null;
  if(manual&&url.pathname==='/marketplace/search/')return url.href;
  if(!manual&&/^\/marketplace\/item\/\d{5,24}\/$/.test(url.pathname))return url.origin+url.pathname;
  return null;
 }catch{return null}};
 function manualURL(fields=[]){
  const clean=v=>String(v||'').normalize('NFKC').replace(/https?:\/\/\S+|\b[^\s]+@[^\s]+\b|(?:\+\d{2,3}|0)[\s.-]*\d(?:[\s.-]*\d){8,10}\b|\b[A-HJ-NPR-Z0-9]{17}\b/gi,' ')
   .replace(/[^\p{L}\p{N}\s._'-]+/gu,' ').replace(/\s+/g,' ').trim().slice(0,75);
  const u=new URL('https://www.facebook.com/marketplace/search/');
  const q=[...new Set(fields.map(clean).filter(Boolean))].join(' ').slice(0,230);
  if(q)u.searchParams.set('query',q);
  return u.href;
 }
 function createManual(){
  const link=node('a','Chercher sur Facebook Marketplace');link.href=manualURL();link.target='_blank';link.rel='noopener noreferrer';
  link.className='btn dark small';
  return link;
 }
 function render(data,parent,{includeManual=false}={}){
  if(!data||typeof data!=='object')return;
  const section=node('section');section.className='meca-facebook-results';section.style.cssText='padding:13px 15px;margin-top:12px;border:1px solid #5b86b1;border-left-width:4px;border-radius:10px;background:#1a2939';
  section.append(node('h3','Facebook Marketplace'));
  const list=node('ul');
  for(const entry of Array.isArray(data.pistes)?data.pistes.slice(0,8):[]){
   const href=safe(entry?.url,false);if(!href)continue;
   const item=node('li'),link=node('a',entry.titre||'Ouvrir l’annonce Facebook');link.href=href;link.target='_blank';link.rel='noopener noreferrer';
   item.append(link);list.append(item);
  }
  if(list.children.length){
   section.append(node('p','Annonces publiques repérées. Compatibilité, prix, localisation et disponibilité à vérifier sur Facebook.'),list);
  }else if(data.statut==='aucune_annonce_publique'){
   section.append(node('p','Aucune annonce Facebook indexée n’a été retenue. Il peut y en avoir d’autres à voir directement dans Marketplace.'));
  }else{
   section.append(node('p','Recherche Facebook publique non confirmée. Ouvre Marketplace pour vérifier avec ta session.'));
  }
  if(includeManual){
   const a=createManual();a.href=safe(data.url,true)||a.href;section.append(a);
  }
  parent.append(section);
 }
 window.mecaSearchSources={manualURL,createManual,render};
})();
