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
 .mc-client{border:1px solid #546c80;border-radius:13px;background:#1a2835;padding:17px;display:grid;grid-template-columns:minmax(0,2fr) minmax(155px,1.1fr) minmax(105px,.7fr) auto;gap:16px;align-items:center}
 .mc-name{font-size:17px;font-weight:750;color:#f8fafc;overflow-wrap:anywhere}
 .mc-muted{font-size:13px;color:#bacbd7;margin-top:5px;overflow-wrap:anywhere}
 .mc-client a{color:#b7d8ff}
 .mc-button{border:0;padding:11px 16px;border-radius:9px;background:#efa143;color:#16212b;font-weight:750;cursor:pointer;white-space:nowrap}
 .mc-detail{margin-top:17px;border:1px solid #c38d4c;border-radius:13px;background:#182632;padding:20px}
 .mc-order{margin:11px 0;border:1px solid #546b7d;border-radius:10px;background:#202f3d;padding:16px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:15px}
 .mc-order strong{color:#ffbd71}
 @media(max-width:1000px){.mc-toolbar{grid-template-columns:repeat(2,minmax(0,1fr))}.mc-client{grid-template-columns:minmax(0,1fr) auto}}
 @media(max-width:640px){.mc-toolbar,.mc-summary,.mc-client,.mc-order{grid-template-columns:1fr}.mc-client{gap:9px}}
 `;
 root.append(css);
 const intro=document.createElement('p');intro.className='muted';intro.textContent='Fichier client Mécascope — comptes enregistrés, demandes et recherches reliées à la base. Les montants correspondent uniquement aux règlements à l’unité confirmés.';root.append(intro);
 const controls=document.createElement('div');controls.className='mc-toolbar';
 const search=make('input',{type:'search',placeholder:'Nom, e-mail, téléphone, référence…'});
 const from=make('input',{type:'date'}),to=make('input',{type:'date'});
 const order=make('select');
 for(const [value,label] of [['recent','Clients les plus récents'],['old','Clients les plus anciens'],['spent','Dépenses décroissantes'],['low','Dépenses croissantes'],['orders','Plus de demandes'],['name','Nom A à Z']]){const option=make('option',{value});option.textContent=label;order.append(option)}
 for(const [label,control] of [['Rechercher un client',search],['Demande depuis',from],['Demande jusqu’au',to],['Trier les clients',order]]){const wrap=make('label');wrap.append(document.createTextNode(label),control);controls.append(wrap)}
 root.append(controls);
 // La création manuelle reste distincte d'un compte d'authentification client.
 const createClientBtn=make('button',{type:'button',className:'mc-button'});
 createClientBtn.textContent='＋ Créer une fiche client (appel téléphonique)';
 createClientBtn.style.cssText='display:block;margin:0 0 14px;padding:13px 18px';
 const createClientForm=make('form',{className:'mc-detail'});
 createClientForm.hidden=true;
 const newTitle=make('h3');newTitle.textContent='Nouvelle fiche client — création manuelle';
 const newHint=make('p',{className:'mc-muted'});
 newHint.textContent='La fiche est enregistrée sans créer de compte de connexion. Vous pourrez ensuite créer une demande et envoyer une proposition.';
 const newFields={};
 const newGrid=make('div');newGrid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px';
 for(const [key,label,type,required] of [['prenom','Prénom','text',false],['nom','Nom / raison sociale','text',true],['email','Adresse e-mail','email',true],['telephone','Téléphone','tel',false]]){
   const wrap=make('label');wrap.style.cssText='display:flex;flex-direction:column;gap:6px';
   const input=make('input',{type,name:key});input.required=required;input.maxLength=key==='email'?254:key==='telephone'?22:120;
   input.style.cssText='padding:11px;border-radius:7px;background:#101923;color:#fff;border:1px solid #657a8e';
   newFields[key]=input;wrap.append(document.createTextNode(label),input);newGrid.append(wrap);
 }
 const saveClient=make('button',{type:'submit',className:'mc-button'});saveClient.textContent='Enregistrer la fiche client';
 const createStatus=make('p');createStatus.setAttribute('role','status');
 createClientForm.append(newTitle,newHint,newGrid,saveClient,createStatus);
 createClientBtn.onclick=()=>{createClientForm.hidden=!createClientForm.hidden;if(!createClientForm.hidden)newFields.nom.focus()};
 createClientForm.onsubmit=async event=>{
   event.preventDefault();saveClient.disabled=true;createStatus.textContent='Enregistrement…';
   try{
     const rr=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'create_contact',...Object.fromEntries(Object.entries(newFields).map(([k,v])=>[k,v.value.trim()]))})});
     const response=await rr.json().catch(()=>({}));if(!rr.ok||!response.ok)throw Error(response.message||'Enregistrement impossible');
     createStatus.textContent='Fiche créée. Chargement du suivi…';
     sessionStorage.setItem('meca-client-open-after-create',response.email);
     location.reload();
   }catch(err){createStatus.textContent=err.message;saveClient.disabled=false}
 };
 root.append(createClientBtn,createClientForm);
 const summary=make('div',{className:'mc-summary'}),list=make('div',{className:'mc-list'}),detail=make('section',{className:'mc-detail'});
 detail.hidden=true;root.append(summary,list,detail);
 const fmtDate=x=>x?new Date(x).toLocaleDateString('fr-FR'):'—';
 const fmtDateTime=x=>x?new Date(x).toLocaleString('fr-FR'):'—';
 const euro=c=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format((Number(c)||0)/100);
 const clean=x=>String(x||'').trim();
 const lower=x=>clean(x).toLocaleLowerCase('fr-FR');
 const statusText={deposee:'Demande reçue',devis_envoye:'Proposition envoyée',acompte_paye:'Recherche en cours',reussite:'Pièce trouvée — solde attendu',solde_paye:'Terminée — solde réglé',echec:'Recherche infructueuse',refuse:'Devis refusé'};
 function make(tag,attributes={}){const node=document.createElement(tag);for(const [k,v] of Object.entries(attributes)){if(k==='className')node.className=v;else node.setAttribute(k,v)}return node}
 function revenue(d){
  const prices={ciblee:[1900,2000],approfondie:[3900,4000],expert:[6900,8000]};
  const [standardInitial,standardSolde]=prices[d.offre]||[0,0];
  const initial=Number.isInteger(d.devis_acompte_personnalise_centimes)?d.devis_acompte_personnalise_centimes:standardInitial;
  const solde=Number.isInteger(d.devis_total_personnalise_centimes)&&Number.isInteger(d.devis_acompte_personnalise_centimes)?d.devis_total_personnalise_centimes-d.devis_acompte_personnalise_centimes:standardSolde;
  const express=d.express_option==='24h'?5000:d.express_option==='48h'?2000:0;
  return (d.initial_paid_at?initial+(d.options_paiement_avance?express:0):0)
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
  if(!manualResp.ok)throw Error('Chargement des fiches manuelles indisponible');
  const manualContacts=await manualResp.json().catch(()=>[]);
  const garages=Array.isArray(data.garages)?data.garages:[];
  for(const g of garages){const p=item('pro:'+g.id,'professionnel');addInfo(p,g.nom||g.contact,g.email,g.telephone,g.cree_le);p.subtitle=g.contact?('Contact : '+g.contact):''}
  for(const c of Array.isArray(data.comptes_particuliers)?data.comptes_particuliers:[]){
   const id=lower(c.email);if(!id)continue;
   const p=item('client:'+id,'particulier');p.profile=c;
   addInfo(p,c.nom_complet||[c.prenom,c.nom].filter(Boolean).join(' ')||c.nom||'',c.email,c.telephone,c.cree_le);
  }
  for(const c of Array.isArray(manualContacts)?manualContacts:[]){
    const id=lower(c.email);if(!id)continue;
    const p=item('client:'+id,'particulier');
    if(!p.profile)p.manual=true;
    addInfo(p,[c.prenom,c.nom].filter(Boolean).join(' ')||c.nom,c.email,c.telephone,c.cree_le);
  }
  for(const d of Array.isArray(data.dossiers)?data.dossiers:[]){
   const id=d.garage_id?'pro:'+d.garage_id:'client:'+lower(d.email);
   if(id==='client:')continue;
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
  function addStat(label,value){const box=make('div'),n=make('strong'),sub=make('small');n.textContent=value;sub.textContent=label;box.append(n,sub);summary.append(box)}
  function showDetail(p){
   selected=p.key;
   detail.hidden=false;detail.replaceChildren();
   const h=make('h2');h.textContent='Suivi client — '+p.name;detail.append(h);
   const desc=make('p');desc.className='mc-muted';desc.textContent=(p.type==='professionnel'?'Compte professionnel':'Compte particulier')+' · '+(p.email||'E-mail non renseigné')+' · '+(p.phone||'Téléphone non communiqué');detail.append(desc);
   if(p.profile){
     const registration=make('p',{className:'mc-muted'});
     registration.textContent='Inscription : '+fmtDateTime(p.profile.cree_le)+' · E-mail : '+(p.profile.email_confirme_le?'confirmé le '+fmtDateTime(p.profile.email_confirme_le):'non confirmé')+' · Dernière connexion : '+fmtDateTime(p.profile.derniere_connexion_le);
     detail.append(registration);
   }
   const total=make('p');total.textContent=(p.orders.length+p.pro.length)+' demande(s) enregistrée(s) · '+euro(p.spent)+' encaissés sur les prestations à l’unité';detail.append(total);
   // Nouvelle demande depuis une fiche existante : rattachement par email.
   const createRequest=make('button',{type:'button',className:'mc-button'});
   createRequest.textContent='＋ Créer un dossier / une demande de pièce';
   createRequest.style.cssText='margin:14px 0';
   const requestForm=make('form',{className:'mc-detail'});requestForm.hidden=true;
   const requestTitle=make('h3');requestTitle.textContent='Demande enregistrée pendant un appel téléphonique';
   const requestHint=make('p',{className:'mc-muted'});
   requestHint.textContent='Complétez les informations dictées par le client. Aucun devis n’est envoyé automatiquement : vous vérifiez le dossier, choisissez la formule et rédigez votre proposition ensuite.';
   const fields={};
   const fieldGrid=make('div');fieldGrid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px';
   const specs=[
     ['contact','Nom du contact',p.name,true],['email','E-mail',p.email,true],['telephone','Téléphone',p.phone,true],
     ['vehicleType','Type véhicule','Automobile',true],['brand','Marque','',true],['model','Modèle','',true],
     ['year','Année','',false],['engine','Motorisation','',false],['trim','Version','',false],['fuel','Carburant','',false],
     ['gearbox','Boîte de vitesses','',false],['vin','VIN','',false],['part','Pièce recherchée (intitulé exact)','',true],
     ['ref','Référence OEM exacte (si connue)','',false],['budget','Budget maximal pièce (€)','',false],
     ['notes','Précisions du client','',false]
   ];
   for(const [key,label,defaultValue,required] of specs){
     const wrap=make('label');wrap.style.cssText='display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:650';
     const input=key==='notes'?make('textarea'):make('input',{type:key==='email'?'email':key==='telephone'?'tel':'text'});
     input.value=defaultValue||'';input.required=required;input.maxLength=key==='notes'?1200:key==='email'?254:key==='contact'||key==='part'?120:100;
     input.style.cssText='padding:11px;border-radius:8px;background:#101923;color:#fff;border:1px solid #657a8e;min-width:0';
     fields[key]=input;wrap.append(document.createTextNode(label),input);fieldGrid.append(wrap);
   }
   const submitRequest=make('button',{type:'submit',className:'mc-button'});submitRequest.textContent='Enregistrer la demande et ouvrir le dossier';
   const requestStatus=make('p');requestStatus.setAttribute('role','status');
   requestForm.append(requestTitle,requestHint,fieldGrid,submitRequest,requestStatus);
   createRequest.onclick=()=>{requestForm.hidden=!requestForm.hidden;if(!requestForm.hidden)fields.brand.focus()};
   requestForm.onsubmit=async event=>{
     event.preventDefault();submitRequest.disabled=true;requestStatus.textContent='Création du dossier…';
     try{
       const values=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()]));
       const {contact,email,telephone,...details}=values;
       const rr=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'create_phone_request',contact,email,telephone,details})});
       const result=await rr.json().catch(()=>({}));if(!rr.ok||!result.ok||!result.id)throw Error(result.message||'Création impossible');
       requestStatus.textContent='Dossier '+result.reference+' créé. Ouverture du suivi…';
       sessionStorage.setItem('meca-dossier-selected',result.id);
       location.hash='#/admin/demandes?dossier='+encodeURIComponent(result.id);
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
   deletionButtons.append(hide,purge);deletion.append(deletionHeading,deletionButtons,hint,deleteStatus);detail.append(deletion);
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
       selected=null;detail.hidden=true;render();
     }catch(error){deleteStatus.textContent=error.message;hide.disabled=false;purge.disabled=false}
   }
   hide.onclick=()=>deleteClient('fiche');
   purge.onclick=()=>deleteClient('complete');

   if(!p.orders.length&&!p.pro.length){const t=make('p');t.textContent=p.profile?'Compte inscrit sans demande de pièce. Aucun dossier ni paiement enregistré.':p.manual?'Fiche créée manuellement ; aucune demande pour le moment.':'Aucune demande de pièce enregistrée pour cette fiche.';t.style.cssText='color:#ffc98c;font-weight:650';detail.append(t)}
   for(const d of p.orders){
    const card=make('div',{className:'mc-order'}),left=make('div'),right=make('div'),ref=make('strong');
    ref.textContent=d.reference||'Dossier sans référence';
    const info=make('p');info.textContent=[d.details?.brand,d.details?.model,d.details?.part].filter(Boolean).join(' · ')||'Pièce non précisée';info.style.margin='6px 0';
    const meta=make('div',{className:'mc-muted'});meta.textContent=fmtDateTime(d.cree_le)+' · '+(statusText[d.statut]||d.statut||'Statut inconnu')+' · '+(d.devis_decision==='refuse'?'Devis refusé':d.offre||'Formule non définie');
    left.append(ref,info,meta);
    if(d.devis_email_envoye_le||d.devis_email_delivre_confirme||d.devis_page_consultee_le){
      const tracking=make('div',{className:'mc-muted'});
      tracking.style.cssText='margin-top:9px;font-size:12px;line-height:1.5;overflow-wrap:anywhere';
      tracking.textContent='✉ Envoyé : '+(d.devis_email_envoye_le?fmtDateTime(d.devis_email_envoye_le):'historique')+
       ' · Livraison : '+(d.devis_email_delivre_confirme?'confirmée Resend':'non confirmée')+
       ' · Ouverture e-mail : '+(d.devis_email_ouverture_detectee_le?'détection Resend le '+fmtDateTime(d.devis_email_ouverture_detectee_le):'non mesurée / non détectée')+' · Page devis : '+(d.devis_page_consultee_le?'consultée le '+fmtDateTime(d.devis_page_consultee_le):'non constatée');
      left.append(tracking);
    }
    const price=make('div');price.textContent=euro(revenue(d))+' encaissés';price.style.cssText='font-weight:700;margin-bottom:9px;text-align:right';
    const btn=make('button',{type:'button',className:'mc-button'});btn.textContent='Ouvrir le dossier';btn.onclick=()=>{sessionStorage.setItem('meca-dossier-selected',d.id);location.hash='#/admin/demandes?dossier='+encodeURIComponent(d.id)};
    right.append(price,btn);card.append(left,right);detail.append(card);
   }
   for(const r of p.pro){
    const card=make('div',{className:'mc-order'}),left=make('div'),ref=make('strong');ref.textContent='Recherche professionnelle';
    const line=make('div');line.textContent=[r.marque,r.modele,r.piece].filter(Boolean).join(' · ')||'Recherche professionnelle';
    const meta=make('small',{className:'mc-muted'});meta.textContent=fmtDateTime(r.cree_le)+' · '+(r.statut||'Enregistrée')+' · Recherche liée au forfait/crédit Pro';
    left.append(ref,line,meta);
    const right=make('div');const btn=make('button',{type:'button',className:'mc-button'});btn.textContent='Voir la recherche';btn.onclick=()=>{location.hash='#/admin/demandes?source=professionnel&dossier='+encodeURIComponent(r.id)};right.append(btn);card.append(left,right);detail.append(card);
   }
   detail.scrollIntoView?.({behavior:'smooth',block:'start'});
  }
  function render(){
   const q=lower(search.value),after=from.value,before=to.value;
   const matched=all.filter(p=>{
    if(q&&!lower([p.name,p.email,p.phone,p.subtitle,...p.orders.map(d=>d.reference)].join(' ')).includes(q))return false;
    if(after||before){const dates=[...p.orders.map(d=>d.cree_le),...p.pro.map(d=>d.cree_le)].map(x=>String(x||'').slice(0,10));if(!dates.some(dt=>dt&&(!after||dt>=after)&&(!before||dt<=before)))return false}
    return true;
   });
   const mode=order.value;
   matched.sort((a,b)=>mode==='spent'?b.spent-a.spent:mode==='low'?a.spent-b.spent:mode==='old'?String(a.first||'').localeCompare(String(b.first||'')):mode==='orders'?(b.orders.length+b.pro.length)-(a.orders.length+a.pro.length):mode==='name'?a.name.localeCompare(b.name,'fr'):String(b.latest||b.first||'').localeCompare(String(a.latest||a.first||'')));
   summary.replaceChildren();addStat('Clients visibles',String(matched.length));addStat('Inscrits sans demande',String(matched.filter(p=>p.profile&&!p.orders.length&&!p.pro.length).length));addStat('Demandes visibles',String(matched.reduce((n,p)=>n+p.orders.length+p.pro.length,0)));
   addStat('Encaissé à l’unité',euro(matched.reduce((n,p)=>n+p.spent,0)));
   list.replaceChildren();
   if(!matched.length){showError('Aucun client ne correspond aux critères sélectionnés.');return}
   for(const p of matched){
    const card=make('article',{className:'mc-client'}),a=make('div'),b=make('div'),c=make('div'),d=make('div');
    const title=make('div',{className:'mc-name'});title.textContent=p.name;const type=make('div',{className:'mc-muted'});type.textContent=p.type==='professionnel'?'Professionnel':'Particulier';
    const latest=make('div',{className:'mc-muted'});latest.textContent=p.latest?'Dernière demande : '+fmtDate(p.latest):p.profile?'Compte inscrit · aucune demande':p.manual?'Fiche créée manuellement · aucune demande':'Aucune demande';a.append(title,type,latest);
    const mail=make('div');mail.textContent=p.email||'E-mail non renseigné';mail.style.overflowWrap='anywhere';const tel=make('div',{className:'mc-muted'});tel.textContent=p.phone||'Téléphone non communiqué';b.append(mail,tel);
    const spent=make('strong');spent.textContent=euro(p.spent);const n=make('div',{className:'mc-muted'});n.textContent=(p.orders.length+p.pro.length)+' demande(s)';c.append(spent,n);
    const button=make('button',{type:'button',className:'mc-button'});button.textContent='Voir le suivi';button.onclick=()=>showDetail(p);d.append(button);
    card.append(a,b,c,d);list.append(card);
   }
   if(selected){const p=matched.find(x=>x.key===selected);if(!p)detail.hidden=true}
  }
  for(const ctrl of [search,from,to,order])ctrl.addEventListener(ctrl===order?'change':'input',render);
  render();
  const emailToOpen=sessionStorage.getItem('meca-client-open-after-create');
  if(emailToOpen){
    sessionStorage.removeItem('meca-client-open-after-create');
    const p=all.find(x=>lower(x.email)===lower(emailToOpen));
    if(p)showDetail(p);
  }
 }catch(error){showError('Impossible de charger le fichier clients : '+error.message)}
};
