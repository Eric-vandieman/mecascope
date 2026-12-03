'use strict';
window.mecaSuppliers=async function(main,path){
 if(path!=='/admin/fournisseurs')return;
 const api=async payload=>{
  const renew=await fetch('/api/admin',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'session'}),cache:'no-store'});
  if(!renew.ok)throw Error('Reconnectez-vous à l’administration.');
  const r=await fetch('/api/fournisseurs',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(d.message||'Opération impossible');
  return d.result;
 };
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=String(text);return n};
 const btn=(name,fn,secondary=false)=>{const b=el('button','btn '+(secondary?'dark':'orange')+' meca-fbtn',name);b.type='button';b.onclick=fn;return b};
 const safeLink=(url,caption)=>{try{const u=new URL(url);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)return null;const a=el('a','meca-supplier-link',caption);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a}catch{return null}};
 const fmtDate=x=>{try{return new Date(x).toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric'})}catch{return '—'}};
 const labels={telephone:'Téléphone',email:'E-mail',formulaire:'Formulaire',autre:'Autre',en_attente:'En attente',positif:'Positif',negatif:'Négatif',sans_reponse:'Sans réponse'};
 const types={automobile:'Automobile',moto:'Moto',quad:'Quad / ATV',scooter:'Scooter',agricole:'Tracteur / agricole',collection:'Véhicule de collection',poids_lourd:'Poids lourd',engins:'Engins / TP',multi:'Multisecteur'};
 const vehicleTypes=['automobile','moto','quad','scooter','agricole','collection','poids_lourd','engins'];
 const state={suppliers:[],contacts:[],dossier:null,type:'particulier',vehicleCategory:null,loading:false};
 const root=el('section','meca-suppliers-root');
 main.replaceChildren(root);
 root.innerHTML=`<div class="pagehead"><div><h1>Fournisseurs</h1><p class="muted">Trouve tes contacts et ouvre les bons sites pour rechercher une pièce.</p></div></div>
 <div class="meca-sup-tabs" aria-label="Vues fournisseurs"><button type="button" class="meca-sup-tab" data-view="directory" aria-pressed="true" aria-controls="meca-sup-directory">Annuaire <span id="meca-sup-count"></span></button><button type="button" class="meca-sup-tab" data-view="sites" aria-pressed="false" aria-controls="meca-sup-sites">Sites de recherche <span id="meca-sup-web-count"></span></button></div>
 <div id="meca-sup-directory">
 <div class="meca-supplier-toolbar"><input id="meca-f-search" placeholder="Nom, pièce, spécialité ou pays…" aria-label="Rechercher un fournisseur"><select id="meca-f-category" aria-label="Catégorie de fournisseurs"></select><select id="meca-f-zone" aria-label="Zone des fournisseurs"><option value="">France et Monde</option><option value="France">France</option><option value="Monde">Monde</option></select><button id="meca-f-add" class="btn orange" type="button">+ Ajouter un fournisseur</button></div>
 <p id="meca-f-status" role="status"></p><div class="meca-supplier-summary" id="meca-f-metrics"></div><div id="meca-f-list" class="meca-sup-groups"></div>
 <p class="meca-supplier-help">Les pourcentages reflètent les réponses enregistrées, pas la qualité ou la disponibilité des pièces.</p></div>
 <div id="meca-sup-sites" hidden>
 <div class="meca-supplier-toolbar"><input id="meca-site-search" placeholder="GPA, Aximoto, moteurs…" aria-label="Filtrer les sites"><select id="meca-site-category" aria-label="Catégorie de sites"></select><select id="meca-site-zone" aria-label="Zone des sites"><option value="">France et Monde</option><option value="France">France</option><option value="Monde">Monde</option></select></div>
 <p class="meca-supplier-help">Les boutons ouvrent l’outil du fournisseur dans un nouvel onglet. Aucun critère du dossier n'est transmis. Pour la France, vérifie le lieu de départ indiqué sur chaque annonce.</p>
 <p id="meca-site-count" class="muted" role="status"></p><div class="meca-sup-groups" id="meca-site-list"></div></div>`;
 const directorySelect=el('select','meca-f-dossier-select');
 if(directorySelect){
  directorySelect.setAttribute('aria-label','Dossier de recherche');
  const place=el('div','meca-f-dossier-chooser');
  place.append(el('strong','','Travailler sur un dossier : '),directorySelect);
  root.querySelector('.meca-supplier-toolbar')?.before(place);
  directorySelect.onchange=load;
 }
 const search=root.querySelector('#meca-f-search'),category=root.querySelector('#meca-f-category'),results=root.querySelector('#meca-f-list'),status=root.querySelector('#meca-f-status');

 const fold=value=>String(value??'').toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const zone=root.querySelector('#meca-f-zone'),siteCategory=root.querySelector('#meca-site-category'),siteZone=root.querySelector('#meca-site-zone'),siteSearch=root.querySelector('#meca-site-search'),siteList=root.querySelector('#meca-site-list');
 const categoryOrder=['automobile','moto','scooter','quad','agricole','collection','poids_lourd','engins','multi'];
 for(const select of [category,siteCategory]){
  select.append(new Option('Toutes les catégories',''));
  for(const key of categoryOrder)select.append(new Option(types[key],key));
 }
 const refs=window.mecaSupplierDirectory||{sites:[],official:{}};
 const labelsSite={recherche:'Rechercher une pièce',catalogue:'Ouvrir le catalogue',demande:'Ouvrir le formulaire',pro:'Ouvrir l’accès pro',annonces:'Rechercher dans les annonces',site:'Ouvrir le site'};
 const notesSite={recherche:'Recherche de pièces',catalogue:'Choix de la pièce ou du véhicule',demande:'Demande à envoyer manuellement',pro:'Accès professionnel ou compte requis',annonces:'Plateforme d’annonces',site:'Accès direct au fournisseur'};
 const host=value=>{try{return new URL(value).hostname.replace(/^www\./,'')}catch{return ''}};
 const byDomain=new Map(),byName=new Map();
 for(const r of refs.sites){
  for(const d of [host(r[2]),...(r[5]||'').split('|')].filter(Boolean))if(!byDomain.has(d))byDomain.set(d,r);
  byName.set(fold(r[0]),r);
 }
 const official=s=>s.site_web||refs.official[s.nom]||null;
 const sourceFor=s=>byName.get(fold(s.nom))||byDomain.get(host(official(s)));
 const match=(q,text)=>q.split(' ').every(word=>fold(text).includes(word));
 const group=(parent,title,cls='')=>{
  const section=el('section','meca-sup-group '+cls);
  section.append(el(cls==='meca-sup-region'?'h2':'h3','',title));
  parent.append(section);return section;
 };
 const plural=(n,one,many)=>n+' '+(n===1?one:many);
 const scompare=(a,b)=>a.localeCompare(b,'fr',{sensitivity:'base',numeric:true});
 const groupCategories=(parent,items,filter,keyFor,make)=>{
  const groups=new Map();
  for(const item of items){
   const key=filter||keyFor(item)||'multi';
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(item);
  }
  for(const key of [...groups.keys()].sort((a,b)=>(categoryOrder.indexOf(a)+9)%9-(categoryOrder.indexOf(b)+9)%9)){
   const records=groups.get(key);
   const block=group(parent,(types[key]||'Autre')+' · '+records.length);
   const grid=el('div','meca-supplier-grid');for(const r of records)grid.append(make(r));block.append(grid);
  }
 };
 function renderSites(){
  siteList.replaceChildren();
  const cat=siteCategory.value, area=siteZone.value, q=fold(siteSearch.value);
  const rows=refs.sites.filter(r=>(!cat||r[3].includes(cat))&&(!area||r[1]===area)&&match(q,[r[0],host(r[2]),...r[3].map(key=>types[key]),notesSite[r[4]]].join(' '))).sort((a,b)=>scompare(a[0],b[0]));
  root.querySelector('#meca-sup-web-count').textContent=refs.sites.length;
  root.querySelector('#meca-site-count').textContent=plural(rows.length,'site affiché','sites affichés');
  for(const area of ['France','Monde']){
   const list=rows.filter(r=>r[1]===area);
   if(!list.length)continue;
   groupCategories(group(siteList,area+' · '+list.length,'meca-sup-region'),list,cat,r=>r[3][0],r=>{
    const card=el('article','meca-f-supplier-card meca-sup-site');
    card.append(el('strong','meca-sup-title',r[0]),el('p','muted',notesSite[r[4]]+' · '+r[3].map(c=>types[c]).join(' / ')));
    const link=safeLink(r[2],labelsSite[r[4]]+' ↗');link.classList.add('meca-sup-visit');
    link.setAttribute('aria-label',labelsSite[r[4]]+' sur '+r[0]+' (nouvel onglet)');
    const addr=safeLink(r[2],host(r[2]));addr.classList.add('meca-sup-address');
    card.append(addr,link);return card;
   });
  }
  if(!rows.length)siteList.append(el('p','muted','Aucun site ne correspond à ces filtres.'));
 }
 function activateView(view){
  for(const tab of root.querySelectorAll('[data-view]'))tab.setAttribute('aria-pressed',String(tab.dataset.view===view));
  root.querySelector('#meca-sup-directory').hidden=view!=='directory';
  root.querySelector('#meca-sup-sites').hidden=view!=='sites';
 }
 for(const tab of root.querySelectorAll('[data-view]'))tab.onclick=()=>activateView(tab.dataset.view);
 siteSearch.oninput=renderSites;siteCategory.onchange=renderSites;siteZone.onchange=renderSites;
 renderSites();
 const error=e=>{status.textContent=String(e?.message||e)};
 const supplierModal=(record=null)=>{
  const overlay=el('div','meca-supplier-overlay');
  const modal=el('form','meca-supplier-modal');
  modal.innerHTML='<h2>Fiche fournisseur</h2><div class="meca-f-form-grid"><label>Nom<input name="name" required maxlength="160"></label><label>Pays<input name="country" maxlength="80" value="France"></label><label>Spécialités<input name="specialties" maxlength="450" placeholder="Ex. boîtes de vitesse anciennes"></label><label>Téléphone<input name="phone" type="tel"></label><label>E-mail<input name="email" type="email"></label><label>Site web<input name="website" type="url" placeholder="https://"></label><label>Page contact<input name="contactUrl" type="url" placeholder="https://"></label><label>Source des coordonnées<input name="sourceUrl" type="url" placeholder="https://"></label><label class="full">Notes internes<textarea name="notes" maxlength="2000" rows="3"></textarea></label></div><div class="meca-f-actions"><button type="submit" class="btn orange">Enregistrer</button><button type="button" class="btn dark" data-close>Annuler</button></div><p role="status"></p>';
  const data={name:record?.nom||'',category:record?.categorie||'automobile',country:record?.pays||'France',specialties:record?.specialites||'',phone:record?.telephone||'',email:record?.email||'',website:record?official(record)||'':'',contactUrl:record?.contact_url||'',sourceUrl:record?.source_url||'',notes:record?.note_privee||''};
  for(const [key,value] of Object.entries(data))if(modal.elements.namedItem(key))modal.elements.namedItem(key).value=value;
  const choices=el('fieldset','meca-f-category-choices');
  const legend=el('legend','','Catégories prises en charge (plusieurs possibles)');choices.append(legend);
  for(const v of vehicleTypes){
   const label=el('label','meca-f-choice'),input=document.createElement('input');
   input.type='checkbox';input.name='vehicleCategory';input.value=v;
   input.checked=(record?.categories||[record?.categorie||'automobile']).includes(v);
   label.append(input,document.createTextNode(types[v]));choices.append(label);
  }
  modal.querySelector('.meca-f-form-grid').append(choices);
  modal.querySelector('[data-close]').onclick=()=>overlay.remove();
  modal.onsubmit=async ev=>{
   ev.preventDefault();const submit=modal.querySelector('[type=submit]');submit.disabled=true;modal.querySelector('[role=status]').textContent='Enregistrement…';
   try{
    const categories=[...modal.querySelectorAll('input[name="vehicleCategory"]:checked')].map(n=>n.value);
    if(!categories.length)throw Error('Coche au moins une catégorie de véhicules.');
    const payload=Object.fromEntries(new FormData(modal));delete payload.vehicleCategory;
    const result=await api({action:'save',id:record?.id||null,...payload,category:categories[0]});
    await api({action:'categories',id:result,categories});
    overlay.remove();await load();
   }
   catch(e){modal.querySelector('[role=status]').textContent=e.message}finally{submit.disabled=false}
  };
  overlay.append(modal);document.body.append(overlay);
 };
 const contactModal=supplier=>{
  if(!state.dossier){status.textContent='Choisis d’abord un dossier.';return}
  const overlay=el('div','meca-supplier-overlay');const form=el('form','meca-supplier-modal');
  form.innerHTML='<h2>Noter un contact fournisseur</h2><p class="muted">Cet enregistrement concerne uniquement le dossier sélectionné. Aucun appel ni e-mail n’est envoyé automatiquement.</p><div class="meca-f-form-grid"><label>Canal<select name="channel"><option value="telephone">Appel téléphonique</option><option value="email">E-mail</option><option value="formulaire">Formulaire web</option><option value="autre">Autre</option></select></label><label>Relancer le (facultatif)<input type="date" name="reminder"></label><label class="full">Compte rendu / pièce demandée<textarea name="notes" rows="4" maxlength="2500" placeholder="Référence OEM, prix demandé, interlocuteur…"></textarea></label></div><div class="meca-f-actions"><button type="submit" class="btn orange">Enregistrer le contact</button><button type="button" class="btn dark" data-close>Annuler</button></div><p role="status"></p>';
  form.insertBefore(el('p','meca-f-identify','Fournisseur : '+supplier.nom),form.children[1]);
  form.querySelector('[data-close]').onclick=()=>overlay.remove();
  form.onsubmit=async e=>{e.preventDefault();const submit=form.querySelector('[type=submit]');submit.disabled=true;
   try{const vals=Object.fromEntries(new FormData(form));await api({action:'contact',supplier:supplier.id,dossier:state.dossier,type:state.type,channel:vals.channel,notes:vals.notes,reminder:vals.reminder||null});overlay.remove();await load()}
   catch(e){form.querySelector('[role=status]').textContent=e.message}finally{submit.disabled=false}
  };
  overlay.append(form);document.body.append(overlay);
 };
 function render(){
  if(!root.isConnected)return;
  const q=fold(search.value), filter=category.value, area=zone.value;
  const country=s=>fold(s.pays)==='france'?'France':s.pays?'Monde':'À vérifier';
  const sorted=state.suppliers.filter(s=>(!filter||(s.categories||[s.categorie]).includes(filter))&&(!area||country(s)===area)&&match(q,[s.nom,s.pays,s.specialites,host(official(s)),...(s.categories||[s.categorie]).map(k=>types[k])].join(' ')))
   .sort((a,b)=>(state.dossier?(b.contacts_dossier-a.contacts_dossier):0)||scompare(a.nom,b.nom));
  results.replaceChildren();
  const metric=root.querySelector('#meca-f-metrics');metric.replaceChildren();
  if(!state.dossier)root.querySelector('#meca-sup-count').textContent=state.suppliers.length||'';
  const totals=[['Fiches affichées',sorted.length],['Contacts enregistrés',sorted.reduce((a,s)=>a+Number(s.nb_contacts||0),0)],['Réponses positives',sorted.reduce((a,s)=>a+Number(s.nb_positifs||0),0)],['Réponses négatives',sorted.reduce((a,s)=>a+Number(s.nb_negatifs||0),0)]];
  for(const [label,num] of totals){const box=el('div','meca-f-kpi');box.append(el('strong','',num),el('span','',label));metric.append(box)}
  function makeCard(s){
   const card=el('article','meca-f-supplier-card'+(s.contacts_dossier?' contacted':''));
   const title=el('div','meca-f-card-title');title.append(el('strong','',s.nom),el('span','meca-f-tag',(s.categories||[s.categorie]).map(c=>types[c]||c).join(' · ')));card.append(title);
   card.append(el('p','meca-f-card-sub',s.pays+' · '+(s.specialites||'Spécialité à préciser')));
   const row=el('div','meca-f-card-stats');
   for(const text of [s.nb_contacts+' contacts',s.nb_positifs+' positifs',s.nb_negatifs+' négatifs',s.nb_sans_reponse+' sans réponse'])row.append(el('span','',text));
   card.append(row);
   const sample=Number(s.nb_positifs)+Number(s.nb_negatifs);
   card.append(el('p','meca-f-score',sample>=3?('Réponses positives : '+s.taux_positif+' % ('+sample+' réponses)'):'Score en construction · '+sample+' réponse(s) documentée(s)'));
   if(state.dossier&&s.contacts_dossier)card.append(el('p','meca-f-already','✓ Déjà contacté pour CE dossier · '+s.contacts_dossier+' fois'));
   if(s.dernier_contact)card.append(el('p','meca-f-last','Dernier contact : '+fmtDate(s.dernier_contact)));
   const links=el('div','meca-f-card-links');
   if(s.telephone){const a=el('a','','☎ '+s.telephone);a.href='tel:'+s.telephone.replace(/[^\d+]/g,'');links.append(a)}
   if(s.email&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.email)){const a=el('a','','✉ '+s.email);a.href='mailto:'+s.email;links.append(a)}
   const site=official(s)||sourceFor(s)?.[2], target=sourceFor(s);
   const website=safeLink(site,host(site));
   if(website)links.append(website);else links.append(el('span','muted','Site officiel non vérifié'));
   for(const [url,caption] of [[s.contact_url,'Page contact'],[s.source_url,'Source des coordonnées']]){const link=safeLink(url,caption);if(link)links.append(link)}
   card.append(links);
   const actions=el('div','meca-f-card-actions');
   if(target){
    const direct=safeLink(target[2],labelsSite[target[4]]+' ↗');
    direct.classList.add('meca-sup-visit');actions.append(direct);
   }
   if(state.dossier)actions.append(btn(s.contacts_dossier?'Noter une relance':'Noter le contact',()=>contactModal(s)));
   actions.append(btn('Modifier la fiche',()=>supplierModal(s),true));
   card.append(actions);return card;
  }
  for(const area of ['France','Monde','À vérifier']){
   const list=sorted.filter(s=>country(s)===area);
   if(list.length)groupCategories(group(results,area+' · '+list.length,'meca-sup-region'),list,filter,s=>s.categorie,makeCard);
  }
  if(!sorted.length)results.append(el('p','muted','Aucun fournisseur ne correspond à ces filtres.'));
 }
 let revision=0;
 async function load(){
  const thisRevision=++revision;
  const selected=directorySelect?.value||'';
  const [chosenType,chosenId]=selected.split('|');
  const dossier=chosenId||null;
  const type=chosenType||'particulier';
  state.dossier=dossier;state.type=type;
  status.textContent='Chargement des fournisseurs…';
  try{
   const data=await api({action:'list',dossier,type});
   if(thisRevision!==revision||!root.isConnected)return;
   state.suppliers=Array.isArray(data.fournisseurs)?data.fournisseurs:[];
   state.contacts=Array.isArray(data.contacts)?data.contacts:[];
   const automaticCategory=data.categorie_dossier;
   state.vehicleCategory=automaticCategory;
   if(dossier){
    category.value='';
    status.textContent=automaticCategory==='inconnu'?
      'Catégorie du dossier non renseignée : aucun fournisseur proposé avant classification.' :
      state.suppliers.length+' fournisseur(s) adaptés à '+(types[automaticCategory]||automaticCategory)+' uniquement';
   }else status.textContent=state.suppliers.length+' fournisseur(s) dans le répertoire';
   category.style.display=dossier?'none':'';

   render();
  }catch(e){if(thisRevision===revision){error(e);state.suppliers=[];state.contacts=[];render()}}
 }
 root.querySelector('#meca-f-add').onclick=()=>supplierModal();
 search.oninput=render;category.onchange=render;zone.onchange=render;
 if(directorySelect){
  directorySelect.append(new Option('Répertoire général — choisir un dossier',''));
  try{
   const dossiers=await api({action:'dossiers'});
   for(const d of dossiers||[])directorySelect.append(new Option(d.reference+' · '+d.client+' ('+(d.type==='professionnel'?'Pro':'Particulier')+')',d.type+'|'+d.id));
   const request=new URLSearchParams(location.hash.split('?')[1]||'');
   const dossierId=request.get('dossier');
   if(dossierId){const kind=request.get('source')==='professionnel'?'professionnel':'particulier';const value=kind+'|'+dossierId;if([...directorySelect.options].some(o=>o.value===value))directorySelect.value=value;}
  }catch(e){error(e)}
 }
 await load();
};