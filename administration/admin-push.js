'use strict';
(()=>{
 const endpoint='/api/push',settingsLink='#/admin/notifications';
 const passiveEvents=new Set(['passif_correspondance','passif_paiement']);
 const hrefFor=n=>{
  if(String(n?.event_type).startsWith('prestige_'))return '/prestige.html';
  if(n?.event_type==='nouvelle_demande'&&/^Prestige · /.test(n.reference||''))return '/prestige.html';
  if(n?.event_type==='prospection_nouvelle'&&/^Touran ·/.test(n.reference||''))return '#/admin/prospection'+(n.dossier_id?'?touran='+encodeURIComponent(n.dossier_id):'');
  if(n?.event_type==='prospection_nouvelle')return '#/admin/prospection'+(n.dossier_id?'?prospect='+encodeURIComponent(n.dossier_id):'');
  const id=typeof n?.dossier_id==='string'?n.dossier_id:'';
  if(passiveEvents.has(n?.event_type))return '#/admin/clients-passifs'+(id?'?passif='+encodeURIComponent(id):'');
  if(id&&n?.event_type==='avis_client'&&n.source_type==='unitaire')return '#/admin/demandes?dossier='+encodeURIComponent(id)+'&onglet=avis';
  if(id&&n?.event_type==='solde_regle'&&n.source_type==='unitaire'&&/^Facture /.test(n.reference||''))return '#/admin/demandes?dossier='+encodeURIComponent(id)+'&onglet=facture';
  if(n?.event_type==='web_paiement')return '/recherches-autonomes.html';
  if(n?.event_type==='message_client'&&n.source_type==='unitaire')return '#/admin/messages'+(id?'?dossier='+encodeURIComponent(id):'');
  return '#/admin/demandes'+(id?'?dossier='+encodeURIComponent(id)+(n.source_type==='professionnel'?'&source=professionnel':''):'');
 };
 function openRoute(href){
  if(href.startsWith('#')){
   if(location.hash===href)window.dispatchEvent(new HashChangeEvent('hashchange'));
   else location.hash=href;
  }else location.assign(href);
 }
 const isSupported=()=>('serviceWorker'in navigator)&&('PushManager'in window)&&('Notification'in window);
 let registration=null,config=null,interval=null;
 let urgentSoundEnabled=false,urgentAudio=null,urgentBaseline=false;
 const urgentSeen=new Set();
 const playUrgentTone=()=>{
  if(!urgentSoundEnabled||!urgentAudio)return;
  try{
   if(urgentAudio.state==='suspended')urgentAudio.resume().catch(()=>{});
   const start=urgentAudio.currentTime+.05;
   for(const [i,freq] of [740,1047,740,1175].entries()){
    const osc=urgentAudio.createOscillator(),gain=urgentAudio.createGain(),t=start+i*.18;
    osc.type='square';osc.frequency.setValueAtTime(freq,t);
    gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.12,t+.018);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.145);
    osc.connect(gain);gain.connect(urgentAudio.destination);osc.start(t);osc.stop(t+.15);
   }
  }catch{}
 };
 const api=async payload=>{
  const session=await fetch('/api/admin',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'session'}),cache:'no-store'});
  if(!session.ok)throw Error('Connexion administrateur requise');
  const response=await fetch(endpoint,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'});
  const json=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(json.message||'Fonction indisponible');
  return json;
 };
 const bytes=str=>{const b64=(str+'='.repeat((4-str.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/');return Uint8Array.from(atob(b64),c=>c.charCodeAt(0))};
 const state=(v,message,enabled,disabled)=>{
  if(message)message.textContent=v;
  if(enabled)enabled.disabled=v.startsWith('Activées')||v.startsWith('Autorisation refusée')||v.startsWith('Non compatible');
  if(disabled)disabled.disabled=!v.startsWith('Activées');
 };
 async function updateRegistration(){
  if(!isSupported())return null;
  registration=await navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'});
  await registration.update();
  return registration;
 }
 let centerBusy=false,pendingCenterRead=null;
 async function fetchCenter(host,button,markViewed=false){
  const details=host.querySelector('.meca-push-items');if(!details)return;
  if(centerBusy){if(markViewed)pendingCenterRead={host,button};return;}
  centerBusy=true;
  try{
   let data=await api({action:'center'});
   if(markViewed){
    // Opening the bell acknowledges unread notifications, without deleting their history.
    for(const notification of (data.notifications||[]).filter(n=>!n.lu_le&&n.id)){
     try{await api({action:'center',mark:notification.id})}
     catch(error){console.warn('Marquage de notification impossible',error)}
    }
    data=await api({action:'center'});
   }
   const unread=Math.max(0,Number(data.unread)||0);
   button.textContent='🔔 '+unread;button.setAttribute('aria-label','Notifications : '+unread+' non lue'+(unread===1?'':'s'));
   details.replaceChildren();
   const items=data.notifications||[];
   for(const n of items){
    if(!['demande_urgente','prestige_urgence'].includes(n.event_type)||n.lu_le)continue;
    if(urgentBaseline&&!urgentSeen.has(n.id))playUrgentTone();
    urgentSeen.add(n.id);
   }
   urgentBaseline=true;
   if(!items.length){const p=document.createElement('p');p.textContent='Aucune notification pour le moment.';details.append(p);return}
   for(const n of items){
    const entry=document.createElement('button');entry.type='button';
    entry.className='meca-push-item'+(!n.lu_le?' unread':'');
    const date=new Date(n.cree_le).toLocaleString('fr-FR');
    entry.textContent=(['demande_urgente','prestige_urgence'].includes(n.event_type)?'🚨 URGENT · ':'')+(n.lu_le?'':'● ')+[n.event_type==='nouvelle_demande_vehicule'?'🚗 Nouvelle demande véhicule':n.event_type==='solde_regle'&&/^Facture /.test(n.reference||'')?'💳 Facture réglée':n.event_type==='avis_client'?'⭐ Nouvel avis client':n.titre||'Notification',n.message,n.reference,date].filter(Boolean).join(' · ');
    if(['demande_urgente','prestige_urgence'].includes(n.event_type)){entry.style.border='2px solid #e88c3b';entry.style.background='rgba(152,64,29,.19)';}
    entry.onclick=async()=>{
     await api({action:'center',mark:n.id}).catch(()=>{});
     host.hidden=true;
     button.setAttribute('aria-expanded','false');
     openRoute(hrefFor(n));
    };
    details.append(entry);
   }
  }catch(e){details.textContent='Notifications indisponibles : '+e.message}
  finally{
   centerBusy=false;
   const pending=pendingCenterRead;pendingCenterRead=null;
   if(pending&&!pending.host.hidden&&pending.host.isConnected)fetchCenter(pending.host,pending.button,true);
  }
 }
 function pushStyles(){
  if(document.querySelector('#meca-push-responsive-style'))return;
  const css=document.createElement('style');css.id='meca-push-responsive-style';
  css.textContent='.meca-push-center[hidden]{display:none!important}.meca-push-center{overscroll-behavior:contain}.meca-push-center-head{display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px}.meca-push-center-head h2{margin:8px 0}.meca-push-center-controls{display:flex;align-items:center;flex-wrap:wrap;gap:8px}.meca-push-center-controls :is(a,button){min-height:44px;padding:8px 11px;display:inline-flex;align-items:center;color:#fff4e0}.meca-push-prefs-groups{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}.meca-push-prefs-group{border:1px solid #57616c;border-radius:12px;padding:0 12px}.meca-push-prefs-group h3{margin:13px 0;color:#ffca88;font-size:1.04rem}.meca-push-prefs-row{display:grid;grid-template-columns:minmax(0,1fr) repeat(2,minmax(112px,auto));align-items:center;gap:7px;padding:8px 0;border-top:1px solid #ffffff27}.meca-push-prefs-row>span{padding-top:2px;overflow-wrap:anywhere}.meca-push-toggle{display:flex;justify-content:flex-start;align-items:center;gap:8px;min-height:44px;min-width:0;cursor:pointer;padding:7px;border-radius:8px;background:#ffffff0b;font-size:.88rem;color:#f5f6f7}.meca-push-toggle input{width:20px;height:20px;flex-shrink:0;margin:0;accent-color:#e99c43}.meca-push-prefs-row small{grid-column:1/-1;color:#f4cd9d;display:block}.meca-push-prefs-row small[hidden]{display:none}.meca-push-prefs-unavailable{margin-top:16px}.meca-push-prefs-unavailable summary{padding:10px 0;cursor:pointer}.meca-push-prefs-unavailable li{margin:4px 0}.meca-push-settings .meca-push-device-buttons{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:8px;margin:12px 0}.meca-push-settings .meca-push-device-buttons button{width:100%;margin:0;min-height:44px;white-space:normal}@media(max-width:640px){.meca-push-center{position:fixed;left:8px;right:8px;width:auto;max-height:75vh;max-height:75dvh;padding:12px;box-sizing:border-box}.meca-push-prefs-row{grid-template-columns:repeat(2,minmax(0,1fr))}.meca-push-prefs-row>span{grid-column:1/-1;font-weight:650}.meca-push-items{max-height:49vh;max-height:49dvh}}';
  document.head.append(css);
 }
 async function addCenter(){
  if(document.querySelector('#meca-push-bell'))return;
  const top=document.querySelector('.admin-top')||document.querySelector('header.top');
  if(!top)return;
  pushStyles();
  const wrap=document.createElement('div');wrap.className='meca-push-bell-wrap';
  const button=document.createElement('button');button.type='button';button.id='meca-push-bell';
  button.className='meca-push-bell';button.textContent='🔔';button.title='Centre de notifications';
  button.setAttribute('aria-label','Notifications');button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls','meca-push-center');
  const panel=document.createElement('section');panel.id='meca-push-center';panel.className='meca-push-center';panel.hidden=true;
  const head=document.createElement('div');head.className='meca-push-center-head';
  const title=document.createElement('h2');title.id='meca-push-center-title';title.textContent='Notifications Mécascope';
  panel.setAttribute('aria-labelledby',title.id);
  const controls=document.createElement('div');controls.className='meca-push-center-controls';
  const settings=document.createElement('a');settings.href=settingsLink;settings.textContent='Paramètres';
  settings.className='btn dark';
  const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Actualiser';refresh.className='btn dark';
  refresh.onclick=()=>fetchCenter(panel,button);
  controls.append(settings,refresh);head.append(title,controls);panel.append(head);
  const list=document.createElement('div');list.className='meca-push-items';panel.append(list);
  const close=()=>{panel.hidden=true;button.setAttribute('aria-expanded','false')};
  function documentClose(e){if(!wrap.isConnected){document.removeEventListener('click',documentClose);return}if(!panel.hidden&&!wrap.contains(e.target))close();}
  function routeClose(){if(!wrap.isConnected){window.removeEventListener('hashchange',routeClose);return}close();}
  document.addEventListener('click',documentClose);
  window.addEventListener('hashchange',routeClose);
  wrap.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){close();button.focus()}});
  settings.onclick=e=>{e.preventDefault();close();openRoute(settingsLink)};
  button.onclick=()=>{
   if(!panel.hidden){close();return}
   panel.hidden=false;button.setAttribute('aria-expanded','true');
   fetchCenter(panel,button,true);
  };
  wrap.append(button,panel);top.append(wrap);
  fetchCenter(panel,button);
  if(interval)clearInterval(interval);
  interval=setInterval(()=>{if(document.querySelector('#meca-push-bell'))fetchCenter(panel,button);else clearInterval(interval)},45000);
 }
 const catalog=[
  ['Mécascope Prestige','prestige_inscription','Nouvelle candidature au Cercle'],
  ['Mécascope Prestige','prestige_urgence','Demande urgente Prestige · signal sonore'],
  ['Mécascope Prestige','prestige_concierge','Conciergerie et carte Privilège'],
  ['Mécascope Prestige','prestige_message','Message et Radar'],
  ['Mécascope Prestige','prestige_marche','Demande Marché Prestige'],
  ['Mécascope Prestige','prestige_paiement','Paiement Prestige confirmé'],
  ['Demandes clients','nouvelle_demande','Nouvelle demande de pièce particulière'],
  ['Demandes clients','nouvelle_demande_vehicule','Nouvelle demande de recherche de véhicule'],
  ['Demandes clients','demande_urgente','Nouvelle demande signalée urgente'],
  ['Demandes clients','nouvelle_demande_pro','Nouvelle demande professionnelle'],
  ['Demandes clients','demande_pro_validee','Demande professionnelle validée'],
  ['Devis','devis_emis','Proposition envoyée au client'],
  ['Devis','devis_accepte','Devis accepté par le client'],
  ['Devis','devis_refuse','Devis refusé par le client'],
  ['Clients passifs','passif_correspondance','Correspondance repérée sur une recherche passive'],
  ['Clients passifs','passif_paiement','Lien fournisseur payé · recherche passive'],
  ['Paiements Web','web_paiement','Forfait de recherche Web payé'],
  ['Recherche humaine','humaine_empreinte','Empreinte bancaire autorisée · aucun montant encaissé'],
  ['Recherche humaine','humaine_capture','Paiement de la recherche humaine encaissé'],
  ['Recherche humaine','humaine_annulation','Empreinte bancaire annulée, expirée ou échouée'],
  ['Paiements historiques','paiement_initial','Acompte confirmé par Stripe'],
  ['Paiements','solde_regle','Facture ou solde réglé'],
  ['Recherche','dossier_urgent','Option Express sélectionnée'],
  ['Recherche','piece_trouvee','Pièce trouvée / résultat fournisseur'],
  ['Recherche','recherche_infructueuse','Recherche clôturée sans résultat'],
  ['Communication','message_client','Nouveau message client'],
  ['Avis clients','avis_client','Nouvel avis de satisfaction']
 ];
 const planned=[
  ['Suivi et délais','relance_devis','Devis sans réponse après 24 h / 48 h'],
  ['Suivi et délais','echeance_sla','Délai contractuel proche de l’échéance'],
  ['Suivi et délais','infos_attente','Informations complémentaires reçues'],
  ['Suivi et délais','reservation','Réservation fournisseur confirmée / échouée'],
  ['Comptes et équipes','compte_client','Compte client créé ou confirmé'],
  ['Comptes et équipes','equipe_pro','Collaborateur Pro invité / ajouté'],
  ['Comptes et équipes','abonnement_pro','Souscription / renouvellement Pro'],
  ['Comptes et équipes','credits_pro','Crédits Pro faibles / expirés'],
  ['Gestion financière','remboursement','Remboursement / réclamation'],
  ['Gestion financière','paiement_echoue','Paiement refusé ou abandonné']
 ];
 async function preferencesTable(area){
  const section=document.createElement('section');section.className='panel';section.id='meca-notification-preferences';
  section.style.cssText='margin-top:18px';
  const title=document.createElement('h2');title.textContent='Mes préférences de notifications';
  const desc=document.createElement('p');desc.className='muted';desc.textContent='Choisissez « Téléphone » pour vos appareils sur lesquels les alertes sont activées, ou « Cloche » pour la liste dans cette administration. Chaque changement est enregistré automatiquement.';
  const note=document.createElement('p');note.className='muted';note.setAttribute('role','status');note.textContent='Chargement des préférences…';
  const groups=document.createElement('div');groups.className='meca-push-prefs-groups';
  section.append(title,desc,note,groups);area.after(section);
  let data;
  try{data=await api({action:'preferences'});}catch(e){note.textContent='Impossible de charger les préférences : '+e.message;return}
  const settings=new Map((Array.isArray(data?.preferences)?data.preferences:[]).filter(x=>typeof x?.event_type==='string'&&typeof x.push_enabled==='boolean'&&typeof x.center_enabled==='boolean').map(x=>[x.event_type,x]));
  const available=catalog.filter(([,key])=>settings.has(key));
  const unknown=catalog.filter(([,key])=>!settings.has(key));
  for(const name of new Set(available.map(x=>x[0]))){
   const group=document.createElement('section');group.className='meca-push-prefs-group';
   const heading=document.createElement('h3');heading.textContent=name;group.append(heading);
   for(const [,key,label] of available.filter(x=>x[0]===name)){
    const row=document.createElement('div');row.className='meca-push-prefs-row';
    const nameCell=document.createElement('span');nameCell.textContent=label;row.append(nameCell);
    const checks=[];
    for(const [field,word] of [['push_enabled','Téléphone'],['center_enabled','Cloche']]){
     const cell=document.createElement('label');cell.className='meca-push-toggle';
     const check=document.createElement('input');check.type='checkbox';check.checked=settings.get(key)[field];
     check.setAttribute('aria-label',word+' : '+label);
     const wording=document.createElement('span');wording.textContent=word;
     cell.append(check,wording);row.append(cell);checks.push(check);
    }
    const rowState=document.createElement('small');rowState.hidden=true;row.append(rowState);
    for(const check of checks)check.onchange=async()=>{
     const before=settings.get(key);
     const submitted={event_type:key,push_enabled:checks[0].checked,center_enabled:checks[1].checked};
     checks.forEach(x=>x.disabled=true);rowState.hidden=false;rowState.textContent='Enregistrement…';
     try{
      const data=await api({action:'save-preference',...submitted});
      const saved=data?.saved;
      if(typeof saved?.push_enabled!=='boolean'||typeof saved?.center_enabled!=='boolean')throw Error('Le serveur n’a pas confirmé le réglage.');
      settings.set(key,saved);checks[0].checked=saved.push_enabled;checks[1].checked=saved.center_enabled;
      rowState.hidden=true;note.textContent='Préférences enregistrées : '+label+'.';
      if(before.center_enabled!==saved.center_enabled){
       const bell=document.querySelector('#meca-push-bell'),center=document.querySelector('#meca-push-center');
       if(bell&&center)fetchCenter(center,bell);
      }
     }catch(e){
      checks[0].checked=before.push_enabled;checks[1].checked=before.center_enabled;
      rowState.textContent='Non enregistré · '+e.message;note.textContent='Une préférence n’a pas été enregistrée.';
     }finally{checks.forEach(x=>x.disabled=false)}
    };
    group.append(row);
   }
   groups.append(group);
  }
  const unavailable=document.createElement('details');unavailable.className='meca-push-prefs-unavailable';
  const label=document.createElement('summary');label.textContent='Événements non configurables pour le moment';
  const list=document.createElement('ul');
  for(const [, ,name] of [...unknown,...planned]){
   const item=document.createElement('li');item.textContent=name;list.append(item);
  }
  unavailable.append(label,list);section.append(unavailable);
  note.textContent=available.length?'Réglages chargés. Pour recevoir les alertes sur ce téléphone, activez-le ci-dessus.':'Aucun réglage de notification n’a été confirmé par le serveur.';
 }
 async function setup(main,path){
  addCenter();
  const params=new URLSearchParams(location.hash.split('?')[1]||'');
  const proId=params.get('dossier');
  if(path==='/admin/demandes'&&params.get('source')==='professionnel'&&/^[a-f0-9-]{36}$/i.test(proId||'')){
   const box=document.createElement('section');box.className='panel meca-push-pro-detail';
   const title=document.createElement('h2');title.textContent='Dossier professionnel';box.append(title);
   const info=document.createElement('div');info.textContent='Chargement du dossier…';box.append(info);
   (main.querySelector('.pagehead')||main.firstElementChild)?.after(box);
   api({action:'pro-detail',id:proId}).then(result=>{
    const d=result.dossier;
    if(!d){info.textContent='Dossier introuvable.';return}
    info.replaceChildren();
    for(const [label,value] of [['Référence',d.reference],['Garage',d.garage_nom],['Contact',d.contact],['Téléphone',d.telephone],['SIRET',d.siret],['Ville',d.ville],['Pièce recherchée',d.piece],['Véhicule',[d.marque,d.modele,d.annee].filter(Boolean).join(' ')],['Référence pièce',d.reference_piece],['Budget',d.budget],['Statut',d.statut],['Validation responsable',d.approuvee?'Oui':'Non']]){
     const line=document.createElement('p');line.textContent=label+' : '+(value||'—');info.append(line)
    }
   }).catch(e=>info.textContent=e.message);
  }
  const old=main.querySelector('#meca-push-install');
  if(old)return;
  // Les réglages de notifications restent dans l’onglet Notifications, jamais sur l’accueil ni les dossiers.
  if(path!=='/admin/notifications')return;
  const area=document.createElement('section');area.className='panel meca-push-settings';area.id='meca-push-install';
  area.innerHTML='<h2>🔔 Alertes Android</h2><p>Recevez les nouvelles demandes, les paiements et les messages sur votre téléphone, même lorsque Chrome n’est pas au premier plan.</p>';
  const status=document.createElement('p');status.className='meca-push-status';status.setAttribute('role','status');area.append(status);
  const enabled=document.createElement('button');enabled.className='btn orange';enabled.type='button';enabled.textContent='🔔 Activer les notifications sur ce téléphone';
  const disabled=document.createElement('button');disabled.className='btn dark';disabled.type='button';disabled.textContent='Désactiver sur ce téléphone';
  const repair=document.createElement('button');repair.className='btn orange';repair.type='button';repair.textContent='🔧 Réparer les notifications sur ce téléphone';
  const test=document.createElement('button');test.className='btn dark';test.type='button';test.textContent='Envoyer une notification de test';
  const sound=document.createElement('button');sound.className='btn dark';sound.type='button';sound.textContent='🔊 Activer le signal sonore Urgence (administration ouverte)';
  const soundHint=document.createElement('p');soundHint.className='muted';soundHint.textContent='Le signal distinctif fonctionne uniquement quand cette page est ouverte et que vous l’avez activé. En arrière-plan sur Android, le son dépend du système et ne peut pas être personnalisé par le site.';
  const deviceButtons=document.createElement('div');deviceButtons.className='meca-push-device-buttons';
  deviceButtons.append(enabled,disabled,repair,test,sound);area.append(deviceButtons,soundHint);
  enabled.disabled=true;disabled.disabled=true;repair.disabled=true;test.disabled=true;
  sound.onclick=()=>{
   if(urgentSoundEnabled){urgentSoundEnabled=false;sound.textContent='🔊 Activer le signal sonore Urgence (administration ouverte)';return}
   try{
    const Ctx=window.AudioContext||window.webkitAudioContext;
    if(!Ctx){soundHint.textContent='Signal sonore non pris en charge par ce navigateur.';return}
    urgentAudio=urgentAudio||new Ctx();urgentAudio.resume().catch(()=>{});
    urgentSoundEnabled=true;
    sound.textContent='🔕 Désactiver le signal sonore Urgence';
    soundHint.textContent='Son Urgence activé pour cet onglet. Écoutez le signal de test ; les prochaines demandes urgentes déclencheront ce son tant que la page reste ouverte.';
    playUrgentTone();
   }catch(e){soundHint.textContent='Son indisponible : '+e.message}
  };
  const target=main.querySelector('.pagehead')||main.firstElementChild;
  if(target)target.after(area);else main.prepend(area);
  preferencesTable(area).catch(e=>{const p=document.createElement('p');p.textContent='Préférences indisponibles : '+e.message;area.after(p)});
  enabled.onclick=async()=>{
   enabled.disabled=true;status.textContent='Activation…';
   try{
    // Cette demande de permission ne se produit qu'après un clic explicite.
    const permission=await Notification.requestPermission();
    if(permission!=='granted'){
     state(permission==='denied'?'Autorisation refusée — vérifiez Chrome Android':'Désactivées — autorisation non accordée',status,enabled,disabled);return;
    }
    config=config||await api({action:'config'});
    if(!config?.ready||!config?.publicKey){config=null;throw Error('Clés de notifications indisponibles')}
    const reg=registration||await updateRegistration();
    const subscription=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(config.publicKey)});
    await api({action:'subscribe',subscription:subscription.toJSON()});
    state('Activées — les alertes Android sont enregistrées',status,enabled,disabled);test.disabled=false;
   }catch(e){state('Activation impossible : '+e.message,status,enabled,disabled);enabled.disabled=false}
  };
  repair.onclick=async()=>{
   repair.disabled=true;test.disabled=true;status.textContent='Réparation de l’abonnement Push Android…';
   try{
    const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
    if(permission!=='granted')throw Error('Notifications refusées dans Chrome Android');
    config=config||await api({action:'config'});
    if(!config?.ready||!config?.publicKey){config=null;throw Error('Clés de notifications indisponibles');}
    const reg=registration||await updateRegistration();
    const previous=await reg.pushManager.getSubscription();
    if(previous){
      // Si FCM a révoqué cet abonnement, le réutiliser ne restaure pas les alertes.
      await previous.unsubscribe();
    }
    const renewed=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(config.publicKey)});
    await api({action:'subscribe',subscription:renewed.toJSON()});
    state('Activées — abonnement de cet appareil réparé',status,enabled,disabled);test.disabled=false;
    if(previous?.endpoint&&previous.endpoint!==renewed.endpoint){
     await api({action:'unsubscribe',endpoint:previous.endpoint}).catch(()=>{});
    }
    try{
     const check=await api({action:'test',endpoint:renewed.endpoint});
     status.textContent='Abonnement de cet appareil réparé. '+(check.message||'Test Push accepté')+' Vérifiez l’arrivée de la notification Android.';
    }catch(error){status.textContent='Abonnement réparé et actif. Échec du test sur ce téléphone : '+error.message;}
   }catch(e){state('Réparation incomplète : '+e.message+' — vérifiez les autorisations de notification du navigateur.',status,enabled,disabled)}
   finally{repair.disabled=false}
  };
  disabled.onclick=async()=>{
   disabled.disabled=true;
   try{const subscription=await (registration||await updateRegistration()).pushManager.getSubscription();
    if(subscription){await api({action:'unsubscribe',endpoint:subscription.endpoint});await subscription.unsubscribe()}
    state('Désactivées — les alertes ont été retirées de cet appareil',status,enabled,disabled);test.disabled=true;
   }catch(e){status.textContent='Désactivation impossible : '+e.message;disabled.disabled=false}
  };
  test.onclick=async()=>{test.disabled=true;status.textContent='Envoi de test…';
   let hasSubscription=false;
   try{
    const subscription=await (registration||await updateRegistration()).pushManager.getSubscription();
    if(!subscription?.endpoint){
     state('Désactivées — aucun abonnement sur cet appareil',status,enabled,disabled);return;
    }
    hasSubscription=true;
    const data=await api({action:'test',endpoint:subscription.endpoint});
    status.textContent=(data.message||'Test accepté par le service Push.')+' Vérifiez l’arrivée de la notification sur ce téléphone.';
   }catch(e){status.textContent='Test échoué pour ce téléphone : '+e.message}
   finally{test.disabled=!hasSubscription}
  };
  if(!isSupported()){state('Non compatible — Chrome Android récent requis',status,enabled,disabled);test.disabled=true;return}
  if(Notification.permission==='denied'){state('Autorisation refusée — réactivez-la dans les paramètres du navigateur',status,enabled,disabled);test.disabled=true;return}
  status.textContent='Vérification des alertes Android…';
  try{
   config=await api({action:'config'});
   if(!config?.ready||!config?.publicKey){config=null;state('Erreur de configuration — clés VAPID absentes',status,enabled,disabled);return}
   await updateRegistration();
   const sub=await registration.pushManager.getSubscription();
   if(sub&&Notification.permission==='granted'){
    await api({action:'subscribe',subscription:sub.toJSON()});
    state('Activées — notifications enregistrées sur cet appareil',status,enabled,disabled);
    test.disabled=false;
   }else{state('Désactivées — cliquez pour autoriser les alertes',status,enabled,disabled);test.disabled=true}
  }catch(e){state('Erreur de configuration : '+e.message,status,enabled,disabled)}
  finally{repair.disabled=false}
 }
 window.mecaPushSetup=setup;
})();
