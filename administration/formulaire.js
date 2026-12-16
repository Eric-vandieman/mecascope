'use strict';
window.mecaAdminFormulaire=async function(main,kind){
 const response=await fetch('/formulaire-champs.html?v=20261216-camping-stable',{credentials:'same-origin'});
 if(!response.ok)throw Error('Le formulaire n’a pas pu être chargé.');
 const fields=await response.text();
 if(!main.isConnected)return;
 const fromDossier=new URLSearchParams(location.hash.split('?')[1]||'').get('origine')==='dossier'&&kind==='vehicle'?window.mecaVehicleWorkDraft:null;
 if(fromDossier)delete window.mecaVehicleWorkDraft;
 const part=kind!=='vehicle';
 main.querySelector('#meca-form-workspace').innerHTML=`
 <nav class="meca-form-tabs" aria-label="Type de recherche">
  <a href="#/admin/formulaire?type=piece" ${part?'aria-current="page"':''}>Pièces</a>
  <a href="#/admin/formulaire?type=vehicule" ${!part?'aria-current="page"':''}>Véhicules</a>
 </nav>
 <form class="meca-form-search">${fields}
 <p class="intake-small">Utilisez uniquement des critères techniques. N’indiquez pas de nom, d’e-mail ou de numéro de téléphone dans les précisions. Aucun dossier, paiement ou message n’est créé.</p>
 <div class="meca-form-actions">
  <button type="submit" name="engineMode" value="web">Rechercher sur le web avec OpenAI</button>
  <button type="submit" name="engineMode" value="mecascope">Utiliser le moteur Mécascope</button>
 </div>
 <p class="intake-small">Les deux moteurs excluent Le Bon Coin. Les annonces Facebook Marketplace repérées sur le web public sont affichées à part, à vérifier.</p>
 <p data-feedback role="status" aria-live="polite"></p>
 </form>
 <div class="meca-form-results" data-results></div>`;
 const form=main.querySelector('form'), f=form.elements;
 if(!part){
  const marketplace=window.mecaVehicleCarClassic?.();
  if(marketplace)form.before(marketplace);
 }
 const feedback=main.querySelector('[data-feedback]'), results=main.querySelector('[data-results]');
 const facebookShortcut=window.mecaSearchSources?.createManual();
 if(facebookShortcut){
  form.querySelector('.meca-form-actions')?.append(facebookShortcut);
  const updateFacebook=()=>{facebookShortcut.href=window.mecaSearchSources.manualURL([f.make.value,f.model.value,
   ...(part?[f.partName.value,f.oem?.value,f.reference?.value]:[f.seats.value?f.seats.value+" places":"",f.transmission.value])]);};
  form.addEventListener('input',updateFacebook);form.addEventListener('change',updateFacebook);
  // Saisies reprises depuis un dossier après le montage des contrôles.
  queueMicrotask(updateFacebook);
 }

 f.kind.value=part?'part':'vehicle';
 f.make.required=f.model.required=false;
 const label=(id,value)=>{form.querySelector('#'+id).textContent=value};
 label('intake-make-label',part?'Marque':'Marque(s) souhaitée(s)');
 label('intake-model-label',part?'Modèle':'Modèle(s) souhaité(s)');
 label('intake-details-label',part?'Précisions sur la pièce':'Précisions sur votre besoin');
 if(!part){
  f.make.placeholder='Ex. Renault, Peugeot';f.model.placeholder='Ex. Clio, 208';
  label('intake-details-hint','Par exemple : usage quotidien, impératifs et compromis possibles.');
 }
 form.querySelectorAll('[data-mode]').forEach(n=>{
  const show=n.dataset.mode===f.kind.value;n.hidden=!show;
  if(n.tagName==='FIELDSET')n.disabled=!show;
  else n.querySelectorAll('input,select').forEach(el=>{el.disabled=!show});
 });
 for(const o of f.category.querySelectorAll('[data-vehicle-only]'))o.hidden=o.disabled=part;
 f.zone.querySelector('[value=radius]').hidden=f.zone.querySelector('[value=radius]').disabled=part;
 if(fromDossier&&/^[a-f0-9-]{36}$/i.test(fromDossier.id||'')){
  const back=document.createElement('a');back.className='btn dark';back.textContent='Retour au dossier client';
  back.href='#/admin/demandes?dossier='+encodeURIComponent(fromDossier.id);
  main.querySelector('.meca-form-tabs')?.append(back);
  for(const [name,value] of Object.entries(fromDossier.values||{}))if(f[name]&&value!=null&&value!==''){
   if(window.mecaIntakeRestoreValue?.(form,name,value))continue;
   if(name!=='transmission'){f[name].value=value;continue;}
   const saved=String(value).trim().slice(0,50);
   const auto=/\b(?:auto|automatique|automatic|bva|dsg|cvt|edc|dct|tiptronic)\b/i.test(saved);
   const manual=/\b(?:manuel(?:le)?|manual|bvm|bm)\b/i.test(saved);
   if(auto!==manual)f[name].value=auto?'Automatique':'Manuelle';
   else if(saved&&saved!=='Sans préférence'){
    f[name].add(new Option('Dossier : '+saved,saved));f[name].value=saved;
   }
  }
 }
 window.mecaIntakeVehicleOptions?.(form);
 window.mecaVehicleSuggest?.(form,{endpoint:'https://xn--mcascope-b1a.fr/api/vehicle-catalog'});
 const toggleRadius=()=>{
  const visible=!part&&f.zone.value==='radius';
  form.querySelector('#intake-radius').hidden=!visible;
  for(const name of ['postalCode','radiusKm']){f[name].disabled=!visible;f[name].required=visible;}
 };
 f.zone.addEventListener('change',toggleRadius);toggleRadius();
 let fingerprint='';
 const element=(tag,value,parent)=>{
  const n=document.createElement(tag);if(value)n.textContent=value;parent?.append(n);return n;
 };
 const statuses={
  acces_openai:'La clé API OpenAI n’autorise pas cette recherche.',
  modele_indisponible:'Le modèle web approfondi n’est pas accessible à ce compte OpenAI.',
  format_indisponible:'OpenAI a cherché mais n’a pas renvoyé un résultat exploitable. Tu peux relancer.',
  reponse_incomplete:'OpenAI n’a pas terminé cette recherche. Tu peux relancer avec moins de critères.',
  delai_web:'La recherche web OpenAI a dépassé le délai. Tu peux relancer.',
  non_active:'OpenAI non activé en secours.',
  non_configure:'Le moteur n’est pas configuré.',
  evite_resultat_admissible:'OpenAI non appelé : le moteur a retenu au moins une piste admissible.',
  quota_ou_indisponible:'Quota de recherche OpenAI atteint ou service temporairement indisponible.',
  quota_openai:'Le crédit API OpenAI est épuisé.',
  cadence_openai:'OpenAI limite le nombre d’appels pour le moment.',
  aucun_appel_web_confirme:'L’appel web OpenAI n’a pas abouti.',
  evite_delai:'OpenAI non appelé : le délai de recherche était atteint.',
  delai_verification:'Délai de vérification des pistes OpenAI dépassé.',
  extraction_indisponible:'Les pages citées par OpenAI n’ont pas pu être consultées.',
  aucune_fiche_confirmee:'Aucune fiche OpenAI n’a passé le contrôle documentaire.',
  aucune_citation:'Aucune adresse d’annonce n’a été retenue parmi les citations OpenAI.',
  fiches_lues:'Pages OpenAI consultées automatiquement. Vérifiez le stock auprès du vendeur.',
  ok:'Recherche terminée.',
  indisponible:'Le moteur est temporairement indisponible.'
 };
 function renderVehicles(card,data){
  const hits=Array.isArray(data.pistes)?data.pistes:[];
  const qualified=hits.filter(p=>Number(p.pertinence_etoiles)>=4);
  const review=hits.filter(p=>Number(p.pertinence_etoiles)<4||!p.pertinence_etoiles);
  element('p',qualified.length?qualified.length+' annonce(s) bien documentée(s).':
   'Aucune annonce suffisamment documentée pour tes critères. '+(data.statut==='ok'?'':statuses[data.statut]||''),card);
  if(data.ecartees)element('p',data.ecartees+' résultat(s) écarté(s) : hors critères ou pas de fiche d’annonce exploitable.',card);
  if(data.openai&&data.openai!=='non_active')element('p','Secours OpenAI : '+(statuses[data.openai]||'Aucune annonce retenue.'),card);
  if(hits.length)element('p','Les étoiles reflètent ce que l’annonce indique, pas une vérification auprès du vendeur. Les distances sont à vol d’oiseau, entre communes.',card);
  for(const [title,rows] of [['Meilleures correspondances',qualified],['Pistes à vérifier',review]]){
   if(!rows.length)continue;
   element('h3',title,card);
   const list=element('ul','',card);list.className='meca-vehicle-list';
   for(const hit of rows.slice(0,20)){
    let url;try{url=new URL(hit.url)}catch{continue}
    if(url.protocol!=='https:'||url.username||url.password)continue;
    const li=element('li','',list);
    const top=element('div','',li);top.className='meca-vehicle-result-heading';
    element('strong',hit.titre||url.hostname,top);
    if(Number.isInteger(hit.pertinence_etoiles)&&hit.pertinence_etoiles>=1&&hit.pertinence_etoiles<=5){
     const rating=element('span','★'.repeat(hit.pertinence_etoiles)+'☆'.repeat(5-hit.pertinence_etoiles)+'  '+hit.pertinence_etoiles+'/5',top);
     rating.className='meca-vehicle-rating';rating.setAttribute('aria-label',hit.pertinence_etoiles+' étoiles sur 5');
    }
    element('p','Source : '+(hit.site||url.hostname)+(hit.source?' · via '+hit.source:''),li);
    const facts=[Number.isFinite(hit.prix_eur)?new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(hit.prix_eur):'Prix non confirmé',
      hit.annee_annonce,Number.isFinite(hit.kilometrage)?new Intl.NumberFormat('fr-FR').format(hit.kilometrage)+' km':null,
      hit.energie_annonce,hit.boite_annonce,hit.places_annonce?hit.places_annonce+' places':null,hit.lieu_annonce||hit.pays_annonce,Number.isFinite(hit.distance_km)?'≈ '+hit.distance_km+' km':null].filter(x=>x!=null);
    element('p',facts.join(' · '),li);
    if(hit.criteres_confirmes?.length)element('p','Indiqué dans l’annonce : '+hit.criteres_confirmes.join(', ')+'.',li);
    if(hit.points_a_verifier?.length)element('p','À confirmer : '+hit.points_a_verifier.join(', ')+'.',li);
    const a=element('a','Ouvrir l’annonce',li);
    a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';
    a.setAttribute('aria-label','Ouvrir l’annonce : '+(hit.titre||url.hostname));
   }
  }
 }
 function renderDeep(card,data){
  const hits=Array.isArray(data.pistes)?data.pistes:[];
  element('p',hits.length?hits.length+' annonce(s) repérée(s) sur le web.':statuses[data.statut]||statuses.indisponible,card);
  if(data.synthese)element('p',data.synthese,card);
  if(data.ecartees)element('p',data.ecartees+' annonce(s) écartée(s).',card);
  if(hits.length)element('p','Les étoiles reflètent les indices trouvés sur le web. Elles ne garantissent ni le stock, ni le prix, ni la compatibilité.',card);
  for(const [key,title] of [['documentee','Correspondances documentées'],['incertaine','Annonces à vérifier'],['alternative','Alternatives']]){
   const rows=hits.filter(hit=>hit.etat===key);
   if(!rows.length)continue;
   element('h3',title,card);
   const ul=element('ul','',card);ul.className='meca-vehicle-list';
   for(const hit of rows){
    let url;try{url=new URL(hit.url)}catch{continue}
    if(url.protocol!=='https:'||url.username||url.password)continue;
    const li=element('li','',ul);
    const top=element('div','',li);top.className='meca-vehicle-result-heading';
    element('strong',hit.titre||url.hostname,top);
    const n=Number(hit.pertinence_etoiles);
    if(Number.isInteger(n)&&n>=1&&n<=5){
     const rating=element('span','★'.repeat(n)+'☆'.repeat(5-n)+' '+n+'/5',top);
     rating.className='meca-vehicle-rating';rating.setAttribute('aria-label',n+' étoiles sur 5');
    }
    element('p','Source : '+url.hostname+(hit.page_consultee?' · Fiche ouverte par la recherche web':' · Repérée dans le moteur, fiche non ouverte'),li);
    const price=Number.isFinite(hit.prix_eur)?new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(hit.prix_eur):hit.prix_affiche||'Prix non confirmé';
    element('p',[price,hit.lieu,hit.annee_annonce,hit.boite_annonce,hit.places_annonce?hit.places_annonce+' places':null,Number.isFinite(hit.kilometrage)?new Intl.NumberFormat('fr-FR').format(hit.kilometrage)+' km':null].filter(Boolean).join(' · '),li);
    if(hit.correspondance)element('p','Pourquoi cette annonce : '+hit.correspondance,li);
    if(hit.a_verifier)element('p','À vérifier : '+hit.a_verifier,li);
    const a=element('a','Ouvrir l’annonce',li);a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';
    a.setAttribute('aria-label','Ouvrir l’annonce : '+(hit.titre||url.hostname));
   }
  }
 }
 function render(mode,data){
  const card=element('section','',results);
  card.dataset.mode=mode;card.className='panel meca-form-result';
  element('h2',mode==='web'?'OpenAI · recherche web approfondie':'Mécascope · multisource',card);
  if(mode==='web'){renderDeep(card,data);window.mecaSearchSources?.render(data.facebook,card);return;}
  if(!part){renderVehicles(card,data);window.mecaSearchSources?.render(data.facebook,card);return;}
  const hits=Array.isArray(data.pistes)?data.pistes:[];
  element('p',hits.length?hits.length+' piste(s) à vérifier.':'Aucune piste affichée. '+(statuses[data.statut]||statuses.indisponible),card);
  if(data.openai)element('p','Secours OpenAI : '+(statuses[data.openai]||'Aucune fiche admissible retournée.'),card);
  if(data.message)element('p',data.message,card);
  if(hits.length){
   const list=element('ol','',card);
   for(const hit of hits.slice(0,35)){
    let url;
    try{url=new URL(hit.url)}catch{continue}
    if(url.protocol!=='https:'||url.username||url.password)continue;
    const li=element('li','',list);
    const link=element('a',hit.titre||url.hostname,li);
    link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';
    const metadata=[url.hostname,hit.source,hit.pertinence_etoiles&&hit.pertinence_etoiles+'/5 (documentaire)',
      Number.isFinite(hit.prix_eur)&&new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(hit.prix_eur),
      hit.pays_annonce,hit.preuves?.references_oem?.[0]].filter(Boolean).join(' · ');
    element('p',metadata,li);
    if(hit.extrait)element('p',hit.extrait,li);
   }
  }
  window.mecaSearchSources?.render(data.facebook,card);
  card.setAttribute('aria-label',card.querySelector('h2').textContent);
 }
 form.addEventListener('input',()=>{
  if(results.childElementCount)results.dataset.stale='true';
 });
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(form.dataset.busy==='true')return;
  const mode=e.submitter?.value==='mecascope'?'mecascope':'web';
  const data=new FormData(form);
  const criteria={...Object.fromEntries(data),...window.mecaIntakeExtraValues?.(data)};
  if(!part&&f.budgetMin.value&&Number(f.budgetMin.value)>Number(f.budgetMax.value)){
   feedback.textContent='Le budget minimal ne peut pas dépasser le budget maximal.';f.budgetMin.focus();return;
  }
  const current=JSON.stringify(criteria);
  if(current!==fingerprint){results.replaceChildren();fingerprint=current;}
  delete results.dataset.stale;
  results.querySelector('[data-mode="'+mode+'"]')?.remove();
  form.dataset.busy='true';
  const disabled=[...form.elements].filter(el=>!el.disabled);
  for(const el of disabled)el.disabled=true;
  feedback.textContent=mode==='web'?'OpenAI cherche sur plusieurs sites et examine les annonces…':'Recherche Mécascope en cours…';
  try{
   const r=await fetch('/api/prix-piece',{method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'admin-form-search',mode,criteria}),
    signal:AbortSignal.timeout(59000)});
   const data=await r.json().catch(()=>({}));
   if(!r.ok)throw Error(r.status===401?'Reconnectez-vous à l’administration.':(data.message||'La recherche a échoué.'));
   if(!main.isConnected)return;
   render(mode,data);
   feedback.textContent='Résultat affiché sous le formulaire.';
  }catch(err){
   feedback.textContent=err.name==='TimeoutError'?'Le moteur n’a pas répondu à temps. Tu peux relancer.':err.message||'Recherche interrompue.';
  }finally{for(const el of disabled)el.disabled=false;form.dataset.busy='false'}
 });
};
