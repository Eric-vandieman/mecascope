'use strict';
(()=>{
 const form=document.getElementById('meca-auto-search');
 if(!form)return;
 const directParams=new URLSearchParams(location.search);
 const currentVehicleYear=new Date().getFullYear();
 const yearField=document.querySelector('[name="year"]');
 if(yearField){
  yearField.max=String(currentVehicleYear);
  const minYear=()=>{yearField.min=new FormData(document.getElementById('meca-auto-search')).get('vehicleType')==='collection'?'1886':'1900'};
  document.getElementById('meca-auto-search')?.addEventListener('change',minYear);
  minYear();
 }
 const directHumanMode=directParams.get('humain')==='direct';
 const directHumanFormula=directParams.get('formule')==='expert'?'expert':'ciblee';
 const steps=['vehicle','search','verify','pay'];
 function markStep(value){
  const n=steps.indexOf(value);
  for(const [index,name] of steps.entries()){
   const el=document.getElementById('meca-step-'+name);
   if(!el)continue;
   if(index===n)el.setAttribute('aria-current','step');
   else el.removeAttribute('aria-current');
   el.style.opacity=index<=n?'1':'.7';
  }
 }
 markStep('vehicle');
 const dashboard=document.getElementById('meca-auto-dashboard-intro');
 const dashboardSummary=document.getElementById('meca-auto-criteria-summary');
 const dashboardDetails=document.getElementById('meca-auto-criteria-details');
 const refundBox=document.getElementById('meca-refund-eligibility');
 const refundTitle=document.getElementById('meca-refund-title');
 const refundDescription=document.getElementById('meca-refund-description');
 const humanDirect=document.getElementById('meca-auto-human-direct');
 const deliveryOption=document.getElementById('meca-auto-human-delivery');

 const planStatus=document.getElementById('meca-auto-plan-status');
 const reviseLink=document.getElementById('meca-auto-revise-search');
 const editResult=document.getElementById('meca-auto-revise-result');
 async function reviseSearch(event){
  event.preventDefault();
  const control=event.currentTarget;
  const feedback=control===editResult?document.getElementById('meca-auto-edit-status'):planStatus;
  if(control.dataset.busy==='1')return;
  control.dataset.busy='1';control.setAttribute('aria-disabled','true');
  try{
   let original={};
   if(lastSearchId){
    const fromServer=await request({action:'edit-criteria',id:lastSearchId});
    if(!fromServer.criteres)throw Error('Les critères de ce dossier ne sont pas accessibles.');
    original=fromServer.criteres;
   }else{
    try{const prefill=JSON.parse(sessionStorage.getItem('meca2_home_prefill_v1')||sessionStorage.getItem('meca2_home_edit_backup_v1')||'null');
     if(prefill?.fields&&Date.now()-Number(prefill.createdAt)<2*60*60*1000)original=prefill.fields;
    }catch{}
    const fields=Object.fromEntries(new FormData(form));
    for(const name of ['vehicleType','brand','model','year','engine','vin','ref','gearbox_ref','fuel','gearbox','part','acceptCompatible']){
     if(fields[name]!==undefined&&fields[name]!==null)original[name]=String(fields[name]);
    }
    original.notes=original.notes||fields.description_precise||'';
    original.searchZone=fields.zone||original.searchZone||'france';
   }
   sessionStorage.setItem('meca2_home_edit_backup_v1',JSON.stringify({createdAt:Date.now(),fields:original}));
   location.assign('/?modifier=1#demande');
  }catch(error){if(feedback)feedback.textContent=error.message||'Impossible de reprendre cette recherche.';}
  finally{delete control.dataset.busy;control.removeAttribute('aria-disabled')}
 }
 reviseLink?.addEventListener('click',reviseSearch);
 editResult?.addEventListener('click',reviseSearch);

 const planButtons=[...document.querySelectorAll('[data-meca-plan]')];
 const prospects=document.getElementById('meca-auto-prospects');
 const prospectsList=document.getElementById('meca-auto-prospects-list');
const checkoutContact=document.getElementById('meca-auto-checkout-contact');
const checkoutContinue=document.getElementById('meca-auto-checkout-continue');
const checkoutEmail=checkoutContact?.elements.email,checkoutPhone=checkoutContact?.elements.telephone;
 const humanCta=document.getElementById('meca-auto-human-cta');
 const humanOpen=document.getElementById('meca-auto-open-human');
 let selectedAutoPlan='',resumeAlertZone='',homeAutoPlan='';
 function showDashboard(){
  document.body.classList.add('meca-result-flow');
  if(!dashboard)return;
  dashboard.hidden=false;
  const values=Object.fromEntries(new FormData(form));
  // Compléments de l'accueil (finition, boîte, photos, code peinture) : pas de nouvelle saisie.
  let carried={};
  try{
   const stored=JSON.parse(sessionStorage.getItem('meca2_home_prefill_v1')||'null');
   if(stored?.fields&&Date.now()-Number(stored.createdAt)<2*60*60*1000)carried=stored.fields;
  }catch{}
  const vehicle=document.getElementById('meca-auto-vehicle-details');
  const fixed=(value)=>String(value??'').trim();
  const showValue=value=>fixed(value)||'Non renseigné';
  const displayType={automobile:'Automobile',moto:'Moto',scooter:'Scooter',quad:'Quad / SSV',agricole:'Véhicule agricole',collection:'Véhicule de collection'};
  function addFields(target,entries){
   if(!target)return;
   target.replaceChildren();
   for(const [label,value] of entries){
    const wrapper=document.createElement('div');wrapper.className='meca-recap-field';
    const dt=document.createElement('dt');dt.textContent=label;
    const dd=document.createElement('dd');dd.textContent=showValue(value);
    wrapper.append(dt,dd);target.append(wrapper);
   }
  }
  const title=[values.brand,values.model,values.year].filter(Boolean).join(' · ');
  dashboardSummary.textContent=title+' — '+(values.part||'Pièce à préciser');
  addFields(vehicle,[
   ['Catégorie',displayType[values.vehicleType]||values.vehicleType],
   ['Marque',values.brand],['Modèle',values.model],
   ['Année',values.year],
   ['Motorisation / cylindrée',values.engine||carried.engine],
   ['Carburant',values.fuel||carried.fuel],
   ['Transmission',values.gearbox||carried.gearbox],
   ['Finition / version',carried.trim]
  ]);
  // Le périmètre est déterminé par la formule. Avant le choix, rappel du périmètre initial.
  const zone=selectedAutoPlan==='990'?'france':selectedAutoPlan==='1990'?'monde':(values.zone||carried.searchZone||'france');
  const hasVin=/^[A-HJ-NPR-Z0-9]{17}$/.test(String(values.vin||carried.vin||'').trim().toUpperCase());
  const hasOem=Boolean(String(values.ref||carried.ref||'').trim());
  const hasGearboxReference=Boolean(String(values.gearbox_ref||carried.gearbox_ref||'').trim());
  const refundEligible=hasVin||hasOem||hasGearboxReference;
  if(refundBox){
   refundBox.dataset.eligible=refundEligible?'yes':'no';
   const symbol=refundBox.querySelector('.meca-refund-symbol');
   if(symbol)symbol.textContent=refundEligible?'✓':'!';
   refundTitle.textContent=refundEligible
    ?'Recherche éligible à une demande de remboursement commercial'
    :'Recherche non éligible à la garantie commerciale de remboursement';
   refundDescription.textContent=refundEligible
    ?'Vous avez fourni au moins un identifiant technique (VIN valide, OEM ou référence de boîte). En cas de liens inutilisables ou de correspondances erronées, vous pourrez demander un examen. Le remboursement n’est jamais automatique et reste soumis aux conditions de la garantie. Si vous acceptez des équivalences documentées, la seule provenance d’un autre modèle ne constitue pas un motif suffisant. Vos droits légaux restent inchangés.'
    :'Aucun VIN valide, numéro OEM ou référence de boîte n’est renseigné. La recherche reste possible, mais la garantie commerciale spécifique ne s’applique pas. Vous pouvez compléter ces références depuis le formulaire initial. Vos droits légaux et les demandes de réclamation restent accessibles.';
  }

  const note=carried.notes||values.description_precise||'';
  addFields(dashboardDetails,[
   ['Pièce recherchée',values.part||carried.part],
   ['Référence constructeur OEM',values.ref||carried.ref],
   ['Référence de boîte',values.gearbox_ref||carried.gearbox_ref],
   ['VIN du véhicule',values.vin||carried.vin],
   ['Immatriculation',carried.registration],
   ['Code peinture',carried.colourCode],
   ['Zone de recherche',zone==='france'?'France':zone==='europe'?'Europe':'Monde entier'],
   ['Pièces compatibles acceptées',values.acceptCompatible==='oui'?'Oui — équivalences documentées':'Non — référence exacte prioritaire'],
   ['Description / précisions',note],
   ['Photos jointes',Number(carried.photoCount||0)>0?carried.photoCount+' photo(s) sélectionnée(s) — non analysées par le moteur':'Aucune photo transmise au moteur']
  ]);
 }
 const portAnnounce=(item)=>{
  const raw=item?.port_annonce_eur;
  const amount=raw==null||raw===''?NaN:Number(raw);
  if(!Number.isFinite(amount)||amount<0)return 'Non indiqué';
  return amount===0?'Gratuit selon l’annonce, à vérifier':amount.toLocaleString('fr-FR',{style:'currency',currency:'EUR'})+' (à vérifier)';
 };
 function renderMaskedProspects(data){
  if(!prospects||!prospectsList)return;
  const raw=Array.isArray(data.pistes_masquees)?data.pistes_masquees:[];
  const france=Number(data.prix_prestation_eur||0)===4.9 || (!data.prix_prestation_eur&&selectedAutoPlan==='990');
  const limit=france?3:10,minimumStars=france?4:3;
  const offers=raw.filter(p=>Number(p.qualite_etoiles??p.etoiles??0)>=minimumStars)
   .sort((a,b)=>Number(b.qualite_etoiles??b.etoiles??0)-Number(a.qualite_etoiles??a.etoiles??0)).slice(0,limit);
  const title=document.getElementById('meca-auto-prospects-title');
  if(title)title.textContent='Résultats de la recherche '+(france?'en France':'mondiale')+' · '+offers.length+' piste(s) affichée(s)';
  prospects.hidden=false;
  prospectsList.replaceChildren();
  if(!offers.length){
   const empty=document.createElement('p');empty.className='meca-auto-empty-results';
   empty.textContent=data.reference_stricte?'Aucune annonce admissible ne mentionne clairement la référence '+data.reference_stricte+'. Vous ne payez rien. Vous pouvez modifier vos critères ou demander une recherche humaine.':raw.length?'Des pistes ont été analysées, mais aucune ne satisfait la qualité de recherche requise pour cette formule. Aucun paiement ne vous est proposé.':'Aucune annonce suffisamment pertinente n’a été retrouvée. Aucun paiement n’est demandé. Vous pouvez solliciter une recherche humaine.';
   prospectsList.append(empty);return;
  }
  const wrap=document.createElement('div');wrap.className='meca-auto-table-scroll';wrap.tabIndex=0;
  wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Tableau des annonces trouvées, défilement horizontal possible');
  const table=document.createElement('table');table.className='meca-auto-result-table';
  const caption=document.createElement('caption');caption.textContent='Annonces identifiées : détails documentaires disponibles avant paiement. Liens et contacts masqués.';
  table.append(caption);
  const thead=document.createElement('thead'),header=document.createElement('tr');
  for(const name of ['N°','Désignation de la pièce dans l’annonce','Référence OEM annoncée','Pays de l’annonce','Qualité de recherche','Prix de la pièce','Port annoncé','Disponibilité','Téléphone','E-mail','Fournisseur','Lien de l’annonce']){
   const cell=document.createElement('th');cell.scope='col';cell.textContent=name;header.append(cell);
  }
  thead.append(header);table.append(thead);
  const tbody=document.createElement('tbody');
  const missing='Non indiqué';
  for(const [index,p] of offers.entries()){
   const row=document.createElement('tr');
   const stars=Math.max(1,Math.min(5,Number(p.qualite_etoiles??p.etoiles)||1));
   const refs=Array.isArray(p.references_annonce)?p.references_annonce.filter(Boolean).join(', '):'';
   const price=p.prix_indicatif_eur!==null&&p.prix_indicatif_eur!==undefined&&Number.isFinite(Number(p.prix_indicatif_eur))?Number(p.prix_indicatif_eur).toLocaleString('fr-FR',{style:'currency',currency:'EUR'}):missing;
   const stock={stock_declare_par_la_page:'Stock annoncé (à confirmer)',stock_declare_par_page_fournisseur:'Stock annoncé (à confirmer)',annonce_indisponible:'Annonce indiquée indisponible',inconnue:'Non indiqué'};
   const add=(value,kind='')=>{
    const td=document.createElement('td');if(kind)td.className=kind;
    if(value instanceof Node)td.append(value);else td.textContent=String(value??missing);
    row.append(td);return td;
   };
   add(index+1,'meca-result-number');
   const vehicle=document.createElement('div');vehicle.className='meca-result-part';
   const name=document.createElement('strong');name.textContent=String(p.designation_annonce||p.piece||'Désignation non indiquée');
   const model=document.createElement('small');model.textContent='Recherche : '+String(p.vehicule||'véhicule non indiqué');
   const engine=document.createElement('small');engine.textContent='Motorisation : '+String(p.motorisation||'Non précisée')+(p.transmission&&p.transmission!=='Non précisée'?' · Boîte : '+p.transmission:'');
   vehicle.append(name,model,engine);
   if(p.equivalence_documentaire){
    const type=document.createElement('small');type.textContent=String(p.equivalence_documentaire);
    type.className=p.composant_seul?'meca-result-caveat':'meca-result-similarity';
    vehicle.append(type);
   }
   if(Array.isArray(p.points_a_verifier)&&p.points_a_verifier.length){
    const caveat=document.createElement('small');caveat.className='meca-result-caveat';caveat.textContent='À vérifier : '+p.points_a_verifier.slice(0,2).join(' · ');
    vehicle.append(caveat);
   }
   add(vehicle);
   add(refs||missing);
   const country=document.createElement('div');country.className='meca-result-country';
   const countryName=document.createElement('strong');countryName.textContent=String(p.pays_annonce||'Non indiqué');
   const countryProof=document.createElement('small');countryProof.textContent=String(p.pays_source||'Localisation non vérifiée');
   country.append(countryName,countryProof);
   if(p.expedition_france_annoncee===true){const from=document.createElement('small');from.textContent='Départ de France indiqué par l’annonce';country.append(from);}
   add(country);
   const rating=document.createElement('div');rating.className='meca-result-rating';
   const grade=document.createElement('strong');grade.textContent='★'.repeat(stars)+'☆'.repeat(5-stars);
   const sub=document.createElement('small');sub.textContent=stars+'/5 · '+String(p.qualite_description||'Correspondance à confirmer');
   rating.append(grade,sub);add(rating);
   add(price);
   add(portAnnounce(p));
   add(stock[String(p.disponibilite||'inconnue')]||missing);
   const lockField=(present)=>{
    const holder=document.createElement('div');holder.className='meca-result-lock';
    const lock=document.createElement('span');lock.textContent='🔒';
    const value=document.createElement('span');value.textContent=present?'Masqué avant paiement':'Non indiqué dans l’extrait';
    holder.append(lock,value);return holder;
   };
   add(lockField(p.telephone_repere===true));
   add(lockField(p.email_repere===true));
   const supplier=document.createElement('div');supplier.className='meca-result-lock';
   const lock=document.createElement('span');lock.textContent='🔒';
   const description=document.createElement('span');description.textContent='Nom masqué jusqu’au paiement';
   supplier.append(lock,description);add(supplier);
   const link=document.createElement('div');link.className='meca-result-lock';
   const linkIcon=document.createElement('span');linkIcon.textContent='🔒';
   const linkInfo=document.createElement('span');linkInfo.textContent='Lien de l’annonce masqué — débloquer après paiement';
   link.append(linkIcon,linkInfo);add(link);
   tbody.append(row);
  }
  table.append(tbody);wrap.append(table);prospectsList.append(wrap);
  const foot=document.createElement('p');foot.className='meca-auto-small';
  foot.textContent='Qualité de recherche : '+(france?'4 à 5':'3 à 5')+' étoiles sur 5. Prix et disponibilité issus d’annonces, à recontrôler. '+raw.length+' piste(s) analysée(s). Aucun nom, téléphone, e-mail ou lien fournisseur ne figure dans les données transmises avant paiement.';
  prospectsList.append(foot);
 }

 const vehicleType=form.elements.vehicleType,brandInput=form.elements.brand,modelInput=form.elements.model;
 const identifiants=['vin','ref','gearbox_ref'].map(name=>form.elements.namedItem(name));
 const description=form.elements.namedItem('description_precise');
 function updateDescriptionRequirement(){
  const hasIdentifier=identifiants.some(x=>String(x?.value||'').trim());
  identifiants.forEach(x=>x?.closest('label')?.classList.toggle('meca-id-optional',hasIdentifier));
  if(description){description.required=false;description.minLength=0;description.setCustomValidity('');}
 }
 identifiants.forEach(x=>x?.addEventListener('input',updateDescriptionRequirement));
 description?.addEventListener('input',updateDescriptionRequirement);
 updateDescriptionRequirement();
 const yearInput=form.elements.year;
 if(yearInput)yearInput.max=String(new Date().getFullYear()+1);
 for(const field of form.querySelectorAll('input[required],select[required]')){
  field.addEventListener('invalid',()=>field.setAttribute('aria-invalid','true'));
  field.addEventListener('input',()=>{if(field.checkValidity())field.removeAttribute('aria-invalid')});
 }

 const brandOptions=document.getElementById('meca-auto-brand-list'),modelOptions=document.getElementById('meca-auto-model-list');
 let cachedBrands=[],catalogSequence=0;
 const normalized=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 async function catalogue(action,type,make){
  const u=new URLSearchParams({action,type});
  if(make)u.set('make',make);
  const r=await fetch('/api/vehicle-catalog?'+u,{credentials:'same-origin',cache:'default'});
  if(!r.ok)throw Error('Catalogue non disponible');
  const data=await r.json();return Array.isArray(data.items)?data.items:[];
 }
 function fillDatalist(list,items){
  if(!list)return;list.replaceChildren();
  for(const item of items.slice(0,600)){const option=document.createElement('option');option.value=String(item.name||'').slice(0,90);list.append(option)}
 }
 async function loadBrands(){
  const n=++catalogSequence;
  cachedBrands=[];fillDatalist(brandOptions,[]);fillDatalist(modelOptions,[]);
  try{const items=await catalogue('makes',vehicleType.value);if(n!==catalogSequence)return;cachedBrands=items;fillDatalist(brandOptions,items)}
  catch{ /* Champs libres disponibles si catalogue temporairement inaccessible. */ }
 }
 async function loadModels(){
  const n=++catalogSequence;
  fillDatalist(modelOptions,[]);
  const selected=cachedBrands.find(x=>normalized(x.name)===normalized(brandInput.value));
  if(!selected)return;
  try{const items=await catalogue('models',vehicleType.value,selected.id);if(n!==catalogSequence)return;fillDatalist(modelOptions,items)}
  catch{ /* Permettre de saisir les modèles rares même sans catalogue. */ }
 }
 vehicleType.addEventListener('change',()=>{
  brandInput.value='';modelInput.value='';loadBrands().catch(()=>{});
 });
 brandInput.addEventListener('change',()=>{modelInput.value='';loadModels().catch(()=>{})});
 brandInput.addEventListener('blur',()=>loadModels().catch(()=>{}));
 loadBrands().catch(()=>{});
 // Lien de simulation du dossier Battik : seulement les critères techniques non personnels.
 // La recherche n'est lancée que par un clic explicite sur le bouton.
 const queryParams=new URLSearchParams(location.search);
 if(queryParams.get('preremplir')==='battik-20261201'){
  const battik={
   vehicleType:'automobile',brand:'Alfa Romeo',model:'Giulietta',year:'2011',
   part:'Moteur',engine:'',ref:'',gearbox_ref:'',vin:'',fuel:'',
   searchZone:'france',acceptCompatible:'non',notes:'',trim:'',gearbox:'',
   colourCode:'',photoCount:0
  };
  try{sessionStorage.setItem('meca2_home_prefill_v1',JSON.stringify({createdAt:Date.now(),fields:battik}));}catch{}
 }
 // Prefill from the homepage without sending contact data through the URL.
 // The client reviews and confirms the criteria before the real search begins.
 try{
  const raw=sessionStorage.getItem('meca2_home_prefill_v1');
  if(raw){
   const stored=JSON.parse(raw);
   if(stored&&Number.isFinite(stored.createdAt)&&Date.now()-stored.createdAt<2*60*60*1000
    &&stored.fields&&typeof stored.fields==='object'){
    const h=stored.fields;
    // Autorisation à usage unique donnée par le bouton France / Monde
    // de l’accueil. Les retours, alertes et demandes humaines ne lancent rien.
    if(directParams.get('origine')==='accueil'&&!directHumanMode&&!directParams.has('paiement')
      && Date.now()-stored.createdAt<120000 && ['990','1990'].includes(stored.autoPlan)){
     homeAutoPlan=stored.autoPlan;
     delete stored.autoPlan;
     sessionStorage.setItem('meca2_home_prefill_v1',JSON.stringify(stored));
    }
    if(directParams.get('origine')==='alerte'&&stored.fromAlert===true&&['france','monde'].includes(h.searchZone))resumeAlertZone=h.searchZone;
    const values={
     vehicleType:h.vehicleType||'automobile',brand:h.brand||'',model:h.model||'',
     year:h.year||'',engine:h.engine||'',part:h.part||'',ref:h.ref||'',gearbox_ref:h.gearbox_ref||'',
     vin:h.vin||'',fuel:h.fuel||'',zone:h.searchZone||'france',acceptCompatible:h.acceptCompatible==='oui'?'oui':'non',
     contact:h.contact||'',email:h.email||'',phone:h.phone||'',
     description_precise:[
      h.notes,h.trim?'Version / finition : '+h.trim:'',
      h.gearbox?'Boîte : '+h.gearbox:'',
      h.colourCode?'Couleur / code peinture : '+h.colourCode:'',
      h.gearbox_ref?'Référence de boîte : '+h.gearbox_ref:''
     ].filter(Boolean).join(' · ').slice(0,1800)
    };
    for(const [name,value] of Object.entries(values)){
     const input=form.elements.namedItem(name);
     if(input&&typeof value==='string')input.value=value;
    }
    const humanNameField=document.getElementById('meca-auto-human-name');
    const humanEmailField=document.getElementById('meca-auto-human-email');
    const humanPhoneField=document.getElementById('meca-auto-human-phone');
    if(humanNameField)humanNameField.value=h.contact||'';
    if(humanEmailField)humanEmailField.value=h.email||'';
    if(humanPhoneField)humanPhoneField.value=h.phone||'';
    const consentField=form.elements.namedItem('marketingConsent');
    if(consentField)consentField.checked=h.marketingConsent===true||h.marketingConsent==='oui';
    const humanMarketingInput=document.getElementById('meca-auto-human-marketing');
    if(humanMarketingInput)humanMarketingInput.checked=h.marketingConsent===true||h.marketingConsent==='oui';
    const note=document.createElement('p');
    note.className='meca-auto-warning';
    note.textContent=directHumanMode?'Votre formulaire de recherche de pièce a été repris sans nouvelle saisie. Vous accédez directement à la demande humaine ; vous pouvez confirmer le dossier sans créer de compte.':'Vos critères ont été repris. Choisissez France ou Monde pour lancer l’aperçu gratuit.'
      +(h.photoCount>0?' Les photos sélectionnées sur l’accueil ne sont pas analysées par le moteur automatique.':'');
    form.insertBefore(note,form.querySelector('.meca-auto-fields'));
   }
   // Conserver les critères dans cet onglet pendant la session visiteur.
   // Ils seront effacés seulement après l'enregistrement de la recherche.
  }
 }catch{ /* Une recherche manuelle doit rester accessible si le stockage est bloqué. */ }


 // Après retour Stripe, retrouver le résumé sans afficher un formulaire vide.
 const paymentLanding=new URLSearchParams(location.search);
 if(['retour','annule','express-retour','humain-retour','humain-annule'].includes(paymentLanding.get('paiement'))){
  try{
   const stored=JSON.parse(sessionStorage.getItem('meca_auto_last_summary_v1')||'null');
   if(stored&&typeof stored==='object'){
    for(const [name,value] of Object.entries(stored)){
     const field=form.elements.namedItem(name);
     if(field&&typeof value==='string')field.value=value;
    }
   }
  }catch{}
  showDashboard();
 }
 if(directParams.get('origine')==='accueil'||resumeAlertZone){
  if(resumeAlertZone){
   selectedAutoPlan=resumeAlertZone==='monde'?'1990':'990';
   for(const plan of planButtons)plan.setAttribute('aria-pressed',String(plan.dataset.mecaPlan===selectedAutoPlan));
   if(planStatus)planStatus.textContent='Votre alerte '+(resumeAlertZone==='monde'?'Monde':'France')+' a été reprise. Cliquez sur la formule indiquée pour relancer l’aperçu gratuit. Aucun paiement automatique.';
  }
  showDashboard();
 }
 const status=document.getElementById('meca-auto-status'),button=document.getElementById('meca-auto-submit');
 const results=document.getElementById('meca-auto-results'),summary=document.getElementById('meca-auto-summary');
 const count=document.getElementById('meca-auto-count'),targeted=document.getElementById('meca-auto-targeted');
 const warn=document.getElementById('meca-auto-warning'),sources=document.getElementById('meca-auto-sources');
 const evidenceBox=document.getElementById('meca-auto-evidence');
 const paymentBox=document.getElementById('meca-auto-payment');
 const paymentTitle=document.getElementById('meca-auto-payment-title');
 const paymentDescription=document.getElementById('meca-auto-payment-description');
 const paymentStatus=document.getElementById('meca-auto-payment-status'),
   pay=document.getElementById('meca-auto-pay'),
   unlocked=document.getElementById('meca-auto-unlocked');
 // Les actions sont placées immédiatement sous le tableau documentaire.
 if(prospects&&paymentBox)prospects.after(paymentBox);
 if(paymentBox&&humanCta)paymentBox.after(humanCta);
 const claims=document.getElementById('meca-auto-claims');
 const claimStatus=document.getElementById('meca-auto-claims-status');
 const claimForm=document.getElementById('meca-auto-claims-form');
 const claimType=document.getElementById('meca-auto-claim-type');
 const claimConditions=document.getElementById('meca-auto-claim-conditions');
 const claimFeedback=document.getElementById('meca-auto-claim-feedback');
 let claimLoading=false;
 claimType?.addEventListener('change',()=>{
  document.getElementById('meca-auto-claim-reason').minLength=claimType.value==='droit_consommateur'?8:35;
  claimConditions.textContent=claimType.value==='remboursement_commercial'
   ?'Pour la garantie commerciale, les informations initialement transmises doivent inclure un VIN, une référence OEM ou une référence de boîte. Une description seule ne suffit pas. Les droits légaux restent accessibles séparément.'
   :claimType.value==='credit_humain'
    ?'Si la pièce est trouvée dans le cadre d’une recherche humaine sur le même dossier, le prix de votre recherche web payée (4,90 € ou 9,90 €) est automatiquement déduit du solde humain. En cas d’échec de la recherche humaine, la recherche web reste facturée, sous réserve de vos droits légaux et des conditions de remboursement web.'
    :'Vos droits légaux peuvent être exercés sans VIN ni référence OEM. Décrivez le droit exercé ou la difficulté rencontrée.';
 });
 async function refreshClaims(id){
  if(!id)return;
  try{
   const r=await request({action:'claim-status',id});
   if(id!==lastSearchId)return;
   const items=Array.isArray(r.demandes)?r.demandes:[];
   claimStatus.replaceChildren();
   if(!items.length){claimStatus.textContent='Aucune demande déposée pour cette recherche.';return}
   for(const claim of items){
    const row=document.createElement('p');row.style.margin='7px 0';
    const name=claim.type_demande==='credit_humain'?'Crédit recherche humaine':claim.type_demande==='remboursement_commercial'?'Remboursement commercial':'Droits du consommateur';
    row.textContent=name+' · '+claim.statut+' · '+new Date(claim.cree_le).toLocaleDateString('fr-FR')+
      (claim.motif_decision?' · Réponse de Mécascope : '+claim.motif_decision:'');
    claimStatus.append(row);
   }
  }catch{claimStatus.textContent='Suivi des demandes temporairement indisponible.'}
 }
 claimForm?.addEventListener('submit',async e=>{
  e.preventDefault();
  if(claimLoading||!lastSearchId||!claimForm.reportValidity())return;
  claimLoading=true;const button=document.getElementById('meca-auto-claim-send');button.disabled=true;
  claimFeedback.textContent='Envoi de la demande…';
  try{
   const result=await request({action:'claim-submit',id:lastSearchId,
    type_demande:claimType.value,
    explication:document.getElementById('meca-auto-claim-reason').value.trim(),
    details:document.getElementById('meca-auto-claim-details').value.trim(),
    oem_complementaire:document.getElementById('meca-auto-claim-oem').value.trim(),
    vin_complementaire:document.getElementById('meca-auto-claim-vin').value.trim().toUpperCase()
   });
   claimFeedback.textContent='Votre demande est enregistrée (statut : '+result.demande.statut+'). Mécascope vérifiera le dossier et vous communiquera une décision motivée.';
   await refreshClaims(lastSearchId);
  }catch(error){claimFeedback.textContent=error.message}
  finally{claimLoading=false;button.disabled=false}
 });

 const rankBox=document.getElementById('meca-auto-ranked-results');
 const rankTitle=document.getElementById('meca-auto-ranked-title');
 const rankExplainer=document.getElementById('meca-auto-ranked-explainer');
 const rankList=document.getElementById('meca-auto-ranked-list');
 const rankChoices=document.getElementById('meca-auto-ranked-selection');
 const rankCounter=document.getElementById('meca-auto-ranked-counter');
 const rankSave=document.getElementById('meca-auto-ranked-save');
 const rankStatus=document.getElementById('meca-auto-ranked-save-status');
 let lastRankPreview=null;
 function renderRanked(preview){
  lastRankPreview=preview;
  const offers=Array.isArray(preview.annonces_eligibles)?preview.annonces_eligibles:[];
  const limit=Number(preview.limite_liens||0),selectable=preview.selection_requise===true;
  // Les achats de pistes documentaires n'imposent plus une sélection
  // manuelle d'annonces "certifiées" qui n'existent pas dans ce moteur.
  rankBox.hidden=preview.paiement_documentaire===true||!limit;
  rankChoices.hidden=rankBox.hidden||!selectable||!offers.length||preview.paiement_confirme===true;
  rankList.replaceChildren();
  if(!limit)return;
  rankTitle.textContent=selectable?'Votre sélection : jusqu’à 3 annonces ★★★★ et ★★★★★':
    'Vos 10 résultats : annonces notées de 3 à 5 étoiles';
  rankExplainer.textContent=selectable
   ?'Choisissez les annonces qui vous intéressent : 1, 2 ou 3 liens maximum, uniquement à 4 ou 5 étoiles. Les liens seront révélés après le paiement sécurisé.'
   :'Dix résultats classés de 3 à 5 étoiles, avec identification des correspondances proches. Le paiement ne sera proposé que lorsque les 10 résultats auront été contrôlés.';
  if(!offers.length){
   const empty=document.createElement('p');empty.className='meca-auto-small';
   empty.textContent='Aucune annonce contrôlée n’est actuellement disponible pour cette formule. Aucun paiement ne vous sera demandé.';
   rankList.append(empty);return;
  }
  const already=new Set(Array.isArray(preview.liens_selectionnes)?preview.liens_selectionnes:[]);
  const refreshCounter=()=>{
   if(!selectable)return;
   const checked=rankList.querySelectorAll('input[type="checkbox"]:checked').length;
   rankCounter.textContent=checked+' / 3 lien(s) sélectionné(s)';
   rankSave.disabled=checked<1||checked>3||preview.paiement_confirme===true;
   for(const inp of rankList.querySelectorAll('input[type="checkbox"]:not(:checked)'))inp.disabled=checked>=3;
  };
  for(const item of offers.slice(0,limit)){
   const row=document.createElement('div');row.style.cssText='padding:12px;border:1px solid #6b819a;border-radius:10px;background:#17283a';
   const header=document.createElement('div');header.style.cssText='display:flex;align-items:flex-start;gap:12px';
   if(selectable&&!preview.paiement_confirme){
    const cb=document.createElement('input');cb.type='checkbox';cb.value=String(item.id||'');
    cb.checked=already.has(cb.value);cb.style.cssText='width:19px;height:19px;margin-top:3px;accent-color:#ffc17e;flex-shrink:0';
    cb.addEventListener('change',()=>{rankStatus.textContent='';refreshCounter()});header.append(cb);
   }
   const textCol=document.createElement('div');textCol.style.flex='1';
   const title=document.createElement('strong');title.textContent=String(item.titre||'Annonce').slice(0,180);
   const meta=document.createElement('p');meta.className='meca-auto-small';meta.style.margin='4px 0';
   const stars=Math.max(3,Math.min(5,Number(item.etoiles)||3));
   meta.textContent='★'.repeat(stars)+'☆'.repeat(5-stars)+' · '+String(item.correspondance||'Pertinence à vérifier')+
     ' · Fournisseur masqué avant paiement';
   textCol.append(title,meta);
   if(Array.isArray(item.points_a_verifier)&&item.points_a_verifier.length){
    const caveat=document.createElement('small');caveat.textContent='À vérifier : '+item.points_a_verifier.slice(0,2).join(' · ');
    caveat.style.color='#f5c99f';textCol.append(caveat);
   }
   header.append(textCol);row.append(header);rankList.append(row);
  }
  refreshCounter();
 }
 rankSave?.addEventListener('click',async()=>{
  if(!lastRankPreview?.id)return;
  const ids=[...rankList.querySelectorAll('input[type="checkbox"]:checked')].map(x=>x.value);
  if(ids.length<1||ids.length>3)return;
  rankSave.disabled=true;rankStatus.textContent='Enregistrement de votre choix…';
  try{
   await request({action:'auto-select-links',id:lastRankPreview.id,ids});
   rankStatus.textContent=ids.length+' lien(s) enregistré(s). Les adresses des vendeurs restent protégées avant paiement.';
   const response=await request({action:'status',id:lastRankPreview.id});
   if(response.apercu)show(response.apercu);
  }catch(e){rankStatus.textContent=e.message}
  finally{rankSave.disabled=false}
 });

 const humanSection=document.getElementById('meca-auto-human'),
   humanSubmit=document.getElementById('meca-auto-human-submit'),
   humanConsent=document.getElementById('meca-auto-human-consent'),
   humanLegal=document.getElementById('meca-auto-human-legal'),
   humanMarketing=document.getElementById('meca-auto-human-marketing'),
   humanStatus=document.getElementById('meca-auto-human-status');
 let humanRequestBusy=false,humanChoice=null,humanHoldNonce=null,webHumanCredit=0,creditForSearch=null,creditPending=false;
 const humanBudget=document.getElementById('meca-auto-human-budget');
 const humanNoLimit=document.getElementById('meca-auto-human-no-limit');
 const humanEarly=document.getElementById('meca-auto-human-early');
 const humanWithdrawal=document.getElementById('meca-auto-human-withdrawal');
 const humanRadios=[...document.querySelectorAll('input[name="humanPlan"]')];
 const expressRadios=[...document.querySelectorAll('input[name="humanExpress"]')];
 const humanReservation=document.getElementById('meca-auto-human-reservation');
 const humanName=document.getElementById('meca-auto-human-name');
 const humanEmail=document.getElementById('meca-auto-human-email');
 const humanPhone=document.getElementById('meca-auto-human-phone');
 function phoneIsValid(value){
  const digits=String(value||'').replace(/\D/g,'');
  return /^[+0-9 ()-]{9,22}$/.test(String(value||'').trim())&&digits.length>=9&&digits.length<=15;
 }
 function prepareHumanPhone(){
  if(!humanPhone)return;
  const fromSearch=String(form.elements.namedItem('phone')?.value||'').trim();
  if(!humanPhone.value.trim()&&fromSearch)humanPhone.value=fromSearch;
 }
 humanPhone?.addEventListener('input',()=>{
  humanPhone.setCustomValidity('');
  humanPhone.removeAttribute('aria-invalid');
 });
 const expressPanel=document.getElementById('meca-auto-express-payment');
 const expressStatus=document.getElementById('meca-auto-express-status');
 const expressPay=document.getElementById('meca-auto-express-pay');
 async function refreshExpress(id){
  if(!id)return;
  try{
   const r=await request({action:'human-express-status',id});
   if(lastSearchId!==id)return;
   const ex=r.express;
   expressPanel.hidden=!ex||ex.express_option==='aucune';
   if(expressPanel.hidden)return;
   expressPay.hidden=!ex.paiement_disponible||ex.statut!=='non_souscrite';
   expressPay.textContent='Payer mon Express '+ex.express_option+' — '+euro(ex.montant_centimes);
   expressStatus.textContent=ex.statut==='remboursee'?'Supplément Express remboursé.'
    :ex.statut==='remboursement_en_cours'?'Remboursement du supplément Express en cours de traitement par Stripe.'
    :ex.statut==='remboursement_necessaire'||ex.remboursement_a_examiner
      ?'Délai Express dépassé : remboursement du supplément à traiter par Mécascope.'
    :ex.statut==='payee'
      ?'Option Express payée. Échéance : '+new Date(ex.echeance_le).toLocaleString('fr-FR')+'. Le délai court depuis le paiement confirmé.'
    :ex.paiement_disponible?'Option Express choisie. Le supplément est prépayé et séparé du prix de la recherche.'
    :'Option Express enregistrée. Le paiement sécurisé sera disponible après activation de Stripe 2.0.';
  }catch{expressPanel.hidden=false;expressStatus.textContent='Suivi Express momentanément indisponible.'}
 }
 expressPay?.addEventListener('click',async()=>{
  if(!lastSearchId)return;
  expressPay.disabled=true;
  try{
   const r=await request({action:'human-express-checkout',id:lastSearchId});
   if(r.deja_paye){await refreshExpress(lastSearchId);return}
   const u=new URL(String(r.checkout_url||''));
   if(u.protocol!=='https:'||!u.hostname.endsWith('.stripe.com'))throw Error('Lien de paiement Express non valide');
   location.assign(u.href);
  }catch(e){expressStatus.textContent=e.message}
  finally{expressPay.disabled=false}
 });

 const humanPayment=document.getElementById('meca-auto-human-payment');
 const humanPay=document.getElementById('meca-auto-human-pay');
 const humanPayStatus=document.getElementById('meca-auto-human-pay-status');
 const humanUnlock=document.getElementById('meca-auto-human-unlock');
 const humanUnlocked=document.getElementById('meca-auto-human-unlocked');
 async function checkHumanUnlocked(){
  if(!lastSearchId)return;
  humanUnlocked.textContent='Vérification du paiement…';
  try{
   const r=await request({action:'human-unlock',id:lastSearchId});
   humanUnlocked.replaceChildren();
   if(!r.resultats?.debloque){humanUnlocked.textContent=r.resultats?.message||'Aucune prestation débloquée';return}
   const info=document.createElement('p');info.textContent=[r.resultats.titre,'OEM : '+(r.resultats.reference_oem||'à confirmer'),
     'Prix fournisseur : '+Number(r.resultats.prix_piece_eur).toLocaleString('fr-FR',{style:'currency',currency:'EUR'})].join(' · ');
   const link=document.createElement('a');link.textContent='Voir l’offre fournisseur vérifiée';link.target='_blank';link.rel='noopener noreferrer';
   const u=new URL(String(r.resultats.url||''));if(!['http:','https:'].includes(u.protocol))throw Error('Adresse fournisseur incorrecte');
   link.href=u.href;link.style.color='#ffca88';
   humanUnlocked.append(info,link);
  }catch(e){humanUnlocked.textContent=e.message}
 }
 humanUnlock?.addEventListener('click',checkHumanUnlocked);
 humanPay?.addEventListener('click',async()=>{
  if(!lastSearchId)return;
  humanPay.disabled=true;
  try{
   const r=await request({action:'human-checkout',id:lastSearchId});
   if(r.deja_paye){await checkHumanUnlocked();return}
   const u=new URL(String(r.checkout_url||''));
   if(u.protocol!=='https:'||!u.hostname.endsWith('.stripe.com'))throw Error('Lien Stripe non valide');
   location.assign(u.href);
  }catch(e){humanPayStatus.textContent=e.message}
  finally{humanPay.disabled=false}
 });

 const euro=cents=>(Number(cents)/100).toLocaleString('fr-FR',{style:'currency',currency:'EUR'});
 function selectedHumanOptions(){
  const formule=humanRadios.find(x=>x.checked)?.value||'ciblee';
  const express=expressRadios.find(x=>x.checked)?.value||'aucune';
  const serviceCents=formule==='expert'?6990:3990;
  const expressCents=express==='24h'?5000:express==='48h'?2000:0;
  const reservationCents=humanReservation?.checked?500:0;
  const deliveryCents=deliveryOption?.checked?2000:0;
  const creditCents=creditForSearch===lastSearchId&&lastSearchId?webHumanCredit:0;
  return {formule,express,reservation:reservationCents>0,livraison:deliveryCents>0,
   serviceCents,expressCents,reservationCents,deliveryCents,creditCents,
   maximum:serviceCents+expressCents+reservationCents+deliveryCents-creditCents};
 }
 function updateHumanButton(){
  const o=selectedHumanOptions();
  document.getElementById('meca-human-service-price').textContent=euro(o.serviceCents);
  document.getElementById('meca-human-express-price').textContent=euro(o.expressCents);
  document.getElementById('meca-human-reservation-price').textContent=euro(o.reservationCents);
  document.getElementById('meca-human-delivery-price').textContent=euro(o.deliveryCents);
  document.getElementById('meca-human-web-credit-row').hidden=!o.creditCents;
  document.getElementById('meca-human-web-credit').textContent='− '+euro(o.creditCents);
  document.getElementById('meca-human-total-price').textContent=euro(o.maximum);
  humanSubmit.disabled=humanRequestBusy||creditPending||!!humanChoice;
  humanSubmit.textContent=humanChoice?'Dossier antérieur déjà enregistré':
   creditPending?'Vérification du forfait web…':'Autoriser l’empreinte de '+euro(o.maximum)+' · sans débit immédiat';
 }
 const refreshCredit=async id=>{
  if(!id)return;
  creditPending=true;updateHumanButton();
  try{
   const r=await request({action:'human-hold-preview',id});
   if(lastSearchId!==id)return;
   webHumanCredit=[490,990].includes(Number(r.credit_centimes))?Number(r.credit_centimes):0;creditForSearch=id;
  }catch(e){if(lastSearchId===id){creditForSearch=null;humanStatus.textContent=e.message;}}
  finally{if(lastSearchId===id){creditPending=false;updateHumanButton();}}
 };
 function humanChanged(){humanConsent.checked=false;updateHumanButton()}
 for(const el of [...humanRadios,...expressRadios,humanReservation,deliveryOption,humanBudget,humanNoLimit])el?.addEventListener('change',humanChanged);
 async function refreshHumanChoice(id){
  if(!id)return;
  try{
   const data=await request({action:'human-status',id});
   if(lastSearchId!==id)return;
   humanChoice=data.choix||null;
   if(humanChoice)refreshExpress(id).catch(()=>{});else expressPanel.hidden=true;
   humanPayment.hidden=!humanChoice?.resultat_valide;
   humanPay.hidden=!humanChoice?.paiement_disponible||humanChoice?.paiement_confirme===true;
   if(humanChoice?.resultat_valide){
    humanPayStatus.textContent=humanChoice.paiement_confirme===true
      ?'Paiement confirmé. Votre offre vérifiée est disponible.'
      :humanChoice.paiement_disponible===true
        ?'Pièce trouvée ! La recherche humaine est payable maintenant : '+euro(humanChoice.montant_a_payer_centimes||0)+(Number(humanChoice.credit_approuve_centimes||0)>0?' · Recherche web automatiquement déduite : '+euro(humanChoice.credit_approuve_centimes):'')+' (réservation incluse seulement si confirmée).'
        :'Une pièce a été confirmée par Mécascope. Le règlement sécurisé de cette prestation sera disponible après activation de Stripe 2.0.';
    humanPay.textContent='Payer '+euro(humanChoice.montant_a_payer_centimes||0)+' via Stripe';
    if(humanChoice.paiement_confirme===true)checkHumanUnlocked().catch(()=>{});
   }
   if(humanChoice){
    humanRadios.forEach(x=>x.checked=x.value===humanChoice.formule);
    expressRadios.forEach(x=>x.checked=x.value===(humanChoice.express_option||'aucune'));
    if(humanReservation)humanReservation.checked=!!humanChoice.reservation_24h;
    if(deliveryOption)deliveryOption.checked=humanChoice.livraison_gestion_souhaitee===true;
    humanStatus.textContent='Votre demande '+(humanChoice.formule==='expert'?'Investigation Expert':'Recherche ciblée')+' est enregistrée. Statut : '+humanChoice.statut+(humanChoice.livraison_gestion_souhaitee===true?' · Devis de gestion de livraison demandé (+20 €)':'')+'. Aucun débit effectué.';
   }else humanStatus.textContent='';
   updateHumanButton();
  }catch{humanStatus.textContent='Impossible de charger votre choix. Vous pouvez réessayer.'}
 }
 humanSubmit?.addEventListener('click',async()=>{
  prepareHumanPhone();
  if(!phoneIsValid(humanPhone?.value)){
   humanStatus.textContent='Le numéro de téléphone est obligatoire pour la recherche humaine. Complétez-le avant de confirmer.';
   humanPhone?.setAttribute('aria-invalid','true');
   humanPhone?.setCustomValidity('Numéro de téléphone obligatoire pour une recherche humaine.');
   humanPhone?.reportValidity();
   humanPhone?.focus();return;
  }
  if(!humanName?.reportValidity()||!humanEmail?.reportValidity())return;
  if(!humanLegal?.checked){humanStatus.textContent='Veuillez accepter les CGU et CGV avant de valider l’empreinte.';humanLegal?.focus();return}
  if(humanRequestBusy||humanChoice)return;
  if(!humanConsent.checked||!humanEarly.checked||!humanWithdrawal.checked){
   humanStatus.textContent='Validez séparément les conditions, le démarrage anticipé et les conséquences sur le droit de rétractation.';return;
  }
  if(!humanBudget.reportValidity())return;
  if(!humanBudget.value&&!humanNoLimit.checked){
   humanStatus.textContent='Indiquez un budget maximal pour la pièce, ou cochez la confirmation sans plafond.';return;
  }
  if(!lastSearchId&&!directHumanMode){
   humanStatus.textContent='Validez les critères de votre recherche ou passez par le formulaire de recherche humaine.';return;
  }
  if(lastSearchId&&creditForSearch!==lastSearchId){
   await refreshCredit(lastSearchId);
   if(creditForSearch!==lastSearchId)return;
  }
  humanRequestBusy=true;updateHumanButton();
  try{
   const options=selectedHumanOptions();
   const contacts={contact:humanName.value.trim(),email:humanEmail.value.trim(),phone:humanPhone.value.trim(),marketingConsent:humanMarketing?.checked===true};
   const payload={...Object.fromEntries(new FormData(form)),...contacts,action:'human-hold',id:lastSearchId||null,
    nonce:humanHoldNonce ||= crypto.randomUUID(),formule:options.formule,express:options.express,reservation:options.reservation,
    livraison:options.livraison,budget:humanBudget.value,sansPlafond:humanNoLimit.checked,montantAttendu:options.maximum,
    cguCgv:true,engagement:true,demarrage:true,retractation:true};
   await initiateGuestSearch(contacts);
   const data=await request(payload);
   if(typeof data.mission!=='string'||!/^\/mission\.html\?t=[a-f0-9]{64}&nouvelle=empreinte$/.test(data.mission))
    throw Error('Récapitulatif de l’empreinte indisponible.');
   location.assign(data.mission);
  }catch(e){humanStatus.textContent=e.message;humanConsent.checked=false;if(lastSearchId)refreshCredit(lastSearchId).catch(()=>{})}
  finally{humanRequestBusy=false;updateHumanButton()}
 });

 const historyList=document.getElementById('meca-auto-history-list');
 const historyRefresh=document.getElementById('meca-auto-history-refresh');
 let busy=false;
 let lastSearchId='';
 async function loadHistory(){
  if(!historyList)return;
  historyList.textContent='Chargement de vos recherches…';
  try{
   const data=await request({action:'history'});
   const previous=Array.isArray(data.recherches)?data.recherches:[];
   historyList.replaceChildren();
   if(!previous.length){historyList.textContent='Aucune recherche enregistrée dans cette session.';return}
   for(const item of previous){
    const row=document.createElement('article');
    row.style.cssText='margin-top:9px;padding:12px;border-radius:9px;border:1px solid #53667c;background:#233446;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap';
    const info=document.createElement('div');
    const heading=document.createElement('strong');heading.textContent=[item.vehicule,item.piece].filter(Boolean).join(' · ');
    const detail=document.createElement('div');detail.className='meca-auto-small';
    const paymentLabel=item.commande_statut==='payee'?' · Paiement confirmé':item.commande_statut==='remboursee'?' · Prestation remboursée':item.commande_statut==='en_attente'?' · Paiement en attente':'';
    detail.textContent=(item.statut||'À consulter')+' · '+(item.nombre_pistes||0)+' piste(s) · '+new Date(item.date_recherche).toLocaleDateString('fr-FR')+(item.variantes_a_confirmer?' · Compatibilité à confirmer':'')+paymentLabel;
    info.append(heading,detail);
    const open=document.createElement('button');open.type='button';open.textContent='Voir le bilan';open.style.cssText='padding:8px 12px;border-radius:7px;cursor:pointer;background:#ffb664;color:#25190e;border:0;font-weight:700';
    open.onclick=async()=>{
      open.disabled=true;
      try{const response=await request({action:'status',id:item.id});if(response.apercu)show(response.apercu)}
      catch(e){message(e.message)}
      finally{open.disabled=false}
    };
    row.append(info,open);historyList.append(row);
   }
  }catch(e){historyList.textContent=e.status===401?'Vos recherches précédentes ne sont pas accessibles avec cette session.':e.message}
 }
 historyRefresh?.addEventListener('click',loadHistory);

 function message(value){status.textContent=value}
 const recambioBox=document.getElementById('meca-auto-recambiofacil');
 const recambioLink=document.getElementById('meca-auto-recambiofacil-link');
 function showExternalCatalogue(entry){
  if(!recambioBox||!recambioLink)return;
  recambioBox.hidden=true;
  recambioLink.removeAttribute('href');
  try{
   const url=new URL(entry?.url);
   if(url.origin!=='https://www.recambiofacil.com'||url.pathname!=='/fr-fr/buscador'
    ||!(/^[A-Z0-9]{5,20}$/.test(entry.reference))||url.searchParams.get('ref')!==entry.reference)return;
   recambioLink.href=url.href;
   recambioLink.textContent='Vérifier '+entry.reference+' sur Recambiofacil';
   recambioBox.hidden=false;
  }catch{}
 }
 function show(data){
  showExternalCatalogue(data.catalogue_externe);
  results.hidden=false;
  markStep(data.paiement_confirme===true?'pay':'verify');
  count.textContent=String(data.nombre_pistes||0);
  targeted.textContent=String(data.nombre_cibles||0);
  const completed=data.statut==='terminee';
  summary.textContent=(completed?'Recherche terminée. ':'Recherche en cours. ')+(data.message||'');
  warn.textContent=data.variantes_a_confirmer
   ?'Identification à confirmer : plusieurs motorisations ou références peuvent correspondre. Ne commandez aucune pièce sans vérifier votre configuration.'
   :'Résultats indicatifs : la référence OEM, la compatibilité exacte, le stock et le prix doivent encore être vérifiés.';
  warn.classList.toggle('meca-auto-safe',!data.variantes_a_confirmer);
  sources.textContent=Array.isArray(data.sources)?'Moteurs consultés : '+data.sources.map(x=>String(x.nom||'Source')+' ('+(x.nombre||0)+' piste(s))').join(' · '):'';
  if(evidenceBox){
   evidenceBox.replaceChildren();
   const title=document.createElement('strong');title.textContent='Ce que les annonces indiquent';
   const details=document.createElement('p');details.style.cssText='margin:5px 0';
   const n=Math.max(0,Number(data.liens_disponibles||0));
   const prices=Math.max(0,Number(data.prix_releves_retenus||0));
   const exact=Math.max(0,Number(data.references_exactes_retenues||0));
   const sourceCount=Array.isArray(data.sources)?data.sources.find(x=>x.nom==='Tavily')?.sites_distincts_retenus:null;
   const sites=Number.isInteger(sourceCount)?Math.min(n,Math.max(0,sourceCount)):0;
   details.textContent=data.statut!=='terminee'?'Analyse en cours…':[
    n+' lien'+(n===1?'':'s')+' retenu'+(n===1?'':'s'),
    data.reference_stricte?exact+' mention'+(exact===1?'':'s')+' de la référence OEM exacte':null,
    prices+' prix indiqué'+(prices===1?'':'s'),sites>0?sites+' site'+(sites===1?'':'s')+' distinct'+(sites===1?'':'s'):null,'aucun stock confirmé'
   ].filter(Boolean).join(' · ');
   const caveat=document.createElement('p');caveat.style.cssText='margin:5px 0;color:#ffdbab';
   caveat.textContent='Le forfait ouvre les liens, il n’achète pas la pièce. Confirmez le stock, le prix et la compatibilité auprès du vendeur.';
   evidenceBox.append(title,details,caveat);
  }

  const newResearchId=data.id||'';
  if(newResearchId!==lastSearchId){creditForSearch=null;webHumanCredit=0;creditPending=false;humanHoldNonce=null;humanPayment.hidden=true;humanUnlocked.replaceChildren();humanChoice=null;humanStatus.textContent='';humanConsent.checked=false;humanRadios.forEach(x=>x.checked=x.value==='ciblee');expressRadios.forEach(x=>x.checked=x.value==='aucune');if(humanReservation)humanReservation.checked=false}
  lastSearchId=newResearchId;
  if(editResult)editResult.hidden=!(newResearchId&&completed);
  const editStatus=document.getElementById('meca-auto-edit-status');if(editStatus)editStatus.textContent='';
  claims.hidden=!(data.paiement_confirme===true||data.paiement_rembourse===true);
  if(!claims.hidden)refreshClaims(newResearchId).catch(()=>{});
  renderMaskedProspects(data);
  renderRanked(data);
  if(humanCta)humanCta.hidden=false;
  // Le client choisit librement de voir les prestations humaines.
  humanSection.hidden=true;
  if(data.statut==='terminee')refreshHumanChoice(newResearchId).catch(()=>{});
  const foundCount=Math.max(0,Number(data.liens_disponibles||0));
  const servicePrice=Number(data.prix_prestation_eur||0);
  const frenchPlan=servicePrice===4.9 || (!servicePrice&&selectedAutoPlan==='990');
  showAlertOption(newResearchId,completed&&foundCount===0,frenchPlan?'france':'monde').catch(()=>{});
  window.mecaPassiveShow?.(data);
  showRefinement(newResearchId,completed&&foundCount===0&&data.paiement_confirme!==true,frenchPlan?'france':'monde').catch(()=>{});
  const label=frenchPlan?'Recherche ciblée':'Recherche approfondie';
  const displayPrice=frenchPlan?'4,90 €':'9,90 €';
  const billable=foundCount>0&&data.statut==='terminee'&&data.paiement_disponible===true;
  if(paymentBox)paymentBox.hidden=!(foundCount>0||data.paiement_confirme===true);
  if(paymentTitle)paymentTitle.textContent=data.paiement_confirme===true
   ?'Vos annonces sont débloquées !'
   :'Vos résultats sont prêts !';
  if(paymentDescription)paymentDescription.textContent=data.paiement_confirme===true
   ?'Retrouvez les liens et coordonnées disponibles ci-dessous.'
   :foundCount+' piste'+(foundCount>1?'s':'')+' documentaire'+(foundCount>1?'s':'')+' correspondant au niveau de votre formule '+label+
    ' '+displayPrice+' '+(foundCount>1?'ont été trouvées.':'a été trouvée.')+
    ' Débloquez les liens, les noms des fournisseurs et leurs coordonnées lorsqu’elles sont présentes.';
  const editingContact=!!(checkoutContact&&!checkoutContact.hidden&&checkoutContact.dataset.recherche===data.id&&billable&&!data.paiement_confirme);
  if(checkoutContact&&!editingContact){checkoutContact.hidden=true;checkoutContact.reset();checkoutPhone?.setCustomValidity('');}
  pay.hidden=!billable||data.paiement_confirme===true||editingContact;
  pay.textContent='Payer '+displayPrice+' — '+label+' : débloquer mes annonces';
  if(data.paiement_confirme===true){
   paymentStatus.textContent='Paiement confirmé par Stripe : accès aux annonces débloqué.';
  }else if(billable){
   paymentStatus.textContent='Accès aux liens d’annonces documentaires · Paiement unique de '+displayPrice+
    ' · Jusqu’à '+(frenchPlan?'3':'10')+' liens. Aucune disponibilité ni compatibilité garantie.';
  }else if(foundCount){
   paymentStatus.textContent='Des pistes sont affichées, mais le paiement est momentanément indisponible. Aucun débit effectué.';
  }else{
   paymentStatus.textContent='Aucune annonce correspondant au niveau de cette formule. Aucun paiement demandé.';
  }
  unlocked.replaceChildren();
  if(data.paiement_confirme===true)checkUnlocked(data.id).catch(()=>{});
  refreshComplementCart(data.id,data).catch(()=>{});

  results.scrollIntoView({behavior:'smooth',block:'start'});
 }
 async function initiateGuestSearch(contacts,attempt){
  const payload=contacts||{apercuSansCoordonnees:true,...(attempt?{tentative_mesure:attempt}:{})};
  const response=await fetch('/api/particulier-auth?action=invite-auto',{
   method:'POST',credentials:'same-origin',cache:'no-store',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok){const e=new Error(result.message||'Impossible de préparer la session visiteur');e.status=response.status;throw e}
  if(!result.session_visiteur||(contacts&&!result.coordonnees_enregistrees))throw Error('Enregistrement de la session non confirmé.');
  return result;
 }
 async function request(payload){
  const r=await fetch('/api/particulier-auth?action=recherche-auto',{method:'POST',credentials:'same-origin',cache:'no-store',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const data=await r.json().catch(()=>({}));
  if(!r.ok){const e=new Error(data.message||'Recherche indisponible');e.status=r.status;throw e}
  return data;
 }
 const refinementPanel=document.getElementById('meca-refinement');
 const refinementForm=document.getElementById('meca-refinement-form');
 const refinementFeedback=document.getElementById('meca-refinement-feedback');
 let refinement=null,ownedCriteria=null,guidedCarry=null;
 function criteriaFor(id){
  if(ownedCriteria?.id===id)return ownedCriteria.pending;
  const entry={id,pending:null};
  entry.pending=request({action:'edit-criteria',id}).then(r=>r.criteres).catch(error=>{
   if(ownedCriteria===entry)ownedCriteria=null;
   throw error;
  });
  ownedCriteria=entry;
  return entry.pending;
 }
 function hideRefinement(){
  if(!refinementPanel)return;
  refinementPanel.hidden=true;refinement=null;
  refinementForm.reset();refinementFeedback.textContent='';
 }
 async function showRefinement(id,eligible,scope){
  if(!refinementPanel||!refinementForm||!window.MecaRefinement)return;
  hideRefinement();
  if(!id||!eligible)return;
  try{
   const criteria=await criteriaFor(id);
   if(lastSearchId!==id||criteria?.searchZone!==scope)return;
   const hint=window.MecaRefinement.choose(criteria);
   if(!hint)return;
   refinement={id,scope,criteria,hint};
   const choice=refinementForm.elements.choice,val=refinementForm.elements.value,kind=refinementForm.elements.kind;
   document.getElementById('meca-refinement-tip').textContent=hint.tip;
   document.getElementById('meca-refinement-choice-field').hidden=!hint.options;
   document.getElementById('meca-refinement-input-field').hidden=!!hint.options;
   document.getElementById('meca-refinement-kind-field').hidden=!hint.kinds;
   const help=document.getElementById('meca-refinement-help');help.hidden=!hint.help;if(hint.help)help.href=hint.help;
   choice.disabled=!hint.options;val.disabled=!!hint.options;kind.disabled=!hint.kinds;
   document.getElementById('meca-refinement-choice-label').textContent=hint.label;
   document.getElementById('meca-refinement-label').textContent=hint.label;
   document.getElementById('meca-refinement-submit').textContent=hint.button+' gratuitement';
   val.placeholder=hint.placeholder||'';val.maxLength=hint.max||35;
   choice.replaceChildren(new Option('Sélectionnez un côté',''),...(hint.options||[]).map(x=>new Option(x,x)));
   kind.replaceChildren(...(hint.kinds||[]).map(([v,l])=>new Option(l,v)));
   refinementPanel.hidden=false;
  }catch{/* La reprise manuelle reste disponible. */}
 }
 refinementForm?.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy||!refinement||refinement.id!==lastSearchId)return;
  const {criteria,hint,scope}=refinement;
  const inputs=refinementForm.elements;
  const edit=window.MecaRefinement.patch(criteria,hint,hint.options?inputs.choice.value:inputs.value.value,inputs.kind.value);
  if(edit.error){refinementFeedback.textContent=edit.error;return;}
  if(String(criteria[edit.field]||'').trim().toUpperCase()===edit.value.toUpperCase()){
   refinementFeedback.textContent='Ce détail est déjà dans la recherche. Choisissez un autre critère à préciser.';return;
  }
  for(const name of ['vehicleType','brand','model','year','engine','vin','ref','gearbox_ref','fuel','gearbox','part','acceptCompatible','description_precise']){
   const value=String(name===edit.field?edit.value:(name==='description_precise'?criteria.notes:criteria[name])??'');
   if(name==='engine'&&value&&form.querySelector('input[name="engine"]')?.disabled)form.querySelector('.meca-guided-other:not([hidden])')?.click();
   const field=form.querySelector('[name="'+name+'"]:not([disabled])');
   if(field instanceof HTMLSelectElement&&value&&![...field.options].some(o=>o.value===value)){
    field.add(new Option(value,value));
   }
   if(field)field.value=value;
  }
  guidedCarry={...criteria,[edit.field]:edit.value};
  selectedAutoPlan=scope==='monde'?'1990':'990';
  planButtons.forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.mecaPlan===selectedAutoPlan)));
  await launchSelectedPlan();
 });
 const alertPanel=document.getElementById('meca-auto-alert');
 const alertForm=document.getElementById('meca-auto-alert-form');
 const alertStatus=document.getElementById('meca-auto-alert-status');
 const alertPath='/api/particulier-auth?action=piece-alert';
 let alertAvailability=null,alertContext=null;
 async function showAlertOption(id,eligible,scope){
  if(!alertPanel||!alertForm)return;
  alertPanel.hidden=true;alertContext=null;alertStatus.textContent='';alertForm.reset();
  if(!id||!eligible)return;
  try{
   if(!alertAvailability)alertAvailability=fetch(alertPath+'&lien=statut',{cache:'no-store'}).then(async response=>response.ok?await response.json():null).catch(()=>null);
   const options=await alertAvailability;
   if(options?.enabled!==true||!options.scopes?.includes(scope)||lastSearchId!==id)return;
   const c=await criteriaFor(id);
   const code=String(c?.ref||c?.gearbox_ref||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
   if(lastSearchId!==id||!c||c.searchZone!==scope||c.acceptCompatible==='oui'||!/^.{5,24}$/.test(code)||!/[0-9]/.test(code)||(!c.ref&&!/\bbo[iî]te\b/i.test(c.part)))return;
   alertContext={id,c,scope};
   const title=document.getElementById('meca-auto-alert-title'), zone=document.getElementById('meca-auto-alert-zone');
   if(title)title.textContent='Prévenez-moi si une piste apparaît '+(scope==='monde'?'dans le monde':'en France');
   if(zone)zone.textContent=scope==='monde'?'Une adresse, un prix ou un stock annoncé ne garantit pas la livraison en France. Le transport et la douane restent à vérifier.':'La piste doit aussi indiquer un départ de France.';
   alertPanel.hidden=false;
  }catch{/* La veille ne modifie pas les résultats ni le paiement. */}
 }
 alertForm?.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!alertContext||alertContext.id!==lastSearchId||!alertForm.reportValidity())return;
  const {id,c,scope}=alertContext,submit=alertForm.querySelector('button');
  submit.disabled=true;
  const technical=Object.fromEntries(['vehicleType','brand','model','year','engine','ref','gearbox_ref','fuel','gearbox','trim','colourCode','part','notes','acceptCompatible'].map(k=>[k,c[k]]));
  try{
   const r=await fetch(alertPath,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({
    action:'inscription',email:alertForm.elements.email.value,consent:alertForm.elements.consent.checked,criteres:{...technical,zone:scope}
   })});
   const out=await r.json().catch(()=>({}));
   if(lastSearchId===id){alertStatus.textContent=out.message||'La veille est momentanément indisponible.';if(r.ok)alertForm.reset();}
  }catch{if(lastSearchId===id)alertStatus.textContent='Impossible de joindre le service d’alertes. Réessayez plus tard.';}
  finally{submit.disabled=false;}
 });
 async function launchSelectedPlan(){
  if(busy)return;
  if(!selectedAutoPlan){planStatus.textContent='Sélectionnez d’abord une formule.';return}
  // Le formulaire source est masqué dans le tableau de bord. reportValidity() y
  // bloque silencieusement le clic sur les cartes : validation visible ici.
  const snapshot=Object.fromEntries(new FormData(form));
  const required=[['brand','marque'],['model','modèle'],['part','pièce recherchée']];
  const missing=required.filter(([field])=>!String(snapshot[field]||'').trim()).map(([,label])=>label);
  if(missing.length){planStatus.textContent='Informations manquantes : '+missing.join(', ')+'. Cliquez sur « Modifier mes critères ».';return}
  busy=true;button.disabled=true;results.hidden=false;markStep('search');
  hideRefinement();
  if(alertPanel){alertPanel.hidden=true;alertContext=null;}
  showExternalCatalogue(null);
  if(dashboard&&prospects&&!dashboard.contains(results)){
   const plans=dashboard.querySelector('.meca-auto-plan-grid');
   if(plans)plans.after(results);else dashboard.append(results);
  }
  if(prospects&&prospectsList){
   prospects.hidden=false;prospectsList.replaceChildren();
   const loading=document.createElement('div');loading.className='meca-auto-progress';
   loading.setAttribute('role','status');
   loading.textContent='Recherche en cours : interrogation des annonces '+(selectedAutoPlan==='990'?'en France':'dans le monde entier')+', analyse des correspondances et classement des pièces…';
   prospectsList.append(loading);
  }
  results.scrollIntoView({behavior:'smooth',block:'start'});
  if(planStatus)planStatus.textContent='Recherche en cours : classement des annonces pour la formule sélectionnée…';
  showDashboard();
  message('Recherche en cours. Analyse des sites de pièces et vérification des correspondances…');
  const payload=Object.fromEntries(new FormData(form));
  // Conserver les informations initialement renseignées sur l'accueil pour
  // l'historique administrateur et la résolution de contestations.
  let initialFields=guidedCarry||{};
  const guided=!!guidedCarry;guidedCarry=null;
  if(guided){
   for(const name of ['vehicleType','brand','model','year','engine','vin','ref','gearbox_ref','fuel','gearbox','part','acceptCompatible']){
    if(initialFields[name]!==undefined&&initialFields[name]!==null)payload[name]=String(initialFields[name]);
   }
   payload.description_precise=String(initialFields.notes||payload.description_precise||'');
  }
  try{
   const isFromHome=new URLSearchParams(location.search).get('origine')==='accueil';
   if(!guided&&(isFromHome||resumeAlertZone)){
    const prefill=JSON.parse(sessionStorage.getItem('meca2_home_prefill_v1')||'null');
    const backup=isFromHome?JSON.parse(sessionStorage.getItem('meca2_home_edit_backup_v1')||'null'):null;
    const original=prefill?.fields?prefill:backup;
    if(original?.fields&&Date.now()-Number(original.createdAt)<30*60*1000)initialFields=original.fields;
   }
  }catch{}
  const preservedKeys=['vehicleType','brand','model','year','engine','trim','vin','registration',
   'fuel','gearbox','gearbox_ref','ref','part','colourType','colourCode','notes','acceptCompatible','photoCount'];
  payload.saisie_formulaire=Object.fromEntries(preservedKeys.map(key=>[key,
   key==='notes'?String(payload.description_precise||initialFields.notes||'').slice(0,1800):
   key==='photoCount'?Number(initialFields.photoCount||0):
   String(payload[key]??initialFields[key]??'').slice(0,180)]));
  payload.action='search';
  payload.formule_voulue=selectedAutoPlan;
  payload.zone=selectedAutoPlan==='990'?'france':'monde'; // Prix = périmètre de recherche, même si zone d'accueil différente.
  const selectedZone=form.elements.namedItem('zone');
  if(selectedZone)selectedZone.value=payload.zone;
  showDashboard();
  try{
   const publicFields=['vehicleType','brand','model','year','engine','fuel','gearbox','gearbox_ref','part','ref','vin','zone','acceptCompatible','description_precise'];
   sessionStorage.setItem('meca_auto_last_summary_v1',JSON.stringify(Object.fromEntries(publicFields.map(x=>[x,String(payload[x]||'')]))));
  }catch{}
  try{
   // Un identifiant aléatoire par soumission valide ; jamais réutilisé pour identifier un navigateur.
   const attempt=globalThis.crypto?.randomUUID?.();
   if(attempt)payload.tentative_mesure=attempt;
   await initiateGuestSearch(undefined,attempt);
   const response=await request(payload);
   if(response.apercu){
    try{sessionStorage.removeItem('meca2_home_prefill_v1')}catch{}
    show(response.apercu);
    lastSearchId=response.apercu.id||'';
    if(planStatus)planStatus.textContent='Analyse effectuée pour la formule '+(selectedAutoPlan==='990'?'4,90 €':'9,90 €')+'. Les liens fournisseurs restent masqués avant un paiement validé.';
    loadHistory().catch(()=>{});
    message(response.cache?'Résultat déjà disponible.':'Recherche terminée. Aucun paiement demandé pour analyser les pistes.');
   }else{message('Recherche enregistrée : consultez votre historique.');}
  }catch(error){
   markStep('vehicle');
   if(planStatus)planStatus.textContent='La recherche n’a pas pu être lancée : '+error.message;
   message(error.message);
   if(guided&&lastSearchId)showRefinement(lastSearchId,true,selectedAutoPlan==='990'?'france':'monde').catch(()=>{});
   if(prospectsList){const errorBox=document.createElement('p');errorBox.className='meca-auto-search-error';errorBox.textContent='Recherche interrompue : '+error.message+' — aucune somme débitée.';prospectsList.replaceChildren(errorBox)}
  }finally{busy=false;button.disabled=false}
 }
 planButtons.forEach(btn=>btn.addEventListener('click',()=>{
  if(busy)return;
  selectedAutoPlan=btn.dataset.mecaPlan;
  planButtons.forEach(x=>x.setAttribute('aria-pressed',String(x===btn)));
  launchSelectedPlan().catch(e=>{
   if(planStatus)planStatus.textContent='Erreur de lancement : '+e.message;
   if(prospectsList)prospectsList.textContent='Erreur de recherche : '+e.message;
   busy=false;button.disabled=false;
  });
 }));
 humanDirect?.addEventListener('click',()=>{
  prepareHumanPhone();
  if(!humanSection)return;
  // Le formulaire humain est initialement imbriqué dans la section de résultats masquée.
  // Le déplacer dans le tableau de bord le rend utilisable même sans recherche auto préalable.
  if(dashboard&&!dashboard.contains(humanSection))dashboard.append(humanSection);
  humanSection.hidden=false;
  humanSection.scrollIntoView({behavior:'smooth',block:'start'});
  if(!lastSearchId&&humanStatus){
   humanStatus.replaceChildren();
   const note=document.createElement('span');
   note.textContent='Recherche humaine directe : choisissez votre formule et renseignez votre téléphone. Si la pièce n’est pas trouvée dans le délai convenu, la recherche humaine ne vous coûte rien.';
   humanStatus.append(note);
  }
 });
 const humanReuseNote=document.getElementById('meca-auto-human-reuse-note');
 async function prefillHumanContact(id){
  if(!id)return;
  try{
   const data=await request({action:'human-contact-prefill',id});
   if(lastSearchId!==id||!data.coordonnees)return;
   for(const [field,key] of [[humanName,'nom'],[humanEmail,'email'],[humanPhone,'telephone']]){
    if(field&&!field.value.trim()&&document.activeElement!==field)field.value=String(data.coordonnees[key]||'');
   }
  }catch{/* La reprise des critères et l'accès au formulaire ne dépendent pas du préremplissage. */}
 }
 humanOpen?.addEventListener('click',()=>{
  prepareHumanPhone();
  if(!humanSection)return;
  humanSection.hidden=false;
  if(humanReuseNote)humanReuseNote.hidden=!lastSearchId;
  if(lastSearchId){refreshCredit(lastSearchId).catch(()=>{});prefillHumanContact(lastSearchId);}
  humanSection.scrollIntoView({behavior:'smooth',block:'start'});
 });
 if(homeAutoPlan){
  selectedAutoPlan=homeAutoPlan;
  planButtons.forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.mecaPlan===selectedAutoPlan)));
  // Laisser tous les contrôles du formulaire finir leur initialisation.
  setTimeout(()=>launchSelectedPlan().catch(error=>{
   if(planStatus)planStatus.textContent='Impossible de lancer l’aperçu : '+error.message;
   busy=false;button.disabled=false;
  }),0);
 }
 form.addEventListener('invalid',event=>{
  for(let d=event.target.closest('details');d;d=d.parentElement.closest('details'))d.open=true;
 },true);
 form.addEventListener('submit',e=>{
  e.preventDefault();
  if(!form.reportValidity())return;
  showDashboard();
  if(directHumanMode){
   const selected=document.getElementById('meca-auto-human-'+directHumanFormula);
   if(selected){selected.checked=true;selected.dispatchEvent(new Event('change',{bubbles:true}));}
   humanDirect?.click();
   if(planStatus)planStatus.textContent='Recherche humaine directe : aucune recherche automatique ni aucun compte particulier obligatoire. Un téléphone valide reste requis.';
  }else{
   dashboard?.scrollIntoView({behavior:'smooth',block:'start'});
   if(planStatus)planStatus.textContent='Vérifiez votre résumé, puis choisissez la formule à 4,90 € ou 9,90 € pour lancer la recherche.';
  }
 });
 /* ancien parcours à deux formulaires supprimé */
