'use strict';
(()=>{
 const hasValue=value=>typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value)||typeof value==='string'&&value.trim().length>0;
 const display=value=>value===true?'Oui':value===false?'Non':String(value??'').trim();
 const first=(...values)=>values.find(hasValue);
 const asObject=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{};
 const requestKind=row=>['vehicle','inspection'].includes(row?.details?._meca_intake_kind)?row.details._meca_intake_kind:'part';
 const requestLabel=row=>({vehicle:'Recherche de véhicule',inspection:'Inspection sur place avant achat',part:'Recherche de pièce'})[requestKind(row)];
 const parisDate=new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Paris'});
 const euro=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',maximumFractionDigits:2});
 const withUnit=(value,unit)=>/^\d+(?:[.,]\d+)?$/.test(display(value))?new Intl.NumberFormat('fr-FR').format(Number(display(value).replace(',','.')))+' '+unit:display(value);
 const budget=value=>{const str=display(value);return /^\d+(?:[.,]\d+)?$/.test(str)?euro.format(Number(str.replace(',','.'))):str;};
 function replyDeadline(row){
  const details=asObject(row?.details);
  if(details._meca_intake_kind!=='part')return '';
  const due=Date.parse(details._meca_reply_due_at);
  if(!Number.isFinite(due))return '';
  return parisDate.format(due)+' (heure de Paris)';
 }
 const labels={
  automobile:'Automobile',moto:'Moto',scooter:'Scooter',quad:'Quad / SSV',agricole:'Agricole',collection:'Collection',
  france:'France',europe:'Europe',monde:'Monde',world:'Monde',international:'International',
  delivery:'Livraison',pickup:'Retrait',both:'Livraison ou retrait',oui:'Oui',non:'Non',
  neuf:'Neuf',occasion:'Occasion',indifferent:'Indifférent',reconditionne:'Reconditionné',equivalent:'Équivalent',
  essence:'Essence',diesel:'Diesel',hybride:'Hybride',electrique:'Électrique',manuelle:'Manuelle',automatique:'Automatique'
 };
 const plainWords=value=>labels[display(value).toLowerCase()]||display(value);
 const specs=[
  ['Pièce recherchée',['part','piece','piece_recherchee','nom_piece']],
  ['Référence de la pièce / OEM',['ref','oem','reference_piece','referencePart','reference']],
  ['Type de véhicule',['vehicleType','type_vehicule','vehicle_type'],plainWords],
  ['Marque',['brand','marque']],['Modèle',['model','modele']],['Année',['year','annee']],
  ['Motorisation',['engine','motorisation','moteur']],['Code moteur',['engineCode','engine_code','code_moteur']],
  ['Carburant',['fuel','carburant'],plainWords],['Finition / version',['trim','finition','version']],
  ['Boîte de vitesses',['gearbox','boite','transmission'],plainWords],
  ['Référence de boîte',['gearbox_ref','gearboxRef','reference_boite','code_boite']],
  ['VIN / numéro de châssis',['vin','VIN','numero_chassis']],
  ['Immatriculation',['registration','immatriculation','plate','plaque']],
  ['Côté ou position',['side','position','cote']],
  ['Dimensions ou mesures',['dimensions','mesures']],
  ['Couleur souhaitée',['colourType','colorType','couleur_souhaitee','couleur'],plainWords],
  ['Code couleur',['colourCode','colorCode','code_couleur']],
  ['État recherché',['condition','etat','pieceCondition'],plainWords],
  ['Budget maximal pour la pièce',['budget','budgetMax','budget_max']],
  ['Zone de recherche',['searchZone','zone','region_recherche'],plainWords],
  ['Origine autorisée',['sourceRegion','origine_autorisee'],plainWords],
  ['Mode de récupération',['recoveryMethod','mode_recuperation'],plainWords],
  ['Ville de retrait',['pickupCity','ville_retrait']],
  ['Rayon de retrait (km)',['pickupRadiusKm','rayon_retrait']],
  ['Pièces compatibles acceptées',['acceptCompatible','compatibles_acceptes'],plainWords]
 ];
 const stringList=value=>Array.isArray(value)?[...new Set(value.filter(item=>typeof item==='string').map(display).filter(Boolean))]:[];
 const requirement=value=>{
  const normalized=display(value).toLowerCase();
  return normalized==='oui'?'Obligatoire':normalized==='non'?'Non obligatoire':display(value);
 };
 const clientTypeLabel=value=>display(value)==='professionnel'?'Professionnel':display(value)==='particulier'?'Particulier':'';
 const vehicleSpecs=[
  ['Type de véhicule',['vehicleType'],value=>display(value)==='camping'?'Camping-car':plainWords(value)],['Type dans Quad / SSV / Scooter',['lightVehicleType'],plainWords],['Marque',['brand']],['Modèle',['model']],['Année cible',['year']],
  ['Budget maximal d’achat',['budget','budgetMax'],budget],['Budget minimal',['budgetMin'],budget],
  ['Zone de recherche',['searchZone'],plainWords],['Lieu souhaité',['location']],
  ['Kilométrage maximal',['mileageMax'],value=>withUnit(value,'km')],['Année minimale',['yearMin']],
  ['Carburant',['fuel'],plainWords],['Boîte de vitesses',['gearbox'],plainWords],
  ['Finition',['trim','vehicleTrim']],['Motorisation',['engine','vehicleEngine']],['Carrosserie',['bodyStyle']],['Places',['seats']],['État recherché',['condition'],plainWords],
  ['Contrôle technique',['inspectionRequired'],requirement],['Carte grise',['registrationRequired'],requirement],
  ['Historique d’entretien',['serviceHistoryRequired'],requirement],['Véhicule aménagé',['converted'],plainWords],
  ['Échéance souhaitée',['deadline']],['Rapatriement',['repatriation'],plainWords],['VIN / numéro de châssis',['vin']],
  ["Type de camping-car", ["camperType"]],
  ["Porteur ou châssis", ["camperBase"]],
  ["Places avec ceinture (minimum)", ["camperTravelSeats"]],
  ["Couchages (minimum)", ["camperBeds"]],
  ["Longueur maximale (m)", ["camperLengthMax"]],
  ["Hauteur maximale (m)", ["camperHeightMax"]],
  ["PTAC", ["camperWeight"]],
  ["Charge utile minimale (kg)", ["camperPayloadMin"]],
  ['Types de lits',['camperLayouts'],v=>stringList(v).join(', '),true],
  ['Équipements camping-car',['camperFeatures'],v=>stringList(v).join(', '),true],
  ['Options indispensables',['requiredOptions'],display,true],['Critères impératifs',['constraints'],display,true],['Compromis acceptés',['tradeoffs'],display,true]
 ];
 const inspectionDate=value=>{
  const str=display(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(str)?str.split('-').reverse().join('/'):str;
 };
 const inspectionSpecs=[
  ['Type de véhicule',['vehicle_type','vehicleType'],plainWords],['Marque',['brand']],['Modèle',['model']],['Finition',['trim']],
  ['Motorisation',['engine']],['Année',['year']],['Kilométrage',['mileage'],value=>withUnit(value,'km')],
  ['VIN / numéro de châssis',['vin']],['Annonce',['listing_url'],display,true],['Vendeur',['seller_type'],value=>({particulier:'Particulier',professionnel:'Professionnel',private:'Particulier',professional:'Professionnel'})[display(value).toLowerCase()]||display(value)],
  ['Ville',['city']],['Code postal',['postal']],['Pays',['country']],['Date souhaitée',['preferred_date'],inspectionDate],['Autre date possible',['alternate_date'],inspectionDate],
  ['Créneau souhaité',['time_slot'],value=>({matin:'Matin',apres_midi:'Après-midi',soir:'Soir',indifferent:'Indifférent'})[display(value).toLowerCase()]||display(value)],
  ['Points à vérifier',['criteria'],display,true]
 ];
 function safeHttps(raw){
  try{const u=new URL(String(raw));return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}
 }
 const noteFields=[
  ['Description de la pièce',['description_precise','description','details_piece','problem','probleme','motif']],
  ['Précisions du client',['notes','remarques','commentaire','message_client','informations','precisions']],
  ['Démarches déjà effectuées',['previousSteps','dejaCherche','recherche_precedente','demarches']]
 ];
 const primaryFields=new Map([['Pièce recherchée','piece'],['Référence de la pièce / OEM','oem'],['VIN / numéro de châssis','vin']]);
 function summarizePart(row){
  const details=asObject(row?.details),original=asObject(details.saisie_formulaire);
  const full=display(first(original.part,original.piece,details.part,details.piece,details.piece_recherchee,details.nom_piece,row?.piece_recherchee,row?.piece));
  if(!full)return {full:'',short:'—'};
  const compact=full.replace(/\s+/g,' ').replace(/^(?:bonjour[ ,!:]*|je (?:cherche|recherche)\s+|recherche(?: de)?\s+|demande (?:de|d’)\s*|besoin (?:de|d’)\s*|(?:un|une|le|la)\s+)+/iu,'').trim()||full;
  const folded=compact.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const principal=folded.split(/\bavec\b|\by compris\b|[;\n]/)[0];
  // Do not turn accessory motors or other pieces (e.g. support moteur) into an engine request.
  if(/^moteur(?:\b|$)/.test(folded)&&!/\b(?:essuie|lave|vitre|leve[- ]?vitre|ventilation|pulseur|capote|toit|verrou|fermeture|centralisation|siege|demarrage|retrovis|retroviseur|chauffage|ventilateur|hayon|direction|volet|papillon|regulateur|translation|traction electrique|pas a pas|mecanisme|reglage|pompe|injecteur|degivrage|de porte)\b/.test(principal)){
   return {full,short:/\bboite(?: de vitesses?)?\b/.test(folded)?'Moteur + boîte':'Moteur'};
  }
  if(compact.length<=44)return {full,short:compact};
  const main=compact.split(/\s+(?:pour\s+(?:(?:un|une|le|la)\s+)?(?:vehicule|voiture|camion|[A-ZÀ-ÖØ-Ý][\p{L}\p{N}-]*)|ref(?:[. :]\s*|erence\b)|OEM\b|VIN\b)|[;\n]/iu)[0].trim();
  const part=(main.length>=5?main:compact).replace(/[ ,–-]+$/u,'');
  const limit=44;
  if(part.length<=limit)return {full,short:part};
  const cut=part.slice(0,limit).trimEnd();
  const last=cut.lastIndexOf(' ');
  return {full,short:(last>=22?cut.slice(0,last):cut)+'…'};
 }
 function searchInfo(row){
  const details=asObject(row?.details),original=asObject(details.saisie_formulaire);
  const sources=[original,details,{
   marque:row?.marque,modele:row?.modele,annee:row?.annee,
   piece_recherchee:row?.piece_recherchee||row?.piece,reference_piece:row?.reference_piece
  }];
  const get=keys=>first(...sources.flatMap(source=>keys.map(key=>source[key])));
  const fields=[];
  const kind=requestKind(row),vehicle=kind==='vehicle',inspection=kind==='inspection';
  for(const [label,keys,format=display,long=false] of (inspection?inspectionSpecs:vehicle?vehicleSpecs:specs)){
   if(vehicle&&(label==='Marque'||label==='Modèle')){
    const listKey=label==='Marque'?'brands':'models';
    const items=sources.map(source=>stringList(source[listKey])).find(list=>list.length);
    if(items){fields.push({label:items.length>1?label+'s':label,value:items.join(' / '),long});continue;}
   }
   if(vehicle&&['Types de lits','Équipements camping-car'].includes(label)){
    const items=sources.map(source=>stringList(source[keys[0]])).find(list=>list.length);
    if(items)fields.push({label,value:items.join(', '),long});
    continue;
   }
   const raw=get(keys);
   if(vehicle&&label==='Zone de recherche'&&display(raw).toLowerCase()==='rayon'){
    const postal=display(get(['postalCode'])),radius=display(get(['radiusKm']));
    const formatted=/^\d{5}$/.test(postal)&&['50','100','200','500'].includes(radius)?'Dans un rayon de '+radius+' km autour du code postal '+postal:'Rayon local · code postal ou distance à confirmer';
    fields.push({label,value:formatted,long});continue;
   }
   if(vehicle&&label==='Véhicule aménagé'&&!hasValue(raw)&&sources.some(source=>source.converted==='')){
    fields.push({label,value:'Indifférent',long});continue;
   }
   if(!hasValue(raw))continue;
   fields.push({label,value:format(raw),long,...(inspection&&label==='Annonce'?{href:safeHttps(raw)}:{})});
  }
  const seen=new Set(fields.map(f=>f.value));
  for(const [label,keys] of (vehicle?noteFields.filter(([label])=>label!=='Description de la pièce'):noteFields)){
   for(const raw of [...new Set(sources.flatMap(source=>keys.map(key=>source[key])).filter(hasValue).map(display))]){
    if(seen.has(raw))continue;seen.add(raw);fields.push({label,value:raw,long:true});
   }
  }
  // The key identifiers stay together at the very top of the left column.
  return [...primaryFields.keys()].flatMap(label=>fields.filter(field=>field.label===label))
   .concat(fields.filter(field=>!primaryFields.has(field.label)));
 }
 const extraFields={
  part:[['Autre référence de la pièce',['otherReference']],['Équipements / options',['requiredOptions'],display,true],['Autres critères',['constraints'],display,true]],
  vehicle:[['Immatriculation',['registration','plate','plaque']],['Couleur souhaitée',['colourType','colorType','couleur']],['Code couleur',['colourCode','colorCode']],['Code postal de recherche',['postalCode']],['Rayon de recherche (km)',['radiusKm']]],
  inspection:[['Immatriculation',['registration','plate','plaque']],['Couleur',['colourType','colorType','couleur']],['Code couleur',['colourCode','colorCode']],['Prix annoncé',['askingPrice']],['Adresse ou lieu du rendez-vous',['location']]]
 };
 function editFields(row){
  const kind=requestKind(row), details=asObject(row?.details), original=asObject(details.saisie_formulaire);
  const known=searchInfo(row);
  const fields=[...(kind==='part'?specs:kind==='vehicle'?vehicleSpecs:inspectionSpecs),...extraFields[kind],
   ...noteFields.filter(([name])=>kind==='part'||name==='Précisions du client')].map(([label,keys,format=display,long=false])=>{
   const recorded=known.filter(f=>f.label===label||(label==='Marque'||label==='Modèle')&&f.label===label+'s');
   const raw=first(...[original,details].flatMap(o=>keys.map(k=>o[k])));
   // Show the actual stored radius flag when editing, not its derived description.
   const initial=label==='Zone de recherche'&&display(raw)==='rayon'?'Rayon':recorded.map(f=>f.value).join('\n')||format(raw);
   return {key:keys[0],label:keys[0]==='registration'?'Numéro de plaque d’immatriculation':label,initial,long:long||noteFields.some(([n])=>n===label),limit:long||noteFields.some(([n])=>n===label)?2500:240};
  });
  return fields.sort((a,b)=>Number(b.key==='registration')-Number(a.key==='registration'));
 }
 function changedCriteria(fields, values){
  return Object.fromEntries(fields.flatMap(field=>{
   const value=display(values[field.key]);
   return value&&value!==field.initial.trim()?[[field.key,value]]:[];
  }));
 }
 function contactInfo(row){
  const details=asObject(row?.details),contact=asObject(details.coordonnees);
  const mainName=first(row?.contact,[row?.prenom,row?.nom].filter(hasValue).map(display).join(' '),contact.nom,details.contact,[details.first_name,details.last_name].filter(hasValue).map(display).join(' '));
  const postalTown=[first(row?.code_postal,contact.code_postal),first(row?.ville,contact.ville)].filter(hasValue).map(display).join(' ');
  return {
   name:display(mainName),tel:display(first(row?.telephone,contact.telephone,details.telephone)),
   email:display(first(row?.email,contact.email,details.email)),
   address:[first(row?.adresse,contact.adresse),postalTown].filter(hasValue).map(display).join(' · ')
  };
 }
 const contactZoneChoices={france:'France uniquement',international:'International accepté'};
 const deliveryChoices={oui:'Oui',non:'Non',indifferent:'Sans préférence'};
 function contactPreferenceFields(row){
  const d=asObject(row?.details),original=asObject(d.saisie_formulaire),c=asObject(d.coordonnees);
  const street=display(first(row?.adresse,c.adresse,d.contactStreet,d.adresse_contact));
  const city=display(first(row?.ville,c.ville,d.contactCity,d.ville_contact));
  const postal=display(first(row?.code_postal,c.code_postal,d.contactPostal,d.code_postal_contact));
  const rawBudget=display(first(original.budgetMax,original.budget,d.budgetMax,d.budget)).replace(',','.');
  const initialBudget=/^\d{1,8}(?:\.\d{1,2})?$/.test(rawBudget)?rawBudget:'';
  const delivery=display(first(original.recoveryMethod,d.recoveryMethod,original.mode_recuperation,d.mode_recuperation)).toLowerCase();
  return [
   {key:'street',label:'Adresse (numéro, rue, complément)',initial:street,limit:180,autocomplete:'street-address'},
   {key:'postal',label:'Code postal',initial:postal,limit:16},
   {key:'city',label:'Ville',initial:city,limit:120},
   {key:'budget',label:'Budget indicatif (€)',initial:initialBudget,type:'number',format:budget},
   {key:'delivery',label:'Livraison souhaitée',initial:({delivery:'oui',pickup:'non',both:'indifferent'})[delivery]||'',options:deliveryChoices},
   {key:'webZone',label:'Achat en ligne',initial:'',options:contactZoneChoices},
   {key:'manualZone',label:'Recherche manuelle',initial:'',options:contactZoneChoices}
  ];
 }
 const title=(tag,name,css)=>{const n=document.createElement(tag);if(name)n.textContent=name;if(css)n.className=css;return n};
 function inspectionFiles(){
  const element=title('details',null,'meca-dossier-disclosure');element.hidden=true;
  const summary=title('summary','Photos et documents privés de l’inspection');
  const status=title('p',null,'muted');status.setAttribute('role','status');
  const list=title('ul');
  const reload=title('button','Actualiser les pièces jointes','btn dark small');reload.type='button';
  element.append(summary,status,list,reload);
  let current='',loaded=false,generation=0;
  const call=async payload=>{
   const r=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
   if(!r.ok)throw Error('Document indisponible. Vérifiez que vous êtes connecté à l’administration.');
   return r.json();
  };
  async function load(){
   if(!current||!element.open||reload.disabled)return;
   const id=current,ticket=++generation;reload.disabled=true;list.replaceChildren();status.textContent='Chargement des pièces jointes privées…';
   try{
    const reply=await call({action:'inspection_files',id});if(ticket!==generation)return;
    const files=Array.isArray(reply.files)?reply.files.filter(f=>typeof f?.id==='string'&&f.id):[];
    loaded=true;status.textContent=files.length?files.length+' fichier(s) privé(s). Les liens d’ouverture expirent rapidement.':'Aucune pièce jointe pour cette demande.';
    for(const file of files){
     const n=title('li');const size=Number.isFinite(file.size)&&file.size>0?' · '+Math.max(1,Math.round(file.size/1024))+' Ko':'';
     n.append(title('span',(display(file.name)||'Document')+size+' '));
     const prepare=title('button','Préparer l’ouverture','btn dark small');prepare.type='button';
     prepare.setAttribute('aria-label','Préparer l’ouverture de '+(display(file.name)||'ce document'));
     const link=title('a','Ouvrir le fichier (nouvel onglet)','btn dark small');link.hidden=true;link.target='_blank';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';
     prepare.onclick=async()=>{
      if(ticket!==generation)return;
      prepare.disabled=true;link.hidden=true;link.removeAttribute('href');
      try{
       const signed=await call({action:'inspection_file',id,fileId:file.id});if(ticket!==generation||!element.open)return;
       const url=safeHttps(signed.url);if(!url)throw Error('Lien temporaire non disponible.');
       link.href=url;link.hidden=false;link.focus();status.textContent='Lien temporaire prêt. Ouvrez le fichier maintenant.';
      }catch(e){if(ticket===generation)status.textContent=e.message;}
      finally{prepare.disabled=false;}
     };
     n.append(prepare,link);list.append(n);
    }
   }catch(e){if(ticket===generation)status.textContent=e.message;}
   finally{if(ticket===generation)reload.disabled=false;}
  }
  element.addEventListener('toggle',()=>{if(element.open){if(!loaded)void load();}
   else{++generation;loaded=false;reload.disabled=false;list.replaceChildren();status.textContent='';}});
  reload.onclick=load;
  function setDossier(row){
   const next=requestKind(row)==='inspection'?row.id||'':'';
   if(next===current)return;
   current=next;++generation;loaded=false;element.open=false;element.hidden=!next;reload.disabled=false;list.replaceChildren();status.textContent='';
  }
  return {element,setDossier};
 }
 function contactIdentityFields(identity){
  if(!identity)return [];
  return [
   {key:'civilite',label:'Civilité',options:{monsieur:'Monsieur',madame:'Madame',neutre:'Sans civilité'}},
   {key:'firstName',label:'Prénom',limit:60,autocomplete:'given-name'},
   {key:'lastName',label:'Nom de famille',limit:60,autocomplete:'family-name'},
   {key:'email',label:'Adresse e-mail',limit:254,type:'email',autocomplete:'email',disabled:identity.emailLocked},
   {key:'phone',label:'Téléphone',limit:25,type:'tel',autocomplete:'tel'},
   {key:'clientType',label:'Type de client',options:{particulier:'Particulier',professionnel:'Professionnel'}},
   {key:'company',label:'Entreprise / raison sociale',limit:120,autocomplete:'organization'},
   {key:'siret',label:'SIRET',limit:20}
  ].map(f=>({...f,identity:true,initial:display(identity[f.key])}));
 }
 function createContactPreferences(entry,call,scopeOf,onIdentity){
  const heading=title('div',null,'meca-dossier-criteria__heading');
  const edit=title('button','Modifier','btn dark small');edit.type='button';edit.hidden=true;
  edit.setAttribute('aria-expanded','false');edit.setAttribute('aria-label','Modifier les coordonnées et préférences');
  heading.append(title('h3','Coordonnées du client'),edit);
  const values=title('dl',null,'meca-dossier-intake__data meca-dossier-criteria__added');values.hidden=true;
  const editor=title('form',null,'meca-dossier-criteria__editor');editor.hidden=true;
  const grid=title('div',null,'meca-dossier-criteria__grid');
  const actions=title('div',null,'meca-dossier-criteria__heading');
  const save=title('button','Enregistrer','btn orange small');save.type='submit';
  const cancel=title('button','Annuler','btn dark small');cancel.type='button';actions.append(save,cancel);
  const notice=title('p',null,'meca-dossier-intake__tracking');
  editor.append(notice,grid,actions);
  const status=title('p',null,'meca-dossier-intake__tracking');status.setAttribute('role','status');
  let row, id='', scope='', state, pending, sequence=0, fields=[], inputs=new Map();
  function paint(){
   const list=contactPreferenceFields(row).flatMap(f=>{
    const value=display(state?.data?.[f.key]??f.initial);
    return value?[entry(f.label,f.options?.[value]??(f.format?f.format(value):value))]:[];
   });
   values.hidden=!list.length;values.replaceChildren(...list);
  }
  function close(){
   editor.hidden=true;grid.replaceChildren();inputs=new Map();edit.setAttribute('aria-expanded','false');
  }
  function load(){
   if(pending)return pending;
   const ticket=sequence;
   pending=call({},id,scope,'dossier_contact_preferences').then(reply=>{
    if(ticket!==sequence)return false;
    state=reply;paint();if(reply.identity)onIdentity?.(reply.identity,false);status.textContent='';return true;
   }).catch(e=>{if(ticket===sequence)status.textContent=e.message;return false;}).finally(()=>{if(ticket===sequence)pending=null;});
   return pending;
  }
  cancel.onclick=()=>{close();status.textContent='';edit.focus();};
  edit.onclick=async()=>{
   if(!editor.hidden){close();return;}
   const ticket=sequence;
   if(!state){status.textContent='Chargement des préférences…';if(!await load()||ticket!==sequence)return;}
   fields=[...contactIdentityFields(state.identity),...contactPreferenceFields(row)];grid.replaceChildren();
   notice.textContent=state.identity?.emailLocked?'Les documents déjà envoyés et les comptes liés ne changent pas. L’adresse e-mail est verrouillée par le suivi du dossier.':state.identity?.emailResetsQuote?'Tu peux corriger l’adresse. En enregistrant une nouvelle adresse, l’ancien lien du devis sera désactivé. Il faudra ensuite envoyer un nouveau devis.':'Les corrections s’appliquent à ce dossier et aux prochains documents. Les devis et factures déjà envoyés ne sont pas modifiés.';

   for(const f of fields){
    const label=title('label',f.label), input=title(f.options?'select':'input');input.name=f.key;input.autocomplete=f.autocomplete||'off';
    if(f.options){
     input.setAttribute('aria-label',f.label);
     for(const [key,value] of [['','Non renseigné'],...Object.entries(f.options)]){
      const o=title('option',value);o.value=key;input.append(o);
     }
    }else if(f.type==='number'){
     input.type='number';input.inputMode='decimal';input.min='0';input.max='99999999.99';input.step='0.01';
    }else{input.type=f.type||'text';input.maxLength=f.limit;}
    input.disabled=Boolean(f.disabled);
    input.value=f.identity?f.initial:state.data[f.key]??f.initial;
    label.append(input);grid.append(label);inputs.set(f.key,input);
   }
   editor.hidden=false;edit.setAttribute('aria-expanded','true');inputs.values().next().value?.focus();
  };
  editor.onsubmit=async ev=>{
   ev.preventDefault();if(!state||save.disabled||!id)return;
   const formValues=Object.fromEntries([...inputs].map(([key,input])=>[key,input.value]));
   const patch=changedCriteria(fields.filter(f=>!f.identity),formValues);
   const identityPatch=Object.fromEntries(fields.filter(f=>f.identity&&!f.disabled&&display(formValues[f.key])!==f.initial).map(f=>[f.key,display(formValues[f.key])]));
   if(Object.keys(identityPatch).length)patch._identity=identityPatch;
   if(state.data.street&&!display(inputs.get('street')?.value))patch.street='';
   if(Object.keys(patch).length===Object.keys(state.data).length&&Object.entries(patch).every(([k,v])=>state.data[k]===v)){
    close();status.textContent='Aucun changement à enregistrer.';edit.focus();return;
   }
   const ticket=sequence;
   save.disabled=true;cancel.disabled=true;edit.disabled=true;status.textContent='Enregistrement…';
   try{
    const reply=await call({data:patch,version:state.version},id,scope,'dossier_contact_preferences');
    if(ticket!==sequence)return;
    state=reply;paint();close();status.textContent=reply.identity?.quoteReset?'Adresse corrigée. Ancien lien désactivé. Ouvre Devis pour prévisualiser et renvoyer.':'Coordonnées et préférences enregistrées.';if(reply.identity)onIdentity?.(reply.identity,Boolean(patch._identity));
   }catch(e){if(ticket===sequence)status.textContent=e.message;}
   finally{if(ticket===sequence){save.disabled=false;cancel.disabled=false;edit.disabled=false;if(editor.hidden)edit.focus();}}
  };
  function setDossier(next,editable){
   const nextId=next?.id||'',nextScope=scopeOf(next);
   const switched=nextId!==id||nextScope!==scope;
   if(switched){++sequence;state=null;pending=null;close();status.textContent='';save.disabled=false;cancel.disabled=false;edit.disabled=false;}
   row=next;id=nextId;scope=nextScope;edit.hidden=!editable;
   paint();if(switched&&editable)void load();
  }
  return {heading,values,editor,status,setDossier};
 }
 function create(onOpenMessages){
  let current='';
  const element=title('div',null,'meca-dossier-intake');
  const enquiry=title('section',null,'meca-dossier-intake__col');
  const contact=title('section',null,'meca-dossier-intake__col');
  const enquiryTitle=title('h3','Ce que le client a demandé');
  const requestType=title('p',null,'meca-dossier-intake__tracking');
  const reply=title('p',null,'meca-dossier-intake__tracking');
  const entered=title('dl',null,'meca-dossier-intake__data');
  const empty=title('p','Aucun critère enregistré pour ce dossier.','muted');
  const coordinates=title('dl',null,'meca-dossier-intake__data meca-dossier-intake__contact');
  const tracking=title('p','','meca-dossier-intake__tracking');
  const openMessages=title('button','Ouvrir les échanges','btn dark small');
  openMessages.type='button';openMessages.onclick=()=>onOpenMessages?.();
  const files=inspectionFiles();
  const heading=title('div',null,'meca-dossier-criteria__heading');
  const edit=title('button','Modifier','btn dark small');edit.type='button';edit.hidden=true;edit.setAttribute('aria-expanded','false');
  heading.append(enquiryTitle,edit);
  const added=title('section',null,'meca-dossier-criteria__added');added.hidden=true;
  const addedItems=title('dl',null,'meca-dossier-intake__data');
  added.append(title('h4','Compléments administrateur'),addedItems);
  const editor=title('form',null,'meca-dossier-criteria__editor');editor.hidden=true;
  const grid=title('div',null,'meca-dossier-criteria__grid');
  const actions=title('div',null,'meca-dossier-criteria__heading');
  const save=title('button','Enregistrer les compléments','btn orange small');save.type='submit';
  const cancel=title('button','Annuler','btn dark small');cancel.type='button';
  actions.append(save,cancel);
  const status=title('p',null,'meca-dossier-intake__tracking');status.setAttribute('role','status');
  editor.append(title('p','Les informations d’origine sont préremplies. Les changements restent internes et ne modifient pas les devis.','meca-dossier-intake__tracking'),grid,actions);
  enquiry.append(heading,requestType,reply,entered,empty,added,editor,status,files.element);
  let liveRow, state, pending, sequence=0, fields=[], inputs=new Map();
  const canEdit=id=>/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id||'');
  const source=row=>row?.type_dossier==='professionnel'?'pro':row?._meca_admin_passive?'passive':'unit';
  function paintAdded(){
   const facts=editFields(liveRow).filter(f=>hasValue(state?.data?.[f.key]));
   added.hidden=!facts.length;
   addedItems.replaceChildren(...facts.map(f=>entry(f.label,display(state.data[f.key]),{long:f.long,tone:primaryFields.get(f.label)})));
  }
  async function criteriaCall(payload,id,scope,action='dossier_criteria'){
   const res=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,scope,...payload})});
   const data=await res.json().catch(()=>({}));
   if(!res.ok)throw Error(data.message||'Compléments indisponibles. Vérifiez votre connexion.');
   if(!Number.isSafeInteger(data.version)||!data.data||Array.isArray(data.data)||typeof data.data!=='object')throw Error('Compléments indisponibles.');
   return data;
  }
  function loadCriteria(){
   if(pending)return pending;
   const ticket=sequence,id=liveRow.id,scope=source(liveRow);
   pending=criteriaCall({},id,scope).then(result=>{
    if(ticket!==sequence)return false;
    state=result;paintAdded();status.textContent='';return true;
   }).catch(e=>{if(ticket===sequence)status.textContent=e.message;return false;}).finally(()=>{if(ticket===sequence)pending=null;});
   return pending;
  }
  function hideEditor(){
   editor.hidden=true;edit.setAttribute('aria-expanded','false');grid.replaceChildren();inputs=new Map();
  }
  cancel.onclick=()=>{hideEditor();status.textContent='';edit.focus();};
  edit.onclick=async()=>{
   if(!editor.hidden){hideEditor();return;}
   const ticket=sequence;
   if(!state){status.textContent='Chargement des compléments…';if(!await loadCriteria()||ticket!==sequence)return;}
   fields=editFields(liveRow);
   grid.replaceChildren();
   inputs=new Map();
   for(const f of fields){
    const label=title('label',f.label,f.long?'meca-dossier-intake__long':undefined);
    const input=title(f.long?'textarea':'input');input.name=f.key;input.maxLength=Math.max(f.limit,f.initial.length);input.autocomplete='off';
    if(f.long)input.rows=2;
    input.value=state.data[f.key]??f.initial;
    label.append(input);grid.append(label);inputs.set(f.key,input);
   }
   editor.hidden=false;edit.setAttribute('aria-expanded','true');
   (inputs.get('registration')||inputs.values().next().value)?.focus();
  };
  editor.onsubmit=async ev=>{
   ev.preventDefault();if(!state||save.disabled||!liveRow)return;
   const patch=changedCriteria(fields,Object.fromEntries([...inputs].map(([key,input])=>[key,input.value])));
   const previous=state.data;
   if(Object.keys(patch).length===Object.keys(previous).length&&Object.entries(patch).every(([k,v])=>previous[k]===v)){
    hideEditor();status.textContent='Aucun changement à enregistrer.';edit.focus();return;
   }
   const ticket=sequence,id=liveRow.id,scope=source(liveRow);
   save.disabled=true;cancel.disabled=true;edit.disabled=true;status.textContent='Enregistrement…';
   try{
    const result=await criteriaCall({data:patch,version:state.version},id,scope);
    if(ticket!==sequence)return;
    state=result;paintAdded();hideEditor();status.textContent='Compléments enregistrés.';
   }catch(e){if(ticket===sequence)status.textContent=e.message;}
   finally{if(ticket===sequence){save.disabled=false;cancel.disabled=false;edit.disabled=false;if(editor.hidden)edit.focus();}}
  };
  const contactEditor=createContactPreferences(entry,criteriaCall,source,(identity,changed)=>{
   if(!liveRow)return;
   const canonical={...liveRow,contact:identity.displayName,email:identity.email,telephone:identity.phone,
     details:{...liveRow.details,firstName:identity.firstName,lastName:identity.lastName,clientType:identity.clientType,
      company:identity.company,siretContact:identity.siret,civilite:identity.civilite}};
   paintCoordinates(canonical);
   if(changed)element.dispatchEvent(new CustomEvent('meca:coordonnees-modifiees',{bubbles:true,detail:{id:liveRow.id}}));
  });
  contact.append(contactEditor.heading,coordinates,contactEditor.values,contactEditor.editor,contactEditor.status,tracking,openMessages);
  element.append(enquiry,contact);
  function entry(name,value,{long=false,href,tone}={}){
   const block=title('div',null,[long?'meca-dossier-intake__long':'',tone?'meca-dossier-intake__highlight meca-dossier-intake__highlight--'+tone:''].filter(Boolean).join(' '));
   if(tone)block.dataset.partKey=tone;
   const term=title('dt',name),description=title('dd');
   if(href){const a=title('a',value);a.href=href;if(href.startsWith('https://')){a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';}description.append(a);}
   else description.textContent=value;
   block.append(term,description);return block;
  }
  function setDossier(row){
   const newId=row?.id||'';
   const switched=newId!==current||source(row)!==source(liveRow);
   if(switched){
    tracking.textContent=newId?'Suivi des échanges en cours de chargement…':'';
    ++sequence;state=null;pending=null;hideEditor();status.textContent='';
    save.disabled=false;cancel.disabled=false;edit.disabled=false;added.hidden=true;addedItems.replaceChildren();
   }
   current=newId;liveRow=row;
   edit.hidden=!canEdit(newId);
   contactEditor.setDossier(row,!edit.hidden);
   if(switched&&!edit.hidden)void loadCriteria();
   if(row)element.dataset.intakeKind=requestKind(row);else delete element.dataset.intakeKind;
   enquiryTitle.textContent='Ce que le client a demandé';
   requestType.textContent=row?requestLabel(row):'';requestType.className='meca-intake-kind-tag';requestType.hidden=!row;
   const due=replyDeadline(row);
   reply.textContent=due?'Premier retour au client (24 h) : au plus tard le '+due+'.':'';
   reply.hidden=!due;
   const facts=searchInfo(row);
   entered.replaceChildren(...facts.map(item=>entry(item.label,item.value,{long:item.long,href:item.href,tone:primaryFields.get(item.label)})));
   empty.hidden=facts.length>0;
   paintCoordinates(row);
  }
  function paintCoordinates(row){
   const c=contactInfo(row);
   const phone=/^\+?[\d ().-]{8,24}$/.test(c.tel)&&c.tel.replace(/\D/g,'').length>=9?'tel:'+c.tel.replace(/[^+\d]/g,''):undefined;
   const email=/^[^\s@<>?&]+@[^\s@<>?&]+\.[^\s@<>?&]+$/.test(c.email)?'mailto:'+encodeURIComponent(c.email).replace(/%40/i,'@'):undefined;
   const manualDetails=asObject(row?.details),clientType=clientTypeLabel(manualDetails.clientType);
   coordinates.replaceChildren(...(clientType?[entry('Type de client',clientType)]:[]),
    ...(display(manualDetails.company)?[entry('Entreprise',display(manualDetails.company))]:[]),
    ...(display(manualDetails.siretContact)?[entry('SIRET communiqué',display(manualDetails.siretContact))]:[]),entry('Nom',c.name||'Non renseigné'),entry('Téléphone',c.tel||'Non renseigné',{href:phone}),
    entry('E-mail',c.email||'Non renseigné',{href:email}),...(!canEdit(row?.id)&&c.address?[entry('Adresse enregistrée',c.address)]:[]));
  }
  function setConversation(id,messages){
   if(id!==current)return;
   if(!Array.isArray(messages)){tracking.textContent='Suivi des échanges momentanément indisponible.';return;}
   if(!messages.length){tracking.textContent='Aucun échange enregistré.';return;}
   const clock=window.mecaInteractionClock;
   const dates=messages.map(m=>clock.parse(m?.cree_le)).filter(Boolean);
   tracking.textContent=dates.length?'Dernier échange le '+clock.format(new Date(Math.max(...dates)).toISOString())+'.':'Des messages sont enregistrés dans le dossier, sans date renseignée.';
  }
  return {element,setDossier,setConversation};
 }
 if(typeof window!=='undefined'){window.mecaDossierIntake=create;window.mecaIntakeKind=requestKind;window.mecaIntakeLabel=requestLabel;window.mecaIntakeReplyDeadline=replyDeadline;window.mecaSummarizeRequestedPart=summarizePart;}
 if(typeof module!=='undefined')module.exports={searchInfo,contactInfo,summarizePart,create,requestKind,requestLabel,replyDeadline,inspectionFiles,safeHttps,editFields,changedCriteria,contactPreferenceFields};
})();
