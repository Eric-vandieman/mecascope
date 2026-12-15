'use strict';
window.mecaAdminClients=async function(main){
 const root=main.querySelector('#meca-clients-root');
 if(!root)return;
 root.replaceChildren();
 root.style.cssText='display:block;max-width:1200px;margin:0 auto';
 const css=document.createElement('style');css.textContent=`
 .mc-toolbar{display:grid;grid-template-columns:minmax(220px,2fr) repeat(2,minmax(140px,1fr)) minmax(180px,1.3fr);gap:12px;margin-bottom:18px}
 .mc-toolbar label{display:flex;flex-direction:column;gap:6px;color:#d5e0ed;font-weight:600;font-size:13px}
 .mc-toolbar input,.mc-toolbar select{box-sizing:border-box;width:100%;min-width:0;background:#101923;color:#f6f8fa;border:1px solid #657a8e;padding:12px;border-radius:10px;font:inherit}
 .mc-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin-bottom:18px}
 .mc-summary>div{padding:17px;border:1px solid #455c70;background:#192734;border-radius:12px}
 .mc-summary strong{display:block;font-size:25px;color:#f9b76a}
 .mc-summary small{color:#bed0dc}
 .mc-list{display:grid;gap:11px}
 .mc-client-panel:not([hidden]){margin-top:8px}
 .mc-client-panel>.mc-detail{margin-top:0}
 .mc-client{border:1px solid #546c80;border-radius:13px;background:#1a2835;padding:17px;display:grid;grid-template-columns:minmax(0,2fr) minmax(155px,1.1fr) minmax(105px,.7fr) auto;gap:16px;align-items:center}
 .mc-name{font-size:17px;font-weight:750;color:#f8fafc;overflow-wrap:anywhere}
 .mc-muted{font-size:13px;color:#bacbd7;margin-top:5px;overflow-wrap:anywhere}
 .mc-client a{color:#b7d8ff}
 .mc-request-subject{border-inline-start:3px solid #87d6ad;background:#132b2c;color:#e5f7ef;padding:7px 10px;margin:9px 0 0;border-radius:6px;max-width:100%;overflow-wrap:anywhere;line-height:1.35}
 .mc-request-subject[data-kind=vehicle]{border-inline-start-color:#c5a5f2;background:#332744;color:#f1e7ff}
 .mc-request-subject[data-kind=inspection]{border-inline-start-color:#edb879;background:#392c23;color:#ffedd9}
 .mc-request-subject small{display:block;color:inherit;font-weight:650;font-size:.73rem;margin-bottom:3px}
 .mc-request-subject strong{display:block;font-size:.9rem;font-weight:750}
 .mc-order a.mc-button{color:#16212b}
 .mc-button{border:0;padding:11px 16px;border-radius:9px;background:#efa143;color:#16212b;font-weight:750;cursor:pointer;white-space:nowrap}
 .mc-detail{margin-top:17px;border:1px solid #c38d4c;border-radius:13px;background:#182632;padding:20px}
 .mc-order{margin:11px 0;border:1px solid #546b7d;border-radius:10px;background:#202f3d;padding:16px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:15px}
 .mc-order strong{color:#ffbd71}
 @media(max-width:1000px){.mc-toolbar{grid-template-columns:repeat(2,minmax(0,1fr))}.mc-client{grid-template-columns:minmax(0,1fr) auto}}
 @media(max-width:640px){.mc-toolbar,.mc-summary,.mc-client,.mc-order{grid-template-columns:1fr}.mc-client{gap:9px}}
 `;
 root.append(css);
 const intro=document.createElement('p');intro.className='muted';intro.textContent='Fichier client Mécascope — comptes enregistrés, demandes et recherches reliées à la base. Les montants correspondent uniquement aux règlements à l’unité confirmés.';root.append(intro);
 // Registre séparé des recherches 2.0 : conserve l'accès aux anciens dossiers et aux visiteurs sans compte.
 window.mecaAdminClientsV2?.(root).catch(error=>console.error('Registre Mécascope 2.0',error));
 const controls=document.createElement('div');controls.className='mc-toolbar';
 const search=make('input',{type:'search',placeholder:'Nom, e-mail, téléphone, référence…'});
 const from=make('input',{type:'date'}),to=make('input',{type:'date'});
 const order=make('select'),category=make('select');
 for(const [value,label] of [['tous','Clients et prospects'],['clients','Clients hors prospects'],['prospects','Prospects à suivre']])category.add(new Option(label,value));
 for(const [value,label] of [['recent','Clients les plus récents'],['old','Clients les plus anciens'],['spent','Dépenses décroissantes'],['low','Dépenses croissantes'],['orders','Plus de demandes'],['name','Nom A à Z']]){const option=make('option',{value});option.textContent=label;order.append(option)}
 for(const [label,control] of [['Rechercher un client',search],['Demande depuis',from],['Demande jusqu’au',to],['Trier les clients',order],['Catégorie',category]]){const wrap=make('label');wrap.append(document.createTextNode(label),control);controls.append(wrap)}
 root.append(controls);
 window.mecaClientNumberSearch?.(controls);
 // La création manuelle reste distincte d'un compte d'authentification client.
 const createClientBtn=make('button',{type:'button',className:'mc-button'});
 createClientBtn.textContent='＋ Créer une fiche client (contact direct)';
 createClientBtn.style.cssText='display:block;margin:0 0 14px;padding:13px 18px';
 const createArea=make('div');createArea.hidden=true;
 let createWizard;
 createClientBtn.setAttribute('aria-expanded','false');
 createClientBtn.onclick=()=>{
  createArea.hidden=!createArea.hidden;
  createClientBtn.setAttribute('aria-expanded',String(!createArea.hidden));
  if(!createArea.hidden){createWizard||=window.mecaClientCreation?.(createArea);createWizard?.focus();}
 };
 root.append(createClientBtn,createArea);
 const summary=make('div',{className:'mc-summary'}),list=make('div',{className:'mc-list'}),detail=make('section',{className:'mc-detail'});
 root.append(summary,list);
 const fmtDate=x=>x?new Date(x).toLocaleDateString('fr-FR'):'—';
 const prospectSource=x=>({leboncoin:'Le Bon Coin',telephone:'Téléphone',email:'E-mail',autre:'Autre'})[x]||'Contact direct';
 const fmtDateTime=x=>x?new Date(x).toLocaleString('fr-FR'):'—';
 const euro=c=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format((Number(c)||0)/100);
 const clean=x=>String(x||'').trim();
 const lower=x=>clean(x).toLocaleLowerCase('fr-FR');
 const statusText={prospect:'Prospect à suivre',deposee:'Demande reçue',devis_envoye:'Proposition envoyée',acompte_paye:'Recherche en cours',reussite:'Pièce trouvée — solde attendu',solde_paye:'Terminée — solde réglé',echec:'Recherche infructueuse',refuse:'Devis refusé'};
 function make(tag,attributes={}){const node=document.createElement(tag);for(const [k,v] of Object.entries(attributes)){if(k==='className')node.className=v;else node.setAttribute(k,v)}return node}
 function revenue(d){
  const prices={ciblee:[1900,2000],approfondie:[3900,4000],expert:[6900,8000]};
  const [standardInitial,standardSolde]=prices[d.offre]||[0,0];
  const initial=Number.isInteger(d.devis_acompte_personnalise_centimes)?d.devis_acompte_personnalise_centimes:standardInitial;
  const solde=Number.isInteger(d.devis_total_personnalise_centimes)&&Number.isInteger(d.devis_acompte_personnalise_centimes)?d.devis_total_personnalise_centimes-d.devis_acompte_personnalise_centimes:standardSolde;
  const express=d.express_option==='24h'?5000:d.express_option==='48h'?2000:0;
  return (Number(d.factures_reglees_centimes)||0)+(d.initial_paid_at?initial+(d.options_paiement_avance?express:0):0)
    +(d.solde_paid_at?solde+(!d.options_paiement_avance&&d.express_validee?express:0)+(d.reservation_validee?1000:0):0);
 }
 function addInfo(p,name,email,phone,date){
  if(name&&!p.name)p.name=name;if(email&&!p.email)p.email=email;if(phone&&!p.phone)p.phone=phone;
  if(date&&(!p.first||date<p.first))p.first=date;
 }
 const groups=new Map();
 function item(key,type){if(!groups.has(key))groups.set(key,{key,type,name:'',email:'',phone:'',first:null,latest:null,orders:[],pro:[],spent:0,profile:null});return groups.get(key)}
 const showError=msg=>{list.replaceChildren();const p=make('p');p.textContent=msg;list.append(p)};
 showError('Chargement du fichier clients…');
 try{
  const ss=await fetch('/api/admin',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'session'}),cache:'no-store'});
  if(!ss.ok)throw Error('Veuillez vous reconnecter à votre espace administrateur.');
  const rr=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'clients'}),cache:'no-store'});
  const data=await rr.json().catch(()=>({}));if(!rr.ok)throw Error(data.message||'Liste clients indisponible');
  // Contacts créés au téléphone : ils ne sont pas forcément inscrits au site.
  const manualResp=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'manual_contacts'}),cache:'no-store'});
  // Une source secondaire indisponible ne doit jamais vider les dossiers historiques.
  const manualContacts=manualResp.ok?await manualResp.json().catch(()=>[]):[];
  if(!manualResp.ok)console.warn('Contacts manuels indisponibles : dossiers historiques conservés');
  // Seulement les visiteurs ayant fourni une vraie adresse e-mail.
  const autoResp=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'auto_contacts'}),cache:'no-store'}).catch(()=>null);
  const autoContacts=autoResp?.ok?await autoResp.json().catch(()=>[]):[];
  if(!autoResp?.ok)console.warn('Contacts web indisponibles : dossiers historiques conservés');
  const isContactable=(email,name='')=>{
    const e=lower(email).trim(),n=lower(name).trim();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)
      && !e.endsWith('@sessions.mecascope.fr')
      && !e.endsWith('@invalid.local')
      && !e.startsWith('visiteur-')
      && e!=='vandieman-eric@hotmail.fr'
      && !/test\s+technique/i.test(n)
      && !/^eric\s+van\s*die?man$/i.test(n);
  };
  const garages=Array.isArray(data.garages)?data.garages:[];
  for(const g of garages){const p=item('pro:'+g.id,'professionnel');addInfo(p,g.nom||g.contact,g.email,g.telephone,g.cree_le);p.subtitle=g.contact?('Contact : '+g.contact):'';p.company=g.nom||'';p.siret=g.siret||'';}
  for(const c of Array.isArray(data.comptes_particuliers)?data.comptes_particuliers:[]){
   const id=lower(c.email);if(!isContactable(c.email,c.nom_complet||[c.prenom,c.nom].filter(Boolean).join(' ')))continue;
   const p=item('client:'+id,'particulier');p.profile=c;
   addInfo(p,c.nom_complet||[c.prenom,c.nom].filter(Boolean).join(' ')||c.nom||'',c.email,c.telephone,c.cree_le);
  }
  for(const c of Array.isArray(manualContacts)?manualContacts:[]){
    const id=lower(c.email);if(!isContactable(c.email,[c.prenom,c.nom].filter(Boolean).join(' ')))continue;
    const p=item('client:'+id,'particulier');
    if(!p.profile)p.manual=true;
    p.manualClientType=c.profil_client;p.firstName=c.prenom;p.lastName=c.nom;p.company=c.entreprise||p.company;p.siret=c.siret_contact||p.siret;
    addInfo(p,[c.prenom,c.nom].filter(Boolean).join(' ')||c.nom,c.email,c.telephone,c.cree_le);
  }
  for(const c of Array.isArray(autoContacts)?autoContacts:[]){
    if(!isContactable(c.email,c.nom))continue;
    const id=lower(c.email);const p=item('client:'+id,'particulier');
    if(!p.profile)p.manual=true;
    addInfo(p,c.nom||'',c.email,c.telephone,c.cree_le);
  }
  for(const d of Array.isArray(data.dossiers)?data.dossiers:[]){
   const isProspect=d.statut==='prospect';
   const canContact=isContactable(d.email,d.contact);
   const id=d.garage_id?'pro:'+d.garage_id:isProspect&&!canContact?'prospect:'+d.id:'client:'+lower(d.email);
   if(!isProspect&&(id==='client:'||(!d.garage_id&&!canContact)))continue;
   const p=item(id,d.garage_id?'professionnel':'particulier');
   addInfo(p,d.contact,d.email,d.telephone,d.cree_le);
   p.orders.push(d);p.spent+=revenue(d);
   if(d.cree_le&&(!p.latest||d.cree_le>p.latest))p.latest=d.cree_le;
  }
  for(const r of Array.isArray(data.recherches_pro)?data.recherches_pro:[]){
   if(!r.garage_id)continue;
   const p=item('pro:'+r.garage_id,'professionnel');
   p.pro.push(r);
   if(r.cree_le&&(!p.latest||r.cree_le>p.latest))p.latest=r.cree_le;
   if(!p.first||r.cree_le<p.first)p.first=r.cree_le;
  }
  for(const p of groups.values()){
   p.name=p.name||p.email||'Client sans nom';p.orders.sort((a,b)=>String(b.cree_le||'').localeCompare(String(a.cree_le||'')));
   p.pro.sort((a,b)=>String(b.cree_le||'').localeCompare(String(a.cree_le||'')));
  }
  let selected=null;
  const all=[...groups.values()];
  for(const p of all)p.prospect=p.orders.find(d=>d.statut==='prospect'&&!d.cloture_admin_le)||null;
  const panels=new Map();
  const panelIds=new Map(all.map((p,i)=>[p.key,'meca-client-panel-'+(i+1)]));
  function syncExpansion(){
   for(const [key,{panel,button}] of panels){
    const expanded=key===selected;
    button.setAttribute('aria-expanded',String(expanded));
    button.textContent=expanded?'Masquer le suivi':'Voir le suivi';
    panel.hidden=!expanded;
    if(expanded&&detail.parentNode!==panel)panel.append(detail);
   }
   if(!selected)detail.remove();
  }

  function addStat(label,value){const box=make('div'),n=make('strong'),sub=make('small');n.textContent=value;sub.textContent=label;box.append(n,sub);summary.append(box)}
  function showDetail(p,{scroll=false,createDirect=false}={}){
   if(!panels.has(p.key))return;
   selected=p.key;syncExpansion();
   detail.replaceChildren();
   const h=make('h2');h.textContent=(p.prospect?'Suivi prospect — ':'Suivi client — ')+p.name;detail.append(h);
   const clientType=p.type==='professionnel'||p.manualClientType==='professionnel'?'professionnel':'particulier';
   const desc=make('p');desc.className='mc-muted';desc.textContent=(p.type==='professionnel'?'Compte professionnel':p.manual?'Contact '+clientType:'Compte '+clientType)+' · '+(p.email||'E-mail non renseigné')+' · '+(p.phone||'Téléphone non communiqué');detail.append(desc);
   if(p.company||p.siret){const organisation=make('p',{className:'mc-muted'});organisation.textContent=[p.company,p.siret?'SIRET : '+p.siret:''].filter(Boolean).join(' · ');detail.append(organisation);}
   const requestPro=async payload=>{
    const rr=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',cache:'no-store',
     headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const data=await rr.json().catch(()=>({}));
    if(!rr.ok)throw Error(data.message||'Action Pro indisponible.');
    return data;
   };
   if(p.type==='professionnel'){
    const verify=make('button',{type:'button',className:'mc-button'});verify.textContent='Vérifier le SIRET';
    const proStatus=make('p',{className:'mc-muted'});proStatus.setAttribute('role','status');
    verify.onclick=async()=>{
     verify.disabled=true;
     try{
      const payload={action:'pro_garage_verification',id:p.key.slice(4)};
      const garage=await requestPro(payload);
      if(garage.verified){proStatus.textContent='SIRET '+garage.siret+' déjà vérifié.';return;}
      if(!confirm('Uniquement après vérification au registre officiel : confirmer le SIRET '+garage.siret+' pour '+p.name+' ? Le garage pourra ensuite souscrire.'))return;
      const saved=await requestPro({...payload,siret:garage.siret});
      if(!saved.verified)throw Error('Vérification non enregistrée.');
      proStatus.textContent='SIRET '+saved.siret+' vérifié. Le garage peut souscrire.';
     }catch(e){proStatus.textContent=e.message}
     finally{verify.disabled=false;}
    };
    detail.append(verify,proStatus);
   }
   if(p.profile){
     const registration=make('p',{className:'mc-muted'});
     registration.textContent='Inscription : '+fmtDateTime(p.profile.cree_le)+' · E-mail : '+(p.profile.email_confirme_le?'confirmé le '+fmtDateTime(p.profile.email_confirme_le):'non confirmé')+' · Dernière connexion : '+fmtDateTime(p.profile.derniere_connexion_le);
     detail.append(registration);
   }
   const total=make('p');total.textContent=(p.orders.filter(d=>d.statut!=='prospect').length+p.pro.length)+' demande(s) enregistrée(s) · '+euro(p.spent)+' encaissés sur les prestations à l’unité';detail.append(total);
   // Nouvelle demande depuis une fiche existante : rattachement par email.
   if(p.email||p.prospect){
    const newRequest=make('button',{type:'button',className:'mc-button'});newRequest.textContent='＋ Créer une demande de pièce ou de véhicule';
    const panel=make('div');panel.hidden=true;let w;
    newRequest.onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden){w||=window.mecaClientCreation?.(panel,{client:{
      name:p.name,email:p.email,phone:p.phone,firstName:p.firstName||p.profile?.prenom,lastName:p.lastName||p.profile?.nom,
      isAccountPro:p.type==='professionnel',clientType,company:p.company,siret:p.siret}});w?.focus();}};
    detail.append(newRequest,panel);
   }
   const createRequest=make('button',{type:'button',className:'mc-button'});
   createRequest.textContent='Saisie avancée d’une pièce (avec photos)';
   createRequest.hidden=!(p.email||p.prospect);
   createRequest.style.cssText='margin:14px 0';
   const requestForm=make('form',{className:'mc-detail'});requestForm.hidden=!createDirect;
   const requestTitle=make('h3');requestTitle.textContent='Nouvelle demande reçue en direct';
   const requestHint=make('p',{className:'mc-muted'});
   requestHint.textContent='Saisissez les critères donnés par le client. Cela crée son dossier, sans e-mail au client, paiement ni empreinte. Vous pourrez ensuite lancer le moteur Mécascope 2.0 depuis le dossier.';
   const fields={};
   const fieldGrid=make('div');fieldGrid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px';
   const specs=[
     ['contact','Nom / contact',p.name,true],['email','Adresse e-mail',p.email,true],['telephone','Téléphone (facultatif)',p.phone,false],
     ['vehicleType','Type de véhicule','automobile',true],['brand','Marque du véhicule','',true],['model','Modèle du véhicule','',true],
     ['year','Année de mise en circulation','',false],['engine','Motorisation / cylindrée','',false],['trim','Version / finition','',false],
     ['fuel','Énergie / carburant','',false],['gearboxType','Type de boîte / transmission','',false],
     ['gearboxGears','Nombre de rapports','',false],['gearboxCustom','Autre boîte / précisions','',false],
     ['part','Pièce recherchée — intitulé exact','',true],['ref','Référence OEM','',false],['vin','VIN du véhicule','',false],
     ['gearbox_ref','Référence constructeur de la boîte','',false],['registration','Plaque d’immatriculation','',false],
     ['acceptCompatible','Accepter les pièces compatibles ?','non',false],
     ['budget','Budget maximal (€)','',false],['colourType','Couleur / type de peinture','',false],
     ['colourCode','Code peinture / couleur précise','',false],['urgent','Recherche urgente','',false],
     ['notes','Informations complémentaires du client','',false]
   ];
   const manual={brand:make('input',{type:'text'}),model:make('input',{type:'text'})};
   const selectors={};
   const hints={};
   const selectValues={
     vehicleType:[['automobile','🚗 Automobile'],['moto','🏍️ Moto'],['scooter','🛵 Scooter'],['quad','🏁 Quad'],['agricole','🚜 Véhicule agricole'],['collection','🚘 Véhicule de collection']],
     fuel:[['','Non précisé'],['Essence','Essence'],['Diesel','Diesel'],['Électrique','Électrique'],['Hybride','Hybride'],['GPL','GPL'],['Autre','Autre']],
     colourType:[['','Sans exigence'],['oem','Code peinture constructeur'],['ral','RAL Classic'],['unknown','Couleur sans code']],
     gearboxType:[['','Non précisée'],['Manuelle','Manuelle'],['Automatique','Automatique'],['Robotisée','Robotisée / semi-automatique'],['CVT','Variateur / CVT'],['Autre','Autre']],
     gearboxGears:[['','Non précisé'],...[1,2,3,4,5,6,7,8,9,10,12,16,18,24].map(n=>[String(n),String(n)]),['autre','Autre']],
     acceptCompatible:[['non','Non · pièce exacte uniquement'],['oui','Oui · équivalences documentées']]
   };
   const styleInput='padding:11px;border-radius:8px;background:#101923;color:#fff;border:1px solid #657a8e;min-width:0;width:100%;box-sizing:border-box';
   for(const [key,label,defaultValue,required] of specs){
     const wrap=make('label');wrap.style.cssText='display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:650;min-width:0';
     let input;
     if(key==='notes')input=make('textarea');
     else if(key==='urgent'){input=make('input',{type:'checkbox'});input.style.cssText='width:22px;height:22px;accent-color:#efa143'}
     else if(key==='brand'||key==='model'||Object.hasOwn(selectValues,key))input=make('select');
     else input=make('input',{type:key==='email'?'email':key==='telephone'?'tel':key==='year'||key==='budget'?'number':'text'});
     input.name=key;input.setAttribute('name',key);input.value=defaultValue||'';input.required=required;
     input.maxLength=({notes:1800,email:254,telephone:22,vin:17,registration:22,brand:75,model:90,part:140,ref:75,contact:120,engine:120,trim:120,colourCode:120,gearboxCustom:90})[key]||100;
     if(key==='year'){input.min='1900';input.max=String(new Date().getFullYear())}
     if(key==='part')input.minLength=3;
     if(key==='contact')input.minLength=2;
     if(key==='telephone')input.pattern='[+0-9 \\(\\)\\-]{8,22}';
     if(key==='email')input.readOnly=true;
     if(key==='vin')input.pattern='[A-HJ-NPR-Za-hj-npr-z0-9]{17}';
     if(key==='notes')input.placeholder='Côté, emplacement, dimensions, fixations, raccords, pièce complète ou élément seul…';
     if(key==='budget')input.min='0';
     if(key==='vin')input.placeholder='17 caractères pour un VIN moderne';
     if(key==='ref')input.placeholder='Ex. OM601.940';
     if(key==='colourCode')input.placeholder='Ex. RAL 9010 ou code constructeur';
     if(key!=='urgent')input.style.cssText=styleInput;
     fields[key]=input;
     if(selectValues[key]){
       for(const [value,name] of selectValues[key])input.append(new Option(name,value));
       input.value=defaultValue||'';
     }
     if(key==='brand'||key==='model'){
       input.append(new Option('Choisissez d’abord '+(key==='brand'?'un type de véhicule':'une marque'),''));input.disabled=true;
       const filter=make('input',{type:'search'});filter.placeholder=key==='brand'?'Filtrer les marques (Peugeot, Yamaha…)':'Filtrer les modèles (307, MT-07…)';
       filter.style.cssText=styleInput;filter.hidden=true;
       selectors[key]={filter,items:[]};
       wrap.append(document.createTextNode(label),filter,input);
       const free=manual[key];free.style.cssText=styleInput;free.maxLength=key==='brand'?75:90;free.placeholder='Saisissez '+(key==='brand'?'la marque':'le modèle')+' si absent du catalogue';free.hidden=true;
       const switcher=make('button',{type:'button'});switcher.textContent=key==='brand'?'Ma marque est absente — saisie libre':'Mon modèle est absent — saisie libre';
       switcher.style.cssText='border:0;background:none;color:#ffbd71;cursor:pointer;text-align:left;padding:5px 0';
       selectors[key].switcher=switcher;
       wrap.append(free,switcher);
     }else wrap.append(document.createTextNode(label),input);
     fieldGrid.append(wrap);
   }
   const catalogNote=make('p',{className:'mc-muted'});catalogNote.setAttribute('role','status');
   catalogNote.textContent='Catalogue partagé avec le formulaire public : choisissez un type de véhicule pour charger toutes les marques et modèles disponibles.';
   fieldGrid.append(catalogNote);
   const normal=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
   const fill=(key,items,hint)=>{
     const select=fields[key],filter=selectors[key].filter,previous=select.value;
     selectors[key].items=items;
     const q=normal(filter.value),subset=items.filter(x=>normal(x.name).includes(q));
     select.replaceChildren(new Option(hint,''));
     for(const item of subset)select.append(new Option(item.name,item.id));
     if(subset.some(item=>item.id===previous))select.value=previous;
     select.disabled=!subset.length;filter.hidden=!items.length;
   };
   const switchManual=(key,enabled)=>{
     manual[key].hidden=!enabled;
     fields[key].hidden=enabled;fields[key].disabled=enabled||!selectors[key].items.length;
     selectors[key].filter.hidden=enabled||!selectors[key].items.length;
     manual[key].required=enabled;fields[key].required=!enabled;
     selectors[key].switcher.textContent=enabled?'Revenir au catalogue':(key==='brand'?'Ma marque est absente — saisie libre':'Mon modèle est absent — saisie libre');
   };
   for(const key of ['brand','model']){
     selectors[key].switcher.onclick=()=>switchManual(key,manual[key].hidden);
     selectors[key].filter.oninput=()=>{
       fill(key,selectors[key].items,key==='brand'?'Sélectionnez une marque':'Sélectionnez un modèle');
       if(key==='brand'){fill('model',[],'Sélectionnez une marque');manual.model.value=''}
     };
   }
   const getCatalog=async(action,type,makeId='')=>{
     const r=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'vehicle_catalog',catalogAction:action,type,make:makeId})});
     const response=await r.json().catch(()=>({items:[]}));
     if(!r.ok)throw Error(response.message||'Catalogue indisponible');
     return (Array.isArray(response.items)?response.items:[]).map(x=>({id:String(x.id||''),name:String(x.name||'')})).filter(x=>x.id&&x.name);
   };
   let fetchVersion=0;
   fields.vehicleType.onchange=async()=>{
     const n=++fetchVersion,type=fields.vehicleType.value;
     fields.year.min=type==='collection'?'1886':'1900';
     manual.brand.value='';manual.model.value='';
     selectors.brand.filter.value='';selectors.model.filter.value='';
     switchManual('brand',false);switchManual('model',false);
     fill('brand',[],'Chargement des marques…');fill('model',[],'Sélectionnez une marque');
     catalogNote.textContent='Chargement des marques pour '+fields.vehicleType.selectedOptions[0].textContent+'…';
     try{
       const items=await getCatalog('makes',type);if(n!==fetchVersion)return;
       fill('brand',items,'Sélectionnez une marque');
       catalogNote.textContent=items.length?items.length+' marques disponibles, avec saisie libre si nécessaire.':'Aucune marque trouvée : utilisez la saisie libre.';
       if(!items.length){switchManual('brand',true);switchManual('model',true)}
     }catch{
       if(n!==fetchVersion)return;
       catalogNote.textContent='Catalogue inaccessible : saisissez librement la marque et le modèle.';
       switchManual('brand',true);switchManual('model',true);
     }
   };
   fields.brand.onchange=async()=>{
     const n=++fetchVersion;
     selectors.model.filter.value='';manual.model.value='';switchManual('model',false);
     fill('model',[],'Chargement des modèles…');
     const type=fields.vehicleType.value,makeId=fields.brand.value;
     if(!makeId){fill('model',[],'Sélectionnez une marque');return;}
     try{
       const items=await getCatalog('models',type,makeId);if(n!==fetchVersion)return;
       fill('model',items,'Sélectionnez un modèle');
       catalogNote.textContent=items.length?items.length+' modèles disponibles pour cette marque.':'Modèle absent : saisissez-le librement.';
       if(!items.length)switchManual('model',true);
     }catch{
       if(n!==fetchVersion)return;
       catalogNote.textContent='Modèles indisponibles : saisissez le modèle librement.';
       switchManual('model',true);
     }
   };
   selectors.brand.switcher.onclick=()=>{
     const manualMode=manual.brand.hidden;switchManual('brand',manualMode);
     if(manualMode)++fetchVersion;
     if(manualMode){fill('model',[],'Saisissez le modèle');switchManual('model',true)}
   };
   selectors.model.switcher.onclick=()=>switchManual('model',manual.model.hidden);
   fields.vehicleType.dispatchEvent(new Event('change'));
   // Même zone de recherche obligatoire que dans le formulaire public.
   const geo=make('fieldset');geo.style.cssText='border:1px solid #b87a39;border-radius:12px;padding:15px;margin:14px 0;min-width:0';
   const geoLegend=make('legend');geoLegend.textContent='🌍 Zone de recherche acceptée *';geoLegend.style.cssText='color:#ffc078;font-weight:800';geo.append(geoLegend);
   const geoHint=make('p',{className:'mc-muted'});geoHint.textContent='Dans quelles zones le client autorise-t-il Mécascope à rechercher sa pièce ?';geo.append(geoHint);
   const searchZone=make('select');searchZone.required=true;searchZone.style.cssText=styleInput;
   for(const [value,label] of [['','Sélectionnez la zone de recherche'],['france','France uniquement'],['monde','Monde entier']])searchZone.append(new Option(label,value));
   geo.append(searchZone);
   const fees=make('p',{className:'mc-muted'});fees.textContent='Les frais de livraison éventuels et les frais de douane restent à la charge du client.';geo.append(fees);
   const photoWrap=make('label');photoWrap.style.cssText='display:flex;flex-direction:column;gap:6px;margin:12px 0;font-size:13px;font-weight:650';
   photoWrap.append(document.createTextNode('Photos de la pièce (facultatif : 5 maximum, JPG/PNG/WebP)'));
   const photoInput=make('input',{type:'file',accept:'image/jpeg,image/png,image/webp',multiple:'multiple'});
   photoInput.style.cssText='padding:10px;background:#101923;border:1px solid #657a8e;border-radius:8px';
   photoWrap.append(photoInput);
   const photoHelp=make('p',{className:'mc-muted'});photoHelp.textContent='Les photos seront transmises par e-mail interne Mécascope, jamais dans le devis client. 950 Ko maximum par photo, 2,3 Mo au total.';
   const readPhoto=photo=>new Promise((resolve,reject)=>{
     const reader=new FileReader();
     reader.onerror=()=>reject(Error('Lecture de photo impossible'));
     reader.onload=()=>resolve({type:photo.type,data:String(reader.result||'').split(',')[1]||''});
     reader.readAsDataURL(photo);
   });
   const submitRequest=make('button',{type:'submit',className:'mc-button'});submitRequest.textContent='Enregistrer la demande et préparer l’ordre de mission';
   const requestStatus=make('p');requestStatus.setAttribute('role','status');
   requestForm.append(requestTitle,requestHint,fieldGrid,geo,photoWrap,photoHelp,submitRequest,requestStatus);
   createRequest.onclick=()=>{requestForm.hidden=!requestForm.hidden;if(!requestForm.hidden)fields.vehicleType.focus()};
   requestForm.onsubmit=async event=>{
     event.preventDefault();submitRequest.disabled=true;requestStatus.textContent='Création du dossier…';
     try{
       const values=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,k==='urgent'?v.checked:String(v.value||'').trim()]));
       values.brand=manual.brand.hidden?(fields.brand.value?fields.brand.selectedOptions[0]?.textContent||'':''):manual.brand.value.trim();
       values.model=manual.model.hidden?(fields.model.value?fields.model.selectedOptions[0]?.textContent||'':''):manual.model.value.trim();
       values.vin=values.vin.replace(/\s+/g,'').toUpperCase();
       values.registration=values.registration.toUpperCase();
       values.searchZone=searchZone.value;
       values.gearbox=[values.gearboxType,values.gearboxGears&&values.gearboxGears!=='autre'?values.gearboxGears+' rapports':'',values.gearboxCustom].filter(Boolean).join(' · ').slice(0,100);
       delete values.gearboxType;delete values.gearboxGears;delete values.gearboxCustom;
       if(values.brand.length<2||!values.model||values.part.length<3||!values.searchZone)throw Error('Vérifiez la marque, le modèle, la pièce et la zone de recherche.');
       if(values.telephone&&values.telephone.replace(/\D/g,'').length<9)throw Error('Numéro de téléphone incomplet.');
       const {contact,email,telephone,...details}=values;
       const photos=[...photoInput.files];
       if(photos.length>5)throw Error('Cinq photos maximum.');
       if(photos.some(x=>!['image/jpeg','image/png','image/webp'].includes(x.type)||x.size>950000)||photos.reduce((n,x)=>n+x.size,0)>2300000)
         throw Error('Photos trop volumineuses : 950 Ko par photo et 2,3 Mo en tout.');
       const attachments=await Promise.all(photos.map(readPhoto));
       const rr=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'create_phone_request',contact,email,telephone,details,photos:attachments})});
       const result=await rr.json().catch(()=>({}));if(!rr.ok||!result.ok||!result.id)throw Error(result.message||'Création impossible');
       requestStatus.textContent='Dossier '+result.reference+' créé. Ouverture du suivi…';
       if(attachments.length && !result.photoEmailSent)alert('Le dossier a bien été créé, mais la transmission des photos par e-mail à Mécascope n’a pas pu être confirmée. Conservez vos fichiers et transférez-les manuellement avant de poursuivre le dossier.');
       sessionStorage.setItem('meca-dossier-selected',result.id);
       location.hash='#/admin/demandes?dossier='+encodeURIComponent(result.id)+'&ordre=1';
     }catch(err){requestStatus.textContent=err.message;submitRequest.disabled=false}
   };
   detail.append(createRequest,requestForm);
   const deletion=make('div');
   deletion.style.cssText='margin:18px 0 20px;padding:15px;border:1px solid #89695b;border-radius:11px;background:#2b2225';
   const deletionHeading=make('strong');deletionHeading.textContent='Gestion de la fiche client';deletionHeading.style.cssText='display:block;margin-bottom:10px';
   const deletionButtons=make('div');deletionButtons.style.cssText='display:flex;flex-wrap:wrap;gap:10px';
   const hide=make('button',{type:'button'});hide.textContent='Supprimer uniquement la fiche client';
   hide.style.cssText='padding:11px 13px;border-radius:8px;border:1px solid #bd985f;color:#ffe4bb;background:#413522;cursor:pointer;font-weight:700';
   const purge=make('button',{type:'button'});purge.textContent='Supprimer toutes les données client';
   purge.style.cssText='padding:11px 13px;border-radius:8px;border:1px solid #ec8585;color:#fff;background:#822f34;cursor:pointer;font-weight:700';
   const hint=make('p');hint.className='mc-muted';hint.textContent='Fiche seule : masquer dans ce répertoire, sans modifier les commandes. Données client : retirer le suivi et les échanges non financiers ; paiements, factures et obligations comptables conservés. Les comptes de connexion ne sont pas supprimés.';
   const deleteStatus=make('p');deleteStatus.setAttribute('role','status');deleteStatus.style.cssText='margin:8px 0;color:#ffcd95';
   deletionButtons.append(hide,purge);deletion.append(deletionHeading,deletionButtons,hint,deleteStatus);if(p.email||p.type==='professionnel')detail.append(deletion);
   async function deleteClient(scope){
     const identity=p.type==='professionnel'?p.key.slice(4):lower(p.email);
     if(!identity){deleteStatus.textContent='Identifiant client indisponible : suppression impossible.';return}
     const full=scope==='complete';
     const explanation=full
       ?'ATTENTION : supprimer les demandes et les échanges non financiers de '+p.name+' ? Les paiements et justificatifs comptables seront préservés. Les comptes avec des obligations financières actives peuvent être bloqués.'
       :'Retirer la fiche de '+p.name+' du fichier clients ? Ses demandes, paiements et statistiques resteront inchangés.';
     if(!confirm(explanation))return;
     const phrase=full?'EFFACER':'SUPPRIMER';
     const typed=prompt('Pour confirmer, saisissez exactement '+phrase+' :');
     if(typed!==phrase){deleteStatus.textContent='Suppression annulée : confirmation incorrecte.';return}
     hide.disabled=true;purge.disabled=true;deleteStatus.textContent='Suppression sécurisée en cours…';
     try{
       const response=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'client_delete',clientType:p.type,clientKey:identity,scope,confirmation:phrase}),cache:'no-store'});
       const result=await response.json().catch(()=>({}));
       if(!response.ok||result.ok!==true)throw Error(result.message||'Suppression refusée');
       deleteStatus.textContent=result.message||'Opération confirmée.';
       groups.delete(p.key);
       const idx=all.findIndex(x=>x.key===p.key);
       if(idx>=0)all.splice(idx,1);
       if(selected===p.key)selected=null;
       render();
     }catch(error){deleteStatus.textContent=error.message;hide.disabled=false;purge.disabled=false}
   }
   hide.onclick=()=>deleteClient('fiche');
   purge.onclick=()=>deleteClient('complete');

   const reopenFromClient=async (d,type,button)=>{
     if(!confirm('Rouvrir '+(d.reference||'le dossier')+' et le réintégrer dans les demandes actives ? Aucun nouveau devis ni paiement ne sera envoyé.'))return;
     button.disabled=true;button.textContent='Réouverture…';
     try{
       const response=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reopen_dossier',id:d.id,type}),cache:'no-store'});
       const result=await response.json().catch(()=>({}));
       if(!response.ok||!result.ok)throw Error(result.message||'Réouverture impossible');
       d.cloture_admin_le=null;d.cloture_admin_motif=null;d.statut=result.statut||d.statut;
       if(selected===p.key)showDetail(p);
     }catch(error){alert('Dossier non rouvert : '+error.message);button.disabled=false;button.textContent='↻ Rouvrir le dossier'}
   };
   if(!p.orders.length&&!p.pro.length){const t=make('p');t.textContent=p.profile?'Compte inscrit sans demande de pièce. Aucun dossier ni paiement enregistré.':p.manual?'Fiche créée manuellement ; aucune demande pour le moment.':'Aucune demande de pièce enregistrée pour cette fiche.';t.style.cssText='color:#ffc98c;font-weight:650';detail.append(t)}
   for(const d of p.orders){
    const card=make('div',{className:'mc-order'}),left=make('div'),right=make('div'),ref=make('strong');
    ref.textContent=d.reference||'Dossier sans référence';
    const vehicle=d.details?._meca_intake_kind==='vehicle'||d.details?.part==='Véhicule complet';
    const info=make('p');info.textContent=[...(vehicle?['Recherche de véhicule']:[]),d.details?.brand,d.details?.model,...(vehicle?[]:[d.details?.part])].filter(Boolean).join(' · ')||'Pièce non précisée';info.style.margin='6px 0';
    const meta=make('div',{className:'mc-muted'});meta.textContent=fmtDateTime(d.cree_le)+' · '+(d.cloture_admin_le?'📁 DOSSIER CLÔTURÉ':statusText[d.statut]||d.statut||'Statut inconnu')+' · '+(d.devis_decision==='refuse'?'Devis refusé':d.offre||'Formule non définie');
    left.append(ref,info,meta);
    if(d.factures_reglees>0){
      const paid=make('p',{className:'mc-muted'});paid.style.cssText='color:#8ce4b4;font-weight:750;margin:7px 0';
      const when=d.derniere_facture_reglee_le?new Date(d.derniere_facture_reglee_le).toLocaleString('fr-FR',{timeZone:'Europe/Paris'}):'';
      paid.textContent='✓ '+(d.factures_reglees===1?'Facture réglée':'Factures réglées')+' · '+euro(d.factures_reglees_centimes)
       +(d.derniere_facture_reglee_reference?' · '+d.derniere_facture_reglee_reference:'')+(when?' · '+when:'');
      left.append(paid);
    }
    if(d.cloture_admin_le){const archiveInfo=make('p',{className:'mc-muted'});archiveInfo.style.cssText='color:#ffc987;font-weight:650;margin:7px 0';archiveInfo.textContent='Clôturé le '+fmtDateTime(d.cloture_admin_le)+(d.cloture_admin_motif?' · '+d.cloture_admin_motif:'');left.append(archiveInfo)}
    if(d.devis_email_envoye_le||d.devis_email_delivre_confirme||d.devis_page_consultee_le){
      const tracking=make('div',{className:'mc-muted'});
      tracking.style.cssText='margin-top:9px;font-size:12px;line-height:1.5;overflow-wrap:anywhere';
      tracking.textContent='✉ Envoyé : '+(d.devis_email_envoye_le?fmtDateTime(d.devis_email_envoye_le):'historique')+
       ' · Livraison : '+(d.devis_email_delivre_confirme?'confirmée Resend':'non confirmée')+
       ' · Ouverture e-mail : '+(d.devis_email_ouverture_detectee_le?'détection Resend le '+fmtDateTime(d.devis_email_ouverture_detectee_le):'non mesurée / non détectée')+' · Page devis : '+(d.devis_page_consultee_le?'consultée le '+fmtDateTime(d.devis_page_consultee_le):'non constatée');
      left.append(tracking);
    }
    const price=make('div');price.textContent=euro(revenue(d))+' encaissés';price.style.cssText='font-weight:700;margin-bottom:9px;text-align:right';
    const btn=make('button',{type:'button',className:'mc-button'});btn.textContent='Afficher l’historique du dossier';
    btn.onclick=()=>{
      let hist=card.querySelector('.meca-legacy-history');
      if(hist){hist.remove();return}
      hist=make('div',{className:'meca-legacy-history mc-muted'});
      hist.style.cssText='grid-column:1/-1;padding:13px;border:1px solid #617c91;border-radius:9px;white-space:pre-wrap;overflow-wrap:anywhere';
      hist.textContent='Référence : '+(d.reference||'—')+'\\nStatut historique : '+(d.statut||'—')+'\\nDemande : '+(d.cree_le?fmtDateTime(d.cree_le):'—')+'\\nPièce : '+(d.details?.part||'—')+'\\nVéhicule : '+[d.details?.brand,d.details?.model,d.details?.year].filter(Boolean).join(' ')+'\\nFormule historique : '+(d.offre||'non renseignée')+'\\nMontant encaissé : '+euro(revenue(d))+'\\nLes anciennes propositions ne sont plus modifiables depuis le parcours Mécascope 2.0.';
      card.append(hist);
    };
    right.append(price,btn);
    if(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(d.id||'')){
     const open=make('a',{href:'#/admin/demandes?dossier='+encodeURIComponent(d.id)+'&retour=clients',className:'mc-button'});
     open.textContent='Voir le dossier';open.style.cssText='display:inline-block;margin:8px 0 0 8px;text-decoration:none';
     const pay=make('a',{href:'#/admin/demandes?dossier='+encodeURIComponent(d.id)+'&onglet=facture&retour=clients',className:'mc-button'});
     pay.textContent='Facture';pay.style.cssText=open.style.cssText;right.append(open,pay);
     const relaunch=make('button',{type:'button',className:'mc-button'});relaunch.textContent='Rechercher la pièce';
     relaunch.onclick=()=>window.mecaBeginDossierSearch?.(open.getAttribute('href'));right.append(relaunch);
    }
    if(d.cloture_admin_le){const reopen=make('button',{type:'button',className:'mc-button'});reopen.textContent='↻ Rouvrir le dossier';reopen.style.marginTop='8px';reopen.onclick=()=>reopenFromClient(d,'unitaire',reopen);right.append(reopen)}
    card.append(left,right);detail.append(card);
   }
   for(const r of p.pro){
    const card=make('div',{className:'mc-order'}),left=make('div'),ref=make('strong');ref.textContent='Recherche professionnelle';
    const line=make('div');line.textContent=[r.marque,r.modele,r.piece].filter(Boolean).join(' · ')||'Recherche professionnelle';
    const meta=make('small',{className:'mc-muted'});meta.textContent=fmtDateTime(r.cree_le)+' · '+(r.cloture_admin_le?'📁 DOSSIER CLÔTURÉ':r.statut||'Enregistrée')+' · Recherche liée au forfait/crédit Pro';
    left.append(ref,line,meta);
    const right=make('div');const btn=make('button',{type:'button',className:'mc-button'});btn.textContent='Voir la recherche';btn.onclick=()=>{location.hash='#/admin/demandes?source=professionnel&dossier='+encodeURIComponent(r.id)};right.append(btn);
    if(!r.cloture_admin_le){
     const proActions=r.statut==='nouvelle'?[['engager','Engager · 2 crédits']]:
      ['en_cours','en_attente'].includes(r.statut)?[['succes','Clôturer : pièce trouvée'],['echec','Clôturer : restituer 1 crédit']]:[];
     const creditNotice=make('small',{className:'mc-muted'});creditNotice.setAttribute('role','status');
     for(const [transition,label] of proActions){
      const actionBtn=make('button',{type:'button',className:'mc-button'});actionBtn.textContent=label;actionBtn.style.marginTop='8px';
      actionBtn.onclick=async()=>{
       const reason=transition==='engager'?'':prompt('Indiquez le motif de clôture de la recherche :','')?.trim();
       if(transition!=='engager'&&(!reason||reason.length<5))return;
       if(!confirm(transition==='engager'?'Accepter cette recherche et débiter 2 crédits ?':transition==='echec'?'Clôturer sans résultat et restituer 1 crédit ?':'Clôturer la recherche réussie ?'))return;
       actionBtn.disabled=true;
       try{
        const result=await requestPro({action:'pro_credit_transition',id:r.id,transition,reason});
        r.statut=result.statut;if(transition!=='engager'){r.cloture_admin_le=new Date().toISOString();r.cloture_admin_motif=reason;}
        if(selected===p.key){showDetail(p);const msg=make('p',{className:'mc-muted'});msg.textContent='Action confirmée. Solde du garage : '+result.solde+' crédit(s).';detail.prepend(msg);}
       }catch(e){creditNotice.textContent=e.message}
       finally{actionBtn.disabled=false;}
      };
      right.append(actionBtn);
     }
     if(proActions.length)right.append(creditNotice);
    }
if(r.cloture_admin_le){const reopen=make('button',{type:'button',className:'mc-button'});reopen.textContent='↻ Rouvrir le dossier';reopen.style.marginTop='8px';reopen.onclick=()=>reopenFromClient(r,'professionnel',reopen);right.append(reopen);const reason=make('small',{className:'mc-muted'});reason.textContent='Clôturé le '+fmtDateTime(r.cloture_admin_le)+(r.cloture_admin_motif?' · '+r.cloture_admin_motif:'');left.append(reason)}card.append(left,right);detail.append(card);
   }
   if(scroll)panels.get(p.key).button.scrollIntoView?.({block:'nearest'});
  }
  function lastRequest(p){
   const all=[...p.orders.filter(d=>d.statut!=='prospect').map(row=>({row,pro:false})),...p.pro.map(row=>({row,pro:true}))];
   all.sort((a,b)=>String(b.row.cree_le||'').localeCompare(String(a.row.cree_le||'')));
   if(!all.length)return null;
   const {row,pro}=all[0],details=row.details||{};
   const compact=value=>String(value||'').replace(/\s+/g,' ').trim();
   const short=value=>value.length>75?value.slice(0,72).replace(/\s+\S*$/,'').trimEnd()+'…':value;
   const vehicle=[details.brand||row.marque,details.model||row.modele].map(compact).filter(v=>v&&!/^sans préférence$/i.test(v)).join(' ');
   const part=compact(details.part||details.piece||row.piece);
   const requestType=details._meca_intake_kind;
   let kind='part',label='Recherche de pièce',subject='';
   if(requestType==='inspection'){kind='inspection';label='Inspection de pré-achat';subject=vehicle;}
   else if(!pro&&(requestType==='vehicle'||part==='Véhicule complet')){kind='vehicle';label='Recherche de véhicule';subject=vehicle||compact(details.vehicleType);}
   else if(part){subject=vehicle&&!part.toLocaleLowerCase('fr-FR').includes(vehicle.toLocaleLowerCase('fr-FR'))?part+' · '+vehicle:part;}
   else subject=vehicle;
   return {kind,label,subject:short(subject)};
  }
  function render(){
   const q=lower(search.value),after=from.value,before=to.value;
   const matched=all.filter(p=>{
    if((category.value==='prospects'&&!p.prospect)||(category.value==='clients'&&p.prospect))return false;
    if(q&&!lower([p.name,p.email,p.phone,p.subtitle,...p.orders.map(d=>d.reference)].join(' ')).includes(q))return false;
    if(after||before){const dates=[...p.orders.map(d=>d.cree_le),...p.pro.map(d=>d.cree_le)].map(x=>String(x||'').slice(0,10));if(!dates.some(dt=>dt&&(!after||dt>=after)&&(!before||dt<=before)))return false}
    return true;
   });
   const mode=order.value;
   matched.sort((a,b)=>mode==='spent'?b.spent-a.spent:mode==='low'?a.spent-b.spent:mode==='old'?String(a.first||'').localeCompare(String(b.first||'')):mode==='orders'?(b.orders.length+b.pro.length)-(a.orders.length+a.pro.length):mode==='name'?a.name.localeCompare(b.name,'fr'):String(b.latest||b.first||'').localeCompare(String(a.latest||a.first||'')));
   summary.replaceChildren();addStat('Clients visibles',String(matched.length));addStat('Inscrits sans demande',String(matched.filter(p=>p.profile&&!p.orders.length&&!p.pro.length).length));addStat('Demandes visibles',String(matched.reduce((n,p)=>n+p.orders.filter(d=>d.statut!=='prospect').length+p.pro.length,0)));
   addStat('Encaissé à l’unité',euro(matched.reduce((n,p)=>n+p.spent,0)));
   list.replaceChildren();panels.clear();
   if(selected&&!matched.some(p=>p.key===selected))selected=null;
   if(!matched.length){showError('Aucun client ne correspond aux critères sélectionnés.');return}
   for(const p of matched){
    const card=make('article',{className:'mc-client'}),a=make('div'),b=make('div'),c=make('div'),d=make('div');
    const title=make('div',{className:'mc-name'});title.textContent=p.name;const type=make('div',{className:'mc-muted'});type.textContent=(p.prospect?'Prospect · ':'')+(p.type==='professionnel'||p.manualClientType==='professionnel'?'Professionnel':'Particulier');
    const latest=make('div',{className:'mc-muted'});latest.textContent=p.latest?'Dernière demande : '+fmtDate(p.latest):p.profile?'Compte inscrit · aucune demande':p.manual?'Fiche créée manuellement · aucune demande':'Aucune demande';if(p.prospect){
     card.style.borderColor='#e7c56e';
     const relance=p.prospect.details?._meca_prospect_followup_on;
     latest.textContent=prospectSource(p.prospect.details?._meca_prospect_source)+' · '+(relance?'Relance le '+fmtDate(relance):'Pas de relance datée');
    }
    a.append(title,type,latest);
    const request=lastRequest(p);
    if(request){
     const info=make('div',{className:'mc-request-subject','data-kind':request.kind});
     const category=make('small');category.textContent=request.label;
     info.append(category);
     if(request.subject){const subject=make('strong');subject.textContent=request.subject;info.append(subject);}
     a.append(info);
    }
    const mail=make('div');mail.textContent=p.email||'E-mail non renseigné';mail.style.overflowWrap='anywhere';const tel=make('div',{className:'mc-muted'});tel.textContent=p.phone||'Téléphone non communiqué';b.append(mail,tel);
    const spent=make('strong');spent.textContent=euro(p.spent);const n=make('div',{className:'mc-muted'});n.textContent=(p.orders.filter(d=>d.statut!=='prospect').length+p.pro.length)+' demande(s)';c.append(spent,n);
    const panelId=panelIds.get(p.key),row=make('div'),panel=make('div',{id:panelId,className:'mc-client-panel'});
    const button=make('button',{type:'button',className:'mc-button','aria-controls':panelId,'aria-expanded':'false'});
    button.onclick=()=>{if(selected===p.key){selected=null;syncExpansion()}else showDetail(p)};d.append(button);
    card.append(a,b,c,d);row.append(card,panel);list.append(row);panels.set(p.key,{panel,button});
   }
   syncExpansion();
  }
  for(const ctrl of [search,from,to,order,category])ctrl.addEventListener([order,category].includes(ctrl)?'change':'input',render);
  render();
 window.mecaAtelier?.applyLookup(root);
  const prospectToOpen=sessionStorage.getItem('meca-client-open-prospect');
  if(prospectToOpen){
    sessionStorage.removeItem('meca-client-open-prospect');
    const p=all.find(x=>x.orders.some(d=>d.id===prospectToOpen&&d.statut==='prospect'));
    if(p)showDetail(p,{scroll:true,createDirect:true});
  }
  const emailToOpen=sessionStorage.getItem('meca-client-open-after-create');
  if(emailToOpen){
    sessionStorage.removeItem('meca-client-open-after-create');
    const p=all.find(x=>x.key==='client:'+lower(emailToOpen))||all.find(x=>lower(x.email)===lower(emailToOpen));
    if(p)showDetail(p,{scroll:true,createDirect:true});
  }
 }catch(error){showError('Impossible de charger le fichier clients : '+error.message)}
};
