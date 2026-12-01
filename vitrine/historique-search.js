/* Mécascope — Recherche documentaire multicritère, sans collecte du VIN. */
(() => {
  'use strict';
  const categories = [
    ['/guides/pieces-auto-introuvables.html','Automobile'],
    ['/guides/moteurs-et-boites-rares.html','Moteurs et boîtes'],
    ['/guides/pieces-moto-quad-ssv.html','Moto, quad et SSV'],
    ['/guides/pieces-collection.html','Collection'],
    ['/guides/pieces-agricoles.html','Agricole']
  ];
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const formHTML = `<section class="meca-catalogue-search" aria-label="Recherche dans les fiches documentaires"><h2>Rechercher une pièce dans le répertoire</h2><p>Renseignez un ou plusieurs critères. Les résultats proviennent uniquement des fiches publiées.</p><form id="meca-catalogue-form" autocomplete="off"><div class="meca-catalogue-fields">
  <label>Marque<input name="marque" placeholder="Ex. Peugeot, Polaris" maxlength="60"></label>
  <label>Modèle<input name="modele" placeholder="Ex. 205 GTI, RZR XP4" maxlength="80"></label>
  <label>Année recherchée<input name="annee" type="number" min="1900" max="2035" placeholder="Ex. 2018"></label>
  <label>Référence OEM<input name="oem" placeholder="N° constructeur" maxlength="80"></label>
  <label>VIN<input name="vin" placeholder="17 caractères" maxlength="17" autocapitalize="characters"></label></div>
  <div class="meca-catalogue-actions"><button type="submit">Rechercher dans les fiches</button><button type="reset" class="meca-search-clear">Effacer les critères</button></div></form>
  <p class="meca-catalogue-hint">OEM : recherche exacte dans les références renseignées. VIN : ce répertoire ne contient pas de correspondance VIN certifiée ; pour une vérification par châssis, utilisez la <a href="/#demande">recherche personnalisée</a>. Aucune donnée saisie ici n'est envoyée à Mécascope.</p>
  <div id="meca-search-results" role="status" aria-live="polite"></div></section>`;
  function entries(doc, path, category) {
    return [...doc.querySelectorAll('article.entry')].map(entry => {
      const title=entry.querySelector('h2,h3')?.textContent.trim() || '';
      const history=entry.textContent.match(/Historique (?:du modèle|technique|de la pièce)\s*:\s*([^.]*)/i)?.[1] || '';
      const ranges=[...history.matchAll(/(19\d{2}|20\d{2})\s*[–-]\s*(19\d{2}|20\d{2})/g)].map(m=>[+m[1],+m[2]]);
      const oemText=entry.querySelector('p') ? [...entry.querySelectorAll('p')].find(p=>/Référence OEM\s*:/.test(p.textContent))?.textContent || '' : '';
      const oem=oemText.replace(/^.*?Référence OEM\s*:\s*/i,'').trim();
      return {entry,title,path:path+'#'+entry.id,category,keywords:normalize(entry.dataset.keywords+' '+title),ranges,oem: /non indiqué|non précisé|à identifier/i.test(oem)?'':normalize(oem),node:entry};
    });
  }
  function matches(item,q){
    if(q.marque && !item.keywords.includes(q.marque))return false;
    if(q.modele && !item.keywords.includes(q.modele))return false;
    if(q.annee && (!item.ranges.length || !item.ranges.some(([a,b])=>+q.annee>=a && +q.annee<=b)))return false;
    if(q.oem && (!item.oem || !item.oem.includes(q.oem)))return false;
    if(q.vin)return false; // Ne pas deviner une compatibilité VIN à partir d'une simple année.
    return true;
  }
  function query(form){const data=new FormData(form);const q={};for(const [k,v] of data)q[k]=normalize(v);return q;}
  function resultMarkup(items,total){
    const show=items.slice(0,40);
    const intro=`<p><strong>${total} fiche${total>1?'s':''} correspondante${total>1?'s':''}</strong>${total>40?' — 40 premiers résultats présentés':''}.</p>`;
    return intro+(show.length?'<ul class="meca-found-items">'+show.map(x=>`<li><a href="${x.path}">${escapeHTML(x.title)}</a><small>${escapeHTML(x.category)}</small></li>`).join('')+'</ul>':'<p>Aucun résultat documentaire. Essayez moins de critères, ou <a href="/#demande">demandez une recherche humaine</a>.</p>');
  }
  function escapeHTML(value){return String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}
  const main=document.querySelector('.meca-historique main');
  if(!main)return;
  const local=document.querySelector('#catalogue');
  if(local){
    const old=document.querySelector('#filter');
    if(old){old.closest('section')?.remove();}
    local.insertAdjacentHTML('beforebegin',formHTML);
    const form=document.querySelector('#meca-catalogue-form'),out=document.querySelector('#meca-search-results');
    const all=entries(document,location.pathname,'Cette catégorie');
    const apply=()=>{const q=query(form);let found=0;for(const x of all){const yes=matches(x,q);x.node.hidden=!yes;if(yes)found++;}
      out.innerHTML=`<p><strong>${found} fiche${found>1?'s':''} affichée${found>1?'s':''} sur ${all.length}</strong></p>`+(q.vin?'<p>La correspondance VIN nécessite une vérification spécialisée : aucune fiche ne peut être validée à partir du VIN seul.</p>':'');
    };
    form.addEventListener('submit',e=>{e.preventDefault();apply();});
    form.addEventListener('reset',()=>setTimeout(apply,0));apply();
  } else {
    const target=main.querySelector('.history-summary')||main.querySelector('.meca-history-hero');
    if(!target)return;
    target.insertAdjacentHTML('afterend',formHTML);
    const form=document.querySelector('#meca-catalogue-form'),out=document.querySelector('#meca-search-results');
    form.addEventListener('reset',()=>{out.innerHTML='';});
    form.addEventListener('submit',async e=>{
      e.preventDefault();const q=query(form);
      if(!Object.values(q).some(Boolean)){out.innerHTML='<p>Indiquez au moins un critère de recherche.</p>';return;}
      if(q.vin){out.innerHTML='<p>Le VIN ne peut pas être rapproché de façon fiable des fiches documentaires sans base de correspondances constructeur. <a href="/#demande">Faire vérifier mon VIN dans une demande personnalisée</a>.</p>';return;}
      out.textContent='Recherche dans les cinq catégories…';
      try{
        const results=await Promise.all(categories.map(async([path,name])=>{const response=await fetch(path,{credentials:'same-origin'});if(!response.ok)throw Error('Chargement impossible');const doc=new DOMParser().parseFromString(await response.text(),'text/html');return entries(doc,path,name).filter(x=>matches(x,q));}));
        const found=results.flat();out.innerHTML=resultMarkup(found,found.length);
      }catch{out.textContent='Recherche temporairement indisponible. Vous pouvez ouvrir un guide et utiliser son filtre.';}
    });
  }
})();
// Même mesure agrégée que les autres pages, sans collecter les recherches, VIN ni paramètres.
(()=>{try{if(window.__mecaHistoryVisitTracked)return;window.__mecaHistoryVisitTracked=true;let visitor=sessionStorage.getItem('meca-session-visit');if(!visitor){visitor=crypto.randomUUID();sessionStorage.setItem('meca-session-visit',visitor)}fetch('/api/unitaire',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'visit',visitor,path:location.pathname}),keepalive:true}).catch(()=>{})}catch{}})();