async function checkUnlocked(id){
 if(!id){unlocked.textContent='Lancez ou rouvrez une recherche pour vérifier vos résultats.';return}
 try{
  const response=await request({action:'unlock',id});
  const data=response.resultats||{};
  unlocked.replaceChildren();
  if(!data.debloque){unlocked.textContent=data.message||'Aucun paiement confirmé pour cette recherche.';return}
  const head=document.createElement('p');head.textContent='Résultats débloqués après paiement confirmé :';head.style.fontWeight='700';
  unlocked.append(head);
  if(data.avertissement){
   const note=document.createElement('p');note.className='meca-auto-small';note.textContent=data.avertissement;
   note.style.color='#ffdfb8';unlocked.append(note);
  }
  for(const offer of (data.offres||[])){
   const box=document.createElement('article');box.style.cssText='padding:12px;border:1px solid #6c8499;border-radius:9px;margin:9px 0';
   const label=document.createElement('strong');label.textContent=String(offer.titre||'Pièce vérifiée');
   box.append(label);
   const detail=document.createElement('p');
   const stars=Number(offer.etoiles||0);
   detail.textContent=(stars>=3?'Pertinence : '+'★'.repeat(Math.min(5,stars))+'☆'.repeat(5-Math.min(5,stars))+' · ':'')+
    'Prix de la pièce chez le fournisseur : '+(offer.prix_piece_eur==null?'à confirmer':Number(offer.prix_piece_eur).toLocaleString('fr-FR',{style:'currency',currency:'EUR'}))+
    ' · Port : '+portAnnounce(offer)+(offer.expedition_france_annoncee===true?' · Départ de France indiqué par l’annonce':'')+
    (offer.reference_oem?' · OEM '+offer.reference_oem:'')+
    (offer.correspondance?' · '+offer.correspondance:'');
   if(stars===3)detail.textContent+=' · Attention : correspondance proche, compatibilité à vérifier';
   box.append(detail);
   const contacts=document.createElement('p');contacts.className='meca-auto-small';
   contacts.textContent='Téléphone de l’annonce : '+String(offer.telephone||'Non indiqué')+
    ' · E-mail de l’annonce : '+String(offer.email||'Non indiqué')+
    ' · Fournisseur : '+String(offer.domaine||'Non indiqué');
   box.append(contacts);
   try{const u=new URL(String(offer.url||''));if(['https:','http:'].includes(u.protocol)){
    const a=document.createElement('a');a.textContent='Consulter l’offre du fournisseur';a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';
    a.style.color='#ffc68b';box.append(a)
   }}catch{}
   unlocked.append(box);
  }
  await renderComplementPaid(id).catch(()=>{});
 }catch(e){unlocked.textContent=e.message}
}
// Pièces complémentaires : chaque recherche possède ses propres preuves mais partage
// le panier du dossier initial et l'unique paiement Stripe.
const complementSection=document.getElementById('meca-auto-complement-section');
const complementForm=document.getElementById('meca-auto-complement-form');
const complementStatus=document.getElementById('meca-auto-complement-status');
const complementList=document.getElementById('meca-auto-complement-list');
const complementTotal=document.getElementById('meca-auto-complement-total');
const complementUnlocked=document.getElementById('meca-auto-complement-unlocked');
let complementBusy=false;
let complementPlan='990';
function formatEuro(cents){return (Number(cents||0)/100).toLocaleString('fr-FR',{style:'currency',currency:'EUR'});}
async function refreshComplementCart(parent,preview){
 if(!complementSection||!parent)return;
 const paid=preview?.paiement_confirme===true;
 const eligible=Number(preview?.liens_disponibles||0)>0;
 complementSection.hidden=paid||!eligible;
 complementPlan=Number(preview?.prix_prestation_eur)===9.9?'1990':'990';
 if(!eligible&&!paid)return;
 const response=await request({action:'cart-status',parent});
 if(parent!==lastSearchId)return;
 const basket=response.panier||{};
 const items=Array.isArray(basket.complements)?basket.complements:[];
 complementList.replaceChildren();
 for(const item of items){
  const row=document.createElement('div');row.className='meca-auto-complement-row';
  const label=document.createElement('span');
  label.textContent=String(item.piece||'Autre pièce')+' · '+formatEuro(item.prix_centimes);
  row.append(label);
  if(!paid&&!basket.paiement_verrouille){
   const remove=document.createElement('button');remove.type='button';remove.textContent='Retirer';
   remove.addEventListener('click',async()=>{
    remove.disabled=true;
    try{await request({action:'cart-remove',parent,extra:item.id});await refreshComplementCart(parent,preview)}
    catch(e){complementStatus.textContent=e.message;remove.disabled=false}
   });
   row.append(remove);
  }
  complementList.append(row);
 }
 complementTotal.textContent='Total à régler en une seule fois : '+formatEuro(basket.montant_total_centimes)+
  ' ('+formatEuro(basket.montant_base_centimes)+' + '+items.length+' × 3,00 €).';
 if(pay&&!paid&&(!pay.hidden||!checkoutContact?.hidden)){
  pay.textContent='Payer '+formatEuro(basket.montant_total_centimes)+' — débloquer '+(1+items.length)+' recherche(s)';
  if(checkoutContinue&&!checkoutContact.hidden)checkoutContinue.textContent='Payer '+formatEuro(basket.montant_total_centimes)+' sur Stripe';
 }
 if(basket.paiement_verrouille){
  complementStatus.textContent='Le panier est verrouillé dès l’ouverture de la page de paiement Stripe.';
  const add=document.getElementById('meca-auto-complement-add');if(add)add.disabled=true;
 }
}
complementForm?.addEventListener('submit',async e=>{
 e.preventDefault();
 if(complementBusy||!lastSearchId||!complementForm.reportValidity())return;
 const parent=lastSearchId;
 const input=Object.fromEntries(new FormData(form));
 const extra=Object.fromEntries(new FormData(complementForm));
 const piece=String(extra.part||'').trim();
 if(piece.length<3){complementStatus.textContent='Indiquez précisément la pièce supplémentaire.';return}
 const btn=document.getElementById('meca-auto-complement-add');
 complementBusy=true;if(btn)btn.disabled=true;if(pay)pay.disabled=true;
 complementStatus.textContent='Recherche complémentaire en cours : aucun supplément ne sera facturé si aucune annonce admissible n’est trouvée…';
 try{
  const result=await request({
   action:'search',formule_voulue:complementPlan,
   zone:complementPlan==='990'?'france':'monde',
   vehicleType:input.vehicleType||'automobile',brand:input.brand||'',
   model:input.model||'',year:input.year||'',engine:input.engine||'',vin:input.vin||'',
   gearbox:input.gearbox||'',fuel:input.fuel||'',
   part:piece,ref:String(extra.ref||'').trim(),
   description_precise:String(extra.description_precise||'').trim(),
   acceptCompatible:input.acceptCompatible||'non'
  });
  const resultId=String(result.apercu?.id||'');
  const count=Number(result.apercu?.liens_disponibles||0);
  if(!resultId||!result.apercu||result.apercu.statut!=='terminee')throw Error('La recherche complémentaire ne s’est pas terminée correctement.');
  if(count<1){
   complementStatus.textContent='Aucun lien admissible trouvé pour « '+piece+' ». Supplément : 0 €. La pièce n’a pas été ajoutée au panier.';
  }else{
   await request({action:'cart-add',parent,extra:resultId});
   complementStatus.textContent=count+' lien(s) admissible(s) pour « '+piece+' ». Pièce ajoutée au panier : +3,00 € seulement si vous confirmez le paiement unique.';
   complementForm.reset();
  }
  await refreshComplementCart(parent,{statut:'terminee',liens_disponibles:1,prix_prestation_eur:complementPlan==='990'?4.9:9.9});
 }catch(error){complementStatus.textContent='Recherche complémentaire non ajoutée : '+error.message+' Aucun supplément débité.'}
 finally{complementBusy=false;if(btn)btn.disabled=false;if(pay)pay.disabled=false}
});
async function renderComplementPaid(parent){
 if(!complementUnlocked)return;
 complementUnlocked.replaceChildren();
 const basket=(await request({action:'cart-status',parent})).panier||{};
 if(!basket.paiement_confirme||!basket.nombre_complements)return;
 const title=document.createElement('h4');title.textContent='Vos pièces complémentaires débloquées';title.className='meca-auto-complement-results';complementUnlocked.append(title);
 for(const item of basket.complements||[]){
  if(item.statut!=='payee')continue;
  const section=document.createElement('section');section.className='meca-auto-complement-results';
  const h=document.createElement('strong');h.textContent=String(item.piece||'Pièce supplémentaire')+' · 3,00 €';section.append(h);
  try{
   const data=(await request({action:'unlock',id:item.id})).resultats||{};
   for(const offer of (data.offres||[])){
    const row=document.createElement('div');row.style.cssText='padding:10px;border:1px solid #7998a9;border-radius:8px;margin:9px 0';
    const name=document.createElement('p');name.textContent=String(offer.titre||'Annonce')+' · '+String(offer.domaine||'');row.append(name);
    try{const u=new URL(String(offer.url||''));if(['http:','https:'].includes(u.protocol)){
     const link=document.createElement('a');link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';
     link.textContent='Ouvrir cette annonce';link.style.color='#ffce9d';row.append(link);
    }}catch{}
    section.append(row);
   }
   if(!data.debloque){const p=document.createElement('p');p.textContent='Accès complémentaire encore en attente de confirmation.';section.append(p)}
  }catch(error){const p=document.createElement('p');p.textContent='Lien temporairement indisponible : '+error.message;section.append(p)}
  complementUnlocked.append(section);
 }
}

