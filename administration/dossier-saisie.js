'use strict';
(()=>{
 const hasValue=value=>typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value)||typeof value==='string'&&value.trim().length>0;
 const display=value=>value===true?'Oui':value===false?'Non':String(value??'').trim();
 const first=(...values)=>values.find(hasValue);
 const asObject=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{};
 const requestKind=row=>row?.details?._meca_intake_kind==='vehicle'?'vehicle':'part';
 const requestLabel=row=>requestKind(row)==='vehicle'?'Recherche de véhicule':'Recherche de pièce';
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
  ['Type de véhicule',['vehicleType'],plainWords],['Marque',['brand']],['Modèle',['model']],['Année cible',['year']],
  ['Budget maximal d’achat',['budget','budgetMax'],budget],['Budget minimal',['budgetMin'],budget],
  ['Zone de recherche',['searchZone'],plainWords],['Lieu souhaité',['location']],
  ['Kilométrage maximal',['mileageMax'],value=>withUnit(value,'km')],['Année minimale',['yearMin']],
  ['Carburant',['fuel'],plainWords],['Boîte de vitesses',['gearbox'],plainWords],
  ['Finition',['trim','vehicleTrim']],['Motorisation',['engine','vehicleEngine']],['Carrosserie',['bodyStyle']],['Places',['seats']],['État recherché',['condition'],plainWords],
  ['Contrôle technique',['inspectionRequired'],requirement],['Carte grise',['registrationRequired'],requirement],
  ['Historique d’entretien',['serviceHistoryRequired'],requirement],['Véhicule aménagé',['converted'],plainWords],
  ['Échéance souhaitée',['deadline']],['Rapatriement',['repatriation'],plainWords],['VIN / numéro de châssis',['vin']],
  ['Options indispensables',['requiredOptions'],display,true],['Critères impératifs',['constraints'],display,true],['Compromis acceptés',['tradeoffs'],display,true]
 ];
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
  const vehicle=requestKind(row)==='vehicle';
  for(const [label,keys,format=display,long=false] of (vehicle?vehicleSpecs:specs)){
   if(vehicle&&(label==='Marque'||label==='Modèle')){
    const listKey=label==='Marque'?'brands':'models';
    const items=sources.map(source=>stringList(source[listKey])).find(list=>list.length);
    if(items){fields.push({label:items.length>1?label+'s':label,value:items.join(' / '),long});continue;}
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
   fields.push({label,value:format(raw),long});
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
 function contactInfo(row){
  const details=asObject(row?.details),contact=asObject(details.coordonnees);
  const mainName=first(row?.contact,[row?.prenom,row?.nom].filter(hasValue).map(display).join(' '),contact.nom,details.contact);
  const postalTown=[first(row?.code_postal,contact.code_postal),first(row?.ville,contact.ville)].filter(hasValue).map(display).join(' ');
  return {
   name:display(mainName),tel:display(first(row?.telephone,contact.telephone,details.telephone)),
   email:display(first(row?.email,contact.email,details.email)),
   address:[first(row?.adresse,contact.adresse),postalTown].filter(hasValue).map(display).join(' · ')
  };
 }
 const title=(tag,name,css)=>{const n=document.createElement(tag);if(name)n.textContent=name;if(css)n.className=css;return n};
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
  enquiry.append(enquiryTitle,requestType,reply,entered,empty);
  contact.append(title('h3','Coordonnées du client'),coordinates,tracking,openMessages);
  element.append(enquiry,contact);
  function entry(name,value,{long=false,href,tone}={}){
   const block=title('div',null,[long?'meca-dossier-intake__long':'',tone?'meca-dossier-intake__highlight meca-dossier-intake__highlight--'+tone:''].filter(Boolean).join(' '));
   if(tone)block.dataset.partKey=tone;
   const term=title('dt',name),description=title('dd');
   if(href){const a=title('a',value);a.href=href;description.append(a);}
   else description.textContent=value;
   block.append(term,description);return block;
  }
  function setDossier(row){
   const newId=row?.id||'';
   if(newId!==current)tracking.textContent=newId?'Suivi des échanges en cours de chargement…':'';
   current=newId;
   if(row)element.dataset.intakeKind=requestKind(row);else delete element.dataset.intakeKind;
   enquiryTitle.textContent='Ce que le client a demandé';
   requestType.textContent=row?requestLabel(row):'';requestType.className='meca-intake-kind-tag';requestType.hidden=!row;
   const due=replyDeadline(row);
   reply.textContent=due?'Premier retour au client (24 h) : au plus tard le '+due+'.':'';
   reply.hidden=!due;
   const facts=searchInfo(row),c=contactInfo(row);
   entered.replaceChildren(...facts.map(item=>entry(item.label,item.value,{long:item.long,tone:primaryFields.get(item.label)})));
   empty.hidden=facts.length>0;
   const phone=/^\+?[\d ().-]{8,24}$/.test(c.tel)&&c.tel.replace(/\D/g,'').length>=9?'tel:'+c.tel.replace(/[^+\d]/g,''):undefined;
   const email=/^[^\s@<>?&]+@[^\s@<>?&]+\.[^\s@<>?&]+$/.test(c.email)?'mailto:'+encodeURIComponent(c.email).replace(/%40/i,'@'):undefined;
   const manualDetails=asObject(row?.details),clientType=clientTypeLabel(manualDetails.clientType);
   coordinates.replaceChildren(...(clientType?[entry('Type de client',clientType)]:[]),
    ...(display(manualDetails.company)?[entry('Entreprise',display(manualDetails.company))]:[]),
    ...(display(manualDetails.siretContact)?[entry('SIRET communiqué',display(manualDetails.siretContact))]:[]),entry('Nom',c.name||'Non renseigné'),entry('Téléphone',c.tel||'Non renseigné',{href:phone}),
    entry('E-mail',c.email||'Non renseigné',{href:email}),...(c.address?[entry('Adresse enregistrée',c.address)]:[]));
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
 if(typeof module!=='undefined')module.exports={searchInfo,contactInfo,summarizePart,create,requestKind,requestLabel,replyDeadline};
})();