for(const el of [checkoutEmail,checkoutPhone])el?.addEventListener('input',()=>checkoutPhone?.setCustomValidity(''));
function redirectStripeCheckout(value){
 const url=new URL(String(value||''));
 if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com'||url.username||url.password)
  throw Error('Page de paiement Stripe non vérifiée');
 location.assign(url.href);
}
async function waitForWebConfirmation(id){
 checkoutContact.hidden=true;pay.hidden=true;
 for(let n=0;n<6;n++){
  try{
   const status=await request({action:'status',id});
   if(lastSearchId!==id)return;
   if(status.apercu?.paiement_confirme===true){show(status.apercu);return}
   if(status.apercu?.paiement_rembourse===true){show(status.apercu);return}
  }catch{}
  paymentStatus.textContent='Stripe confirme le paiement. Aucun nouveau paiement ne sera lancé.';
  if(n<5)await new Promise(resolve=>setTimeout(resolve,1500));
 }
 paymentStatus.textContent='Le paiement est en cours de vérification. Revenez dans votre historique pour actualiser son statut.';
}
pay?.addEventListener('click',async()=>{
 if(!lastSearchId||pay.disabled||!checkoutContact)return;
 const id=lastSearchId;pay.disabled=true;
 try{
  const result=await request({action:'checkout-resume',id});
  if(lastSearchId!==id)return;
  if(result.checkout_url){redirectStripeCheckout(result.checkout_url);return}
  if(result.deja_paye||result.confirmation_en_attente){await waitForWebConfirmation(id);return}
  if(result.coordonnees_requises!==true)throw Error('État du paiement indisponible.');
  checkoutContact.hidden=false;
  checkoutContact.dataset.recherche=id;
  const shown=pay.textContent.match(/^[^—]+/u)?.[0].trim();
  checkoutContinue.textContent=(shown||'Continuer')+' sur Stripe';
  pay.hidden=true;
  checkoutContact.elements.nom.focus();
 }catch(e){if(lastSearchId===id)paymentStatus.textContent=e.message}
 finally{pay.disabled=false}
});
checkoutContact?.addEventListener('submit',async e=>{
 e.preventDefault();
 if(!lastSearchId||lastSearchId!==checkoutContact.dataset.recherche||checkoutContinue.disabled)return;
 const coordonnees=Object.fromEntries(new FormData(checkoutContact));
 coordonnees.acceptLegal=checkoutContact.elements.acceptLegal?.checked===true;
 coordonnees.marketingConsent=checkoutContact.elements.marketingConsent?.checked===true;
 if(!coordonnees.acceptLegal){paymentStatus.textContent='Acceptez les CGU et CGV avant de poursuivre.';checkoutContact.elements.acceptLegal?.focus();return}
 if(coordonnees.marketingConsent&&!String(coordonnees.email||'').trim()){paymentStatus.textContent='Pour recevoir les e-mails Mécascope, renseignez votre e-mail ou décochez la case marketing.';checkoutEmail?.focus();return}
 if(!String(coordonnees.email||'').trim()&&!String(coordonnees.telephone||'').trim()){
  checkoutPhone.setCustomValidity('Indiquez un e-mail ou un téléphone.');
  checkoutPhone.reportValidity();checkoutPhone.focus();return;
 }
 checkoutContinue.disabled=true;
 paymentStatus.textContent='Ouverture du paiement sécurisé Stripe…';
 try{
  const data=await request({action:'checkout',id:lastSearchId,coordonnees});
  if(data.deja_paye||data.confirmation_en_attente){await waitForWebConfirmation(checkoutContact.dataset.recherche);return}
  redirectStripeCheckout(data.checkout_url);
 }catch(e){paymentStatus.textContent='Paiement non ouvert : '+e.message}
 finally{checkoutContinue.disabled=false}
});
const params=new URLSearchParams(location.search);
if(params.get('paiement')==='express-annule')message('Le paiement Express a été annulé. Le délai prioritaire ne commence pas sans paiement confirmé.');
if(['express-retour','express-annule'].includes(params.get('paiement'))&&/^[a-f0-9-]{36}$/i.test(params.get('id')||'')){
 lastSearchId=params.get('id');request({action:'status',id:lastSearchId}).then(r=>r.apercu&&show(r.apercu)).catch(e=>message(e.message));
}
if(params.get('paiement')==='humain-annule')message('Le paiement de la recherche humaine a été annulé. Aucun résultat n’est débloqué.');
if(['humain-retour','humain-annule'].includes(params.get('paiement'))&&/^[a-f0-9-]{36}$/i.test(params.get('id')||'')){
 lastSearchId=params.get('id');
 request({action:'status',id:lastSearchId}).then(r=>r.apercu&&show(r.apercu)).catch(e=>message(e.message));
}
if(params.get('paiement')==='annule'&&/^[a-f0-9-]{36}$/i.test(params.get('id')||'')){
 const id=params.get('id');
 lastSearchId=id;
 request({action:'status',id}).then(r=>{
  if(!r.apercu||lastSearchId!==id)return;
  show(r.apercu);
  if(!r.apercu.paiement_confirme&&r.apercu.paiement_disponible)
   paymentStatus.textContent='Vous avez quitté Stripe. Vous pouvez reprendre le paiement de cette recherche ici.';
 }).catch(e=>message(e.message));
}

if(params.get('paiement')==='retour'&&/^[a-f0-9-]{36}$/i.test(params.get('id')||'')){
 lastSearchId=params.get('id');
 (async()=>{
  for(let n=0;n<6;n++){
   try{
    const response=await request({action:'status',id:lastSearchId});
    if(response.apercu){
     show(response.apercu);
     if(response.apercu.paiement_confirme===true)return;
     if(paymentStatus)paymentStatus.textContent='Retour Stripe reçu. Confirmation du paiement en cours…';
    }
   }catch(e){if(n===5)message('Retour de paiement : '+e.message)}
   if(n<5)await new Promise(resolve=>setTimeout(resolve,1300));
  }
  if(paymentStatus)paymentStatus.textContent='Confirmation Stripe non encore reçue. Vos annonces restent protégées tant que le paiement n’est pas confirmé. Actualisez cette page pour vérifier.';
 })().catch(e=>message(e.message));
}
if(directHumanMode){
  // Les critères ont déjà été remplis et validés sur le formulaire habituel d'accueil.
  // Montrer directement le récapitulatif et les options humaines, sans seconde saisie.
  const chosen=document.getElementById('meca-auto-human-'+directHumanFormula);
  if(chosen){chosen.checked=true;chosen.dispatchEvent(new Event('change',{bubbles:true}));}
  if(directParams.get('origine')==='accueil'){
   showDashboard();
   if(humanDirect)humanDirect.click();
   const planGrid=dashboard?.querySelector('.meca-auto-plan-grid');
   if(planGrid)planGrid.hidden=true;
   const automaticButtons=dashboard?.querySelectorAll('[data-meca-plan]');
   automaticButtons?.forEach(b=>b.hidden=true);
   if(planStatus)planStatus.textContent='Choisissez la formule et les options. Aucune recherche automatique n’est nécessaire. Le récapitulatif de paiement est affiché avant validation.';
  }
  const hero=document.querySelector('.meca-auto-hero');
  if(hero){
   const notice=document.createElement('p');notice.className='meca-auto-small';
   notice.style.cssText='padding:13px;border:1px solid #d6a25f;border-radius:10px;background:#30251e;color:#ffe1b3';
   notice.textContent='Demande directe '+(directHumanFormula==='expert'?'Investigation Expert · 69,90 €':'Recherche humaine ciblée · 39,90 €')+
    ' : renseignez votre véhicule et votre pièce puis continuez. Aucune recherche automatique ne sera lancée.';
   hero.append(notice);
  }
 }
 loadHistory().catch(()=>{});
})();