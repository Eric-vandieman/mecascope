'use strict';
window.mecaAdminLive=async function(main,path,{passiveDossier=false}={}){
 const endpoint='/api/reporting';
 const clock=window.mecaInteractionClock;
 const sentStatus=row=>['deposee','nouvelle','soumise','en_attente'].includes(row?.statut)?
  ({lien_envoye:'Proposition à 7,90 € envoyée · en attente',lien_regle:'Proposition à 7,90 € réglée',facture_envoyee:'Facture envoyée',devis_envoye:'Devis envoyé · en attente'}[row.suivi_client]||''):'';

 const validDossier=id=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id||'');
 let sessionPromise=null; const ensureSession=()=>{if(!sessionPromise)sessionPromise=fetch('/api/admin',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'session'}),cache:'no-store'}).then(async response=>{if(!response.ok){const data=await response.json().catch(()=>({}));throw Error(data.message||'Session administrateur expirée ou révoquée : reconnectez-vous.')}return true});return sessionPromise};const call=async body=>{await ensureSession();const r=await fetch(endpoint,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.message||'Service non disponible');return d};
 const pickMessageFiles=()=>{
  const shell=document.createElement('div');shell.style.cssText='display:grid;gap:8px;margin:12px 0';
  const picker=document.createElement('input');picker.type='file';picker.multiple=true;picker.accept='.jpg,.jpeg,.png,.webp,.pdf';picker.hidden=true;picker.tabIndex=-1;
  const choose=document.createElement('button');choose.type='button';choose.className='btn dark small';choose.textContent='📎 Joindre des fichiers';choose.style.justifySelf='start';
  const limit=document.createElement('small');limit.textContent='JPG, PNG, WebP ou PDF · 5 fichiers et 3 Mo au total';
  const list=document.createElement('div');list.setAttribute('aria-live','polite');list.style.overflowWrap='anywhere';
  const error=document.createElement('small');error.setAttribute('role','status');error.style.color='#ffd0a1';
  let files=[],busy=false;
  const paint=()=>{
   list.replaceChildren();
   for(const [index,file] of files.entries()){
    const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:10px;margin:4px 0';
    const name=document.createElement('span');name.textContent=file.name+' · '+Math.max(1,Math.round(file.size/1024))+' Ko';
    const remove=document.createElement('button');remove.type='button';remove.className='btn dark small';remove.textContent='Retirer';remove.disabled=busy;remove.setAttribute('aria-label','Retirer '+file.name);
    remove.onclick=()=>{files.splice(index,1);error.textContent='';paint()};
    row.append(name,remove);list.append(row);
   }
  };
  choose.onclick=()=>picker.click();
  picker.onchange=()=>{
   const next=[...files];
   for(const file of picker.files)if(!next.some(f=>f.name===file.name&&f.size===file.size&&f.lastModified===file.lastModified))next.push(file);
   picker.value='';error.textContent='';
   if(next.some(f=>!f.size||!(/\.(jpe?g|png|webp|pdf)$/i.test(f.name)))){error.textContent='Fichier vide ou format non accepté.';return}
   if(next.length>5||next.reduce((n,f)=>n+f.size,0)>3*1024*1024){error.textContent='Limite : 5 fichiers et 3 Mo au total.';return}
   files=next;paint();
  };
  shell.append(choose,picker,limit,list,error);
  return {element:shell,snapshot:()=>[...files],restore:values=>{files=Array.isArray(values)?[...values]:[];error.textContent='';paint()},count:()=>files.length,clear:()=>{files=[];picker.value='';error.textContent='';paint()},lock:value=>{busy=value;picker.disabled=value;choose.disabled=value;paint()},encode:()=>Promise.all(files.map(file=>new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve({name:file.name,content:String(reader.result).split(',')[1]});reader.onerror=()=>reject(Error('Impossible de lire '+file.name));reader.readAsDataURL(file);
  })))};
 };
 const appendMessageFiles=(container,message,id)=>{
  if(!Array.isArray(message.fichiers)||!message.fichiers.length)return;
  const area=document.createElement('div');area.style.cssText='display:grid;gap:6px;margin-top:8px;justify-items:start';
  for(const file of message.fichiers){
   const b=document.createElement('button');b.type='button';b.className='btn dark small';b.textContent='📎 '+file.nom;b.style.cssText='white-space:normal;text-align:left;overflow-wrap:anywhere;max-width:100%';
   b.onclick=async()=>{
    b.disabled=true;
    try{
     await ensureSession();
     const r=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'message_file',id,fileId:file.id})});
     if(!r.ok){const detail=await r.json().catch(()=>({}));throw Error(detail.message||'Téléchargement impossible.')}
     const url=URL.createObjectURL(await r.blob()),link=document.createElement('a');
     link.href=url;link.download=file.nom;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
    }catch(error){alert(error.message)}finally{b.disabled=false}
   };
   area.append(b);
  }
  container.append(area);
 };
 const isProspect=row=>row?.statut==='prospect';
 const isProspectFilter=value=>value==='prospect'||value==='prospect_relances';
 const prospectSource=row=>({leboncoin:'Le Bon Coin',telephone:'Téléphone',email:'E-mail',autre:'Autre'})[row?.details?._meca_prospect_source]||'Contact direct';
 const kindOf=row=>['vehicle','inspection','prospect'].includes(row?.details?._meca_intake_kind)?row.details._meca_intake_kind:'part';
 const kindLabel=row=>isProspect(row)?'Prospect':({vehicle:'Véhicule complet',inspection:'Inspection sur place',part:'Pièce',prospect:'Contact'})[kindOf(row)];
 const prospectDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')?new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium',timeZone:'Europe/Paris'}).format(new Date(value+'T12:00:00Z')):'';
 const kindTag=row=>{const badge=document.createElement('span');badge.className='meca-intake-kind-tag';badge.textContent=kindLabel(row);return badge};
 if(!passiveDossier&&['/admin','/admin/demandes','/admin/statistiques'].includes(path))window.mecaIntakeDashboard?.mount(main,call,path==='/admin'?'home':path==='/admin/statistiques'?'stats':'list');
 const set=(id,value)=>{const x=main.querySelector('#'+id);if(x)x.textContent=value};
 const eur=x=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format((Number(x)||0)/100);
 const label=(name,value)=>{for(const m of main.querySelectorAll('.metric')){if(m.querySelector('.label')?.textContent.includes(name)){const v=m.querySelector('.value');if(v)v.textContent=String(value);break}}};
 // Présence active réelle (et non total des visites) : actualisation toutes les 10 secondes.
 if(path==='/admin'&&main.querySelector('#meca-live-users')){
  const counter=main.querySelector('#meca-live-users');
  const label=main.querySelector('#meca-live-users-status');
  let fetching=false;
  const refreshPresence=async()=>{
   if(!main.isConnected)return;
   if(document.visibilityState==='hidden')return;
   if(fetching)return;
   fetching=true;
   try{
    await ensureSession();
    const response=await fetch('/api/prix-piece',{method:'POST',credentials:'same-origin',cache:'no-store',
     headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'auto-presence'})});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(result.message||'Présence non disponible');
    if(!main.isConnected)return;
    const count=Number(result.utilisateurs_en_direct);
    if(!Number.isInteger(count)||count<0)throw Error('Réponse de compteur invalide');
    counter.textContent=new Intl.NumberFormat('fr-FR').format(count);
    if(label)label.textContent='Actifs dans les 90 dernières secondes · mis à jour à '+new Date().toLocaleTimeString('fr-FR');
   }catch(error){
    if(main.isConnected){counter.textContent='—';if(label)label.textContent='Mesure momentanément indisponible : '+String(error.message||error)}
   }finally{fetching=false}
  };
  refreshPresence();
  const interval=setInterval(()=>{
   if(!main.isConnected){clearInterval(interval);return}
   refreshPresence();
  },10000);
  const onVisible=()=>{if(document.visibilityState==='visible'&&main.isConnected)refreshPresence()};
  document.addEventListener('visibilitychange',onVisible);
  // L'écouteur devient inerte après navigation, l'intervalle s'arrête dès le changement de page.
 }
 try{
  const d=await call({action:'reporting'});
  const summary=main.querySelector('.meca-admin-live-status');
  if(summary)summary.textContent='Statistiques synchronisées avec la base Mécascope. Les encaissements comptés correspondent aux paiements confirmés côté serveur.';

  for(const [id,key] of Object.entries({'meca-single-month':'paiements_uniques_mois','meca-single-previous':'paiements_uniques_precedent','meca-single-total':'paiements_uniques_total','meca-start-payments':'paiements_initiaux','meca-success-payments':'paiements_soldes','meca-pro-priority':'abonnements_priorite','meca-pro-five':'abonnements_pro5','meca-pro-ten':'abonnements_pro10'}))set(id,d[key]??0);
  set('meca-oneoff-revenue',eur(d.ca_unitaire_centimes));
  set('meca-invoice-count',d.factures_reglees_total??'—');
  set('meca-invoice-month',d.factures_reglees_mois_centimes==null?'—':eur(d.factures_reglees_mois_centimes));
  set('meca-invoice-today',d.factures_reglees_jour_centimes==null?'—':eur(d.factures_reglees_jour_centimes));
  label('Nouvelles demandes',d.nouvelles_demandes||0);label('Recherches en cours',d.recherches_en_cours||0);
  // La synchronisation Stripe se charge sans bloquer l'affichage des onglets.
  if(path==='/admin'||path==='/admin/statistiques'){
   const isDashboard=path==='/admin';
   if(isDashboard)window.mecaAtelier?.updateRevenue(main,d,null,'loading');
   if(isDashboard){
    const caLabel=[...main.querySelectorAll('.metric .label')].find(x=>x.textContent.trim()==='Chiffre d’affaires');
    if(caLabel)caLabel.textContent='Chiffre d’affaires total';
    label('Chiffre d’affaires total','—');
   }else label('Chiffre d’affaires',eur(d.ca_unitaire_centimes));
   label('Récurrence mensuelle','—');
   const anchor=isDashboard?main.querySelector('.metrics.six'):main.querySelector('.meca-single-section')||main.querySelector('.panel');
   const tile=document.createElement(isDashboard?'div':'section');
   tile.className=isDashboard?'metric meca-stripe-ca-tile':'panel meca-stripe-ca';
   if(!isDashboard)tile.style.cssText='margin:14px 0;padding:15px;border:1px solid #6a8296;border-radius:10px';
   const content=document.createElement('div');content.className='meca-stripe-ca-content';
   const title=document.createElement(isDashboard?'div':'strong');title.className=isDashboard?'label':'';
   title.textContent='CA des abonnements réellement payés';
   const amount=document.createElement('div');amount.className=isDashboard?'value':'';
   if(!isDashboard)amount.style.cssText='font-size:23px;font-weight:750;margin:7px 0';
   amount.textContent='Vérification Stripe…';
   const sub=document.createElement('small');sub.textContent='Factures Stripe payées uniquement';
   content.append(title,amount,sub);tile.append(content);
   if(isDashboard)anchor?.append(tile);else anchor?.after(tile);
   (async()=>{
     try{
       const finance=await call({action:'finance_stripe'});
       if(!main.isConnected)return;
       if(finance?.ok!==true||finance?.source!=='stripe_paid_invoices'||finance.exact!==true)throw Error('Réponse Stripe non confirmée');
       label('Chiffre d’affaires',eur((d.ca_unitaire_centimes||0)+finance.abonnements_ca_centimes));
       label('Récurrence mensuelle',eur(finance.abonnements_ca_mois_centimes));
       if(isDashboard)window.mecaAtelier?.updateRevenue(main,d,finance);
       amount.textContent=eur(finance.abonnements_ca_centimes);
       sub.textContent=finance.factures_payees+' facture(s) Stripe payée(s) confirmée(s), mode réel, net des avoirs enregistrés.';
     }catch(err){
       if(!main.isConnected)return;
       if(isDashboard)window.mecaAtelier?.updateRevenue(main,d,null,'unavailable');
       amount.textContent='Non vérifié';
       sub.textContent='Stripe indisponible : '+(err?.message||'vérification impossible')+'. Aucun CA estimé n’est affiché.';
     }
   })().catch(()=>{});
  }
  label('Priorité Pro',d.abonnements_priorite||0);label('Pro 5',d.abonnements_pro5||0);label('Pro 10',d.abonnements_pro10||0);
  if(path==='/admin'){
   const status=main.querySelector('#meca-dash-traffic-status');
   try{
    const stats=await call({action:'stats_completes'});
    if(main.isConnected){
     const f=stats.frequentation||{},format=v=>v==null?'—':new Intl.NumberFormat('fr-FR').format(Number(v)||0);
     set('meca-dash-unique-today',format(f.uniques_aujourdhui));
     set('meca-dash-unique-total',format(f.uniques_total));
     set('meca-dash-page-total',format(f.pages_total));
     if(status)status.textContent='Mesures réelles · actualisées à l’ouverture';
    }
   }catch(error){if(status)status.textContent='Mesures indisponibles : '+String(error?.message||'erreur serveur');}
  }
  if(path==='/admin/statistiques'){
   const parent=main.querySelector('#meca-pages-report');
   if(parent&&!parent.querySelector('#meca-audience-origin')){
    const section=document.createElement('div');section.id='meca-audience-origin';section.style.cssText='padding:16px;margin:12px 0 24px;border:1px solid #53677b;border-radius:12px;display:grid;gap:12px';
    const make=(tag,txt)=>{const el=document.createElement(tag);if(txt!=null)el.textContent=txt;return el};
    const heading=make('h3','Provenance et qualité du trafic');heading.style.margin='0';
    const toolbar=make('div');toolbar.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap';
    const select=make('select');select.setAttribute('aria-label','Période de fréquentation');
    for(const [days,label] of [[1,'Aujourd’hui'],[2,'Hier et aujourd’hui'],[7,'7 derniers jours'],[30,'30 derniers jours'],[90,'90 derniers jours']]){const opt=make('option',label);opt.value=days;select.append(opt)}select.value='2';
    const refresh=make('button','Actualiser');refresh.type='button';refresh.className='btn dark small';
    const copy=make('button','Copier le lien SMS du Cercle');copy.type='button';copy.className='btn dark small';copy.onclick=async()=>{try{await navigator.clipboard.writeText('https://xn--mcascope-b1a.fr/prestige/?utm_source=sms&utm_medium=sms');copy.textContent='Lien copié';}catch{copy.textContent='Copie indisponible';}};
    toolbar.append(select,refresh,copy);
    const status=make('small');status.setAttribute('role','status');
    const cards=make('div');cards.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px';
    const details=make('div');details.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:12px';
    const prestige=make('div');prestige.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:12px';
    const prestigeTitle=make('h4','MS Prestige · page publique (ouvertures)');prestigeTitle.style.margin='6px 0 0';
    const note=make('small','Les accès sans référent incluent les liens SMS non marqués et les messageries privées. Les visiteurs sont des navigateurs, pas des personnes identifiées. Les durées sont des estimations par signaux visibles ; un passage court ne prouve pas qu’il s’agit d’un robot. Les ouvertures Prestige sont agrégées séparément, sans identifiant de visiteur.');
    section.append(heading,toolbar,status,cards,details,prestigeTitle,prestige,note);parent.prepend(section);
    const labels={not_measured:'Historique non mesuré',direct_unknown:'Direct / provenance masquée',internal:'Navigation interne',referral:'Autre site référent',sms:'SMS (lien marqué)',facebook:'Facebook',instagram:'Instagram',linkedin:'LinkedIn',tiktok:'TikTok',google:'Google',bing:'Bing',whatsapp:'WhatsApp',email:'E-mail',forum:'Forum (lien marqué)',qr:'QR code',mecascope:'Mécascope',other:'Autre site',mobile:'Mobile',tablet:'Tablette',desktop:'Ordinateur',unknown:'Inconnu'};
    let regions;try{regions=new Intl.DisplayNames(['fr'],{type:'region'})}catch{}
    const nice=(key,label)=>key.endsWith('countries')&&/^[A-Z]{2}$/.test(label)?(regions?.of(label)||label):key.endsWith('domains')||key==='pages'?label:(labels[label]||label);
    const metric=(label,value)=>{const card=make('div');card.style.cssText='padding:10px;border:1px solid #53677b;border-radius:8px';const small=make('small',label),strong=make('strong',value);strong.style.cssText='display:block;font-size:21px;margin-top:5px;color:#ffdfad';card.append(small,strong);cards.append(card)};
    const table=(container,title,key,rows,aggregate=false)=>{const box=make('div');box.style.cssText='border:1px solid #53677b;border-radius:8px;padding:10px;overflow:auto';box.append(make('strong',title));
     if(!rows?.length){box.append(make('p','Aucune donnée mesurée sur la période.'));container.append(box);return;}
     const t=make('table');t.style.cssText='width:100%;margin-top:8px;font-size:13px;border-collapse:collapse';const head=make('tr');
     for(const label of (aggregate?['Origine','Ouvertures']:['Origine','Vues','Visiteurs'])){const th=make('th',label);th.style.textAlign=label==='Origine'?'left':'right';head.append(th)}t.append(head);
     for(const row of rows){const tr=make('tr');for(const [i,val] of (aggregate?[nice(key,row.label),row.views]:[nice(key,row.label),row.views,row.visitors]).entries()){const td=make('td',String(val??'—'));td.style.cssText='padding:6px 2px;border-top:1px solid #343b45;overflow-wrap:anywhere;'+(i?'text-align:right':'');tr.append(td)}t.append(tr)}box.append(t);container.append(box)};
    let request=0;
    async function loadAudience(){const id=++request;refresh.disabled=true;status.textContent='Chargement des données réelles…';try{
      const data=await call({action:'audience_sources',jours:Number(select.value)});if(id!==request||!section.isConnected)return;
      cards.replaceChildren();details.replaceChildren();prestige.replaceChildren();
      metric('Visites enregistrées',String(data.views??0));metric('Vues avec provenance mesurée',String(data.measured??0));metric('Anciennes vues sans suivi',String(data.not_measured??0));
      metric('Temps visible moyen estimé',data.active_average==null?'—':String(data.active_average)+' s');metric('Vues visibles au moins 30 s',String(data.active_30s??0));metric('Ouvertures Prestige enrichies',String(data.prestige_measured??0));
      const g=data.groups||{};
      for(const [k,t] of [['sources','Canaux d’acquisition'],['domains','Domaines référents'],['countries','Pays approximatifs'],['devices','Appareils'],['pages','Pages consultées']])table(details,t,k,g[k]);
      for(const [k,t] of [['prestige_sources','Canaux du Cercle'],['prestige_domains','Domaines référents du Cercle'],['prestige_countries','Pays approximatifs du Cercle'],['prestige_devices','Appareils du Cercle']])table(prestige,t,k,g[k],true);
      status.textContent='Données réelles · actualisées à '+new Date().toLocaleTimeString('fr-FR')+' · les catégories de visiteurs ne s’additionnent pas nécessairement.';
     }catch(error){if(id===request){status.textContent='Provenance indisponible : '+String(error?.message||'erreur serveur');cards.replaceChildren();details.replaceChildren();prestige.replaceChildren();}}finally{if(id===request)refresh.disabled=false}}
    select.onchange=loadAudience;refresh.onclick=loadAudience;void loadAudience();
   }
  }
  if(path==='/admin/statistiques'){
   const tbody=main.querySelector('#meca-pages-report-rows'),status=main.querySelector('#meca-pages-report-status');
   if(tbody){
    try{
     const pages=await call({action:'pages_stats'});
     if(!Array.isArray(pages))throw Error('Format de statistiques inattendu');
     const names={'/':'Accueil','/tarifs.html':'Tarifs','/qui-sommes-nous.html':'Qui sommes-nous','/mission.html':'Rechercher une pièce','/espace-pro.html':'Espace Pro','/compte.html':'Compte client','/faq.html':'FAQ','/comment.html':'Comment ça marche','/historique-pieces-rares.html':'Historique des pièces rares','/guides/pieces-auto-introuvables.html':'Historique · Automobile','/guides/moteurs-et-boites-rares.html':'Historique · Moteurs et boîtes de vitesses','/guides/pieces-moto-quad-ssv.html':'Historique · Moto, quad et SSV','/guides/pieces-collection.html':'Historique · Collection','/guides/pieces-agricoles.html':'Historique · Agricole'};
     names['/conseils-solutions.html']='Conseils & solutions';
     const catalogue=Object.keys(names).filter(p=>p.startsWith('/guides/')||p==='/historique-pieces-rares.html'||p==='/conseils-solutions.html');
     const byPath=new Map(pages.map(item=>[item.chemin,item]));
     for(const chemin of catalogue){if(!byPath.has(chemin))byPath.set(chemin,{chemin,vues:0,visiteurs:0});}
     const rows=[...byPath.values()].sort((a,b)=>Number(b.vues||0)-Number(a.vues||0)||String(a.chemin).localeCompare(String(b.chemin)));
     tbody.replaceChildren();
     for(const item of rows){
      const tr=document.createElement('tr');
      const td=document.createElement('td');td.style.padding='12px 8px';td.style.borderTop='1px solid #343b45';td.textContent=names[item.chemin]||item.chemin;
      const views=document.createElement('td');views.style.cssText='padding:12px 8px;border-top:1px solid #343b45;text-align:right';views.textContent=String(item.vues??0);
      const unique=document.createElement('td');unique.style.cssText='padding:12px 8px;border-top:1px solid #343b45;text-align:right';unique.textContent=String(item.visiteurs??0);
      tr.append(td,views,unique);tbody.append(tr);
     }
     if(status)status.textContent='Données réelles cumulées depuis l’activation du suivi de chaque page. Les six pages de l’historique sont affichées même sans consultation enregistrée.';
    }catch(e){
     tbody.replaceChildren();const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=3;td.style.padding='12px 8px';td.textContent='Impossible de charger les visites par page.';tr.append(td);tbody.append(tr);
     if(status)status.textContent=String(e?.message||'Erreur de chargement');
    }
   }
  }
  if(path==='/admin/statistiques'){
   const el=id=>main.querySelector('#'+id);
   const count=v=>new Intl.NumberFormat('fr-FR').format(Number(v)||0);
   const rate=(a,b)=>Number(b)>0?new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1}).format(100*Number(a||0)/Number(b))+' %':'—';
   try{
    const stats=await call({action:'stats_completes'});
    if(!main.isConnected)return;
    const f=stats.frequentation||{},p=stats.parcours||{};
    const values={
     'meca-stat-today':f.uniques_aujourdhui,
     'meca-stat-unique':f.uniques_total,
     'meca-stat-unique30':f.uniques_30j,
     'meca-stat-views':f.pages_total,
     'meca-stat-views30':f.pages_30j,
     'meca-stat-requests':p.demandes
    };
    for(const [id,value] of Object.entries(values)){const e=el(id);if(e)e.textContent=count(value)}
    if(el('meca-stat-pages-today'))el('meca-stat-pages-today').textContent=count(f.pages_aujourdhui)+' pages vues aujourd’hui';
    if(el('meca-stat-requests30'))el('meca-stat-requests30').textContent=count(stats.demandes_30j)+' demandes sur 30 jours';
    if(el('meca-stat-pro'))el('meca-stat-pro').textContent=count(stats.demandes_pro)+' demandes Pro distinctes';
    const stages=[
     ['Visiteurs uniques',f.uniques_total,''],
     ['Demandes ponctuelles',p.demandes,rate(p.demandes,f.uniques_total)+' des visiteurs'],
     ['Devis envoyés',p.devis_envoyes,rate(p.devis_envoyes,p.demandes)+' des demandes'],
     ['Devis acceptés',p.devis_acceptes,rate(p.devis_acceptes,p.devis_envoyes)+' des devis'],
     ['Recherches lancées',p.recherches_lancees,rate(p.recherches_lancees,p.devis_acceptes)+' des devis acceptés'],
     ['Résultats acceptés',p.resultats_acceptes,rate(p.resultats_acceptes,p.recherches_lancees)+' des recherches'],
     ['Dossiers avec facture réglée',p.dossiers_facture_reglee,eur(p.factures_reglees_centimes)+' encaissés sur factures']
    ];
    const funnel=el('meca-funnel');
    if(funnel){
     funnel.replaceChildren();
     for(const [title,value,sub] of stages){
      const tile=document.createElement('div');tile.className='meca-funnel-stage';
      const label=document.createElement('span');label.textContent=title;
      const number=document.createElement('strong');number.textContent=count(value);
      const note=document.createElement('small');note.textContent=sub||'Depuis le 25/11';
      tile.append(label,number,note);funnel.append(tile);
     }
    }
    const ratios={'meca-rate-visits':rate(p.demandes,f.uniques_total),'meca-rate-quotes':rate(p.devis_envoyes,p.demandes),'meca-rate-accepted':rate(p.devis_acceptes,p.devis_envoyes),'meca-rate-searches':rate(p.recherches_lancees,p.demandes)};
    for(const [id,value] of Object.entries(ratios)){const e=el(id);if(e)e.textContent=value}
    const months=el('meca-stats-months');
    if(months){
     months.replaceChildren();
     const rows=Array.isArray(stats.mensuel)?stats.mensuel:[];
     for(const m of rows){
      const tr=document.createElement('tr');
      const month=String(m.mois||'');
      const monthDate=/^\d{4}-\d{2}$/.test(month)?new Date(month+'-01T12:00:00'):null;
      const fields=[monthDate?new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric'}).format(monthDate):month,count(m.visiteurs_uniques),count(m.pages_vues),count(m.demandes),count(m.devis_envoyes),count(m.devis_acceptes),rate(m.demandes,m.visiteurs_uniques),m.factures_reglees==null?'—':count(m.factures_reglees),m.factures_reglees_centimes==null?'—':eur(m.factures_reglees_centimes)];
      fields.forEach(v=>{const td=document.createElement('td');td.textContent=v;tr.append(td)});
      months.append(tr);
     }
     if(!rows.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=9;td.textContent='Aucun mois disponible.';tr.append(td);months.append(tr)}
    }
    if(el('meca-analytics-sync'))el('meca-analytics-sync').textContent='Données réelles · actualisées à l’ouverture';
   }catch(error){
    if(el('meca-analytics-sync'))el('meca-analytics-sync').textContent='Statistiques indisponibles : '+String(error?.message||'erreur serveur');
   }
  }
  if(path==='/admin'){
   const block=main.querySelector('.metrics.six');
   if(block&&!main.querySelector('#meca-invoice-collected-tile')){
    const tile=document.createElement('div');tile.id='meca-invoice-collected-tile';tile.className='metric';
    tile.style.cssText='border:1px solid #65be91;background:#17392c;color:#dbf8e9;min-width:0;overflow-wrap:anywhere';
    const title=document.createElement('div');title.className='label';title.textContent='Factures encaissées · ce mois';
    const value=document.createElement('div');value.className='value';value.textContent=d.factures_reglees_mois_centimes==null?'—':eur(d.factures_reglees_mois_centimes);
    const content=document.createElement('div');content.style.minWidth='0';content.append(title,value);tile.append(content);block.append(tile);
   }
   if(block&&!main.querySelector('#meca-proposals-awaiting-tile')){
    const tile=document.createElement('div');tile.className='metric meca-proposals-awaiting-tile';
    tile.id='meca-proposals-awaiting-tile';
    tile.style.cssText='cursor:pointer;border:1px solid rgba(235,161,75,.65)';
    tile.setAttribute('role','button');tile.tabIndex=0;
    const title=document.createElement('div');title.className='label';title.textContent='Propositions envoyées — en attente';
    const value=document.createElement('div');value.className='value';value.textContent=String(d.propositions_en_attente||0);
    const note=document.createElement('small');note.textContent=(d.propositions_relance_24h||0)+' à relancer après 24 h · '+(d.propositions_relance_48h||0)+' après 48 h';
    const body=document.createElement('div');body.append(title,value,note);tile.append(body);
    const go=()=>{location.hash='#/admin/demandes?filtre=devis_en_attente'};
    tile.onclick=go;tile.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}};
    block.append(tile);
   }
   if(block&&!main.querySelector('#meca-call-48h-tile')){
     const tile=document.createElement('div');tile.id='meca-call-48h-tile';tile.className='metric meca-call-48h-tile';
     tile.style.cssText='cursor:pointer;border:2px solid #e6a358;min-width:0;box-sizing:border-box;overflow-wrap:anywhere;display:flex;flex-direction:column;justify-content:center;text-align:center;gap:7px;background:linear-gradient(145deg,#493522,#242f3a)';
     tile.tabIndex=0;tile.setAttribute('role','button');tile.setAttribute('aria-label','Afficher les clients dont le devis envoyé depuis au moins 48 heures n’a pas été ouvert');
     const label=document.createElement('div');label.className='label';label.style.cssText='white-space:normal;line-height:1.45';label.textContent='☎ Clients à contacter · 48 h';
     const count=document.createElement('div');count.className='value';count.textContent=String(d.clients_a_contacter_48h??0);count.style.cssText='font-size:35px;font-weight:900';
     const hint=document.createElement('small');hint.textContent='Devis envoyé depuis 48 h · non ouvert · sans réponse';hint.style.cssText='white-space:normal;line-height:1.4';
     tile.append(label,count,hint);
     const open=()=>{location.hash='#/admin/demandes?filtre=clients_a_contacter_48h'};
     tile.onclick=open;tile.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}};
     const previous=main.querySelector('#meca-proposals-awaiting-tile');
     if(previous)previous.after(tile);else block.append(tile);
   }
   if(block&&!main.querySelector('#meca-paiements-attente-tile')){
     const tile=document.createElement('div');tile.className='metric';tile.id='meca-paiements-attente-tile';
     tile.style.cssText='border:2px solid #e6b23c;background:#ffed9c;color:#2c2313;min-width:0;box-sizing:border-box;overflow-wrap:anywhere;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;gap:8px';
     const title=document.createElement('div');title.className='label';title.style.cssText='white-space:normal;color:inherit;font-weight:800';title.textContent='Paiement en attente';
     const value=document.createElement('div');value.className='value';value.style.cssText='color:inherit;display:block;text-align:center;font-size:34px;font-weight:900;margin:6px 0';value.textContent='—';
     const hint=document.createElement('small');hint.style.cssText='color:inherit;display:block;white-space:normal;line-height:1.45';hint.setAttribute('role','status');
     const refresh=document.createElement('button');refresh.className='btn dark small';refresh.type='button';refresh.textContent='Actualiser';
     const load=async()=>{
      if(refresh.disabled)return;
      refresh.disabled=true;hint.textContent='Vérification auprès de Stripe…';
      try{
       await ensureSession();
       const response=await fetch('/api/empreinte',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'facture_directe',operation:'pending_summary'})});
       const data=await response.json();
       if(!response.ok||!Number.isSafeInteger(data.amount)||data.amount<0||!Number.isSafeInteger(data.count)||data.count<0)throw Error('Solde non vérifié');
       value.textContent=eur(data.amount);window.mecaAtelier?.updatePending(main,value.textContent);
       hint.textContent=data.count===0?'Aucune facture envoyée en attente de règlement':data.count===1?'1 facture envoyée encore à régler':data.count+' factures envoyées encore à régler';
      }catch{value.textContent='—';window.mecaAtelier?.updatePending(main,'—');hint.textContent='Solde non vérifié. Réessaie avec Actualiser.';}
      finally{refresh.disabled=false;}
     };
     refresh.onclick=()=>void load();tile.append(title,value,hint,refresh);block.append(tile);
     void load();
   }
  }
  const dossiers=Array.isArray(d.dossiers)?d.dossiers:[];
  let inboxError='',proInboxError='';
  const [firstOfferMemoRows,conversations,proInboxResult]=await Promise.all([
    path==='/admin/demandes'?call({action:'initial_offer_memos'}).catch(()=>[]):Promise.resolve([]),
    call({action:'conversations'}).catch(error=>{inboxError=error.message;return []}),
    call({action:'pro_conversations'}).catch(error=>{proInboxError=error.message;return []})
  ]);
  if(!main.isConnected)return;
  const firstOfferMemos=new Map((Array.isArray(firstOfferMemoRows)?firstOfferMemoRows:[]).filter(x=>x&&typeof x.dossier_id==='string').map(x=>[x.dossier_id,x]));
  const inbox=Array.isArray(conversations)?conversations:[];
  const proInbox=Array.isArray(proInboxResult)?proInboxResult:[];
  const unreadTotal=inbox.reduce((n,c)=>n+Number(c.non_lus||0),0)+proInbox.reduce((n,c)=>n+Number(c.non_lus||0),0);
  const pendingCount=inbox.filter(c=>c.dernier_auteur==='client').length+proInbox.filter(c=>c.dernier_auteur==='client').length;
  if(path==='/admin')window.mecaAtelier?.home(main,d,inboxError||proInboxError?null:unreadTotal);
  const unreadConversationCount=inbox.filter(c=>Number(c.non_lus||0)>0).length+proInbox.filter(c=>Number(c.non_lus||0)>0).length;
  for(const nav of document.querySelectorAll('.side a[href*="/admin/messages"],.side a[data-go="/admin/messages"]')){
    const mark=nav.querySelector('.meca-inbox-unread-badge')||document.createElement('span');
    mark.className='meca-inbox-unread-badge';mark.textContent=unreadTotal?String(unreadTotal):'';
    mark.style.cssText='display:inline-block;margin-left:8px;padding:2px 8px;border-radius:20px;background:'+(unreadTotal?'#e9812a':'transparent')+';color:#161b22;font-weight:800';
    if(!mark.parentNode)nav.append(mark);
  }


  if(path==='/admin/demandes'){
   const requested=new URLSearchParams(location.hash.split('?')[1]||'');
   const id=requested.get('dossier');
   if(requested.get('source')!=='professionnel'&&/^[a-f0-9-]{36}$/i.test(id||'')&&!dossiers.some(x=>x.id===id)){
    try{
     const response=await fetch('/api/push',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'single-dossier',id}),cache:'no-store'});
     const result=await response.json();
     if(response.ok&&result.dossier)dossiers.unshift(result.dossier);
    }catch{}
    if(!dossiers.some(x=>x.id===id)||dossiers.some(x=>x.id===id&&x.cloture_admin_le))try{
      const archived=await call({action:'archived_dossier',id});
      if(archived?.cloture_admin_le){const index=dossiers.findIndex(x=>x.id===id);if(index>=0)dossiers[index]=archived;else dossiers.unshift(archived)}
    }catch{}
   }
   if(dossiers.some(x=>x.id===id&&x.cloture_admin_le)){
    const exchanges=document.createElement('a');exchanges.className='btn dark small';
    exchanges.href='#/admin/messages?dossier='+encodeURIComponent(id);
    exchanges.textContent='Voir les échanges de ce dossier clôturé';
    main.querySelector('.pagehead')?.after(exchanges);
   }
  }
  if(path==='/admin'){
   const activeDossiers=dossiers.filter(row=>!row.facture_terminee);
   const tbody=main.querySelector('.meca-active-dossiers .tablewrap tbody');
   if(tbody){
    const title=main.querySelector('.meca-active-dossiers .paneltitle');
    if(title){const count=activeDossiers.length;const textNode=Array.from(title.childNodes).find(n=>n.nodeType===3);if(textNode)textNode.textContent='Demandes / Dossiers en cours ('+count+') ';}
    const headings=tbody.closest('table')?.querySelector('thead tr');
    if(headings&&!headings.querySelector('.meca-kind-heading')){const h=document.createElement('th');h.scope='col';h.className='meca-kind-heading';h.textContent='Type de recherche';headings.insertBefore(h,headings.cells[3]||null)}
    tbody.replaceChildren();
    for(const item of activeDossiers.slice(0,15)){
     const tr=document.createElement('tr');tr.className='meca-demandes-row';tr.dataset.intakeKind=kindOf(item);
     const values=[item.reference,item.contact,[item.details?.brand,item.details?.model].filter(Boolean).join(' '),'',sentStatus(item)||(item.statut==='deposee'&&item.questions_reponse_client_le?'Client a répondu':item.statut==='deposee'&&item.questions_envoyees_le?'Questions envoyées · attente réponse':item.statut),item.cree_le?.slice(0,10)];
     values.forEach((v,i)=>{const td=document.createElement('td');td.dataset.atelierLabel=['Dossier','Client','Véhicule','Type','Statut','Reçue le'][i];if(i===3)td.append(kindTag(item));else td.textContent=v||'—';
      if(i===4&&item.factures_reglees>0){
       const paid=document.createElement('small');paid.style.cssText='display:block;background:#d9f4e3;color:#144d32;font-weight:800;border-radius:4px;padding:2px 6px;width:fit-content';
       paid.textContent='✓ Facture réglée · '+eur(item.factures_reglees_centimes);td.append(paid);
      }
      tr.append(td)});

     const td=document.createElement('td');const btn=document.createElement('a');btn.className='btn dark small';btn.textContent='Ouvrir';btn.href='#/admin/demandes?dossier='+encodeURIComponent(item.id);td.append(btn);tr.append(td);tbody.append(tr);
    }
    main.querySelector('.meca-active-dossiers .tablewrap .empty')?.remove();}
  }

  // Messagerie autonome : la page /admin/messages n'a pas le formulaire de devis.
  if(path==='/admin/messages'){
    const old=main.querySelector('.meca-inbox');
    if(old)old.remove();
    // La page Messages contient seulement la liste des clients et la conversation.
    const layout=document.createElement('section');
    layout.className='meca-messages-layout atelier-inbox';
    layout.dataset.open='false';
    layout.style.cssText='display:grid;grid-template-columns:minmax(260px,345px) minmax(0,1fr);gap:18px;margin-top:18px;align-items:start';
    const left=document.createElement('section');left.className='panel atelier-thread-list';
    left.setAttribute('aria-label','Rechercher une conversation');
    left.style.cssText='padding:15px;border:1px solid #465866;border-radius:12px;background:#16202a';
    const listTitle=document.createElement('h2');listTitle.textContent='Conversations clients';
    listTitle.style.cssText='margin:0 0 8px;font-size:20px';
    const listSummary=document.createElement('p');listSummary.style.cssText='margin:0 0 14px;color:#bfcad6;font-size:14px';
    const list=document.createElement('div');list.style.cssText='display:grid;gap:10px';
    const inboxFilter=document.createElement('div');inboxFilter.className='atelier-inbox-filters';
    const inboxSearch=document.createElement('input');inboxSearch.type='search';inboxSearch.placeholder='Nom, dossier ou message…';inboxSearch.setAttribute('aria-label','Rechercher une conversation');
    const filterButtons=document.createElement('div');filterButtons.className='atelier-inbox-toggles';
    const requestedParams=new URLSearchParams(location.hash.split('?')[1]||'');
    let inboxMode=requestedParams.get('filtre')==='non_lus'?'unread':'all';
    for(const [key,name] of [['all','Toutes'],['unread','Non lues'],['closed','Clôturées']]){
      const filter=document.createElement('button');filter.type='button';filter.className='btn dark small';
      filter.textContent=name;filter.dataset.view=key;
      filter.onclick=()=>{inboxMode=key;renderList();};filterButtons.append(filter);
    }
    const showPro=document.createElement('a');showPro.className='btn dark small';
    showPro.href='#/admin/messages?source=pro';showPro.textContent='Messagerie Pro';
    const showClients=document.createElement('a');showClients.className='btn dark small';
    showClients.href='#/admin/messages';showClients.textContent='Messagerie clients';
    filterButtons.append(showPro);
    inboxFilter.append(inboxSearch,filterButtons);
    left.append(listTitle,listSummary,inboxFilter,list);
    const right=document.createElement('section');right.className='panel atelier-conversation';
    right.setAttribute('aria-label','Conversation sélectionnée');
    right.style.cssText='padding:20px;border:1px solid #536b81;border-radius:12px;background:#15212e;min-height:330px';
    const title=document.createElement('h2');title.textContent='Conversation client';title.tabIndex=-1;
    const chatHead=document.createElement('div');chatHead.className='atelier-chat-header';
    const back=document.createElement('button');back.type='button';back.className='btn dark small atelier-chat-back';back.textContent='Conversations';
    back.onclick=()=>{layout.dataset.open='false';inboxSearch.focus({preventScroll:true});};
    chatHead.append(title,back);
    const context=document.createElement('aside');context.className='panel atelier-chat-context';context.setAttribute('aria-label','Résumé du dossier');
    const contextTitle=document.createElement('h3');contextTitle.textContent='Dossier client';
    const dossier=document.createElement('dl');dossier.className='atelier-chat-summary';
    const mobileContext=document.createElement('details');mobileContext.className='atelier-context-toggle';mobileContext.open=innerWidth>=1170;
    const summary=document.createElement('summary');summary.textContent='Résumé du dossier';mobileContext.append(summary,contextTitle,dossier);
    context.append(mobileContext);
    const messages=document.createElement('div');messages.className='atelier-chat-history';messages.setAttribute('aria-label','Historique de la conversation');messages.style.cssText='display:flex;flex-direction:column;gap:14px;max-height:550px;min-height:150px;overflow:auto;padding:17px;background:#0d1620;border:1px solid #425466;border-radius:12px';
    const reply=document.createElement('form');reply.className='atelier-composer';reply.style.cssText='display:none;margin-top:17px;padding:16px;background:#20364a;border:1px solid #769bbb;border-radius:10px';
    const replyLabel=document.createElement('label');replyLabel.textContent='Votre réponse au client';replyLabel.style.cssText='display:block;font-weight:700;margin-bottom:8px';
    const input=document.createElement('textarea');input.id='atelier-client-reply';replyLabel.htmlFor=input.id;input.rows=3;input.maxLength=3000;input.setAttribute('aria-label','Votre réponse au client');input.placeholder='Écrivez votre message au client…';input.style.cssText='width:100%;padding:12px;box-sizing:border-box;border-radius:8px;color:#162333;background:#fff;border:1px solid #a6bed4;line-height:1.5';
    const send=document.createElement('button');send.type='submit';send.className='btn orange';send.textContent='Prévisualiser la réponse';send.style.marginTop='10px';
    const sendStatus=document.createElement('p');sendStatus.setAttribute('role','status');
    const inboxFiles=pickMessageFiles();
    const composeFooter=document.createElement('div');composeFooter.className='atelier-composer-footer';
    const draftNote=document.createElement('small');draftNote.className='muted';
    const drafts=window.mecaAtelier?.drafts;
    const draftKey=id=>'client:'+id;
    const storeDraft=()=>{
     if(!currentId)return;
     const files=inboxFiles.snapshot();drafts?.write(draftKey(currentId),input.value,files);
     draftNote.textContent=input.value||files.length?'Brouillon gardé dans cet onglet':'Envoi après confirmation de l’aperçu';
    };
    input.addEventListener('input',storeDraft);inboxFiles.element.addEventListener('change',storeDraft);inboxFiles.element.addEventListener('click',()=>queueMicrotask(storeDraft));
    composeFooter.append(draftNote,send);
    reply.append(replyLabel,input,inboxFiles.element,composeFooter,sendStatus);
    const dossierLink=document.createElement('a');dossierLink.className='btn dark small';dossierLink.textContent='Ouvrir le dossier';dossierLink.hidden=true;
    context.append(dossierLink);
    right.append(chatHead,messages,reply);
    layout.append(left,right,context);main.append(layout);
    const val=(name,value)=>{const entry=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=name;dd.textContent=value;entry.append(dt,dd);return entry;};
    const showContext=(info,id)=>{
      const row=dossiers.find(item=>item.id===id);
      const data=info?.details||row?.details||{};
      const subject=data._meca_intake_kind==='vehicle'?[data.brand,data.model].filter(Boolean).join(' '):
       data.part||data.piece||[data.brand,data.model].filter(Boolean).join(' ');
      dossier.replaceChildren();
      for(const [label,value] of [['Client',info?.contact||row?.contact],['Référence',info?.reference||row?.reference],
          ['Demande',subject],['E-mail',info?.email||row?.email],['Téléphone',info?.telephone||row?.telephone],
          ['Suivi',info?.cloture_admin_le||row?.cloture_admin_le?'Dossier clôturé':row?.facture_terminee?'Facture réglée':'']]){
       if(value)dossier.append(val(label,String(value)));
      }
    };
    const replaceThreadHash=id=>{
      const params=new URLSearchParams(location.hash.split('?')[1]||'');params.set('dossier',id);
      history.replaceState(null,'','#/admin/messages?'+params);
    };
    let currentId=null;
    let inboxItems=Array.isArray(inbox)?inbox:[];
    const awaiting=c=>Number(c?.non_lus||0)>0;
    const renderList=()=>{
      list.replaceChildren();
      const waiting=inboxItems.filter(awaiting).length;
      listTitle.textContent='Conversations clients ('+inboxItems.length+')';
      listSummary.textContent=waiting===0?'Tout est lu':waiting+' conversation'+(waiting>1?'s':'')+' non lue'+(waiting>1?'s':'');
      for(const b of filterButtons.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.view===inboxMode));
      if(!inboxItems.length){const empty=document.createElement('p');empty.textContent=inboxError?'Conversations indisponibles pour le moment.':'Aucune conversation client enregistrée.';list.append(empty)}
      const needle=inboxSearch.value.toLocaleLowerCase('fr-FR').trim();
      const shown=inboxItems.filter(c=>(inboxMode==='all'||(inboxMode==='unread'&&(awaiting(c)||c.dossier_id===currentId))||(inboxMode==='closed'&&c.cloture_admin_le))&&
       (!needle||[c.reference,c.contact,c.email,c.extrait].filter(Boolean).join(' ').toLocaleLowerCase('fr-FR').includes(needle)));
      if(inboxItems.length&&!shown.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='Aucune conversation pour ce filtre.';list.append(empty);}
      for(const c of shown){
        const pending=awaiting(c);
        const button=document.createElement('button');button.type='button';
        button.className='atelier-thread-item';button.dataset.unread=String(pending);button.dataset.dossier=c.dossier_id;button.setAttribute('aria-pressed',String(currentId===c.dossier_id));
        button.style.cssText='width:100%;text-align:left;padding:14px;border-radius:10px;white-space:normal;line-height:1.5;cursor:pointer;border:2px solid '+(pending?'#4cca87':'#617386')+';background:'+(pending?'#174431':'#26313c')+';color:#fff;box-shadow:'+(currentId===c.dossier_id?'0 0 0 2px #f5aa52':'none');
        const name=document.createElement('strong');name.style.cssText='display:block;font-size:15px';
        name.textContent=c.contact||'Client';
        if(pending){const chip=document.createElement('span');chip.className='atelier-thread-unread';chip.textContent=Number(c.non_lus)||1;chip.setAttribute('aria-label',chip.textContent+' non lus');name.append(chip);}
        const snippet=document.createElement('div');snippet.style.cssText='margin:7px 0;color:#e1e9f0;font-size:14px;overflow-wrap:anywhere';
        snippet.textContent=String(c.extrait||'Message disponible').slice(0,175);
        const meta=document.createElement('small');meta.className='atelier-thread-meta';
        meta.append(clock.time(c.dernier_message),c.cloture_admin_le?' · Dossier clôturé':'');
        button.append(name,snippet,meta);
        button.onclick=()=>{replaceThreadHash(c.dossier_id);void openConversation(c.dossier_id,{focus:true});};
        list.append(button);
      }
    };
    inboxSearch.addEventListener('input',renderList);
    const refreshInbox=async()=>{
      const data=await call({action:'conversations'});
      if(!Array.isArray(data))throw Error('Liste des conversations indisponible');
      if(!main.isConnected)return;
      const changed=inboxError||JSON.stringify(inboxItems)!==JSON.stringify(data);
      inboxError='';inboxItems=data;if(changed)renderList();
      const unread=data.reduce((n,c)=>n+Number(c.non_lus||0),0)+proInbox.reduce((n,c)=>n+Number(c.non_lus||0),0);
      for(const mark of document.querySelectorAll('.meca-inbox-unread-badge')){mark.textContent=unread?String(unread):'';mark.style.background=unread?'#e9812a':'transparent'}
    };
    const renderMessages=items=>{
      messages.replaceChildren();
      if(!items.length){const empty=document.createElement('p');empty.textContent='Aucun échange enregistré dans ce dossier.';messages.append(empty);return}
      for(const m of items){
        const client=m.auteur==='client';
        const line=document.createElement('div');line.style.cssText='display:flex;justify-content:'+(client?'flex-start':'flex-end');
        const bubble=document.createElement('article');bubble.className='atelier-message';bubble.dataset.author=client?'client':'admin';bubble.style.cssText='max-width:87%;padding:13px 17px;background:'+(client?'#274a35':'#284b70')+';border:1px solid '+(client?'#65c991':'#81b2f0')+';color:#fff;border-radius:'+(client?'5px 15px 15px 15px':'15px 5px 15px 15px');
        const heading=clock.header(client?'👤 Message du client':'🔧 Mécascope (vous)',m.cree_le,client?'Reçu le ':'Envoyé le ');
        const body=document.createElement('div');body.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6';body.textContent=m.contenu||'';
        bubble.append(heading,body);appendMessageFiles(bubble,m,currentId);if(!client)bubble.append(clock.mail(m));line.append(bubble);messages.append(line);
      }
      messages.scrollTop=messages.scrollHeight;
    };
    let openSequence=0;
    const openConversation=async(id,{focus=false,quiet=false}={})=>{
      if(!validDossier(id))return;
      const sequence=++openSequence;
      if(currentId!==id){
       storeDraft();
       const saved=drafts?.get(draftKey(id));
       input.value=saved?.text||'';inboxFiles.restore(saved?.files||[]);
      }
      currentId=id;layout.dataset.open='true';renderList();storeDraft();
      const c=inboxItems.find(x=>x.dossier_id===id);
      title.textContent=c?.contact||'Conversation client';
      showContext(c,id);
      if(!quiet){
       dossierLink.hidden=true;reply.style.display='none';
       messages.textContent='Chargement de la conversation…';sendStatus.textContent='';
       if(window.innerWidth<760)right.scrollIntoView?.({block:'start'});
      }
      if(focus)title.focus({preventScroll:true});
      try{
        const result=await call({action:'messages',id});
        if(sequence!==openSequence||!main.isConnected)return;
        const info=result.dossier||c;
        title.textContent=info?.contact||c?.contact||'Conversation client';
        showContext(info,id);
        dossierLink.href='#/admin/demandes?dossier='+encodeURIComponent(id)+'&onglet=echanges&retour=messages';
        dossierLink.hidden=false;
        const readonly=['echec','solde_paye','refuse'].includes(info?.statut)||(info&&Object.hasOwn(info,'email')&&!String(info.email||'').trim());
        reply.style.display=readonly?'none':'block';
        renderMessages(Array.isArray(result.messages)?result.messages:[]);
        if(readonly){const note=document.createElement('small');note.className='atelier-chat-readonly';note.textContent='Historique consultable. L’envoi n’est pas disponible pour ce dossier.';messages.append(note);}
        // Un échec du marquage ne doit pas masquer les messages déjà chargés.
        if(Array.isArray(result.messages)&&result.messages.some(m=>m.auteur==='client')){
         try{await call({action:'mark_read',id});if(sequence===openSequence)await refreshInbox()}
         catch{if(sequence===openSequence)listSummary.textContent='Échanges chargés. Le compteur de messages non lus n’a pas pu être actualisé.'}
        }
      }catch(error){if(!quiet&&sequence===openSequence&&main.isConnected)messages.textContent='Erreur de chargement : '+error.message}
    };
    let previewDialog=null;
    reply.addEventListener('submit',event=>{
      event.preventDefault();const content=input.value.trim(),files=inboxFiles.snapshot(),id=currentId;
      if(!id||(!content&&!files.length)||send.disabled||previewDialog?.open)return;
      const preview=document.createElement('dialog');preview.className='atelier-message-preview';
      preview.setAttribute('aria-label','Aperçu de la réponse');
      const heading=document.createElement('h2');heading.textContent='Réponse pour '+title.textContent;
      const copy=document.createElement('p');copy.className='atelier-preview-text';copy.textContent=content||'Pièces jointes uniquement';
      const attachments=document.createElement('p');attachments.textContent=files.map(f=>f.name).join(' · ');
      const actions=document.createElement('div');actions.className='atelier-preview-actions';
      const returnAction=document.createElement('button');returnAction.type='button';returnAction.className='btn dark small';returnAction.textContent='Revenir au brouillon';returnAction.onclick=()=>preview.close();
      const confirm=document.createElement('button');confirm.type='button';confirm.className='btn orange';confirm.textContent='Envoyer au client';
      confirm.onclick=()=>{preview.close();if(currentId===id&&main.isConnected)void sendReply(id,content);};
      actions.append(returnAction,confirm);preview.append(heading,copy,attachments,actions);
      preview.addEventListener('close',()=>preview.remove(),{once:true});
      main.append(preview);previewDialog=preview;preview.showModal();returnAction.focus();
    });
    async function sendReply(id,content){
      send.disabled=true;input.readOnly=true;inboxFiles.lock(true);sendStatus.textContent='Envoi de la réponse en cours…';
      try{
        const files=await inboxFiles.encode();
        if(currentId!==id||!main.isConnected)return;
        const result=await call({action:'chat',id,message:content,...(files.length?{files}:{})});
        drafts?.clear(draftKey(id));
        if(currentId!==id||!main.isConnected)return;
        input.value='';inboxFiles.clear();
        await openConversation(id);
        if(currentId===id)sendStatus.textContent=result.message||'Réponse enregistrée.';
      }catch(error){if(currentId===id)sendStatus.textContent='Envoi non confirmé : '+error.message+' Vérifie l’historique avant de réessayer.'}
      finally{send.disabled=false;input.readOnly=false;inboxFiles.lock(false)}
    }
    renderList();
    const requested=requestedParams.get('dossier');
    if(validDossier(requested))openConversation(requested);
    else if(inboxItems.length){messages.textContent='Sélectionne une conversation pour afficher l’historique et répondre.';}
    let polling=false;
    const updateInbox=async()=>{
      if(polling||!main.isConnected||document.visibilityState==='hidden')return;
      polling=true;
      const id=currentId,previous=inboxItems.find(c=>c.dossier_id===id)?.dernier_message;
      try{
       await refreshInbox();
       const newest=inboxItems.find(c=>c.dossier_id===id)?.dernier_message;
       if(id&&currentId===id&&newest&&newest!==previous&&layout.dataset.open==='true'&&!previewDialog?.open&&!send.disabled
          &&messages.scrollHeight-messages.scrollTop-messages.clientHeight<110)await openConversation(id,{quiet:true});
      }catch{}finally{polling=false}
    };
    const poll=setInterval(()=>{
      if(!main.isConnected){clearInterval(poll);document.removeEventListener('visibilitychange',updateInbox);return}
      updateInbox();
    },30000);
    document.addEventListener('visibilitychange',updateInbox);
    // Conversations professionnelles : source distincte, même onglet administrateur.
    const proPanel=document.createElement('section');proPanel.className='panel meca-messages-pro atelier-pro-panel';proPanel.style.cssText='margin-top:20px;padding:20px;border:1px solid #637d91;border-radius:12px';
    const proHeading=document.createElement('h2');proHeading.textContent='Conversations professionnelles';
    const proNote=document.createElement('p');proNote.className='muted';proNote.textContent='Échanges avec les garages et professionnels. Ces messages ne sont pas liés à un devis particulier.';
    const proColumns=document.createElement('div');proColumns.className='atelier-pro-columns';proColumns.style.cssText='display:grid;grid-template-columns:minmax(200px,300px) minmax(0,1fr);gap:15px';
    const proList=document.createElement('div');proList.style.cssText='display:grid;gap:9px;align-content:start';
    const proBody=document.createElement('div');proBody.style.cssText='background:#202c37;border:1px solid #5e7383;padding:15px;border-radius:11px;min-width:0';
    const proMessages=document.createElement('div');proMessages.style.cssText='display:grid;gap:10px;max-height:430px;overflow:auto;padding:9px 0';
    const proForm=document.createElement('form');proForm.style.cssText='display:grid;gap:10px;margin-top:15px';
    const proInput=document.createElement('textarea');proInput.rows=4;proInput.maxLength=3000;proInput.placeholder='Répondre au professionnel…';proInput.setAttribute('aria-label','Réponse au professionnel');
    const proSend=document.createElement('button');proSend.type='submit';proSend.className='btn orange';proSend.textContent='Envoyer la réponse au professionnel';
    const proStatus=document.createElement('p');proStatus.setAttribute('role','status');proStatus.className='muted';
    proForm.append(proInput,proSend,proStatus);proForm.hidden=true;
    proBody.append(proMessages,proForm);proColumns.append(proList,proBody);proPanel.append(showClients,proHeading,proNote,proColumns);proPanel.hidden=requestedParams.get('source')!=='pro';layout.hidden=!proPanel.hidden;main.append(proPanel);
    let selectedGarage=null,proConversations=[];
    const paintPro=()=>{
      proList.replaceChildren();
      if(!proConversations.length){const n=document.createElement('p');n.className='muted';n.textContent='Aucune conversation professionnelle pour le moment.';proList.append(n);return}
      for(const c of proConversations){
        const btn=document.createElement('button');btn.type='button';btn.className='btn dark';
        btn.style.cssText='white-space:normal;text-align:left;overflow-wrap:anywhere;padding:13px;background:'+(selectedGarage===c.garage_id?'#31475a':Number(c.non_lus||0)>0?'#174431':'#26313c');
        btn.textContent=(Number(c.non_lus||0)>0?'● NON LU · ':'✓ LU · ')+(c.nom||c.contact||'Garage Pro')+' · '+(c.total_messages||0)+' message(s)';
        btn.onclick=()=>openPro(c.garage_id);
        proList.append(btn);
      }
    };
    const openPro=async id=>{
      selectedGarage=id;paintPro();
      const c=proConversations.find(item=>item.garage_id===id);
      proMessages.replaceChildren();
      const heading=document.createElement('h3');heading.textContent=(c?.nom||'Compte professionnel')+' · '+(c?.email||'');
      proMessages.append(heading);proForm.hidden=false;proStatus.textContent='Chargement…';
      try{
        const rows=await call({action:'pro_messages',id});
        if(selectedGarage!==id)return;
        proMessages.replaceChildren(heading);
        for(const m of Array.isArray(rows)?rows:[]){
          const entry=document.createElement('article');entry.style.cssText='background:'+(m.auteur==='support'?'#244a67':'#33483c')+';padding:12px;border-radius:9px;white-space:pre-wrap;overflow-wrap:anywhere';
          const support=m.auteur==='support';
          const title=clock.header(support?'Mécascope (vous)':'Professionnel',m.cree_le,support?'Envoyé le ':'Reçu le ');
          const content=document.createElement('div');content.textContent=m.contenu||'';
          entry.append(title,content);proMessages.append(entry);
        }
        await call({action:'pro_read',id});
        const conversation=proConversations.find(item=>item.garage_id===id);
        if(conversation)conversation.non_lus=0;
        const oldPro=proInbox.find(item=>item.garage_id===id);if(oldPro)oldPro.non_lus=0;
        paintPro();
        const allUnread=inboxItems.reduce((n,c)=>n+Number(c.non_lus||0),0)+proInbox.reduce((n,c)=>n+Number(c.non_lus||0),0);
        for(const badge of document.querySelectorAll('.meca-inbox-unread-badge')){badge.textContent=allUnread?String(allUnread):'';badge.style.background=allUnread?'#e9812a':'transparent'}
        proStatus.textContent='';
      }catch(e){proStatus.textContent='Impossible de lire les messages Pro : '+e.message}
    };
    proForm.addEventListener('submit',async e=>{
      e.preventDefault();if(!selectedGarage||!proInput.value.trim())return;
      const id=selectedGarage;proSend.disabled=true;proStatus.textContent='Envoi en cours…';
      try{
        await call({action:'pro_reply',id,message:proInput.value.trim()});
        proInput.value='';await openPro(id);
        proStatus.textContent='Réponse enregistrée dans la messagerie du professionnel.';
      }catch(err){proStatus.textContent='Envoi non confirmé : '+err.message}
      finally{proSend.disabled=false}
    });
    if(proInboxError)proList.textContent='Conversations Pro indisponibles : '+proInboxError;
    else{proConversations=proInbox;paintPro();}
    return;
  }
  if(['/admin/demandes','/admin/messages'].includes(path)){
   const query=new URLSearchParams(location.hash.split('?')[1]||'');
   if(query.get('source')==='professionnel'&&/^[a-f0-9-]{36}$/i.test(query.get('dossier')||'')&&!dossiers.some(x=>x.id===query.get('dossier')))dossiers.unshift({id:query.get('dossier'),reference:'Dossier professionnel',contact:'Client professionnel',type_dossier:'professionnel',statut:'recherche'});
   const form=main.querySelector('#meca-result-form');if(!form)return;
   const compactDemandes=path==='/admin/demandes';
   const composerPanel=form.closest('section.panel');
   const select=document.createElement('select');select.id='meca-live-dossier';
   const initial=document.createElement('option');initial.value='';initial.textContent='Choisir un dossier client';select.append(initial);
   for(const row of dossiers){const option=document.createElement('option');option.value=row.id;option.textContent=row.reference+' — '+row.contact+' ('+row.statut+')';select.append(option)}
   const wrap=document.createElement('div');wrap.className='panel';wrap.append(select);
   let workspace=null,dossierIntake=null,paymentSummary=null,notesHome=null,dossierDrawer=null,photosDrawer=null,backToRequests=null,passiveToolsDrawer=null,passiveOfferStatus=null;
   const history=document.createElement('div');history.id='meca-live-history';history.style.cssText='white-space:pre-wrap;padding:12px;line-height:1.7';wrap.append(history);
   const photosPanel=document.createElement('section');photosPanel.style.cssText='margin-top:16px;padding:17px;border:1px solid #6f879b;border-radius:12px;background:#1a2936';
   const photosTitle=document.createElement('h3');photosTitle.textContent='📷 Photos envoyées par le client';
   const photosCaption=document.createElement('p');photosCaption.className='muted';photosCaption.textContent='Photos privées reçues avec les réponses aux questions. Cliquez sur une image pour l’agrandir.';
   const photosGrid=document.createElement('div');photosGrid.style.cssText='display:flex;flex-wrap:wrap;gap:14px';
   const photosStatus=document.createElement('p');photosStatus.className='muted';photosStatus.setAttribute('role','status');
   const photosReload=document.createElement('button');photosReload.type='button';photosReload.className='btn dark small';photosReload.textContent='↻ Actualiser les photos';photosReload.style.margin='10px 0';
   photosPanel.append(photosTitle,photosCaption,photosReload,photosGrid,photosStatus);history.after(photosPanel);
   let photosRequest=0;
   async function loadQuestionPhotos(){
     const id=select.value,stamp=++photosRequest;photosGrid.replaceChildren();
     if(!id){photosPanel.hidden=true;return}
     photosPanel.hidden=false;photosStatus.textContent='Chargement des photos…';
     try{
       const r=await call({action:'question_photos',id});
       if(stamp!==photosRequest||select.value!==id)return;
       const photos=Array.isArray(r.photos)?r.photos:[];
       photosStatus.textContent=photos.length?photos.length+' photo(s) reçue(s) pour ce dossier. Liens privés temporaires.':'Aucune photo reçue pour ce dossier.';
       photos.forEach((p,i)=>{
         if(typeof p.url!=='string'||!p.url.startsWith('https://'))return;
         const link=document.createElement('a');link.href=p.url;link.target='_blank';link.rel='noopener noreferrer';link.style.cssText='display:flex;flex-direction:column;gap:7px;max-width:170px;text-decoration:none;color:#f4c38e';
         const img=document.createElement('img');img.src=p.url;img.alt='Photo du client '+(i+1);img.loading='lazy';img.style.cssText='width:155px;height:120px;object-fit:cover;border:1px solid #dfaa61;border-radius:9px;background:#edf2f6';
         const label=document.createElement('small');label.textContent='Photo '+(i+1)+(p.cree_le?' · '+new Date(p.cree_le).toLocaleDateString('fr-FR'):'');
         link.append(img,label);photosGrid.append(link);
       });
     }catch(e){if(stamp===photosRequest)photosStatus.textContent='Photos indisponibles : '+e.message}
   }
   photosReload.onclick=loadQuestionPhotos;
   // La fiche doit être hors du panneau de compte rendu, qui reste masqué avant paiement.
   if(compactDemandes&&composerPanel)composerPanel.before(wrap);
   else form.before(wrap);
   if(compactDemandes){
    wrap.hidden=true;wrap.style.display='none';
    if(composerPanel){composerPanel.hidden=true;composerPanel.style.display='none'}
    const params=new URLSearchParams(location.hash.split('?')[1]||'');
    const fromClients=passiveDossier||['passifs','clients'].includes(params.get('retour'));
    const directLink=validDossier(params.get('dossier'));
    const fromInvoices=params.get('retour')==='factures';
    const fromMessages=params.get('retour')==='messages';
    const returnFilters=new URLSearchParams();
    for(const [url,key] of [['filtre','rfiltre'],['kind','rkind']])if(/^[a-z0-9_]{1,42}$/.test(params.get(key)||''))returnFilters.set(url,params.get(key));
    const returnInvoice=validDossier(params.get('facture'))?'?facture='+encodeURIComponent(params.get('facture')):'';
    const close=document.createElement('button');close.type='button';close.className='btn dark small';close.textContent=fromMessages?'← Revenir aux messages':fromInvoices?'← Revenir à Facture':fromClients?'← Revenir aux clients':'← Fermer le dossier et revenir aux demandes';
    close.style.cssText='margin-bottom:12px';
    close.onclick=()=>{
      if(fromMessages){location.hash='#/admin/messages?dossier='+encodeURIComponent(params.get('dossier'));return;}
      if(fromInvoices){location.hash='#/admin/factures'+returnInvoice;return;}
      if(fromClients){location.hash='#/admin/clients';return;}
      if(directLink){location.hash='#/admin/demandes'+(returnFilters.size?'?'+returnFilters:'');return;}
      select.value='';select.dispatchEvent(new Event('change'));
      wrap.hidden=true;wrap.style.display='none';
      if(composerPanel){composerPanel.hidden=true;composerPanel.style.display='none'}
      main.querySelector('#list-content')?.scrollIntoView?.({block:'start',behavior:'smooth'});
    };
    backToRequests=close;wrap.prepend(close);
   }
   // Clôture administrative : archive les demandes sans réponse, sans supprimer l'historique.
   const closeDossierButton=document.createElement('button');
   closeDossierButton.type='button';closeDossierButton.className='btn danger';
   closeDossierButton.textContent='Clôturer le dossier';closeDossierButton.hidden=true;
   closeDossierButton.style.cssText='margin:12px 0;display:none';
   const closeDossierInfo=document.createElement('p');closeDossierInfo.setAttribute('role','status');closeDossierInfo.className='muted';closeDossierInfo.hidden=true;
   select.after(closeDossierButton,closeDossierInfo);
   function updateCloseDossierButton(){
     const dossier=dossiers.find(x=>x.id===select.value);
     const allowed=!!dossier&&!dossier.cloture_admin_le&&!dossier.initial_paid_at&&!dossier.solde_paid_at
       &&!dossier.initial_session&&dossier.devis_decision!=='accepte'&&['deposee','devis_envoye','annulee'].includes(dossier.statut);
     closeDossierButton.hidden=!allowed;closeDossierButton.style.display=allowed?'inline-flex':'none';
     closeDossierInfo.hidden=!!allowed||!dossier;
     if(dossier&&!allowed)closeDossierInfo.textContent='Clôture administrative indisponible pour un dossier accepté ou payé. Conservez le suivi des paiements et utilisez la clôture de recherche adaptée.';
   }
   closeDossierButton.onclick=async()=>{
     const dossier=dossiers.find(x=>x.id===select.value);
     if(!dossier||closeDossierButton.disabled)return;
     if(!confirm('Clôturer le dossier '+(dossier.reference||'')+' ? Il disparaîtra des demandes actives, des suivis et des relances. Son historique et les paiements éventuels seront conservés.'))return;
     const reason=prompt('Motif de clôture (conservé dans l’historique administratif) :','Sans réponse du client');
     if(reason===null)return;
     if(!reason.trim()){closeDossierInfo.hidden=false;closeDossierInfo.textContent='Précisez un motif pour clôturer le dossier.';return}
     closeDossierButton.disabled=true;closeDossierInfo.hidden=false;closeDossierInfo.textContent='Clôture du dossier…';
     try{
       await call({action:'close_dossier',id:dossier.id,type:'unitaire',reason:reason.trim()});
       select.value='';wrap.hidden=true;wrap.style.display='none';
       if(composerPanel){composerPanel.hidden=true;composerPanel.style.display='none'}
       await syncDemandesAfterAction('');
       closeDossierInfo.textContent='Dossier archivé. Les relances et compteurs actifs ont été actualisés.';
       main.querySelector('#list-content')?.scrollIntoView?.({block:'start',behavior:'smooth'});
     }catch(e){closeDossierInfo.textContent='Clôture non effectuée : '+e.message}
     finally{closeDossierButton.disabled=false;updateCloseDossierButton()}
   };
   // Registre des dossiers réels : visible immédiatement, même sans sélection.
   const registry=document.createElement('section');
   registry.className='panel meca-dossiers-registry';
   const heading=document.createElement('h2');heading.textContent='Dossiers clients à traiter ('+dossiers.length+')';registry.append(heading);
   const helper=document.createElement('p');helper.className='muted';helper.textContent='Sélectionnez un dossier pour consulter le client, le véhicule et préparer sa réponse.';registry.append(helper);
   const list=document.createElement('div');list.style.cssText='display:grid;gap:10px';registry.append(list);
   const detail=document.createElement('div');detail.className='panel';detail.style.cssText='margin-top:14px;white-space:pre-wrap;line-height:1.7';detail.textContent='Sélectionnez un dossier pour afficher ses informations.';registry.append(detail);
   if(compactDemandes){registry.hidden=true;registry.style.display='none';wrap.insertBefore(detail,wrap.firstChild);detail.hidden=true}
   const deliveryBox=document.createElement('section');deliveryBox.className='panel meca-devis-delivery';
   deliveryBox.style.cssText='margin:12px 0;padding:16px;border:1px solid #6d879b;border-radius:12px;min-width:0;overflow-wrap:break-word';
   const deliveryHeader=document.createElement('h3');deliveryHeader.textContent='Suivi du devis envoyé au client';
   const deliveryLines=document.createElement('div');deliveryLines.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;margin-top:12px';
   const deliveryNote=document.createElement('small');deliveryNote.className='muted';
   deliveryNote.textContent='« Délivré » signifie accepté par la messagerie du destinataire. Le signal Resend ne prouve pas une lecture humaine. Sans suivi actif au moment de l’envoi ou si les images sont bloquées, la lecture reste inconnue. La consultation de la page est suivie séparément.';
   deliveryBox.append(deliveryHeader,deliveryLines,deliveryNote);
   detail.after(deliveryBox);deliveryBox.hidden=true;

   // Suivi bancaire exclusivement dans la fiche d'un dossier sélectionné.
   const bankPanel=document.createElement('section');bankPanel.className='panel meca-dossier-empreinte';
   bankPanel.style.cssText='padding:16px;margin:12px 0;border:1px solid #b78a50;border-radius:12px;background:#1a2631';
   bankPanel.hidden=true;deliveryBox.after(bankPanel);
   let bankSeq=0, bankSnapshot=null;
   function refreshSelectedPaymentSummary(row){
     if(!row||workspace?.active()!=='payments')return;
     const ledger=bankSnapshot?.id===row.id?{...row,...bankSnapshot}:row;
     paymentSummary?.open(ledger);
   }
   const bankCall=async payload=>{
     const response=await fetch('/api/empreinte',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'});
     const body=await response.json().catch(()=>({}));
     if(!response.ok)throw Error(body.message||'Suivi empreinte indisponible');
     return body;
   };
   async function refreshBankForDossier(row){
     const seq=++bankSeq;
     bankPanel.hidden=true;bankPanel.replaceChildren();
     if(!compactDemandes||!row)return;
     if(isNonPartIntake(row))return;
     const exact=await bankCall({action:'status',id:row.id}).catch(()=>null);
     if(seq!==bankSeq||select.value!==row.id)return;
     if(exact?.id===row.id&&exact.modePaiement==='paiement_direct'){
       row.mode_paiement='paiement_direct';
       row.remboursementConfirme=exact.remboursementConfirme;
       row.remboursementEnCours=exact.remboursementEnCours;
       refreshSelectedPaymentSummary(row);
       bankPanel.hidden=false;
       const h=document.createElement('h3');h.textContent='Paiement de la recherche de pièce';
       const info=document.createElement('p');info.setAttribute('role','status');
       info.textContent=exact.remboursementConfirme?'Remboursement intégral confirmé.':exact.remboursementEnCours?'Remboursement demandé, en attente de confirmation Stripe.':exact.payee?'Paiement confirmé : '+eur(exact.prixCentimes||0)+'.':'Aucun paiement confirmé.';
       bankPanel.append(h,info);
       if(exact.payee&&!exact.remboursementConfirme&&!exact.remboursementEnCours&&exact.statut==='acompte_paye'){
        const button=document.createElement('button');button.type='button';button.className='btn dark';button.textContent='Clôturer sans résultat et rembourser intégralement';
        button.onclick=async()=>{
         const reason=prompt('Motif détaillé (15 caractères minimum) :','Aucune pièce conforme trouvée dans le délai convenu.');
         if(reason===null)return;
         if(reason.trim().length<15||reason.trim().length>1200){info.textContent='Renseignez un motif de 15 à 1 200 caractères.';return;}
         if(!confirm('Confirmer le remboursement intégral de '+eur(exact.prixCentimes||0)+' sur le moyen de paiement du client ?'))return;
         button.disabled=true;
         try{
          const result=await bankCall({action:'refund_failed_quote',id:row.id,raisonEchec:reason.trim(),confirmerRemboursement:true});
          if(seq!==bankSeq||select.value!==row.id)return;
          if(result.ok!==true)throw Error('Remboursement non confirmé.');
          await refreshBankForDossier(row);
          if(select.value===row.id&&result.pending)bankPanel.append(document.createTextNode('Stripe n’a pas encore confirmé le remboursement.'));
         }catch(e){if(select.value===row.id){info.textContent=e.message;button.disabled=false;}}
        };
        bankPanel.append(button);
       }
       return;
     }
     if(row.mode_paiement==='paiement_direct')return;
     const data=await bankCall({action:'list'});
     if(seq!==bankSeq||select.value!==row.id)return;
     const record=Array.isArray(data.dossiers)?data.dossiers.find(x=>x.id===row.id):null;
     if(!record)return;
     bankSnapshot=record;
     refreshSelectedPaymentSummary(row);
     bankPanel.hidden=false;
     const heading=document.createElement('h3');heading.textContent='Empreinte bancaire — suivi de ce dossier';
     const info=document.createElement('p');
     const state=record.mode_paiement==='acompte_solde'?'Ancien devis à convertir':record.empreinte_statut||'Autorisation non enregistrée';
     info.textContent='Dossier '+record.reference+' · '+state+' · '+eur(record.empreinte_montant_centimes||0)+' · Fin de recherche : '+(record.recherche_fin_max_le?new Date(record.recherche_fin_max_le).toLocaleString('fr-FR'):'non démarrée');
     const actions=document.createElement('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px';
     bankPanel.append(heading,info,actions);
     let confirmationReservation=null;
     if(record.reservation_option===true){
       if(!record.resultat_verifie_le&&record.empreinte_statut==='autorisee'){
         const label=document.createElement('label');
         confirmationReservation=document.createElement('input');confirmationReservation.type='checkbox';
         label.append(confirmationReservation,document.createTextNode(' Réservation effectivement confirmée par le fournisseur (décocher si non confirmée ou incertaine).'));
         bankPanel.insertBefore(label,actions);
       }else{
         const note=document.createElement('p');note.textContent=record.reservation_validee===true?'Réservation fournisseur confirmée.':'Réservation fournisseur non confirmée : supplément non dû.';
         bankPanel.insertBefore(note,actions);
       }
     }
     let confirmationExpress=null;
     if(['24h','48h'].includes(record.express_option)){
       const label=document.createElement('label');
       if(!record.resultat_verifie_le&&record.empreinte_statut==='autorisee'){
         confirmationExpress=document.createElement('input');confirmationExpress.type='checkbox';
         label.append(confirmationExpress,document.createTextNode(' Offre conforme vérifiée dans le délai Express convenu (laisser décoché en cas de retard ou de doute).'));
       }else{
         label.textContent=record.express_validee===true?'Délai Express confirmé.':'Supplément Express non confirmé : aucun débit de ce supplément.';
       }
       bankPanel.insertBefore(label,actions);
     }
     let confirmationPerimetre=null, confirmationLivraison=null;
     if(record.humainV2){
       if(!record.resultat_verifie_le&&record.empreinte_statut==='autorisee'&&!record.resultat_refuse_client_le){
         const scope=document.createElement('label');
         confirmationPerimetre=document.createElement('input');confirmationPerimetre.type='checkbox';
         scope.append(confirmationPerimetre,document.createTextNode(' La pièce correspond au véhicule, à la pièce recherchée et à tous les critères convenus avec le client.'));
         bankPanel.insertBefore(scope,actions);
         if(record.livraisonSouhaitee){
           const label=document.createElement('label');
           confirmationLivraison=document.createElement('input');confirmationLivraison.type='checkbox';
           label.append(confirmationLivraison,document.createTextNode(' Gestion de livraison effectivement organisée et confirmée (+20 €). Ne pas cocher pour une simple demande.'));
           bankPanel.insertBefore(label,actions);
         }
       }else if(record.livraisonSouhaitee){
         const note=document.createElement('p');note.textContent=record.livraisonConfirmee?'Gestion de livraison confirmée.':'Gestion de livraison non confirmée : supplément non dû.';
         bankPanel.insertBefore(note,actions);
       }
     }
     const notice=message=>{const p=document.createElement('p');p.textContent=message;p.style.color='#ffd7a0';bankPanel.append(p)};
     const button=(label,payload,question,prepare)=>{
       const btn=document.createElement('button');btn.type='button';btn.className='btn dark small';btn.textContent=label;
       btn.onclick=async()=>{
         if(question&&!confirm(question))return;
         let details={};
         if(prepare){details=prepare();if(!details)return}
         btn.disabled=true;
         try{await bankCall({action:payload,id:record.id,...details});await refreshBankForDossier(row)}
         catch(error){alert(error.message);btn.disabled=false}
       };
       actions.append(btn);
     };
     if(record.mode_paiement==='acompte_solde'){
       notice('Ancien devis : paiement initial bloqué. La conversion nécessite de renvoyer une proposition avec empreinte bancaire.');
       button('Convertir le devis en empreinte','convert','Convertir cet ancien devis sans prélever le client ? Vous devrez envoyer une nouvelle proposition.');
       return;
     }
     if(record.empreinte_statut==='autorisee'&&!record.resultat_verifie_le&&(!record.humainV2||!record.resultat_refuse_client_le)){
       button('Vérifier la pièce trouvée','verify','Vérification complète de la pièce et du fournisseur effectuée ?',()=>{
         if(record.humainV2&&!confirmationPerimetre?.checked){notice('Vérifiez et confirmez la correspondance avec les critères convenus.');return null;}
         const verificationNote=prompt('Justification interne : compatibilité, disponibilité, prix et budget :');
         if(!verificationNote||verificationNote.trim().length<15)return null;
         const clientSummary=prompt('Résumé pour le client (minimum 35 caractères) : référence, compatibilité, état, prix et disponibilité, sans coordonnées fournisseur :');
         if(!clientSummary||clientSummary.trim().length<35)return null;
         return {verificationNote,clientSummary,compatibilityVerified:true,stockVerified:true,priceVerified:true,withinApprovedBudget:true,...(confirmationReservation?{reservationConfirmed:confirmationReservation.checked}:{}),...(confirmationExpress?{expressEligible:confirmationExpress.checked}:{}),...(record.humainV2?{scopeVerified:confirmationPerimetre?.checked===true,deliveryConfirmed:confirmationLivraison?.checked===true}:{})};
       });
     }
     if(record.humainV2&&record.empreinte_statut==='autorisee'&&record.resultat_verifie_le&&!record.resultat_refuse_client_le){
       const montant=Number.isSafeInteger(record.resultatMontantCentimes)?eur(record.resultatMontantCentimes):null;
       if(montant)notice('Montant exact de la prestation et des options dues : '+montant+'.');
       button(record.resultat_validation_envoyee_le?'Renvoyer l’avis de résultat':'Informer le client du résultat et du montant','request_validation','Envoyer l’avis de résultat et le montant exact, sans aucun débit ?');
       if(record.captureLancee)notice('Capture déjà lancée. Vérifiez le statut Stripe avant toute autre action.');
       else if(record.devis_email_envoye_le&&record.resultat_validation_envoyee_le&&montant)
         button('Encaisser la prestation : '+montant,'capture','Débiter '+montant+' pour cette prestation conforme, après notification du client et sans contestation enregistrée ?');
       else notice('Aucun encaissement avant l’envoi du récapitulatif d’autorisation et de l’avis de résultat.');
     }
     if(!record.humainV2&&record.empreinte_statut==='autorisee'&&record.resultat_verifie_le&&!record.resultat_accepte_client_le&&!record.resultat_refuse_client_le){
       notice('La capture reste impossible tant que le client n’a pas validé la pièce proposée.');
       button(record.resultat_validation_envoyee_le?'Renvoyer le lien de validation':'Demander validation de la pièce','request_validation','Envoyer au client le résumé de la pièce pour qu’il l’accepte ou la refuse ?');
     }
     if(!record.humainV2&&record.empreinte_statut==='autorisee'&&record.resultat_verifie_le&&record.resultat_accepte_client_le&&!record.resultat_refuse_client_le){
       notice('Accord explicite du client enregistré. Vérifiez le montant avant capture.');
       button('Capturer après accord du client','capture','Débiter réellement la prestation acceptée par le client dans Stripe ?');
     }
     if(record.resultat_refuse_client_le){
       if(record.humainV2)notice((record.objectionType==='retractation'?'Rétractation enregistrée':'Non-conformité signalée')+' : aucune nouvelle capture autorisée.'+(record.objectionMotif?' Motif : '+record.objectionMotif:''));
       else notice('Pièce refusée : aucun paiement autorisé.');
     }
     if(record.empreinte_statut==='capturee')button('Informer le client après paiement','notify','Informer le client sans divulguer les coordonnées fournisseur ?');
     if(['autorisee','en_attente','renouvellement_requis'].includes(record.empreinte_statut))
       button('Annuler l’empreinte','cancel','Annuler l’autorisation bancaire de ce dossier ?');
   }

   let deliveryRequest=0;
   function renderDelivery(row){
     deliveryBox.hidden=!row||!row.devis_email_envoye_le;
     if(deliveryBox.hidden)return;
     deliveryLines.replaceChildren();
     const format=stamp=>stamp?clock.format(stamp):'';
     const item=(label,content,color)=>{
       const card=document.createElement('div');card.style.cssText='padding:11px;border:1px solid #51687b;border-radius:9px;background:#202e3c;min-width:0';
       const head=document.createElement('div');head.style.cssText='font-weight:650;font-size:13px;color:#d2e0eb';head.textContent=label;
       const value=document.createElement('div');value.style.cssText='font-size:13px;line-height:1.5;margin-top:6px;color:'+(color||'#f2f4f6');value.textContent=content;card.append(head,value);deliveryLines.append(card);
     };
     item('1 · Accepté par Resend',format(row.devis_email_envoye_le)||'Envoi non confirmé','#e7f0ff');
     const verified=row.mecaTrackingEvenementsVerifies===true;
     item('2 · E-mail délivré',verified&&row.devis_email_delivre_confirme?'✓ Accepté par la messagerie du client'+(row.devis_email_delivre_le?' · '+format(row.devis_email_delivre_le):' · heure exacte indisponible'):verified?'En attente de confirmation Resend':'Vérification en cours',verified&&row.devis_email_delivre_confirme?'#a4e9b6':'#f7cf94');
     item('3 · E-mail ouvert (signal Resend)',verified&&row.devis_email_ouverture_detectee_le?'Signal à '+format(row.devis_email_ouverture_detectee_le)+' · ne prouve pas une lecture':verified&&row.ouverture_sans_date?'Ouverture signalée · heure indisponible':verified?'Ouverture non mesurée ou non détectée':'Vérification en cours',verified&&row.devis_email_ouverture_detectee_le?'#a4e9b6':'#f7cf94');
     item('4 · Première consultation du devis en ligne',row.devis_page_consultee_le?'✓ '+format(row.devis_page_consultee_le):'Aucune consultation enregistrée',row.devis_page_consultee_le?'#a4e9b6':'#f7cf94');
     const phone=row.details?._meca_devis_reponse_telephone;
     const viaPhone=phone?.version===Number(row.devis_version||1)&&phone?.decision===row.devis_decision;
     const answer=viaPhone?(phone.decision==='accepte'?'Accord par téléphone':'Refus par téléphone')+' · Noté le '+format(phone.enregistre_le):row.revision_demandee_le?'Révision demandée · '+format(row.revision_demandee_le):row.devis_decision==='accepte'?'Devis accepté'+(row.devis_accepte_le?' · '+format(row.devis_accepte_le):''):row.devis_decision==='refuse'?'Devis refusé'+(row.devis_refuse_le?' · '+format(row.devis_refuse_le):''):row.initial_paid_at?'Acompte réglé':'Réponse en attente';
     item('5 · Décision du client (heure de Paris)',answer,row.devis_decision==='accepte'?'#a4e9b6':'#f7cf94');
   }
   async function refreshDelivery(row){
     const seq=++deliveryRequest;
     renderDelivery(row);
     if(!row||!(row.devis_email_resend_id||row.devis_email_envoye_le))return;
     try{
       const data=await call({action:'email_tracking',id:row.id});
       if(seq!==deliveryRequest||select.value!==row.id||!data?.ok)return;
       Object.assign(row,{
         mecaTrackingEvenementsVerifies:true,devis_email_envoye_le:data.devis_email_envoye_le,ouverture_sans_date:data.ouverture_sans_date===true,
         devis_email_delivre_confirme:data.devis_email_delivre_confirme,
         devis_email_delivre_le:data.devis_email_delivre_le,
         devis_email_delivre_verifie_le:data.devis_email_delivre_verifie_le,
         devis_email_ouverture_detectee_le:data.devis_email_ouverture_detectee_le,
         devis_page_consultee_le:data.devis_page_consultee_le,
         devis_page_consultations:data.devis_page_consultations,
         devis_decision:data.devis_decision,devis_accepte_le:data.devis_accepte_le,devis_refuse_le:data.devis_refuse_le
       });
       renderDelivery(row);
       if(data.trackingWarning){
         deliveryNote.textContent='Suivi Resend en attente : '+data.trackingWarning+' Les événements confirmés précédemment restent affichés.';
       }else{
         deliveryNote.textContent='Heures affichées à Paris. La livraison signifie que la messagerie a accepté l’e-mail. Aucun signal d’ouverture ou de consultation ne prouve que le devis a été lu.';
       }
     }catch(e){
       deliveryNote.textContent='Impossible de rafraîchir Resend : '+(e?.message||'erreur de connexion')+'. Le dernier état confirmé reste affiché.';
     }
   }
   // Tant que la fiche est ouverte, revérifier Resend régulièrement sans recharger la page.
   const deliveryTimer=setInterval(()=>{
     if(!main.isConnected){clearInterval(deliveryTimer);return}
     if(document.visibilityState!=='visible'||!select.value)return;
     const row=dossiers.find(x=>x.id===select.value);
     if(row&&row.devis_email_resend_id)refreshDelivery(row).catch(()=>{});
   },25000);
   const fields=[['Type de véhicule','vehicleType'],['Marque','brand'],['Modèle','model'],['Année','year'],['Motorisation','engine'],['Carburant','fuel'],['Boîte','gearbox'],['Finition','trim'],['Pièce recherchée','part'],['Référence de pièce','ref'],['VIN','vin'],['Budget maximum d’achat de la pièce','budget'],['Remarques','notes'],['Mode de récupération (delivery=livraison, pickup=retrait, both=les deux)','recoveryMethod'],['Origine autorisée (france/europe/world)','sourceRegion'],['Ville de retrait','pickupCity'],['Rayon de retrait en km','pickupRadiusKm']];
   function isDirectPart(row,offre=row?.offre){
    return !!row&&!isNonPartIntake(row)&&(row.mode_paiement==='paiement_direct'||
     (row.statut==='deposee'&&!row.mode_paiement&&!row.details?._meca_human_hold_v1&&offre!=='web_mondiale'));
   }
   function directPartTerms(price){return 'Après acceptation du devis, vous réglez '+price+' sur Stripe. Si aucune pièce conforme n’est trouvée dans le délai convenu, les frais de recherche sont intégralement remboursés. La pièce n’est pas comprise.'}
   function isVehicleIntake(row){return kindOf(row)==='vehicle'}
   function isInspectionIntake(row){return kindOf(row)==='inspection'}
   function isNonPartIntake(row){return kindOf(row)!=='part'}
   function showDossier(row){
     if(!row){detail.textContent='Sélectionnez un dossier.';if(dossierIntake)detail.hidden=true;return}
     const lines=['DOSSIER '+(row.reference||row.id),...(row.factures_reglees>0?['Facturation : '+eur(row.factures_reglees_centimes)+' réglés'+(row.derniere_facture_reglee_reference?' · '+row.derniere_facture_reglee_reference:'')]:[]),'Statut : '+(row.statut==='refuse'?'Devis refusé — nouvelle proposition possible':row.statut||'—')+(row.statut==='devis_envoye'&&row.devis_decision==='accepte'?' (devis accepté, paiement initial attendu)':''),'Client : '+(row.contact||'—'),'E-mail : '+(row.email||'—'),'Créé le : '+(row.cree_le?new Date(row.cree_le).toLocaleString('fr-FR'):'—'),'Type : '+(row.garage_id||row.type_dossier==='professionnel'?'Professionnel — recherche à l’unité':'Particulier')];
     lines.push('Priorité déclarée : '+(row.urgent?'🚨 URGENTE — examiner dès que possible (Express à proposer seulement dans le devis)':'Normale'));
     lines.push('Téléphone : '+(String(row.telephone||'').trim()||'NON COMMUNIQUÉ — à demander au client'));
     const budget=String(row.details?.budget??'').trim();
     if(!budget)lines.push('Règle de réussite : une offre fournisseur compatible, disponible et au prix vérifié peut valider la recherche quel que soit le prix de la pièce, sans obligation d’achat.');
     lines.push('Budget maximum de la pièce : '+(budget?budget:'NON INDIQUÉ — pas de plafond communiqué ; prix fournisseur sans limite contractuelle si offre qualifiée (aucun achat sans accord)'));
     for(const [label,key] of fields){if(key==='budget')continue;const v=row.details?.[key];if(v!==null&&v!==undefined&&String(v).trim())lines.push(label+' : '+String(v))}
     if(dossierIntake){detail.replaceChildren();detail.hidden=!row.initial_paid_at;}
     else detail.textContent=lines.join('\n');
     if(path==='/admin/demandes'&&row.initial_paid_at&&!isNonPartIntake(row)){
       const supplierPanel=document.createElement('section');
       supplierPanel.className='meca-dossier-fournisseurs-payes';
       supplierPanel.style.cssText='white-space:normal;margin-top:17px;padding:17px;border:1px solid #587b91;border-radius:12px;background:#192937';
       const heading=document.createElement('h3');heading.textContent='Fournisseurs adaptés à ce dossier — acompte confirmé';
       const info=document.createElement('p');info.className='muted';info.textContent='Seuls les fournisseurs correspondant au type de véhicule demandé sont présentés ici. Le répertoire complet et le journal des contacts restent dans Fournisseurs.';
       const suppliers=document.createElement('div');suppliers.textContent='Recherche des fournisseurs correspondants…';
       const link=document.createElement('button');link.type='button';link.className='btn dark small';link.textContent='Ouvrir la gestion des fournisseurs';link.style.marginTop='12px';
       link.onclick=()=>{location.hash='#/admin/fournisseurs?dossier='+encodeURIComponent(row.id)};
       supplierPanel.append(heading,info,suppliers,link);detail.append(supplierPanel);
       const selectedId=row.id;
       (async()=>{
         try{
           const result=await fetch('/api/fournisseurs',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'list',dossier:selectedId,type:'particulier'})});
           const payload=await result.json().catch(()=>({}));
           if(select.value!==selectedId||!supplierPanel.isConnected)return;
           if(!result.ok)throw Error(payload.message||'Fournisseurs momentanément indisponibles');
           const data=payload.result||{},entries=Array.isArray(data.fournisseurs)?data.fournisseurs:[];
           suppliers.replaceChildren();
           const summary=document.createElement('p');summary.textContent=entries.length+' fournisseur(s) correspondant à '+(data.categorie_dossier||'la catégorie du véhicule');
           suppliers.append(summary);
           for(const item of entries){
             const line=document.createElement('article');line.style.cssText='margin:9px 0;padding:11px;background:#233745;border:1px solid #496477;border-radius:9px';
             const name=document.createElement('strong');name.textContent=item.nom||'Fournisseur';
             line.append(name);
             const contact=document.createElement('div');contact.style.cssText='font-size:13px;margin-top:6px;overflow-wrap:anywhere';contact.textContent=[item.pays,item.telephone,item.email].filter(Boolean).join(' · ');
             line.append(contact);
             suppliers.append(line);
           }
           if(!entries.length){const empty=document.createElement('p');empty.textContent='Aucun fournisseur enregistré pour cette catégorie. Consultez Fournisseurs pour enrichir le répertoire.';suppliers.append(empty)}
         }catch(e){if(select.value===selectedId&&supplierPanel.isConnected)suppliers.textContent=e.message}
       })();
     }
   }
   for(const row of dossiers){
     const button=document.createElement('button');button.type='button';button.className='btn dark small';button.style.cssText='text-align:left;white-space:normal;line-height:1.5;padding:12px';
     if(row.urgent){button.style.border='2px solid #f19b41';button.style.background='linear-gradient(100deg,#42251b,#29221c)';}
     button.textContent=(row.urgent?'🚨 URGENT · ':'')+(row.reference||'Dossier')+' · '+(row.contact||'Client')+' · '+(row.details?.brand||'')+' '+(row.details?.model||'')+' · '+(row.statut||'—');
     button.onclick=()=>{select.value=row.id;select.dispatchEvent(new Event('change'));detail.scrollIntoView?.({block:'nearest',behavior:'smooth'})};
     list.append(button);
   }
   if(!dossiers.length){const empty=document.createElement('p');empty.textContent='Aucun dossier reçu pour le moment.';list.append(empty)}
   if(!passiveDossier)wrap.before(registry);
   if(path==='/admin/messages'){
    registry.querySelector('h2').textContent='Boîte de réception · '+inbox.length+' conversation(s)';
    detail.hidden=true;
    if(composerPanel){composerPanel.hidden=true;composerPanel.style.display='none'}
    helper.textContent='En orange : le dernier message provient du client et attend votre réponse. Un message reste à traiter même après lecture, jusqu’à ce que vous répondiez.';
    list.replaceChildren();
    select.replaceChildren(new Option('Choisir une conversation client',''));
    for(const c of inbox){
      select.add(new Option(c.reference+' — '+c.contact,c.dossier_id));
      if(!dossiers.some(x=>x.id===c.dossier_id)){
        dossiers.push({id:c.dossier_id,reference:c.reference,contact:c.contact,email:c.email,statut:c.statut,details:{}});
      }
      const needsReply=c.dernier_auteur==='client';
      const card=document.createElement('button');card.type='button';card.className='btn dark small meca-inbox-conversation';card.dataset.dossier=c.dossier_id;
      card.style.cssText='text-align:left;display:flex;gap:14px;align-items:center;width:100%;padding:16px;border-radius:12px;white-space:normal;border:2px solid '+(needsReply?'#ffa23c':'#4b6279')+';background:'+(needsReply?'#4a2c1b':'#1d2b38')+';color:white';
      const body=document.createElement('div');body.style.cssText='flex:1;min-width:0';
      const title=document.createElement('strong');title.textContent=(c.non_lus?'● NON LU · ':needsReply?'● À TRAITER · ':'')+c.reference+' — '+c.contact;
      const excerpt=document.createElement('div');excerpt.textContent=c.extrait||'Message disponible';excerpt.style.cssText='font-weight:normal;opacity:.92;margin:7px 0;overflow-wrap:anywhere';
      const time=clock.time(c.dernier_message,'Dernier message : ');
      body.append(title,excerpt,time);card.append(body);
      if(Number(c.non_lus)>0){const unread=document.createElement('strong');unread.textContent=String(c.non_lus)+' nouveau(x)';unread.style.cssText='background:#f5a142;border-radius:15px;padding:6px 10px;color:#1b1b1b';card.append(unread)}
      card.onclick=()=>{select.value=c.dossier_id;select.dispatchEvent(new Event('change'));wrap.scrollIntoView?.({block:'start',behavior:'smooth'})};
      list.append(card);
    }
    if(!inbox.length){const empty=document.createElement('p');empty.textContent='Aucune conversation client pour le moment.';list.append(empty)}
    wrap.style.cssText='margin:16px 0;border:2px solid #6884a3;padding:18px;background:#1a2530';
    wrap.hidden=true;
    registry.append(wrap);
   }

   // Conversation = historique + une proposition prête à envoyer, sans plusieurs formulaires redondants.
   const assessmentPanel=document.createElement('section');assessmentPanel.className='panel';assessmentPanel.style.cssText='border:1px solid #be945a;padding:17px;margin:10px 0 14px';
   if(path==='/admin/messages')assessmentPanel.hidden=true;
   const assessmentTitle=document.createElement('h3');assessmentTitle.textContent='Recherche et vérification technique de la pièce';
   const assessmentBody=document.createElement('div');assessmentBody.style.cssText='white-space:pre-wrap;line-height:1.65';
   // La formule est maintenant choisie par le client : ne plus présenter la recommandation commerciale.
   assessmentBody.hidden=path==='/admin/demandes';
   assessmentPanel.append(assessmentTitle,assessmentBody);
   const estimateBox=document.createElement('section');estimateBox.className='meca-estimation-prix-piece';
   estimateBox.style.cssText='margin-top:12px;padding:15px;border:1px solid #607993;background:#172536;border-radius:11px;overflow-wrap:anywhere;width:100%;box-sizing:border-box;min-width:0';
   const estimateHeader=document.createElement('h4');estimateHeader.textContent='🔎 Mécascope 2.0 — moteur commun au site public et à l’administration';estimateHeader.style.cssText='margin:0 0 8px;color:#f1d6af;font-size:17px';
   const estimateText=document.createElement('div');estimateText.setAttribute('role','status');estimateText.textContent='Sélectionnez un dossier puis lancez la recherche multisources.';
   estimateText.style.cssText='white-space:pre-wrap;line-height:1.6;font-size:14px';
   const estimateSources=document.createElement('div');estimateSources.style.cssText='display:block;width:100%;min-width:0;margin-top:10px';
   const estimateFooter=document.createElement('p');estimateFooter.className='muted';
   estimateFooter.style.cssText='font-size:12px;line-height:1.5;margin:12px 0 4px';
   estimateFooter.textContent='Estimation indicative basée sur des prix PUBLICS demandés, pas des ventes confirmées. Pièce seule, hors main-d’œuvre et hors prestation Mécascope. Compatibilité, état et prix réel à vérifier.';
   const estimateRefresh=document.createElement('button');estimateRefresh.type='button';estimateRefresh.className='btn orange';estimateRefresh.textContent='Lancer la recherche de la pièce';
   estimateRefresh.style.cssText='margin-top:10px;max-width:100%;white-space:normal';
   const estimateButtons=document.createElement('div');estimateButtons.className='meca-estimate-actions';
   estimateButtons.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start;margin:0 0 14px';estimateButtons.append(estimateRefresh);
   const searchScope=document.createElement('select');searchScope.setAttribute('aria-label','Périmètre de recherche');
   for(const [value,caption] of [['','Zone du dossier'],['france','France'],['monde','Monde']])searchScope.add(new Option(caption,value));
   const originalSearch=document.createElement('button');originalSearch.type='button';originalSearch.className='btn dark';originalSearch.textContent='Voir le résultat Web d’origine';originalSearch.hidden=true;
   const parity=document.createElement('div');parity.className='meca-dossier-parity';
   estimateButtons.append(searchScope,originalSearch);
   estimateBox.append(estimateHeader,estimateButtons,estimateText,parity,estimateSources,estimateFooter);

   // Internal preview of autonomous customer journey. No public API, charge or disclosure.
   const autonomousToggle=document.createElement('button');autonomousToggle.type='button';
   autonomousToggle.className='btn dark';autonomousToggle.textContent='Prévisualiser le parcours client Mécascope 2.0';
   autonomousToggle.style.cssText='margin-top:12px;max-width:100%;white-space:normal;border:1px solid #8fc1ee';
   const autonomousPreview=document.createElement('section');autonomousPreview.hidden=true;
   autonomousPreview.style.cssText='margin-top:12px;padding:18px;border:1px solid #7ba7c7;border-radius:12px;background:#111e2c;color:#f5f8fc;box-sizing:border-box;min-width:0';
   estimateButtons.append(autonomousToggle);
   const passiveProposal=path==='/admin/demandes'?window.mecaCreatePassiveComposer?.({onSent:()=>{void passiveToolsDrawer?.querySelector('.meca-inline-passive-root')?.mecaReloadPassive?.();if(workspace?.active()==='research')void workspace.refreshProposals?.();}}):null;
   const deepProPassiveProposal=path==='/admin/demandes'?window.mecaCreatePassiveComposer?.({onSent:()=>workspace?.refreshProposals?.()}):null;
   if(passiveProposal){estimateButtons.append(passiveProposal.trigger);estimateBox.insertBefore(passiveProposal.panel,estimateText);}
   estimateBox.insertBefore(autonomousPreview,estimateText);
   function renderAutonomousPreview(){
     autonomousPreview.replaceChildren();
     const dossier=dossiers.find(x=>x.id===select.value)||{};
     const details=dossier.details||{},estimate=dossier.estimation_prix_piece||{};
     const h=document.createElement('h4');h.textContent='Mécascope 2.0 — Simulation du parcours autonome';h.style.cssText='margin:0 0 8px;font-size:17px';
     const hint=document.createElement('p');hint.textContent='APERÇU INTERNE UNIQUEMENT — aucun paiement, aucun devis ni résultat transmis au client.';hint.style.cssText='font-size:12px;color:#ffcb8c';
     autonomousPreview.append(h,hint);
     const car=document.createElement('p');car.textContent=[details.brand,details.model,details.year,details.engine,details.part].filter(Boolean).join(' · ');
     car.style.cssText='padding:10px;border:1px solid #52657a;border-radius:9px;font-weight:600;overflow-wrap:anywhere';
     autonomousPreview.append(car);
     const norm=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
     const requested=norm(details.part),brand=norm(details.brand),model=norm(details.model),year=String(details.year||'').trim();
     const isEngine=/\b(moteur|motor|engine|motore)\b/.test(requested);
     const sources=[...(estimate.sources||[]),...(estimate.historique_annonces||[]),...(estimate.offres_archive||[]),...(estimate.tavily_resultats||[]),...(estimate.serpapi_resultats||[])];
     const unique=new Map();
     for(const s of sources){
       try{const u=new URL(String(s.url||''));if(!['http:','https:'].includes(u.protocol))continue;
       const key=u.hostname.toLowerCase().replace(/^www\./,'')+u.pathname.replace(/\/$/,'');
       if(!unique.has(key)||(!s.historique&&unique.get(key).historique))unique.set(key,s);
       }catch{}
     }
     function quality(s){
       const title=norm(s.titre),kind=norm(s.type_piece);
       const car=/moteur hs|voiture complete|vehicule complet|vehicle for sale|car for sale/.test(title)
         || /\/auto\/annonce|\/voitures?\//.test(String(s.url||'').toLowerCase())&&!/^(moteur|motor|engine)\b/.test(title);
       const typeOk=isEngine?/\b(moteur|motor|engine|motore|komplettmotor)\b/.test(title)&&!/huile|oil filter|support moteur|volant moteur/.test(title):
         requested.split(' ').filter(x=>x.length>3).some(x=>title.includes(x));
       const nameOk=brand.split(' ').filter(x=>x.length>2).every(x=>title.includes(x))
         &&model.split(' ').filter(x=>x.length>2).every(x=>title.includes(x));
       const years=[...title.matchAll(/\b(?:19|20)\d{2}\b/g)].map(x=>x[0]);
       const yearOk=!year||!years.length||years.includes(year);
       // No automatic approval for OEM-less cases where engine variants exist.
       const variants=!!estimate.identification_documentaire?.plusieurs_variantes
         ||(estimate.identification_automatique?.candidats?.length||0)>1;
       const eligible=!car&&typeOk&&nameOk&&yearOk;
       const price=Number(s.prix_eur);
       return {s,eligible,variants,price:Number.isFinite(price)&&price>0?price:null};
     }
     const leads=[...unique.values()].map(quality).sort((a,b)=>Number(b.eligible)-Number(a.eligible)||(a.price??Infinity)-(b.price??Infinity));
     const targeted=leads.filter(x=>x.eligible);
     const missing=!(details.ref||details.vin||details.VIN)&&!(details.engine||details.fuel);
     const variants=!!estimate.identification_documentaire?.plusieurs_variantes
       ||(estimate.identification_automatique?.candidats?.length||0)>1;
     const canProceed=targeted.length>0&&!missing&&!variants;
     const status=document.createElement('div');status.style.cssText='border-radius:8px;padding:13px;margin:12px 0;background:'+(canProceed?'#143d35':'#51381e')+';font-weight:600';
     status.textContent=canProceed
       ?targeted.length+' offre(s) pertinentes candidates. Vérification réelle OEM/stock et validation de la vente requises avant tout déblocage.'
       :missing?'Identification insuffisante : demander la motorisation exacte, le VIN ou l’OEM avant tout paiement.'
       :variants?'Plusieurs variantes techniques détectées : confirmation du client indispensable avant tout paiement.'
       :!targeted.length?'Aucune offre de la bonne pièce suffisamment documentée : proposer une recherche humaine.':'Validation de compatibilité toujours nécessaire.';
     autonomousPreview.append(status);
     const metrics=document.createElement('p');metrics.style.cssText='font-size:13px;color:#c5d9ec';
     metrics.textContent=leads.length+' annonces distinctes conservées · '+targeted.length+' ciblées · '+(leads.length-targeted.length)+' variantes/hors sujet · tri par pertinence et prix.';
     autonomousPreview.append(metrics);
     const list=document.createElement('div');list.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin:13px 0';
     for(const item of leads.filter(x=>x.eligible).slice(0,4)){
       const card=document.createElement('div');card.style.cssText='background:#21384a;border:1px solid #67859f;border-radius:9px;padding:12px;min-width:0';
       const title=document.createElement('strong');title.textContent=String(item.s.titre||'Annonce').slice(0,90);
       const price=document.createElement('p');price.style.cssText='font-size:19px;font-weight:800;margin:9px 0 5px';
       price.textContent=item.price!==null?item.price.toLocaleString('fr-FR',{style:'currency',currency:'EUR'}):'Prix à vérifier';
       const state=document.createElement('small');state.textContent='Compatibilité et stock non confirmés · lien masqué dans la simulation';
       card.append(title,price,state);list.append(card);
     }
     autonomousPreview.append(list);
     const gate=document.createElement('div');gate.style.cssText='border:1px dashed #8ca1b8;border-radius:9px;padding:14px;background:#192a3c';
     const label=document.createElement('strong');label.textContent='Étape suivante simulée : '+(canProceed?'vérification finale puis paiement sécurisé':'complément d’information ou recherche humaine');
     const explanation=document.createElement('p');explanation.textContent='Aucun paiement ni déblocage public activé. Les offres de recherche humaine et leurs tarifs actuels restent inchangés tant que le nouveau modèle n’est pas validé.';
     explanation.style.cssText='font-size:13px;margin-bottom:0';
     gate.append(label,explanation);autonomousPreview.append(gate);
   }
   autonomousToggle.onclick=()=>{
     autonomousPreview.hidden=!autonomousPreview.hidden;
     autonomousToggle.textContent=autonomousPreview.hidden?'Prévisualiser le parcours client Mécascope 2.0':'Masquer la simulation Mécascope 2.0';
     if(!autonomousPreview.hidden)renderAutonomousPreview();
   };

   assessmentPanel.append(estimateBox);
   if(deepProPassiveProposal)assessmentPanel.append(deepProPassiveProposal.trigger,deepProPassiveProposal.panel);
   wrap.insertBefore(assessmentPanel,history);
   let activePriceRequest=null;
   const oemDocumentRequests=new Map();
   const oemAutoRequested=new Set();
   async function fetchOemDocumentation(row,force=false){
     if(!row||row.details?.ref||row.type_dossier==='professionnel')return;
     if(!force&&oemAutoRequested.has(row.id))return;
     if(oemDocumentRequests.has(row.id))return oemDocumentRequests.get(row.id);
     oemAutoRequested.add(row.id);
     row.estimation_prix_piece=row.estimation_prix_piece||{statut:'indisponible',sources:[]};
     row.estimation_prix_piece.identification_documentaire_en_cours=true;
     row.estimation_prix_piece.identification_documentaire_erreur=null;
     if(select.value===row.id)renderPriceEstimate(row.estimation_prix_piece);
     const job=(async()=>{
       try{
         const r=await fetch('/api/identifier-oem',{method:'POST',credentials:'same-origin',cache:'no-store',
           headers:{'Content-Type':'application/json'},body:JSON.stringify({id:row.id,refresh:force})});
         const data=await r.json().catch(()=>({}));
         if(!r.ok)throw Error(data.message||'Recherche documentaire indisponible');
         row.estimation_prix_piece.identification_documentaire=data.identification;
         row.estimation_prix_piece.identification_documentaire_erreur=null;
       }catch(e){
         row.estimation_prix_piece.identification_documentaire_erreur=String(e.message||e);
       }finally{
         row.estimation_prix_piece.identification_documentaire_en_cours=false;
         oemDocumentRequests.delete(row.id);
         if(select.value===row.id)renderPriceEstimate(row.estimation_prix_piece);
       }
     })();
     oemDocumentRequests.set(row.id,job);
     return job;
   }
   function renderPriceEstimate(estimate){
     if(!autonomousPreview.hidden)renderAutonomousPreview();
     estimateSources.replaceChildren();
     window.mecaDossierEngine?.render(parity,estimate);
     estimateFooter.hidden=true;
     if(!estimate){estimateText.textContent='Cliquez sur Lancer la recherche multisources.';return}
     const dossier=dossiers.find(x=>x.id===select.value)||{};
     const details=dossier.details||{};
     // References observed in seller titles are suggestions, never verified OEM fitment.
     const ident=estimate.identification_automatique;
     if(!details.ref){
       const identification=document.createElement('section');
       identification.style.cssText='padding:14px 16px;margin:12px 0;border-radius:12px;border:1px solid #6f8db4;background:#192a3f;line-height:1.55';
       const heading=document.createElement('h4');heading.textContent='Identification automatique — OEM et codes moteur possibles';
       heading.style.cssText='font-size:16px;margin:0 0 7px;color:#e5f2ff';
       identification.append(heading);
       const plate=String(details.registration||'').trim();
       if(plate){
         const plateInfo=document.createElement('p');plateInfo.style.cssText='font-size:13px;margin:6px 0 10px;color:#d9e8f7';
         plateInfo.textContent='Plaque fournie : '+plate+' · identification technique par plaque non activée (fournisseur habilité requis). Aucune correspondance VIN n’est inventée.';
         identification.append(plateInfo);
       }
       const documentation=estimate.identification_documentaire;
       const docTitle=document.createElement('h5');docTitle.textContent='Recherche documentaire des références OEM';
       docTitle.style.cssText='margin:10px 0 7px;font-size:14px;color:#ffe1a0';
       identification.append(docTitle);
       const docMessage=document.createElement('p');docMessage.style.cssText='margin:3px 0 10px;font-size:13px';
       const documented=Array.isArray(documentation?.references)?documentation.references:[];
       docMessage.textContent=estimate.identification_documentaire_en_cours
         ?'Recherche automatique en cours dans les catalogues et fiches techniques…'
         :estimate.identification_documentaire_erreur
         ?'Recherche documentaire indisponible : '+estimate.identification_documentaire_erreur
         :!documentation
         ?'Identification à lancer lors de l’ouverture du dossier.'
         :documented.length
         ?documented.length+' preuve(s) documentaire(s) · '+(documentation.nb_references_oem_distinctes||0)+' référence(s) OEM distincte(s). '+(documentation.plusieurs_variantes?'Plusieurs variantes : demander confirmation au client.':'Compatibilité finale à confirmer.')
         :'Aucun OEM suffisamment documenté retrouvé. Demander VIN ou version exacte au client.';
       identification.append(docMessage);
       if(documented.length){
         const docGrid=document.createElement('div');docGrid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:9px;margin-bottom:12px';
         for(const candidate of documented){
           const entry=document.createElement('div');entry.style.cssText='border:1px solid #6c7484;background:#273344;border-radius:8px;padding:10px;overflow-wrap:anywhere';
           const ref=document.createElement('strong');ref.textContent=candidate.reference+' · '+(candidate.categorie==='oem'?'OEM présumé':candidate.categorie==='code_moteur'?'Code moteur':'Équivalence possible');ref.style.cssText='display:block;color:#ffe2ab;font-size:14px';
           const config=document.createElement('p');config.textContent=[candidate.version,candidate.justification,candidate.incertitude].filter(Boolean).join(' · ');
           config.style.cssText='margin:6px 0;font-size:12px';
           entry.append(ref,config);
           try{const u=new URL(candidate.url);if(['https:','http:'].includes(u.protocol)){
             const link=document.createElement('a');link.textContent=(candidate.titre_source||u.hostname).slice(0,100);
             link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';
             link.style.cssText='color:#b4d7fc;font-size:12px;overflow-wrap:anywhere';entry.append(link);
           }}catch{}
           docGrid.append(entry);
         }
         identification.append(docGrid);
       }
       if(documentation?.questions?.length){
         const questions=document.createElement('p');questions.style.cssText='font-size:12px;margin:8px 0;color:#e3eefa';
         questions.textContent='Informations à confirmer : '+documentation.questions.join(' · ');
         identification.append(questions);
       }
       const docButton=document.createElement('button');docButton.type='button';docButton.className='btn dark';
       docButton.textContent=estimate.identification_documentaire_en_cours?'Recherche documentaire en cours…':'Relancer la recherche des OEM sur les catalogues';
       docButton.disabled=!!estimate.identification_documentaire_en_cours;
       docButton.style.cssText='white-space:normal;max-width:100%;margin-bottom:10px';
       docButton.onclick=()=>fetchOemDocumentation(dossier,true);
       identification.append(docButton);
       const docWarning=document.createElement('p');docWarning.textContent='Les références proviennent de pages citées, mais la compatibilité n’est pas officiellement attestée. Une plaque ou un VIN d’un autre véhicule ne prouve rien pour ce client.';
       docWarning.style.cssText='font-size:12px;color:#c5d5e6;margin:0 0 12px';
       identification.append(docWarning);

       const candidates=Array.isArray(ident?.candidats)?ident.candidats:[];
       const notice=document.createElement('p');notice.style.cssText='margin:5px 0 12px;color:#d9e8f7;font-size:13px';
       notice.textContent=candidates.length>1
         ?'⚠️ '+candidates.length+' références ou codes potentiels repérés : plusieurs variantes à faire confirmer au client. Aucune compatibilité n’est certifiée.'
         :candidates.length===1
         ?'1 référence ou code potentiel repéré : vérifier la motorisation et la référence exacte auprès du client.'
         :'Aucune référence constructeur fiable à déduire des annonces enregistrées. Demander VIN ou motorisation précise au client.';
       identification.append(notice);
       if(candidates.length){
         const list=document.createElement('div');list.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:9px;margin:8px 0 12px';
         for(const candidate of candidates){
           const entry=document.createElement('div');entry.style.cssText='padding:10px;border:1px solid #55718b;border-radius:9px;background:#23374c;min-width:0';
           const ref=document.createElement('strong');ref.textContent=candidate.reference;ref.style.cssText='display:block;color:#a6e3ff;font-size:16px;word-break:break-word';
           const meta=document.createElement('div');meta.textContent=(candidate.type||'Référence possible')+' · '+(candidate.nb_sources||0)+' annonce(s)';meta.style.cssText='font-size:12px;margin:4px 0 7px;color:#e2ebf5';
           entry.append(ref,meta);
           for(const proof of (candidate.sources||[]).slice(0,3)){
             try{
               const u=new URL(proof.url);if(!['http:','https:'].includes(u.protocol))continue;
               const link=document.createElement('a');link.textContent=(proof.titre||u.hostname).slice(0,85);
               link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';
               link.style.cssText='display:block;font-size:12px;color:#bddcff;margin-top:4px;overflow-wrap:anywhere';
               entry.append(link);
             }catch{}
           }
           list.append(entry);
         }
         identification.append(list);
       }
       if(ident?.question_client){
         const copy=document.createElement('button');copy.type='button';copy.className='btn dark';copy.textContent='Copier la question à envoyer au client';
         copy.style.cssText='white-space:normal;max-width:100%;margin-top:5px';
         copy.onclick=async()=>{
           try{await navigator.clipboard.writeText(ident.question_client);copy.textContent='Question copiée ✓';setTimeout(()=>{copy.textContent='Copier la question à envoyer au client'},1800)}
           catch{const box=document.createElement('textarea');box.value=ident.question_client;box.readOnly=true;box.rows=5;box.style.cssText='width:100%;margin-top:8px';identification.append(box);box.select();}
         };
         identification.append(copy);
       }
       const caveat=document.createElement('p');caveat.textContent='Un VIN est propre à chaque véhicule : impossible de le reconstituer à partir de la marque, du modèle et de l’année. Les numéros extraits d’annonces ne sont pas automatiquement des OEM vérifiés.';
       caveat.style.cssText='font-size:12px;color:#c5d5e6;margin:11px 0 0';
       identification.append(caveat);
       estimateSources.append(identification);
     }
     const normalize=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
     const wanted=normalize(details.part);
     const brand=normalize(details.brand),model=normalize(details.model);
     const year=String(details.year||'').trim();
     const reference=normalize(details.ref).replace(/\s/g,'');
     const wantedEngine=/\b(moteur|motor|engine|motore)\b/.test(wanted);
     const wantedBlock=/bloc moteur|bloc nu|engine block/.test(wanted);
     const fmt=v=>v!=null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>0?Number(v).toLocaleString('fr-FR',{style:'currency',currency:'EUR'}):'Prix non indiqué';
     const safeUrl=v=>{try{const u=new URL(String(v||''));return ['https:','http:'].includes(u.protocol)?u:null}catch{return null}};
     const sourceName=s=>{
       const u=safeUrl(s.url);
       const domain=u?.hostname.replace(/^www\./,'')||'Source inconnue';
       const names=[['opisto','Opisto'],['ovoko','Ovoko'],['ebay','eBay'],['kleinanzeigen','Kleinanzeigen'],['subito','Subito'],['ecooparts','Ecooparts'],['autocadre','Autocadre'],['largus','L’Argus'],['b-parts','B-Parts'],['careco','Caréco'],['leboncoin','Leboncoin']];
       return names.find(([k])=>domain.includes(k))?.[1]||(s.fournisseur&&s.fournisseur!=='Recherche web'&&s.fournisseur!=='Tavily'?s.fournisseur:domain);
     };
     const all=[
       ...(estimate.sources||[]).map(s=>({...s,origine:estimate.moteur_version==='mecascope-auto2-commun'?'Mécascope 2.0 public':s.fournisseur==='eBay Browse'?'eBay API':'Web / V8',historique:!!s.historique})),
       ...(estimate.historique_annonces||[]).map(s=>({...s,origine:'Historique',historique:true})),
       ...(['strict-v1','strict-v2'].includes(estimate.filtrage_tavily)?estimate.tavily_resultats||[]:[]).map(s=>({...s,origine:'Tavily',historique:!!s.historique})),
       ...(estimate.serpapi_resultats||[]).map(s=>({...s,origine:'SerpApi',historique:!!s.historique})),
       ...(estimate.offres_archive||[]).map(s=>({...s,origine:(s.origines_archive||[]).join(' + ')||'Archive permanente',historique:true}))
     ];
     const unique=new Map();
     for(const s of all){
       const u=safeUrl(s.url);if(!u)continue;
       u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_|^(gclid|fbclid|msclkid)$/i.test(k))u.searchParams.delete(k);
       const key=u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'')+u.search;
       if(!unique.has(key)||(!s.historique&&unique.get(key).historique))unique.set(key,{...s,url:u.href});
     }
     function classify(s){
       const title=normalize(s.titre),kind=normalize(s.type_piece),text=title+' '+kind;
       const nameOk=(!brand||brand.split(' ').filter(x=>x.length>2).every(x=>title.includes(x)))&&(!model||model.split(' ').filter(x=>x.length>2).every(x=>title.includes(x)));
       const years=[...title.matchAll(/\b(?:19|20)\d{2}\b/g)].map(x=>x[0]);
       const yearOk=!year||!years.length||years.includes(year);
       const carUrl=/\/auto\/annonce|\/voiture|\/voitures|\/occasion\/auto|\/vehicle|\/vehicule/.test(String(s.url||'').toLowerCase());
       const carTitle=/\b(moteur hs|engine failure|pour pieces|voiture complete|vehicule complet|vehicle for sale|car for sale|salvage car)\b/.test(title);
       const engineTitle=/\b(moteur|motor|engine|motore|motori|komplettmotor|nackter motor)\b/.test(title);
       const oil=/\b(huile|oil filter|engine oil|lubrifiant|reparation|manuel|technical|fiche technique|entretien)\b/.test(title);
       const vehicle=wantedEngine&&(carTitle||(carUrl&&!/^moteur|^motor|^engine/.test(title))||(!engineTitle&&/\b(giulietta|alfa romeo)\b/.test(title)&&/\b(garantie|distinctive|km|cv)\b/.test(title)));
       const partOk=wantedEngine?engineTitle&&!vehicle&&!oil:requestedPartMatch(title,wanted);
       const blockOk=!wantedBlock||/\b(bloc moteur|bloc nu|engine block|motorblock)\b/.test(title);
       const refText=normalize(s.reference_vue).replace(/\s/g,'');
       const refOk=!reference||title.replace(/\s/g,'').includes(reference)||refText===reference&&title.replace(/\s/g,'').includes(reference);
       const hasYearEvidence=!!year&&years.includes(year);
       let stars=1,reason='Annonce hors demande ou véhicule complet';
       if(vehicle){reason='Véhicule complet / moteur HS — pas un moteur vendu seul';}
       else if(oil){reason='Produit ou documentation hors demande';}
       else if(!partOk||!blockOk){reason='Type de pièce différent ou non démontré';}
       else if(!nameOk||!yearOk||!refOk){stars=2;reason='Variante de véhicule, d’année ou de référence';}
       else if(reference&&refOk&&hasYearEvidence){stars=5;reason='Référence et pièce concordantes — stock à confirmer';}
       else if(nameOk&&hasYearEvidence){stars=4;reason='Pièce du bon modèle/année — moteur/OEM à confirmer';}
       else {stars=3;reason='Pièce et modèle concordants — année/OEM à confirmer';}
       const vinMatch=String(s.titre||'').toUpperCase().match(/\b[A-HJ-NPR-Z0-9]{17}\b/);
       const vin=vinMatch?vinMatch[0]:'Non indiqué';
       const rawRef=String(s.reference_vue||'').trim();
       const isListingId=/^[0-9]{7,9}$/.test(rawRef)&&String(s.titre||'').indexOf(rawRef)<0;
       const oem=rawRef&&!isListingId?rawRef+(normalize(s.titre).replace(/\s/g,'').includes(normalize(rawRef).replace(/\s/g,''))?'':' (à vérifier)'):'Non confirmé';
       // Conserver impérativement le classement calculé par le moteur public.
       if(estimate.moteur_version==='mecascope-auto2-commun'&&Number.isInteger(s.pertinence_etoiles)){
         stars=Math.max(1,Math.min(5,s.pertinence_etoiles));
         reason=s.pertinence_label||reason;
       }
       return {...s,stars,reason,vin,oem,name:sourceName(s),nature:vehicle?'Véhicule complet':partOk?(wantedEngine?'Moteur seul / ensemble':'Pièce demandée'):'Autre / indéterminé',price:s.prix_eur!=null&&Number(s.prix_eur)>0?Number(s.prix_eur):null};
     }
     function requestedPartMatch(title,wanted){
       const tokens=wanted.split(' ').filter(x=>x.length>=4&&!['pour','avec','sans','complet','piece'].includes(x));
       return tokens.length>0&&tokens.some(x=>title.includes(x));
     }
     const rows=[...unique.values()].map(classify).sort((a,b)=>b.stars-a.stars||(a.price??Infinity)-(b.price??Infinity)||a.name.localeCompare(b.name,'fr'));
     if(!rows.length){estimateText.textContent='Aucune annonce enregistrée pour cette recherche. Lancez une recherche multisources pour vérifier les offres disponibles.';return}
     estimateFooter.hidden=false;
     const strong=rows.filter(x=>x.stars>=4),variants=rows.filter(x=>x.stars<4);
     const summary=document.createElement('div');summary.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin:12px 0';
     for(const [label,value,color] of [['Total des offres',rows.length,'#263b53'],['Moteurs / pièces ciblés',strong.length,'#0e574a'],['Variantes et hors sujet',variants.length,'#6b3b20']]){
       const p=document.createElement('span');p.style.cssText='padding:9px 13px;border-radius:8px;background:'+color+';color:white;font-weight:700;font-size:13px';p.textContent=label+' : '+value;summary.append(p);
     }
     estimateSources.append(summary);
     const expl=document.createElement('p');expl.style.cssText='font-size:13px;line-height:1.55;color:#d4dfeb;margin:2px 0 12px';
     expl.textContent='Classement : 5 ★ référence et pièce concordantes ; 4 ★ bonne pièce et véhicule/année ; 3 ★ pièce et modèle concordants sans preuve suffisante ; 1–2 ★ variante ou hors demande. Les étoiles indiquent la pertinence documentaire, jamais une compatibilité ou un stock certifiés. Tri : étoiles décroissantes, puis prix croissants. VIN/OEM absents = non confirmés.';
     estimateSources.append(expl);
     const prices=strong.filter(x=>x.price!==null).map(x=>x.price);
     estimateText.textContent=(estimate.moteur_version==='mecascope-auto2-commun'?'Moteur Mécascope 2.0 partagé · ':'Recherche multisources historique V8 · ')+rows.length+' offres regroupées · '+(prices.length?'Prix des offres les mieux ciblées : '+fmt(Math.min(...prices))+' à '+fmt(Math.max(...prices)):'Aucun prix suffisamment ciblé')+'\n'+(details.part?'Demande : '+details.part+' · ':'')+(details.brand||'')+' '+(details.model||'')+' '+(year||'')+'\nMotorisation demandée : '+(details.engine||'non renseignée')+' · OEM client : '+(details.ref||'non renseigné')+'\nStock et compatibilité finale à contrôler avec le vendeur. Les véhicules complets ne rentrent pas dans les prix des moteurs.';
     if(estimate.api_fournisseurs)estimateText.textContent+='\nConnecteurs : Tavily '+(estimate.api_fournisseurs.tavily||'—')+' · eBay '+(estimate.api_fournisseurs.ebay||'—')+' · SerpApi '+(estimate.api_fournisseurs.serpapi||'—')+' ('+(estimate.serpapi_resultats?.length||0)+' pistes) · Web '+(estimate.zones_reussies??'?')+'/'+(estimate.zones_total??'?')+' zones.';
     const scrolling=document.createElement('div');scrolling.style.cssText='width:100%;max-width:100%;overflow-x:auto;border:1px solid #53667c;border-radius:12px;background:#111b29';
     const table=document.createElement('table');table.style.cssText='width:100%;min-width:1150px;border-collapse:separate;border-spacing:0;font-size:12px;line-height:1.45;text-align:left';
     const head=document.createElement('thead');const hdr=document.createElement('tr');
     const columns=['#','Source / annonce','Correspondance','Nature','Prix','Référence OEM / moteur','VIN','Pays / état','Statut','Offre'];
     for(const name of columns){const th=document.createElement('th');th.textContent=name;th.style.cssText='position:sticky;top:0;padding:13px 10px;background:#24374d;color:#f1f5fb;border-bottom:1px solid #677b94;white-space:nowrap;z-index:1';hdr.append(th)}
     head.append(hdr);table.append(head);
     const body=document.createElement('tbody');
     for(const [i,s] of rows.entries()){
       const tr=document.createElement('tr');tr.style.cssText='background:'+(s.stars>=4?(i%2?'#103c34':'#123f37'):s.stars===3?(i%2?'#58401b':'#60461d'):(i%2?'#4a2830':'#522c33'))+';color:#f5f7fb';
       const cells=[String(i+1),s.name+'|'+String(s.titre||''),s.stars+'|'+s.reason,s.nature,fmt(s.price),s.oem,s.vin,[s.pays||'Non indiqué',s.etat||'État inconnu'].join(' · '),(s.historique?'Historique · ':'')+(s.stock_annonce&&s.stock_annonce!=='non confirme'?s.stock_annonce:'Stock non confirmé')+' · '+s.origine,''];
       cells.forEach((v,j)=>{
         const td=document.createElement('td');td.style.cssText='padding:12px 10px;border-bottom:1px solid #ffffff25;vertical-align:top;overflow-wrap:anywhere;max-width:'+(j===1?'270px':'180px');
         if(j===1){const name=document.createElement('strong');name.textContent=s.name;const t=document.createElement('div');t.textContent=String(s.titre||'');t.style.cssText='opacity:.9;margin-top:3px';td.append(name,t)}
         else if(j===2){const stars=document.createElement('strong');stars.textContent='★'.repeat(s.stars)+'☆'.repeat(5-s.stars);stars.style.cssText='color:'+(s.stars>=4?'#b8f5d6':s.stars===3?'#ffe3a2':'#ffb9b9')+';white-space:nowrap;font-size:15px';const t=document.createElement('div');t.textContent=s.reason;td.append(stars,t)}
         else if(j===9){const a=document.createElement('a');a.textContent='Voir l’annonce ↗';a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';a.style.cssText='display:inline-block;padding:7px 10px;border:1px solid #bad9fa;color:#eaf5ff;border-radius:7px;text-decoration:none;white-space:nowrap';td.append(a)}
         else{td.textContent=v;if(j===4)td.style.fontWeight='800'}
         tr.append(td);
       });
       body.append(tr);
     }
     table.append(body);scrolling.append(table);estimateSources.append(scrolling);
     const foot=document.createElement('p');foot.className='muted';foot.style.cssText='margin-top:9px;font-size:12px';foot.textContent='Sources historiques conservées, liens de vente à revérifier. Les références extraites des annonces ne sont pas forcément des OEM constructeur. Les variations de motorisation (1.4 TB, 1.6 JTD, 2.0 JTDM) ne sont pas interchangeables sans validation.';estimateSources.append(foot);
   }
   async function estimateCurrentPrice(force=false,original=false){
     const row=dossiers.find(x=>x.id===select.value);
     if(!row||isNonPartIntake(row)){estimateBox.hidden=true;return}
     const type=row.type_dossier==='professionnel'?'professionnel':'particulier';
     estimateBox.hidden=false;
     if(activePriceRequest===row.id)return;
     if(!force&&!original){
       originalSearch.hidden=!row.details?._meca_web_recherche;
       renderPriceEstimate(row.estimation_prix_piece||null);
       if(!Array.isArray(row.estimation_prix_piece?.offres_archive)){
         const dossierId=row.id,originalEstimate=row.estimation_prix_piece;
         try{
           const r=await fetch('/api/prix-piece',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:dossierId,type,archive_only:true}),cache:'no-store'});
           if(r.ok){const data=await r.json();if(select.value===dossierId&&data.web_lie)originalSearch.hidden=false;if(data.estimation&&activePriceRequest!==dossierId&&row.estimation_prix_piece===originalEstimate){row.estimation_prix_piece=data.estimation;if(select.value===dossierId)renderPriceEstimate(data.estimation);}}
         }catch(e){console.warn('Archive des annonces indisponible',e)}
       }
       if(!row.details?.ref)fetchOemDocumentation(row,false);
       return;
     }
     activePriceRequest=row.id;
     const id=row.id;estimateRefresh.disabled=originalSearch.disabled=true;
     if(row.details?._meca_web_recherche)originalSearch.hidden=false;
     if(row.estimation_prix_piece)renderPriceEstimate(row.estimation_prix_piece);
     else{renderPriceEstimate(null);estimateText.textContent='Recherche multisources en cours…';}
     if(original)estimateText.textContent='Lecture du résultat Web d’origine…';
     else estimateText.textContent+='\nRecherche de la pièce en cours, sans envoi ni paiement…';
     try{
       const response=await fetch('/api/prix-piece',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,type,refresh:force,action:original?'dossier-engine-original':'dossier-engine-search',...(!original&&searchScope.value?{zone:searchScope.value}:{})}),cache:'no-store'});
       const data=await response.json().catch(()=>({}));
       if(!response.ok)throw Error(data.message||'Recherche des prix indisponible');
       const existingOem=row.estimation_prix_piece?.identification_documentaire;
       if(original){if(select.value===id)renderPriceEstimate(data.estimation);return;}
       if(data.web_lie&&select.value===id)originalSearch.hidden=false;
       row.estimation_prix_piece=data.estimation;
       if(existingOem)row.estimation_prix_piece.identification_documentaire=existingOem;
       if(select.value===id)renderPriceEstimate(row.estimation_prix_piece);
       if(!row.details?.ref)fetchOemDocumentation(row,false);
     }catch(e){
       if(select.value===id){
         if(row.estimation_prix_piece){renderPriceEstimate(row.estimation_prix_piece);estimateText.textContent+='\n⚠️ Mise à jour impossible pour le moment : '+e.message+' — estimation précédente conservée.';}
         else estimateText.textContent='La recherche n’a pas abouti : '+e.message+' Vous pouvez relancer depuis ce dossier.';
       }
     }finally{if(activePriceRequest===id)activePriceRequest=null;estimateRefresh.disabled=originalSearch.disabled=false}
   }
   estimateRefresh.onclick=()=>estimateCurrentPrice(true).catch(()=>{});
   originalSearch.onclick=()=>estimateCurrentPrice(false,true).catch(()=>{});

   const conversationTitle=document.createElement('h2');conversationTitle.textContent='Conversation avec le client';wrap.insertBefore(conversationTitle,history);
   const quotePanel=document.createElement('section');quotePanel.className='panel meca-simple-proposal';quotePanel.style.cssText='margin-top:14px;border:1px solid #b07c3b;padding:18px';
   const quoteHeader=document.createElement('h3');quoteHeader.textContent='Ma proposition de recherche';quotePanel.append(quoteHeader);
   const firstOfferNotice=document.createElement('div');firstOfferNotice.hidden=true;
   firstOfferNotice.style.cssText='padding:13px 16px;margin:10px 0 15px;border:1px solid #d4a45c;border-radius:9px;background:#2d251c;color:#ffe1aa;line-height:1.6';
   quotePanel.append(firstOfferNotice);
   const quoteHelp=document.createElement('p');quoteHelp.className='muted';quoteHelp.textContent='Paiement par empreinte bancaire : aucun débit à l’acceptation ; débit uniquement si une pièce conforme est trouvée et vérifiée. L’IA prépare un message à partir du dossier. Relisez-le, adaptez-le avec vos mots, puis envoyez. Votre client choisira lui-même les options Express 48 h (+20 €), Express 24 h (+50 €) et demande de réservation 24 h (+5 €) au moment d’accepter le devis.';quotePanel.append(quoteHelp);
   const planLabel=document.createElement('label');planLabel.textContent='Formule proposée';
   const planSelect=document.createElement('select');planSelect.id='meca-quote-plan';const pendingOption=document.createElement('option');pendingOption.value='';pendingOption.textContent='Analyse du dossier en cours…';planSelect.append(pendingOption);
   for(const [key,name] of [['web_mondiale','Recherche Web uniquement — 19 € · sans contact fournisseur'],['ciblee','Recherche ciblée — 39 € · 3 jours ouvrés'],['approfondie','Recherche approfondie — 79 € · 5 jours ouvrés'],['expert','Investigation Expert — 149 € · 7 jours ouvrés']]){const option=document.createElement('option');option.value=key;option.textContent=name;planSelect.append(option)}
   planLabel.append(planSelect);quotePanel.append(planLabel);planSelect.disabled=false;
   const humanHelp=document.createElement('p');humanHelp.className='muted';humanHelp.textContent='La formule indiquée par l’IA est une suggestion : sélectionnez librement Web 19 €, Ciblée, Approfondie ou Expert. Aucun acompte : seule une empreinte bancaire autorise le démarrage.';quotePanel.append(humanHelp);
   const titleLabel=document.createElement('label');titleLabel.textContent='Civilité (ne pas deviner à partir du nom)';
   const titleSelect=document.createElement('select');
   for(const [value,label] of [['','Madame, Monsieur (si inconnue)'],['Monsieur','Monsieur'],['Madame','Madame']]){const o=document.createElement('option');o.value=value;o.textContent=label;titleSelect.append(o)}
   titleLabel.append(titleSelect);quotePanel.append(titleLabel);
   const aiPanel=document.createElement('div');aiPanel.style.cssText='padding:10px 0';
   const aiBtn=document.createElement('button');aiBtn.type='button';aiBtn.className='btn dark';aiBtn.textContent='↻ Préparer / actualiser avec l’IA';
   const aiStatus=document.createElement('p');aiStatus.setAttribute('role','status');aiStatus.className='muted';
   const aiOutput=document.createElement('details');aiOutput.innerHTML='<summary>Voir les conseils techniques privés de l’IA</summary>';
   const aiDetails=document.createElement('pre');aiDetails.style.cssText='white-space:pre-wrap;font:inherit;line-height:1.6;max-height:400px;overflow:auto';aiOutput.append(aiDetails);
   aiPanel.append(aiBtn,aiStatus,aiOutput);quotePanel.append(aiPanel);
   const personalLabel=document.createElement('label');personalLabel.textContent='Message au client (modifiable avant envoi)';
   const personal=document.createElement('textarea');personal.rows=11;personal.maxLength=2600;personal.style.cssText='display:block;width:100%;line-height:1.65;padding:12px';personal.placeholder='L’IA prépare automatiquement votre proposition ici. Vous pouvez tout réécrire avant de l’envoyer.';
   personalLabel.append(personal);quotePanel.append(personalLabel);
   const priceInfo=document.createElement('p');priceInfo.className='muted';quotePanel.append(priceInfo);
   const optionPreview=document.createElement('section');optionPreview.style.cssText='padding:12px 15px;border:1px solid #555;border-radius:9px;margin:12px 0';
   optionPreview.innerHTML='<h4>Formulaire que le client verra SOUS votre signature</h4><p>Choix obligatoire du délai : ◯ Sans Express (0 €) &nbsp; ◯ 48 h (+20 €) &nbsp; ◯ 24 h (+50 €)</p><p>Réservation fournisseur 24 h : ◯ Oui (5 € au solde uniquement si réservation confirmée) &nbsp; ◯ Non (0 €)</p><p>☐ Conditions générales acceptées</p><p><b>Boutons :</b> Confirmer mon devis et payer / Refuser le devis</p><p class="muted">Aucune option n’est précochée. Aucun paiement au démarrage : seule une empreinte bancaire est demandée. Les options choisies figurent dans le montant autorisé et ne sont capturées que selon les conditions du devis. Cette partie n’est pas à rédiger dans votre message.</p>';
   quotePanel.append(optionPreview);
   // Aperçu réel du même HTML que l'e-mail envoyé : logo, photo, prix, contacts et boutons.
   const mailPreviewPanel=document.createElement('section');
   mailPreviewPanel.style.cssText='margin:18px 0;padding:16px;border:1px solid #c79a62;border-radius:13px;background:#1b2833';
   const mailPreviewTitle=document.createElement('h3');mailPreviewTitle.textContent='Aperçu complet de l’e-mail envoyé au client';
   const mailPreviewHelp=document.createElement('p');mailPreviewHelp.className='muted';
   mailPreviewHelp.textContent='Modifiez le texte ci-dessus, puis cliquez pour voir le courriel réellement mis en page (logo, image illustrative si disponible, carte de la pièce, devis et boutons). Cet aperçu ne transmet aucun message.';
   const mailPreviewButton=document.createElement('button');mailPreviewButton.type='button';mailPreviewButton.className='btn dark';mailPreviewButton.textContent='👁 Voir la proposition complète avant envoi';
   const mailPreviewStatus=document.createElement('p');mailPreviewStatus.setAttribute('role','status');
   const mailPreviewFrame=document.createElement('iframe');mailPreviewFrame.title='Aperçu fidèle du courriel Mécascope';mailPreviewFrame.hidden=true;
   mailPreviewFrame.setAttribute('sandbox','');mailPreviewFrame.style.cssText='width:100%;height:760px;max-width:100%;border:0;background:#fff;border-radius:12px;margin:12px 0';
   mailPreviewPanel.append(mailPreviewTitle,mailPreviewHelp,mailPreviewButton,mailPreviewStatus,mailPreviewFrame);quotePanel.append(mailPreviewPanel);
   mailPreviewButton.onclick=async()=>{
     const row=dossiers.find(x=>x.id===select.value);if(!row){mailPreviewStatus.textContent='Sélectionnez un dossier client.';return;}
     const isRevision=revisionMode&&revisionPanel&&!revisionPanel.hidden;
     const offer=isRevision?(revisionChoice.value==='formule'?revisionOffer.value:row.offre):planSelect.value;
     const proposal=isRevision?revisionMessage.value.trim():personal.value.trim();
     if(!offer||proposal.length<30){mailPreviewStatus.textContent='Choisissez la formule et renseignez le message client.';return;}
     mailPreviewButton.disabled=true;mailPreviewStatus.textContent='Préparation de l’aperçu…';
     try{
       const r=await call({action:'preview_quote',id:row.id,offre:offer,proposal,pricingMode:isRevision?revisionChoice.value:'formule',totalCentimes:isRevision?euroCents(revisionTotal.value):null});
       if(select.value!==row.id)return;
       if(!r.html)throw Error('Le modèle HTML du devis est indisponible');
       mailPreviewFrame.srcdoc=r.html;
       mailPreviewFrame.hidden=false;
       mailPreviewStatus.textContent='Aperçu du modèle envoyé par e-mail. Boutons désactivés ici ; dans le message réel, ils ouvrent le dossier personnel sécurisé.';
     }catch(e){if(select.value===row.id){mailPreviewFrame.hidden=true;mailPreviewStatus.textContent='Aperçu indisponible : '+e.message}}
     finally{mailPreviewButton.disabled=false}
   };
   const quoteButton=document.createElement('button');quoteButton.type='button';quoteButton.className='btn orange';quoteButton.textContent='Envoyer ma proposition au client';quotePanel.append(quoteButton);
   const proposalStatus=document.createElement('p');proposalStatus.setAttribute('role','status');quotePanel.append(proposalStatus);
   const reviseButton=document.createElement('button');reviseButton.type='button';reviseButton.className='btn dark';reviseButton.textContent='✎ Modifier le devis';reviseButton.style.marginLeft='10px';reviseButton.hidden=true;quoteButton.after(reviseButton);
   const revisionPanel=document.createElement('section');revisionPanel.hidden=true;revisionPanel.style.cssText='margin-top:14px;padding:17px;border:2px solid #eda04b;border-radius:12px;background:#2d261d';
   const revisionTitle=document.createElement('h3');revisionTitle.textContent='Nouvelle proposition commerciale';

   const revisionHelp=document.createElement('p');revisionHelp.className='muted';
   revisionHelp.textContent='Choisissez une autre formule Mécascope ou créez un tarif commercial personnalisé. L’intitulé de la formule actuelle est conservé pour une remise personnalisée. Les options Express et réservation restent au choix du client.';
   const revisionModeLabel=document.createElement('label');revisionModeLabel.textContent='Type de nouvelle proposition';
   const revisionChoice=document.createElement('select');revisionChoice.style.cssText='display:block;width:100%;max-width:580px;margin-top:7px;padding:10px;border-radius:7px';
   for(const [v,label] of [['formule','Choisir une formule Mécascope existante'],['personnalise','Nouvelle offre commerciale personnalisée (conserver la formule actuelle)']]){
     const opt=document.createElement('option');opt.value=v;opt.textContent=label;revisionChoice.append(opt)
   }
   revisionModeLabel.append(revisionChoice);
   const revisionOfferLabel=document.createElement('label');revisionOfferLabel.textContent='Formule Mécascope';
   const revisionOffer=document.createElement('select');revisionOffer.style.cssText='display:block;width:100%;max-width:580px;margin-top:7px;padding:10px;border-radius:7px';
   for(const [v,label] of [['web_mondiale','Recherche Web uniquement — 19 €'],['ciblee','Recherche ciblée — 39 €'],['approfondie','Recherche approfondie — 79 €'],['expert','Investigation Expert — 149 €']]){
     const opt=document.createElement('option');opt.value=v;opt.textContent=label;revisionOffer.append(opt)
   }
   revisionOfferLabel.append(revisionOffer);
   revisionOfferLabel.style.cssText='display:block;margin-top:12px';revisionModeLabel.style.cssText='display:block;margin-top:12px';
   const revisionFields=document.createElement('div');revisionFields.style.cssText='display:flex;gap:15px;flex-wrap:wrap;margin-top:10px';
   const revisionTotalLabel=document.createElement('label');revisionTotalLabel.textContent='Nouveau prix de base (€)';
   const revisionTotal=document.createElement('input');revisionTotal.type='number';revisionTotal.step='0.01';revisionTotal.min='2';revisionTotal.max='2000';revisionTotal.style.cssText='display:block;min-width:120px;padding:9px;margin-top:5px';
   revisionTotalLabel.append(revisionTotal);
   const revisionDepositLabel=document.createElement('label');revisionDepositLabel.textContent='Acompte : aucun (0 €)';
   const revisionDeposit=document.createElement('input');revisionDeposit.type='number';revisionDeposit.step='0.01';revisionDeposit.min='0';revisionDeposit.style.cssText='display:block;min-width:120px;padding:9px;margin-top:5px';
   revisionDepositLabel.append(revisionDeposit);
   revisionFields.append(revisionTotalLabel);revisionDeposit.value='0';revisionDeposit.disabled=true;
   const revisionBalance=document.createElement('p');revisionBalance.style.cssText='font-weight:700;color:#ffcb86;margin:13px 0';
   const revisionOptions=document.createElement('p');revisionOptions.className='muted';
   revisionOptions.textContent='Options facultatives inchangées : Express 48 h (+20 €) ou Express 24 h (+50 €), sans débit au démarrage ; réservation fournisseur 24 h (+5 €) seulement si la réservation est effectivement confirmée. Aucune réservation fournisseur pour la formule Web.';
   const revisionMessageLabel=document.createElement('label');revisionMessageLabel.textContent='Message complet envoyé au client — modifiable avant envoi';
   revisionMessageLabel.style.cssText='display:block;font-weight:bold;margin:16px 0 6px';
   const revisionMessage=document.createElement('textarea');revisionMessage.rows=19;revisionMessage.maxLength=2800;
   revisionMessage.style.cssText='width:100%;box-sizing:border-box;min-height:370px;padding:15px;color:#17232e;background:#fff;border:1px solid #e9a455;border-radius:9px;line-height:1.65;font:inherit;white-space:pre-wrap';
   const revisionCount=document.createElement('small');revisionCount.className='muted';
   const previewHeading=document.createElement('h4');previewHeading.textContent='Texte de la proposition (modifiable ci-dessus)';previewHeading.hidden=true;
   const revisionPreview=document.createElement('div');revisionPreview.hidden=true;revisionPreview.style.cssText='background:#fff;color:#222;padding:18px;border-radius:10px;border-left:4px solid #eda04b;white-space:pre-wrap;line-height:1.65;overflow-wrap:anywhere;margin-bottom:12px';
   const formPreview=document.createElement('div');formPreview.hidden=true;formPreview.style.cssText='background:#202a32;color:#e9edf0;padding:14px;border-radius:9px;line-height:1.8';
   formPreview.textContent='Sous ce message, le client choisit : délai normal (0 €), Express 48 h (+20 €), Express 24 h (+50 €) ; réservation fournisseur 24 h : oui (+5 € si confirmée) / non. Puis il accepte ou refuse le devis. Ces options ne sont pas précochées.';
   const regenerate=document.createElement('button');regenerate.type='button';regenerate.className='btn dark';regenerate.textContent='↻ Recréer le message type';regenerate.style.marginBottom='14px';
   const sendRevision=document.createElement('button');sendRevision.type='button';sendRevision.className='btn orange';sendRevision.textContent='Envoyer cette nouvelle proposition';
   const cancelRevision=document.createElement('button');cancelRevision.type='button';cancelRevision.className='btn dark';cancelRevision.textContent='Annuler';cancelRevision.style.marginLeft='10px';
   const revisionStatus=document.createElement('p');revisionStatus.setAttribute('role','status');
   revisionPanel.append(revisionTitle,revisionHelp,revisionModeLabel,revisionOfferLabel,revisionFields,revisionBalance,revisionOptions,revisionMessageLabel,revisionMessage,revisionCount,previewHeading,revisionPreview,formPreview,regenerate,document.createElement('hr'),sendRevision,cancelRevision,revisionStatus);
   // La révision réutilise l'aperçu HTML officiel du devis initial, jamais un simple rendu texte.
   mailPreviewTitle.textContent='Aperçu complet de la nouvelle proposition commerciale';
   mailPreviewHelp.textContent='Même présentation que le devis initial : logo Mécascope, pièce, tarif, image lorsqu’elle est disponible et boutons client. L’aperçu ne transmet aucun message.';
   mailPreviewButton.textContent='👁 Actualiser l’aperçu de la proposition révisée';
   quotePanel.append(revisionPanel);
   let revisionMode=false;
   const euroCents=v=>{const n=Number(v);return Number.isFinite(n)?Math.round(n*100):NaN};
   const fmtEuro=n=>(n/100).toLocaleString('fr-FR',{maximumFractionDigits:2})+' €';
   const selectedRevisionPlan=()=>plans[revisionOffer.value]||plans.approfondie;
   function revisionAmounts(){
     if(revisionChoice.value==='formule'){
       const p=selectedRevisionPlan();revisionTotal.value=String(p.price);revisionTotal.disabled=true;
     }else revisionTotal.disabled=false;
     revisionDeposit.value='0';revisionDeposit.disabled=true;
     const total=euroCents(revisionTotal.value);
     const row=dossiers.find(x=>x.id===select.value);
     revisionBalance.textContent=Number.isSafeInteger(total)&&total>=1900&&total<=200000
       ?isDirectPart(row)?directPartTerms(fmtEuro(total)):'Prix de base : '+fmtEuro(total)+' · Aucun acompte · Empreinte bancaire de '+fmtEuro(total)+' sans débit initial'
       :'Vérifiez le nouveau prix de base (entre 19 et 2 000 €).';
   }
   function revisionDraft(){
     const row=dossiers.find(x=>x.id===select.value);if(!row)return '';
     const p=revisionChoice.value==='formule'?selectedRevisionPlan():(plans[row.offre]||plans.approfondie);
     const total=euroCents(revisionTotal.value);
     if(!Number.isSafeInteger(total)||total<1900)return '';
     const dt=row.details||{};
     const vehicle=[dt.brand,dt.model,dt.year].filter(Boolean).join(' ');
     const part=String(dt.part||'la pièce demandée');
     const ref=dt.ref?' (référence '+dt.ref+')':'';
     if(isDirectPart(row))return [greeting(row),'','Voici le devis révisé pour le dossier '+row.reference+' : '+p.name+' pour '+part+ref+'.',directPartTerms(fmtEuro(total)),'','Cordialement,','L’équipe Mécascope'].join('\n');
     return [
       greeting(row),
       '',
       'Suite à nos échanges, nous avons révisé notre devis concernant votre dossier '+row.reference+'. Nous souhaitons vous proposer une nouvelle proposition commerciale mieux adaptée à votre demande.',
       '',
       'Votre recherche concerne '+part+ref+(vehicle?' pour votre '+vehicle:'')+'.',
       '',
       'Notre prestation comprend toujours la vérification des références exactes et de la compatibilité de la pièce, ainsi que la recherche selon la formule et la zone géographique acceptées. La formule Web à 19 € ne comprend aucun contact avec les fournisseurs.',
       '',
       'Voici le nouveau devis proposé :',
       'Formule : '+p.name,
       'Nouveau prix de base : '+fmtEuro(total),
       'Aucun acompte : seule une empreinte bancaire du montant accepté est demandée, sans débit au démarrage.',
       'La prestation est débitée uniquement si nous trouvons une pièce compatible et si vous validez vous-même le résultat.',
       'Délai de recherche : maximum 7 jours après autorisation bancaire et réception des informations nécessaires.',
       '',
       'Les options facultatives restent inchangées et sont à votre choix :',
       '• Express 48 h : +20 €, uniquement selon les conditions du devis accepté ;',
       '• Express 24 h : +50 €, uniquement selon les conditions du devis accepté ;',
       '• Réservation 24 h auprès du fournisseur : +5 € si elle est effectivement confirmée (exclue de la formule Web).',
       '',
       'Ces options ne sont pas précochées : vous choisissez vous-même celles que vous souhaitez avant d’accepter le devis. Aucun débit n’est effectué avant la découverte et votre validation du résultat.',
       ...(!String(dt.budget??'').trim()?['','Sans budget maximal déclaré pour l’achat de la pièce, une offre compatible, disponible et à prix fournisseur vérifié pourra valider la mission de recherche ; l’achat de la pièce restera entièrement facultatif. Cette condition doit être expressément acceptée.']:[]),
       '',
       'Cette proposition révisée remplace notre devis précédent. Vous restez libre de l’accepter ou de la refuser sans engagement.',
       '',
       'Cordialement,',
       'L’équipe Mécascope'
     ].join('\n');
   }
   const updateRevisionPreview=()=>{
     revisionPreview.textContent=revisionMessage.value||'Le message à envoyer s’affichera ici.';
     revisionCount.textContent=revisionMessage.value.length+' / 2 800 caractères';
   };
   const regenerateRevision=()=>{revisionMessage.value=revisionDraft();updateRevisionPreview()};
   revisionMessage.addEventListener('input',()=>{updateRevisionPreview();mailPreviewFrame.hidden=true;mailPreviewStatus.textContent='Message modifié : cliquez sur « Actualiser l’aperçu » pour voir la nouvelle mise en page.';});
   regenerate.onclick=regenerateRevision;
   revisionChoice.onchange=()=>{
     const current=dossiers.find(x=>x.id===select.value);
     revisionOffer.value=revisionChoice.value==='personnalise'?(current?.offre||'approfondie'):revisionOffer.value;
     revisionOffer.disabled=revisionChoice.value==='personnalise';
     revisionOfferLabel.style.opacity=revisionOffer.disabled?'.7':'1';
     revisionAmounts();regenerateRevision();
   };
   revisionOffer.onchange=()=>{revisionAmounts();regenerateRevision()};
   revisionTotal.oninput=()=>{revisionAmounts();regenerateRevision()};
   revisionDeposit.oninput=()=>{revisionAmounts();regenerateRevision()};
   reviseButton.onclick=()=>{
     const d=dossiers.find(x=>x.id===select.value);
     if(!d||d.initial_paid_at||!['devis_envoye','refuse'].includes(d.statut)||d.devis_decision==='accepte')return;
     revisionMode=true;revisionPanel.hidden=false;reviseButton.hidden=true;quoteButton.hidden=true;
     personalLabel.hidden=true;aiPanel.hidden=true;optionPreview.hidden=true;priceInfo.hidden=true;
     personal.disabled=true;
     const original=plans[d.offre]||plans.approfondie;
     revisionChoice.value=d.devis_total_personnalise_centimes?'personnalise':'formule';
     revisionOffer.value=d.offre;
     revisionOffer.disabled=revisionChoice.value==='personnalise';
     revisionTotal.value=String(d.devis_total_personnalise_centimes?d.devis_total_personnalise_centimes/100:original.price);
     revisionDeposit.value='0';
     revisionAmounts();regenerateRevision();
     // Déplacer l'aperçu HTML dans le formulaire de révision, avant les actions.
     revisionPanel.insertBefore(mailPreviewPanel,sendRevision);
     mailPreviewFrame.hidden=true;mailPreviewFrame.removeAttribute('srcdoc');
     revisionStatus.textContent='Relisez le texte complet, modifiez-le si nécessaire puis envoyez le nouveau devis.';
     mailPreviewButton.click();
     if(quotePanel.parentElement?.tagName==='DETAILS')quotePanel.parentElement.open=true;
     revisionPanel.scrollIntoView?.({block:'start',behavior:'smooth'});
   };
   cancelRevision.onclick=()=>{revisionMode=false;revisionPanel.hidden=true;quotePanel.insertBefore(mailPreviewPanel,quoteButton);mailPreviewTitle.textContent='Aperçu complet de l’e-mail envoyé au client';mailPreviewButton.textContent='👁 Voir la proposition complète avant envoi';mailPreviewFrame.hidden=true;showOptions()};
   sendRevision.onclick=async()=>{
     const d=dossiers.find(x=>x.id===select.value);
     if(!d||d.initial_paid_at)return;
     const total=euroCents(revisionTotal.value),deposit=0;
     if(!Number.isSafeInteger(total)||total<1900||total>200000){revisionStatus.textContent='Montant invalide : entre 19 et 2 000 €.';return}
     const message=revisionMessage.value.trim();
     for(const required of [d.reference,fmtEuro(total),'48 h','24 h','5 €']){
       if(!message.includes(required)){revisionStatus.textContent='Le message doit conserver les informations essentielles : '+required;return}
     }
     if(message.length<80||message.length>2800){revisionStatus.textContent='Le message doit faire entre 80 et 2 800 caractères.';return}
     if(!confirm('Remplacer le précédent devis de '+d.reference+' par une nouvelle proposition de '+fmtEuro(total)+(isDirectPart(d)?' avec le paiement direct prévu, et l’envoyer au client ?':' sans acompte, avec empreinte bancaire, et l’envoyer au client ?')))return;
     sendRevision.disabled=true;revisionStatus.textContent='Envoi de la nouvelle proposition…';
     try{
       const result=await call({action:'revise_quote',id:d.id,pricingMode:revisionChoice.value,offre:revisionChoice.value==='formule'?revisionOffer.value:d.offre,proposal:message,totalCentimes:total,depositCentimes:deposit});
       revisionStatus.textContent=result.message||'Devis révisé transmis au client.';
       await syncDemandesAfterAction(d.id);
     }catch(e){revisionStatus.textContent=e.message}
     finally{sendRevision.disabled=false}
   };

   const failButton=document.createElement('button');failButton.type='button';failButton.className='btn danger';failButton.textContent='Clôturer la recherche sans résultat';failButton.hidden=true;quotePanel.append(failButton);
   wrap.append(quotePanel);
   if(path==='/admin/messages')quotePanel.hidden=true;
   const chatPanel=document.createElement('section');chatPanel.style.cssText='margin-top:22px;padding:20px;background:#182e40;border:1px solid #e6a14e;border-radius:14px';
   const chatHeading=document.createElement('h3');chatHeading.textContent='✉ Questions au client · sans devis';
   const questionTracking=document.createElement('section');
   questionTracking.style.cssText='padding:18px 20px;margin:16px 0;background:#20374a;border:2px solid #e6a14e;border-radius:13px;line-height:1.8;box-shadow:0 6px 18px #0002';
   const trackingTitle=document.createElement('strong');trackingTitle.textContent='✉ Questions au client : date d’envoi et suivi';
   const trackingContent=document.createElement('p');trackingContent.setAttribute('role','status');trackingContent.style.cssText='white-space:pre-line;margin:8px 0;color:#e3edf6';
   const trackingReload=document.createElement('button');trackingReload.type='button';trackingReload.className='btn dark small';trackingReload.textContent='↻ Vérifier la livraison et la réponse';
   const questionDates=document.createElement('div');
   questionDates.className='meca-question-dates';
   questionDates.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin:9px 0';
   questionTracking.append(trackingTitle,questionDates,trackingContent,trackingReload);
   function paintQuestionDates(saved,accepted){
    questionDates.replaceChildren();
    if(clock.parse(saved))questionDates.append(clock.time(saved,'Dernières questions enregistrées le '));
    if(clock.parse(accepted))questionDates.append(clock.time(accepted,'E-mail accepté le '));
   }
   let questionTrackingSeq=0;
   async function loadQuestionTracking(){
    const row=dossiers.find(x=>x.id===select.value),seq=++questionTrackingSeq;
    paintQuestionDates(row?.questions_envoyees_le,row?.questions_email_accepte_le);
    if(!row){trackingContent.textContent='Sélectionnez un dossier.';return}
    trackingContent.textContent='Vérification des informations de suivi…';
    try{
     const r=await call({action:'question_tracking',id:row.id});
     if(seq!==questionTrackingSeq||row.id!==select.value)return;
     const fmt=clock.format;
     const lines=[];
     paintQuestionDates(r.enregistreLe,r.accepteLe);
     if(!r.enregistreLe&&!r.accepteLe){
      trackingContent.textContent='Aucune trace d’envoi depuis « Questions au client » pour ce dossier. Un aperçu ne transmet pas de message.';
      return;
     }
     if(!r.accepteLe)lines.push('○ Envoi de l’e-mail non confirmé'+(r.erreur?' : '+r.erreur:' (historique indisponible)'));
     lines.push(r.livraisonConfirmee?'✓ E-mail livré au serveur de messagerie du client'+(r.livreLe?' · '+fmt(r.livreLe):' (Resend)'):r.etatResend?'○ Livraison non confirmée (Resend : '+r.etatResend+')':'○ Livraison non confirmée pour le moment');
     lines.push(r.ouvertureDetectee?'✓ E-mail ouvert (ouverture détectée)'+(r.ouvertLe?' · '+fmt(r.ouvertLe):''):'○ Aucune ouverture détectée à ce jour');
     lines.push(r.lienConsulteLe?'✓ Lien personnel consulté · '+fmt(r.lienConsulteLe):'○ Aucune consultation du lien confirmée');
     lines.push(r.reponseLe?'✓ Réponse du client reçue · '+fmt(r.reponseLe):'○ En attente de la réponse du client');
     trackingContent.textContent=lines.join('\n')+'\n\nUne ouverture détectée n’est pas une preuve de lecture humaine : certaines messageries chargent automatiquement les images. Sans événement, la lecture reste inconnue.';
    }catch(error){if(seq===questionTrackingSeq)trackingContent.textContent='Suivi indisponible : '+error.message}
   }
   trackingReload.onclick=()=>loadQuestionTracking();

   const chatDescription=document.createElement('p');chatDescription.className='muted';chatDescription.textContent='Préparez vos questions avant de chiffrer la recherche. Le message est enregistré dans la conversation du dossier ; le client peut y répondre depuis son espace personnel. Aucun devis ni paiement n’est demandé.';
   const chatInputLabel=document.createElement('label');chatInputLabel.textContent='Votre message au client (modifiable)';
   const chatInput=document.createElement('textarea');chatInput.rows=11;chatInput.maxLength=3000;chatInput.placeholder='Précisez les informations manquantes sur la pièce…';chatInput.style.cssText='width:100%;padding:14px;min-height:260px;line-height:1.6;border-radius:9px;background:#f7fafc;color:#1d2833;border:1px solid #adc3d8';
   chatInputLabel.append(chatInput);
   const chatActions=document.createElement('div');chatActions.style.cssText='display:flex;flex-wrap:wrap;gap:12px;margin:12px 0';
   const chatTemplate=document.createElement('button');chatTemplate.type='button';chatTemplate.className='btn dark';chatTemplate.textContent='↻ Préparer les questions types';
   const chatPreviewButton=document.createElement('button');chatPreviewButton.type='button';chatPreviewButton.className='btn dark';chatPreviewButton.textContent='👁 Aperçu complet avant envoi';
   chatActions.append(chatTemplate,chatPreviewButton);
   const chatPreviewArea=document.createElement('div');chatPreviewArea.hidden=true;chatPreviewArea.style.cssText='margin:16px 0;padding:14px;background:#fff;border-radius:12px';
   const chatPreviewFrame=document.createElement('iframe');chatPreviewFrame.title='Aperçu Mécascope des questions au client';chatPreviewFrame.setAttribute('sandbox','');chatPreviewFrame.style.cssText='display:block;width:100%;min-height:650px;border:0;border-radius:10px;background:#fff';
   chatPreviewArea.append(chatPreviewFrame);
   const chatButton=document.createElement('button');chatButton.type='button';chatButton.className='btn orange';chatButton.textContent='Envoyer mes questions au client';
   const chatStatus=document.createElement('p');chatStatus.setAttribute('role','status');
   const dossierFiles=pickMessageFiles();
   chatPanel.append(chatHeading,chatDescription,chatInputLabel,dossierFiles.element,chatActions,chatPreviewArea,chatButton,chatStatus);wrap.append(chatPanel);
   // Suivi visible immédiatement sous la fiche client, sans chercher dans le formulaire de questions.
   detail.after(questionTracking);
   // Fiche archivée : lecture de l'historique et réouverture, sans proposition ni messages automatiques.
   const archivePanel=document.createElement('section');archivePanel.className='panel meca-archive-banner';
   archivePanel.style.cssText='padding:18px 22px;margin:12px 0;background:#352b29;border:2px solid #e3ad68;border-radius:12px';
   const archiveHeading=document.createElement('h3');archiveHeading.textContent='📁 Dossier clôturé · conservé dans le fichier clients';
   const archiveText=document.createElement('p');archiveText.style.cssText='white-space:pre-line;line-height:1.6';
   const archiveReopen=document.createElement('button');archiveReopen.type='button';archiveReopen.className='btn orange';archiveReopen.textContent='↻ Rouvrir ce dossier';
   const archiveMessage=document.createElement('p');archiveMessage.setAttribute('role','status');
   archivePanel.append(archiveHeading,archiveText,archiveReopen,archiveMessage);detail.after(archivePanel);
   archivePanel.hidden=true;
   archiveReopen.onclick=async()=>{
     const d=dossiers.find(x=>x.id===select.value);
     if(!d?.cloture_admin_le)return;
     if(!confirm('Rouvrir le dossier '+(d.reference||'')+' ? Il reviendra dans les demandes actives. Aucun nouveau devis ni paiement ne sera envoyé.'))return;
     archiveReopen.disabled=true;archiveMessage.textContent='Réouverture en cours…';
     try{
       const result=await call({action:'reopen_dossier',id:d.id,type:'unitaire'});
       if(!result.ok)throw Error(result.message||'Réouverture non confirmée');
       archiveMessage.textContent='Dossier rouvert : retour dans les demandes actives.';
       d.cloture_admin_le=null;d.statut=result.statut||'deposee';archivePanel.hidden=true;
       await syncDemandesAfterAction(d.id);
     }catch(e){archiveMessage.textContent='Réouverture impossible : '+e.message}
     finally{archiveReopen.disabled=false}
   };


   const notesPanel=document.createElement('section');notesPanel.className='panel meca-admin-notes';
   notesPanel.style.cssText='margin:15px 0;padding:19px;background:#1e3040;border:2px solid #e4a654;border-radius:13px';
   const notesTitle=document.createElement('h3');notesTitle.textContent='📝 Bloc-notes privé · recherches du dossier';
   const notesHelp=document.createElement('p');notesHelp.className='muted';notesHelp.textContent='Références OEM, liens fournisseurs, prix, pistes de recherche et remarques. Notes internes uniquement : rien n’est transmis au client.';
   const notesText=document.createElement('textarea');notesText.rows=9;notesText.maxLength=25000;notesText.placeholder='Exemple :\nRéférence OEM : 123456\nhttps://exemple-fournisseur.fr/piece\nFournisseur contacté le…\nPrix constaté : …';
   notesText.style.cssText='display:block;width:100%;box-sizing:border-box;min-height:210px;padding:14px;background:#fff;color:#203040;border:1px solid #b5c8d8;border-radius:9px;resize:vertical;font:15px/1.65 ui-monospace,Consolas,monospace';
   const notesActions=document.createElement('div');notesActions.style.cssText='display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:12px';
   const notesSave=document.createElement('button');notesSave.type='button';notesSave.className='btn orange';notesSave.textContent='💾 Enregistrer les notes';
   const notesReload=document.createElement('button');notesReload.type='button';notesReload.className='btn dark';notesReload.textContent='↻ Recharger depuis le serveur';
   const notesCount=document.createElement('small');notesCount.className='muted';notesActions.append(notesSave,notesReload,notesCount);
   const notesStatus=document.createElement('p');notesStatus.setAttribute('role','status');notesStatus.style.cssText='font-size:13px;color:#cbd9e4;margin-top:10px';
   const notesLinks=document.createElement('div');notesLinks.style.cssText='display:flex;flex-direction:column;gap:6px;margin-top:10px;overflow-wrap:anywhere';
   notesPanel.append(notesTitle,notesHelp,notesText,notesActions,notesStatus,notesLinks);
   function returnNotesToDossier(){
    if(notesHome)notesHome.prepend(notesPanel);
    else questionTracking.after(notesPanel);
   }
   returnNotesToDossier();
   const notesCache=new Map();let activeNoteId='',notesSequence=0;
   const notesFmt=clock.format;
   const renderNoteLinks=value=>{
     notesLinks.replaceChildren();
     const found=String(value||'').match(/https?:\/\/[^\s<>"']+/gi)||[];
     const urls=[...new Set(found.map(x=>x.replace(/[),.;!?]+$/,'')))].slice(0,30);
     if(!urls.length)return;
     const heading=document.createElement('strong');heading.textContent='Liens enregistrés dans vos notes';notesLinks.append(heading);
     for(const raw of urls){
       try{const u=new URL(raw);if(!['http:','https:'].includes(u.protocol))continue;
       const link=document.createElement('a');link.href=u.href;link.textContent=u.href;link.rel='noopener noreferrer';link.target='_blank';link.style.color='#f5b765';notesLinks.append(link)}
       catch{}
     }
   };
   const showNoteState=()=>{
     const state=notesCache.get(activeNoteId);
     notesCount.textContent=notesText.value.length.toLocaleString('fr-FR')+' / 25 000';
     if(!state)return;
     if(state.error)notesStatus.textContent=state.error;
     else if(state.saving)notesStatus.textContent='Sauvegarde en cours…';
     else if(state.dirty)notesStatus.textContent='Modifications non encore enregistrées · sauvegarde automatique';
     else notesStatus.textContent='✓ Enregistré dans Mécascope'+(state.version?' le '+notesFmt(state.version):'');
   };
   const saveNote=async id=>{
     const state=notesCache.get(id);
     if(!state||!state.dirty)return;
     if(state.saving)return state.promise;
     clearTimeout(state.timer);state.saving=true;state.error='';if(activeNoteId===id)showNoteState();
     const textToSave=state.text,versionToSave=state.version;
     state.promise=(async()=>{
       try{
         const result=await call({action:'dossier_note',id,operation:'enregistrer',content:textToSave,version:versionToSave});
         state.version=result.modifie_le||null;
         state.dirty=state.text!==textToSave;
         state.error='';
         if(state.dirty)state.timer=setTimeout(()=>saveNote(id).catch(()=>{}),500);
       }catch(e){state.dirty=true;state.error='⚠ Sauvegarde impossible : '+e.message+' · Copiez vos notes avant de quitter cette page.'}
       finally{state.saving=false;if(activeNoteId===id)showNoteState()}
     })();
     return state.promise;
   };
   const loadNote=async (id,force=false)=>{
     const seq=++notesSequence;
     if(!id){activeNoteId='';notesPanel.hidden=true;return}
     activeNoteId=id;notesPanel.hidden=false;
     let state=notesCache.get(id);
     if(state&&!force){notesText.value=state.text;renderNoteLinks(state.text);showNoteState();return}
     if(state?.dirty&&!force)return;
     notesText.value='';notesText.disabled=true;notesStatus.textContent='Chargement des notes privées…';notesLinks.replaceChildren();
     try{
       const result=await call({action:'dossier_note',id,operation:'lire'});
       if(seq!==notesSequence||activeNoteId!==id)return;
       state={text:String(result.contenu||''),version:result.modifie_le||null,dirty:false,saving:false,timer:null,promise:null,error:''};
       notesCache.set(id,state);notesText.value=state.text;renderNoteLinks(state.text);showNoteState();
     }catch(e){if(seq===notesSequence&&activeNoteId===id)notesStatus.textContent='Notes indisponibles : '+e.message}
     finally{if(seq===notesSequence&&activeNoteId===id)notesText.disabled=false}
   };
   notesText.addEventListener('input',()=>{
     const id=activeNoteId;if(!id)return;
     let state=notesCache.get(id);
     if(!state){state={text:'',version:null,dirty:false,saving:false,timer:null,promise:null,error:''};notesCache.set(id,state)}
     state.text=notesText.value;state.dirty=true;state.error='';
     clearTimeout(state.timer);state.timer=setTimeout(()=>saveNote(id).catch(()=>{}),900);
     renderNoteLinks(state.text);showNoteState();
   });
   notesSave.onclick=()=>{if(activeNoteId)saveNote(activeNoteId).catch(()=>{})};
   notesReload.onclick=()=>{
     const id=activeNoteId,state=notesCache.get(id);
     if(state?.dirty&&!confirm('Des modifications ne sont pas encore enregistrées. Les abandonner et recharger ?'))return;
     if(state)clearTimeout(state.timer);
     notesCache.delete(id);loadNote(id,true).catch(()=>{});
   };

   const chatDraft=row=>{
     if(isInspectionIntake(row))return ['Bonjour '+(row.contact||'Madame, Monsieur')+',','','Nous avons bien reçu votre demande d’inspection. Pour préparer le devis, pourriez-vous confirmer le lieu de visite, les créneaux possibles et les points que vous souhaitez faire vérifier ? Aucun paiement ne vous est demandé à cette étape.','','Cordialement,','L’équipe Mécascope'].join('\n');
     if(isVehicleIntake(row))return ['Bonjour '+(row.contact||'Madame, Monsieur')+',','','Pour préciser votre recherche de véhicule, pourriez-vous nous confirmer les modèles qui vous intéressent, votre budget maximal et les critères sur lesquels vous ne souhaitez pas faire de compromis ? Si vous avez déjà repéré une annonce, vous pouvez également nous communiquer son lien.','','Vous pouvez nous répondre depuis le lien de votre dossier. Aucun paiement ne vous est demandé à cette étape.','','Cordialement,','L’équipe Mécascope'].join('\n');
     const d=row?.details||{},v=[d.brand,d.model,d.year].filter(Boolean).join(' ');
     const part=String(d.part||'la pièce recherchée'),ref=d.ref?' (référence '+d.ref+')':'';
     return ['Bonjour '+(String(row?.contact||'').trim()||'Madame, Monsieur')+',','','Nous vous remercions d’avoir contacté Mécascope au sujet de '+part+ref+(v?' pour votre '+v:'')+'.','','Avant de vous proposer une prestation de recherche adaptée, nous souhaitons vérifier quelques informations pour identifier précisément la pièce dont vous avez besoin.','','Pourriez-vous nous préciser :','','• La référence exacte inscrite sur la pièce (ou sa référence constructeur OEM), si vous la connaissez ;','• La motorisation et la version précise du véhicule, ainsi que son année ;','• Si possible, une ou plusieurs photographies de la pièce ou de sa plaque d’identification ;','• Toute précision sur la compatibilité, l’état souhaité et votre budget maximal.','','Vous pouvez nous répondre directement depuis votre espace personnel Mécascope, dans la conversation de votre dossier '+String(row?.reference||'')+'.','','Nous examinerons vos réponses avant de vous adresser, si nécessaire, une proposition commerciale. Aucun paiement ne vous est demandé à cette étape.','','Cordialement,','L’équipe Mécascope'].join('\n');
   };
   // Aperçu toujours visible : chaque modification du texte met à jour le courrier complet,
   // même lorsque la zone est vide. Protection contre les réponses réseau dans le désordre.
   let chatPreviewTimer=null,chatPreviewSequence=0;
   chatPreviewArea.hidden=false;
   const chatPreviewNotice=document.createElement('p');
   chatPreviewNotice.className='muted';chatPreviewNotice.setAttribute('role','status');
   chatPreviewNotice.textContent='L’aperçu complet Mécascope s’affiche ici et se met à jour automatiquement.';
   chatPreviewArea.before(chatPreviewNotice);
   const chatPreviewUpdate=async()=>{
     const seq=++chatPreviewSequence;
     const row=dossiers.find(x=>x.id===select.value);
     if(!row){chatPreviewNotice.textContent='Sélectionnez un dossier pour voir son courrier.';return}
     const message=chatInput.value;
     chatPreviewNotice.textContent='Actualisation de l’aperçu…';
     try{
       const result=await call({action:'preview_questions',id:row.id,message});
       if(seq!==chatPreviewSequence||row.id!==select.value||message!==chatInput.value)return;
       if(!result.html)throw Error('Modèle du courrier indisponible');
       chatPreviewFrame.srcdoc=result.html;
       chatPreviewArea.hidden=false;
       chatPreviewNotice.textContent='Aperçu à jour · en-tête, rappel de la demande, bouton de réponse et pied de page conservés. Aucun message envoyé.';
     }catch(e){
       if(seq!==chatPreviewSequence||row.id!==select.value)return;
       chatPreviewNotice.textContent='Impossible d’actualiser l’aperçu : '+e.message+'. Le dernier aperçu reste affiché.';
     }
   };
   const queueChatPreview=(immediate=false)=>{
     clearTimeout(chatPreviewTimer);
     // Invalider tout ancien résultat dès la première frappe.
     ++chatPreviewSequence;
     chatPreviewNotice.textContent='Modification en cours…';
     chatPreviewTimer=setTimeout(chatPreviewUpdate,immediate?0:450);
   };
   const updateChatDraft=row=>{
     if(!row)return;
     chatInput.placeholder=isInspectionIntake(row)?'Précisez le lieu ou le créneau de l’inspection…':isVehicleIntake(row)?'Précisez les critères manquants pour le véhicule…':'Précisez les informations manquantes sur la pièce…';
     chatInput.value=chatDraft(row);
     queueChatPreview(true);
   };
   chatInput.addEventListener('input',()=>queueChatPreview());
   chatTemplate.onclick=()=>{
     const row=dossiers.find(x=>x.id===select.value);
     if(row)updateChatDraft(row);
   };
   chatPreviewButton.textContent='↻ Actualiser l’aperçu maintenant';
   chatPreviewButton.onclick=()=>queueChatPreview(true);
   const plans={web_mondiale:{price:19,initial:0,solde:19,days:7,name:'Recherche Web uniquement'},ciblee:{price:39,initial:0,solde:39,days:3,name:'Recherche ciblée'},approfondie:{price:79,initial:0,solde:79,days:5,name:'Recherche approfondie'},expert:{price:149,initial:0,solde:149,days:7,name:'Investigation Expert'}};
   const dossierName=row=>String(row?.contact||'').trim();
   const countryByBrand={volkswagen:'Allemagne',audi:'Allemagne',bmw:'Allemagne',mercedes:'Allemagne',opel:'Allemagne',porsche:'Allemagne',renault:'France',peugeot:'France',citroen:'France',citroën:'France',fiat:'Italie',alfa:'Italie',seat:'Espagne',skoda:'République tchèque',škoda:'République tchèque',toyota:'Japon',nissan:'Japon',honda:'Japon',volvo:'Suède',saab:'Suède',hyundai:'Corée du Sud',kia:'Corée du Sud',ford:'États-Unis',chevrolet:'États-Unis'};
   const greeting=row=>titleSelect.value
     ?'Bonjour '+titleSelect.value+(dossierName(row)?' '+dossierName(row):'')+','
     :'Bonjour Madame, Monsieur'+(dossierName(row)?' '+dossierName(row):'')+',';
   const abroad=row=>{const brand=String(row?.details?.brand||'').toLocaleLowerCase('fr-FR').trim();const country=countryByBrand[brand];return country&&country!=='France'?'Si les premières pistes françaises ne suffisent pas, je pourrai également solliciter des fournisseurs en '+country+', pays historiquement lié à la marque '+String(row?.details?.brand||'')+'. Cela reste une piste de recherche, sans garantie de disponibilité ni d’origine de la pièce.':'Je commencerai par des pistes françaises et, si cette référence est difficile à trouver, j’élargirai la recherche à des fournisseurs étrangers appropriés.'};
   let draftDirty=false;personal.addEventListener('input',()=>{draftDirty=true});
   function defaultDraft(row,formule){
    const p=plans[formule]||plans.approfondie,d=row?.details||{};
    const vehicle=[d.brand,d.model,d.year].filter(Boolean).join(' ');
    const part=String(d.part||'la pièce demandée');
    const reference=d.ref?(' (référence '+d.ref+')'):'';
    if(isDirectPart(row,formule))return [greeting(row),'','J’ai étudié votre demande concernant '+part+reference+(vehicle?' pour votre '+vehicle:'')+'.','Je vous propose la formule '+p.name+' : délai de '+p.days+' jours ouvrés après paiement et réception des informations nécessaires.',directPartTerms(p.price+' €'),'','Cordialement,','L’équipe Mécascope'].join('\n');
    return [
      greeting(row),
      '',
      'J’ai étudié votre demande concernant '+part+reference+(vehicle?' pour votre '+vehicle:'')+'.',
      '',
      'Je vais d’abord vérifier les références exactes et la compatibilité pour éviter de vous orienter vers une mauvaise pièce. Il faudra également confirmer les stocks réels auprès de fournisseurs adaptés.',
      '',
      abroad(row),
      '',
      ...(String(row?.telephone||'').trim()?[]:['Afin de pouvoir vous joindre rapidement si un fournisseur répond ou si une précision est nécessaire, pourriez-vous également me communiquer un numéro de téléphone ?','']),
      ...(String(d.budget??'').trim()?[]:['Vous n’avez pas fixé de budget maximal pour l’achat de la pièce. Je pourrai donc examiner les offres fournisseurs sans plafond de prix. Si je trouve une pièce compatible, réellement disponible, avec un prix fournisseur vérifié, ma mission de recherche sera considérée comme réussie, quel que soit ce prix, et le solde de la prestation sera dû selon le devis. Vous resterez libre d’acheter ou non la pièce : aucun achat ne sera effectué sans votre accord.','']),
      'Compte tenu de ces vérifications, je vous propose la formule '+p.name+' à '+p.price+' €, avec un délai de '+p.days+' jours ouvrés après acceptation, autorisation bancaire et réception des informations nécessaires.',
      '',
      'Si vous acceptez le devis, seule une empreinte bancaire correspondant au montant total accepté sera demandée : aucun montant ne sera débité au démarrage. Si nous trouvons une pièce correspondant aux caractéristiques que vous avez communiquées, avec compatibilité, disponibilité et prix vérifiés dans votre budget approuvé, le montant de la prestation sera automatiquement débité. Si nous ne trouvons pas de pièce conforme dans le délai convenu, l’empreinte sera annulée et aucun montant de recherche ne sera encaissé. Vous restez libre d’acheter ou non la pièce auprès du fournisseur. Les options Express et réservation éventuelles seront détaillées avant votre validation.',
      '',
      'Vous restez libre de votre choix.',
      '',
      'Cordialement,',
      'L’équipe Mécascope'
    ].join('\n');
   }
   function buildProposal(){
     const row=dossiers.find(x=>x.id===select.value);
     if(row?.statut==='devis_envoye'&&row.proposition_texte)return row.proposition_texte;
     return 'Dossier '+(row?.reference||'à sélectionner')+'\n\n'+personal.value.trim();
   }
   function setPriceInfo(){
    const row=dossiers.find(x=>x.id===select.value),p=plans[planSelect.value]||plans.ciblee;
    if(isDirectPart(row,planSelect.value)){priceInfo.textContent=directPartTerms(p.price+' €');return;}
    priceInfo.textContent='Formule '+p.price+' € : empreinte bancaire sans débit initial ; capture automatique du montant accepté uniquement après résultat conforme vérifié. En l’absence de résultat conforme : annulation de l’empreinte, aucun débit de recherche.'}
   function renderAssessment(q){
     if(!q||!plans[q.formule]){assessmentBody.textContent='Analyse IA non disponible ou en cours. Vous pouvez choisir vous-même la formule et rédiger le devis, puis confirmer son envoi.';quoteButton.disabled=!plans[planSelect.value];return}
     const p=plans[q.formule];if(!planSelect.value||!plans[planSelect.value])planSelect.value=q.formule;planSelect.disabled=false;
     assessmentBody.textContent='Recommandation IA (modifiable par l’administrateur) : '+p.name+' — '+p.price+' €'
       +'\nDélai prévu : '+p.days+' jours ouvrés'
       +'\n'+(isDirectPart(dossiers.find(x=>x.id===select.value),planSelect.value)?directPartTerms(p.price+' €'):'Empreinte bancaire selon les conditions du devis historique.')
       +'\nDifficulté : '+(q.difficulte||'évaluation à confirmer')
       +'\nAnalyse / justification : '+(q.justification||'références et compatibilité à vérifier')
       +'\nPoints sensibles : '+(Array.isArray(q.risques)?q.risques.join(' ; '):q.risques||'à vérifier')
       +'\nRecherche : en France, et auprès de fournisseurs étrangers si le dossier le justifie.'
       +'\n\nVous êtes libre de choisir une autre formule avant l’envoi. L’IA ne prend jamais la décision commerciale finale.';
     quoteButton.disabled=false;setPriceInfo();
   }
   planSelect.addEventListener('change',()=>{
     const row=dossiers.find(x=>x.id===select.value);
     if(!row||!plans[planSelect.value])return;
     setPriceInfo();
     const direct=isDirectPart(row,planSelect.value);quoteHelp.hidden=direct;humanHelp.hidden=direct;optionPreview.hidden=direct;
     quoteButton.disabled=false;
     if(row.statut==='deposee'){
       if(draftDirty){proposalStatus.textContent='Formule changée : vérifiez et mettez à jour le prix et le délai dans votre texte personnalisé.'}
       else{personal.value=defaultDraft(row,planSelect.value);proposalStatus.textContent='Brouillon mis à jour avec la formule choisie.'}
     }
   });
   let currentAiDossier=null;
   async function analyzeCurrent(force=false){
     const row=dossiers.find(x=>x.id===select.value);if(!row||isNonPartIntake(row)||row.type_dossier==='professionnel'||!['deposee','devis_envoye'].includes(row.statut))return;
     const id=row.id;
     if(!force&&currentAiDossier===id)return;
     if(row.qualification_ia?.formule){renderAssessment(row.qualification_ia);return}
     currentAiDossier=id;aiBtn.disabled=true;aiStatus.textContent='L’IA examine la demande et prépare une réponse…';
     try{
       const r=await fetch('/api/qualification',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,contact:row.contact||'',civilite:titleSelect.value||null}),cache:'no-store'});
       const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.message||'Analyse indisponible');
       if(select.value!==id)return;
       const q=data.qualification||{},key=q.formule;
       if(!plans[key])throw Error('Formule IA invalide : envoi bloqué');
       row.qualification_ia=q;renderAssessment(q);
       if(row.statut==='deposee'&&!draftDirty){
         const chosen=plans[planSelect.value]?planSelect.value:key;
         if(isDirectPart(row,chosen)){personal.value=defaultDraft(row,chosen);aiStatus.textContent='Brouillon préparé avec les conditions du paiement direct.';setPriceInfo();return;}
         const text=chosen===key?String(q.message_client||'').trim():'';
         // Le tarif affiché et le message sont toujours le même : une suggestion hors tarif est rejetée.
         const exact=String(plans[chosen].price)+' €';
         const draft=text.length>75&&text.includes(exact)?text:defaultDraft(row,chosen);
         const heading=greeting(row);
         const telephoneManquant=!String(row.telephone||'').trim();
         const budgetManquant=!String(row.details?.budget??'').trim();
         const first=draft.replace(/^Bonjour[^\n]*/,heading)
           .replace(/\s*Vous restez libre de votre choix\.[\s\S]*$/,'')
           .replace(/\s*Cordialement,[\s\S]*$/,'').trimEnd();
         const phoneLine=telephoneManquant?'\n\nPourriez-vous également me communiquer un numéro de téléphone afin de pouvoir vous joindre rapidement si un fournisseur a besoin d’une confirmation ?':'';
         const budgetLine=budgetManquant?'\n\nVous n’avez pas fixé de budget maximal pour la pièce. Toute offre fournisseur conforme, vérifiée et disponible pourra donc valider ma mission de recherche quel que soit son prix, et le solde de la prestation sera dû. Vous garderez le choix d’acheter ou non la pièce ; aucun achat ne sera effectué sans votre accord.':'';
         personal.value=first+phoneLine+budgetLine+'\n\nVous restez libre de votre choix.\n\nCordialement,\nL’équipe Mécascope';
       }
       aiDetails.textContent='Difficulté : '+(q.difficulte||'à préciser')+'\nPourquoi cette formule : '+(q.justification||'à vérifier')+'\nRisques / contrôles : '+(Array.isArray(q.risques)?q.risques.join(' ; '):q.risques||'à vérifier')+'\nInformations utiles : '+(Array.isArray(q.questions_client)?q.questions_client.join(' ; '):'—')+'\nPistes de recherche : '+(Array.isArray(q.pistes_recherche)?q.pistes_recherche.join(' ; '):'—');
       aiStatus.textContent='Proposition IA préparée. Vous pouvez modifier librement le message et la formule ; rien n’a été envoyé.';
       setPriceInfo();
     }catch(e){if(select.value===id){aiStatus.textContent='IA indisponible : '+e.message+' — vous pouvez utiliser et modifier le brouillon déjà préparé.';currentAiDossier=null}}
     finally{aiBtn.disabled=false}
   }
   aiBtn.onclick=()=>{
     const row=dossiers.find(x=>x.id===select.value);
     if(row?.qualification_ia?.formule){renderAssessment(row.qualification_ia);aiStatus.textContent='La recommandation est figée : aucune nouvelle estimation de prix n’est lancée.';return}
     analyzeCurrent(true);
   };
   titleSelect.onchange=()=>{
     if(draftDirty){proposalStatus.textContent='Civilité modifiée : corrigez seulement la salutation si vous avez déjà personnalisé le texte.';return}
     const row=dossiers.find(x=>x.id===select.value);if(row&&row.statut==='deposee'){personal.value=personal.value.replace(/^Bonjour[^\\n]*/,greeting(row))}
   };
   chatButton.onclick=async()=>{
     const row=dossiers.find(x=>x.id===select.value),message=chatInput.value.trim();
     if(!row||message.length<20){chatStatus.textContent='Choisissez un dossier et renseignez au moins 20 caractères de questions.';return}
     if(!confirm('Envoyer ces questions au client dans sa conversation Mécascope, sans devis ni paiement ?'))return;
     if(chatButton.disabled)return;
     chatButton.disabled=true;dossierFiles.lock(true);
     chatStatus.textContent='Envoi en cours…';
     try{
       const files=await dossierFiles.encode();
       if(select.value!==row.id||!main.isConnected)return;
       const response=await call({action:'chat',id:row.id,message,messageType:'questions',...(files.length?{files}:{})});
       if(select.value!==row.id)return;
       dossierFiles.clear();
       chatStatus.textContent=response.message||'Questions enregistrées dans la conversation.';
       // Le rafraîchissement ne doit pas faire passer un envoi enregistré pour un échec.
       const [latest]=await Promise.allSettled([refreshHistory(),loadQuestionTracking()]);
       if(select.value!==row.id)return;
       const stored=latest.status==='fulfilled'&&latest.value?.find(m=>m.id===response.id);
       if(clock.parse(stored?.cree_le))chatStatus.append(' ',clock.time(stored.cree_le,'Enregistré le '));
       void syncDemandesAfterAction(row.id).catch(()=>{});
     }catch(e){
       if(select.value===row.id)chatStatus.textContent='Envoi non confirmé : '+e.message+' Vérifie le suivi ci-dessus avant de réessayer.';
     }finally{chatButton.disabled=false;dossierFiles.lock(false)}
   };
   form.insertAdjacentHTML('beforeend','<label class="wide"><input type="checkbox" name="expressEligible"> Délai Express tenu et éligible au supplément prévu</label><label class="wide"><input type="checkbox" name="reservationConfirmed"> Réservation fournisseur effectivement confirmée</label>');

   function showOptions(){
     const row=dossiers.find(x=>x.id===select.value),existing=row?.statut==='devis_envoye';
     const direct=isDirectPart(row,planSelect.value||row?.offre);
     quoteHelp.hidden=direct;humanHelp.hidden=direct;optionPreview.hidden=direct;
     const memo=row&&firstOfferMemos.get(row.id);
     firstOfferNotice.hidden=!memo;
     if(memo){
       const formatted=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(Number(memo.total_centimes)/100);
       const previousName={web_mondiale:'Recherche Web',ciblee:'Recherche ciblée',approfondie:'Recherche approfondie',expert:'Investigation Expert'}[memo.offre]||'Formule précédente';
       const date=memo.envoye_le?new Date(memo.envoye_le).toLocaleDateString('fr-FR'):'';
       firstOfferNotice.textContent='📌 MÉMO INTERNE — Première offre réellement envoyée le '+date+' : '+previousName+' à '+formatted+' (tarif de base, hors options éventuelles). Pensez à conserver ce montant lors du nouveau devis. Cette indication n’est pas envoyée au client et ne change pas les conditions actuelles d’empreinte bancaire.';
     }

     // Plus aucune proposition de formule depuis la fiche de demande humaine : les choix se font côté client.
     quotePanel.hidden=true;
     revisionMode=false;revisionPanel.hidden=true;
     personalLabel.hidden=false;aiPanel.hidden=false;priceInfo.hidden=false;
     reviseButton.hidden=!row||!!row.initial_paid_at||!['devis_envoye','refuse'].includes(row.statut)||row.devis_decision==='accepte';
     if(row?.revision_demandee_le){
       proposalStatus.textContent='🔔 DEMANDE DE RÉVISION CLIENT — Le devis est suspendu. Informations complémentaires : '+JSON.stringify(row.revision_demande_details?.champs||{})+' · Motif : '+String(row.revision_demande_details?.motif||'aucun')+'. Utilisez « Modifier le devis » pour préparer et transmettre la nouvelle proposition.';
       proposalStatus.style.cssText='padding:14px;border:2px solid #f0a047;border-radius:9px;background:#49341a;color:#ffdda6;white-space:pre-wrap';
     }else{proposalStatus.style.cssText=''}
     if(compactDemandes&&composerPanel){const show=!!(row?.initial_paid_at)&&!isNonPartIntake(row);composerPanel.hidden=!show;composerPanel.style.display=show?'':'none'}
     quoteButton.hidden=!row||!!row.revision_demandee_le||!['deposee','devis_envoye'].includes(row.statut)||(existing&&row.devis_decision!=='en_attente');
     failButton.hidden=!row||row.statut!=='acompte_paye';
     personal.disabled=existing||row?.statut==='refuse';planSelect.disabled=existing||row?.statut==='refuse'||!row;
     quoteButton.textContent=existing?'Renvoyer le même devis':'Envoyer ma proposition au client';
     draftDirty=false;
     const key=row?.offre||row?.qualification_ia?.formule;
     planSelect.value=key&&plans[key]?key:'';
     personal.value=(existing||row?.statut==='refuse')?(row.proposition_texte||''):(row&&key&&plans[key]?defaultDraft(row,key):'');
     if(!row?.revision_demandee_le)proposalStatus.textContent='';aiDetails.textContent='';aiStatus.textContent='';currentAiDossier=null;
     if(row?.devis_total_personnalise_centimes){priceInfo.textContent='DEVIS RÉVISÉ : total '+(row.devis_total_personnalise_centimes/100).toLocaleString('fr-FR')+' € · acompte '+(row.devis_acompte_personnalise_centimes/100).toLocaleString('fr-FR')+' € · solde '+((row.devis_total_personnalise_centimes-row.devis_acompte_personnalise_centimes)/100).toLocaleString('fr-FR')+' €. Les options Express éventuelles restent facultatives.'}
     if(row?.qualification_ia?.formule)renderAssessment(row.qualification_ia);
     else if(row?.statut==='deposee'){renderAssessment(null);analyzeCurrent()}
     else{assessmentBody.textContent='Aucune qualification IA disponible : choisissez et justifiez votre formule manuellement.';quoteButton.disabled=!plans[planSelect.value]}
   }
   quoteButton.onclick=async()=>{
     const row=dossiers.find(x=>x.id===select.value);if(!row)return;
     const fixed=planSelect.value;
     if(!plans[fixed]){proposalStatus.textContent='Choisissez une formule avant d’envoyer la proposition.';return}
     const message=buildProposal();
     const negotiated=Number.isInteger(row.devis_total_personnalise_centimes)&&row.devis_total_personnalise_centimes!==null?row.devis_total_personnalise_centimes/100:plans[fixed].price;
     const requiredPrice=negotiated.toLocaleString('fr-FR',{maximumFractionDigits:2})+' €';
     if(!message.includes(requiredPrice)){proposalStatus.textContent='Le message doit contenir le tarif exact enregistré : '+requiredPrice+'. Corrigez la proposition avant envoi.';return}
     if(message.length<80||message.length>2800){proposalStatus.textContent='Vérifiez votre message (80 à 2 800 caractères, référence comprise).';return}
     if(isDirectPart(row,fixed)&&/empreinte bancaire|sans débit immédiat|solde de la prestation/i.test(message)){proposalStatus.textContent='Retirez les anciennes conditions bancaires du message : ce devis prévoit un paiement au départ et un remboursement si aucune pièce conforme n’est trouvée.';return;}
     if(!confirm('Envoyer votre proposition de '+(negotiated||'—')+' € à '+(row.contact||'ce client')+(isDirectPart(row,fixed)?' ?':' avec toutes les options facultatives à sélectionner sur son devis ?')))return;
     quoteButton.disabled=true;proposalStatus.textContent='Envoi de votre proposition…';
     try{const result=await call({action:'quote',id:row.id,offre:planSelect.value,proposal:message});proposalStatus.textContent=result.message||'Devis transmis au client.';await syncDemandesAfterAction(row.id)}
     catch(e){proposalStatus.textContent=e.message}finally{quoteButton.disabled=false}
   };
   failButton.onclick=async()=>{const d=dossiers.find(x=>x.id===select.value);if(!d||!confirm('Clôturer cette recherche comme infructueuse, sans solde à payer ?'))return;
    failButton.disabled=true;try{await call({action:'fail',id:d.id});await call({action:'reply',id:d.id,found:false,message:'Nous vous informons que notre recherche n’a pas permis d’identifier une pièce conforme. Aucun solde de réussite n’est dû. Nous restons à votre disposition pour tout complément.'});status.textContent='Recherche clôturée et client informé.';await syncDemandesAfterAction(d.id)}catch(e){alert(e.message)}finally{failButton.disabled=false}
   };


   history.style.cssText='display:flex;flex-direction:column;gap:14px;min-height:130px;max-height:560px;overflow:auto;padding:18px;background:#111923;border:1px solid #65798b;border-radius:13px;white-space:normal;line-height:1.55';
   let historyRevision=0,quoteMailHistory=null,quoteReplyHistory=null,passiveCommercial=null,preferredQuoteFocused=false;
   async function refreshHistory(){
    const id=select.value,sequence=++historyRevision;
    history.replaceChildren();quoteMailHistory?.replaceChildren();quoteReplyHistory?.replaceChildren();
    if(!id){history.textContent='Sélectionnez une conversation.';return}
    try{
     const r=await call({action:'messages',id});
     if(select.value!==id||sequence!==historyRevision)return;
     const messages=Array.isArray(r.messages)?r.messages:[];
     dossierIntake?.setConversation(id,messages);
     const quotes=Array.isArray(r.devis)?r.devis:[];
     const quoteRefs=Array.isArray(r.devis_references)?r.devis_references:[];
     const wantedQuote=new URLSearchParams(location.hash.split('?')[1]||'').get('devis');
     const wantedVersion=quoteRefs.find(q=>q.reference_devis===wantedQuote)?.version;
     let quoteTarget=null;
     if(quoteMailHistory)for(const q of quoteRefs){
      const summary=document.createElement('p');summary.textContent=q.reference_devis+' · version '+q.version+' · envoyé le '+clock.format(q.envoye_le);
      if(q.reference_devis===wantedQuote)quoteTarget=summary;
      quoteMailHistory.append(summary);
     }
     if(quoteMailHistory)for(const q of quotes){
      const block=document.createElement('article');block.className='panel';block.style.cssText='margin-top:10px;padding:12px;overflow-wrap:anywhere';
      const text=document.createElement('p');text.style.whiteSpace='pre-wrap';text.textContent=q.contenu||'Texte d’origine non enregistré.';
      block.append(clock.header(q.sujet+' · version '+q.version,q.courriel_accepte_le,'Envoyé le '),text,clock.mail(q));
      if(wantedVersion!=null&&String(q.version)===String(wantedVersion))quoteTarget=block;
      quoteMailHistory.append(block);
     }
     if(quoteTarget){
      quoteTarget.classList.add('meca-quote-target');quoteTarget.tabIndex=-1;
      if(!preferredQuoteFocused){preferredQuoteFocused=true;requestAnimationFrame(()=>{if(quoteTarget.isConnected){quoteTarget.focus({preventScroll:true});quoteTarget.scrollIntoView({block:'nearest'});}});}
     }
     if(!messages.some(m=>!quoteReplyHistory||m.canal!=='devis'))history.textContent='Aucun échange hors devis pour le moment.';
     for(const m of messages){
      const client=m.auteur==='client';
      const line=document.createElement('div');line.style.cssText='display:flex;justify-content:'+(client?'flex-start':'flex-end');
      const bubble=document.createElement('article');bubble.style.cssText='max-width:86%;min-width:150px;padding:13px 16px;border-radius:'+(client?'5px 15px 15px 15px':'15px 5px 15px 15px')+';border:1px solid '+(client?'#f5a84d':'#81b5eb')+';background:'+(client?'#493121':'#203e5b')+';color:#fff;box-shadow:0 2px 8px #0004';
      const head=clock.header(client?'👤 Client':'🔧 Mécascope (vous)',m.cree_le,client?'Reçu le ':'Envoyé le ');
      const body=document.createElement('div');body.textContent=m.contenu;body.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';
      bubble.append(head,body);appendMessageFiles(bubble,m,id);
      if(!client)bubble.append(clock.mail(m));
      line.append(bubble);
      (m.canal==='devis'&&quoteReplyHistory?quoteReplyHistory:history).append(line);
     }
     history.scrollTop=history.scrollHeight;
     loadQuestionPhotos().catch(()=>{});
     return messages;
    }catch(e){if(select.value===id&&sequence===historyRevision){
      history.textContent='Impossible de charger la conversation : '+e.message;
      dossierIntake?.setConversation(id,null);
    }}
   }

   if(path==='/admin/demandes')window.mecaPieceHistory?.(main,select,dossiers);
   let autoSearchDossier='';
   function openTreatment(id){
    if(!dossiers.some(x=>x.id===id))return;
    if(![...select.options].some(option=>option.value===id)){const row=dossiers.find(x=>x.id===id);select.append(new Option((row.reference||id)+' — '+(row.contact||'Client')+' · '+kindLabel(row),id))}
    select.value=id;
    if(compactDemandes){
      wrap.hidden=false;wrap.style.display='';
      if(composerPanel){const paid=!!dossiers.find(x=>x.id===id)?.initial_paid_at;composerPanel.hidden=!paid;composerPanel.style.display=paid?'':'none'}
      detail.hidden=false;
      if(sendButton){sendButton.hidden=false;status.hidden=false}
    }
    select.dispatchEvent(new Event('change'));
    (compactDemandes?wrap:registry).scrollIntoView?.({block:'start',behavior:'smooth'});
   }
   let sendButton=null;
   select.onchange=async()=>{
    const row=dossiers.find(x=>x.id===select.value);
    const isCreditPro=row?.type_dossier==='professionnel';
    passiveProposal?.setDossier(isCreditPro||isNonPartIntake(row)?null:row);
    deepProPassiveProposal?.setDossier(isCreditPro?row:null);
    const differentDossier=workspace&&workspace.element.dataset.dossierId!==(row?.id||'');
    workspace?.setDossier(row);
    if(workspace)workspace.element.dataset.dossierId=row?.id||'';
    if(differentDossier){
      searchScope.value='';originalSearch.hidden=!row?.details?._meca_web_recherche;
      passiveOfferStatus?.replaceChildren();passiveCommercial?.replaceChildren();
      if(passiveToolsDrawer){passiveToolsDrawer.querySelector('.meca-inline-passive-root')?.remove();passiveToolsDrawer.open=false;passiveToolsDrawer.hidden=true;}
      if(passiveToolsDrawer&&row?.id&&!isNonPartIntake(row)&&window.mecaMountPassiveDossierTools){
       const host=document.createElement('div');host.className='meca-inline-passive-root';passiveToolsDrawer.append(host);
       void window.mecaMountPassiveDossierTools(host,row.id,passiveProposal,()=>workspace.select('research',{focus:true}),passiveOfferStatus,passiveCommercial).then(()=>{
        if(host.isConnected&&select.value===row.id)passiveToolsDrawer.hidden=host.hidden;
       });
      }
      if(dossierDrawer)dossierDrawer.open=false;if(photosDrawer)photosDrawer.open=false;
      mailPreviewFrame.hidden=true;mailPreviewFrame.srcdoc='';mailPreviewStatus.textContent='';
      chatPreviewFrame.srcdoc='';
      dossierFiles.clear();chatStatus.textContent='';
    }
    refreshSelectedPaymentSummary(row);
    if(workspace&&composerPanel){
      const canPostResult=!!row?.initial_paid_at&&!row.cloture_admin_le&&!isNonPartIntake(row);
      composerPanel.hidden=!canPostResult;composerPanel.style.display=canPostResult?'':'none';
    }
    form.elements.ref.value=row?.reference||'';
    returnNotesToDossier();
    archivePanel.hidden=!row?.cloture_admin_le;
    if(row?.cloture_admin_le){
      archiveText.textContent='Clôturé le '+new Date(row.cloture_admin_le).toLocaleString('fr-FR')+
       (row.cloture_admin_motif?'\nMotif : '+row.cloture_admin_motif:'')+
       '\nHistorique et bloc-notes conservés. Réouverture possible si aucun paiement ou recherche engagée.';
    }
    showDossier(row);updateChatDraft(row);loadQuestionPhotos().catch(()=>{});loadQuestionTracking().catch(()=>{});loadNote(row?.id||'').catch(()=>{});showOptions();if(row?.cloture_admin_le){quotePanel.hidden=true;chatPanel.hidden=true;form.hidden=true}else{chatPanel.hidden=false;form.hidden=path==='/admin/messages'}updateCloseDossierButton();refreshDelivery(row).catch(()=>{});
    const forceSearch=!!row&&autoSearchDossier===row.id;if(forceSearch)autoSearchDossier='';
    estimateCurrentPrice(forceSearch).catch(()=>{});refreshBankForDossier(row).catch(e=>{if(path==='/admin/demandes'&&row){bankPanel.hidden=false;bankPanel.textContent='Suivi bancaire indisponible pour ce dossier : '+e.message}});
    if(path==='/admin/messages'){
      wrap.hidden=!row;
      if(row){
        try{
          await call({action:'mark_read',id:row.id});
          const active=inbox.find(x=>x.dossier_id===row.id);if(active)active.non_lus=0;
          const card=list.querySelector('[data-dossier="'+row.id+'"]');
          if(card){const awaiting=active?.dernier_auteur==='client';card.style.borderColor=awaiting?'#ffa23c':'#4b6279';card.style.background=awaiting?'#4a2c1b':'#1d2b38';const title=card.querySelector('strong');if(title)title.textContent=(awaiting?'● À TRAITER · ':'')+row.reference+' — '+row.contact;const unreadBadge=card.querySelector('strong:last-child');if(unreadBadge&&unreadBadge.textContent.includes('nouveau(x)'))unreadBadge.remove()}
          const waiting=inbox.filter(c=>c.dernier_auteur==='client').length;
          for(const badge of document.querySelectorAll('.meca-inbox-unread-badge'))badge.textContent=waiting?String(waiting):'';
        }catch(e){history.textContent='Lecture non confirmée : '+e.message}
      }
    }
    await refreshHistory();
   };
   // Alimenter le tableau principal attendu dans Gestion des demandes.
   let demandesPage=1, demandesSearch='', demandesStatus='', demandesType='tous', demandesKind='tous', demandesRequest=0;
   async function renderDemandesTable(){
     if(path!=='/admin/demandes'||passiveDossier)return;
     const table=main.querySelector('#list-content tbody'),host=main.querySelector('#list-content');
     if(!table||!host)return;
     let toolbar=main.querySelector('.meca-demandes-toolbar');
     if(!toolbar){
       toolbar=document.createElement('div');toolbar.className='meca-demandes-toolbar';
       toolbar.style.cssText='display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:14px;background:#1c2935;border-radius:12px;margin:12px 0';
       const search=document.createElement('input');search.type='search';search.placeholder='Rechercher un client, un devis ou une facture…';search.setAttribute('aria-label','Rechercher toutes les demandes');
       search.style.cssText='flex:1;min-width:210px;padding:10px';
       const status=document.createElement('select');status.setAttribute('aria-label','Statut des demandes');
       for(const [value,label] of [['tous','Tous les statuts'],['prospect','Prospects à suivre'],['prospect_relances','Prospects avec relance planifiée'],['deposee','Nouvelles demandes'],['questions_posees','Questions envoyées · réponse attendue'],['devis_en_attente','Devis en attente'],['clients_a_contacter_48h','☎ Clients à contacter · devis non ouvert après 48 h'],['revision_demandee','Révision client demandée'],['acompte_paye','Acompte payé'],['reussite','Résultat trouvé'],['refuse','Refusées'],['dossiers_clotures','Dossiers clôturés']]){const o=new Option(label,value);status.append(o)}
       const type=document.createElement('select');type.setAttribute('aria-label','Type de client');
       for(const [value,label] of [['tous','Particuliers et professionnels'],['particulier','Particuliers'],['professionnel','Professionnels']])type.append(new Option(label,value));
       const kind=document.createElement('select');kind.setAttribute('aria-label','Type de recherche');kind.dataset.intakeFilter='1';
       for(const [value,label] of [['tous','Tous les objets'],['part','Pièces uniquement'],['vehicle','Véhicules uniquement'],['inspection','Inspections uniquement']])kind.append(new Option(label,value));
       const clear=document.createElement('button');clear.type='button';clear.className='btn dark small';clear.textContent='Effacer les filtres';
       const notice=document.createElement('small');notice.className='meca-demandes-total';notice.style.cssText='width:100%;color:#d3dbe5';
       toolbar.append(search,status,type,kind,clear,notice);
       const quick=document.createElement('div');quick.className='atelier-demandes-shortcuts';quick.setAttribute('aria-label','Filtres de travail rapides');
       const shortcuts=[['tous','Toutes'],['deposee','Nouvelles'],['questions_posees','Réponse attendue'],['clients_a_contacter_48h','Devis à relancer'],['prospect','Prospects'],['dossiers_clotures','Clôturées']];
       for(const [value,name] of shortcuts){
        const b=document.createElement('button');b.type='button';b.textContent=name;b.dataset.filter=value;
        b.onclick=()=>{status.value=value;status.dispatchEvent(new Event('change'));};quick.append(b);
       }
       host.prepend(quick,toolbar);
       const updateQuick=()=>{for(const b of quick.children)b.setAttribute('aria-pressed',String(b.dataset.filter===demandesStatus||(b.dataset.filter==='prospect'&&isProspectFilter(demandesStatus))));};
       const requested=new URLSearchParams(location.hash.split('?')[1]||'');
       if(['deposee','questions_posees','prospect','prospect_relances','devis_en_attente','revision_demandee','clients_a_contacter_48h','dossiers_clotures'].includes(requested.get('filtre'))){demandesStatus=requested.get('filtre');status.value=demandesStatus}
       if(['vehicle','part','inspection'].includes(requested.get('kind'))){demandesKind=requested.get('kind');kind.value=demandesKind}
       if(isProspectFilter(demandesStatus)){demandesKind='tous';kind.value='tous';}
       updateQuick();
       let timer;
       search.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>{demandesSearch=search.value.trim();demandesPage=1;renderDemandesTable().catch(()=>{})},280)});
       status.addEventListener('change',()=>{demandesStatus=status.value;if(isProspectFilter(demandesStatus)){demandesKind='tous';kind.value='tous';}updateQuick();demandesPage=1;renderDemandesTable().catch(()=>{})});
       type.addEventListener('change',()=>{demandesType=type.value;demandesPage=1;renderDemandesTable().catch(()=>{})});
       kind.addEventListener('change',()=>{demandesKind=kind.value;demandesPage=1;renderDemandesTable().catch(()=>{})});
       clear.onclick=()=>{search.value='';status.value='tous';type.value='tous';kind.value='tous';demandesSearch='';demandesStatus='tous';demandesType='tous';demandesKind='tous';updateQuick();demandesPage=1;renderDemandesTable().catch(()=>{})};
     }
     const request=++demandesRequest;
     const marker=toolbar.querySelector('.meca-demandes-total');
     marker.textContent='Chargement des demandes…';
     try{
       const result=await call({action:'demandes_page',page:demandesPage,size:20,search:demandesSearch,status:demandesStatus||'tous',type:demandesType,...(isProspectFilter(demandesStatus)||demandesKind==='tous'?{}:{kind:demandesKind})});
       if(request!==demandesRequest||!main.isConnected)return;
       const items=Array.isArray(result.items)?result.items:[];
       const followup=window.mecaProspectFollowup,prospectsView=isProspectFilter(demandesStatus)&&!!followup;
       toolbar.querySelector('[data-intake-filter]').hidden=prospectsView;
       for(const row of items){if(row.type_dossier!=='professionnel'){
        const existing=dossiers.find(d=>d.id===row.id);
        if(!existing)dossiers.push(row);
        else if(row.factures_reglees!=null)for(const key of ['factures_reglees','factures_reglees_centimes','derniere_facture_reglee_le','derniere_facture_reglee_reference'])existing[key]=row[key];
       }}
       table.replaceChildren();
       main.querySelectorAll('.meca-demandes-counter,.meca-demandes-empty,.meca-demandes-pagination,.meca-demandes-filter-note').forEach(x=>x.remove());
       const counter=document.createElement('p');counter.className='meca-demandes-counter';
       counter.textContent='Prospects en bleu, pièces en vert, véhicules complets en violet. Les prestations soldées sur facture sont dans « Facture ». Les dossiers archivés restent accessibles via « Dossiers clôturés ».';
       if(prospectsView){
         counter.classList.add('meca-prospect-tools');
         const info=document.createElement('span');info.textContent='Du plus fort au plus faible intérêt. À note égale, la date de relance la plus ancienne passe en premier.';
         const relances=document.createElement('button');relances.type='button';relances.className='btn dark small';
         const only=demandesStatus==='prospect_relances';
         relances.textContent=only?'Voir tous les prospects':'Relances planifiées';
         relances.onclick=()=>{
           const status=toolbar.querySelector('select[aria-label="Statut des demandes"]');
           status.value=only?'prospect':'prospect_relances';status.dispatchEvent(new Event('change'));
         };
         counter.replaceChildren(info,relances);
       }
       toolbar.after(counter);
       // Une colonne de contact supplémentaire apparaît seulement pour la liste de relance.
       const headerRow=main.querySelector('#list-content thead tr');
       if(headerRow){
         if(!headerRow.querySelector('.meca-part-heading')){
           const partHeading=document.createElement('th');partHeading.className='meca-part-heading';partHeading.scope='col';
           partHeading.textContent='Objet de la recherche';
           const before=[...headerRow.cells].find(cell=>cell.textContent.trim()==='Statut')||headerRow.cells[3];
           headerRow.insertBefore(partHeading,before||null);
         }
         if(!headerRow.querySelector('.meca-kind-heading')){
           const heading=document.createElement('th');heading.className='meca-kind-heading';heading.scope='col';heading.textContent='Type de recherche';
           const before=[...headerRow.cells].find(cell=>cell.textContent.trim()==='Statut');headerRow.insertBefore(heading,before||null);
         }
         headerRow.querySelector('.meca-phone-48h-heading')?.remove();
         headerRow.querySelector('.meca-prospect-edit-heading')?.remove();
         if(prospectsView){
           const h=document.createElement('th');h.scope='col';h.className='meca-prospect-edit-heading';h.textContent='Suivi du prospect';headerRow.append(h);
         }
         if(demandesStatus==='clients_a_contacter_48h'){
           const h=document.createElement('th');h.className='meca-phone-48h-heading';h.textContent='Téléphone / date d’envoi';
           const last=headerRow.lastElementChild;if(last)headerRow.insertBefore(h,last);else headerRow.append(h);
         }
       }
       for(const row of items){
         const pro=row.type_dossier==='professionnel';
         const recent=inbox.find(c=>c.dossier_id===row.id);
         const unanswered=Boolean(row.questions_reponse_client_le)&&(!recent?.dernier_auteur||recent.dernier_auteur==='client');
         const sentLabel=sentStatus(row);
         const treated=Boolean(row.suivi_client||row.devis_email_envoye_le||row.questions_envoyees_le);
         const sendUnconfirmed=row.statut==='devis_envoye'&&row.devis_decision==='en_attente'&&row.details?._meca_ordre_mission===true&&!row.devis_email_envoye_le;
         const tr=document.createElement('tr'),fresh=!row.cloture_admin_le&&(!!row.revision_demandee_le||sendUnconfirmed||(!sentLabel&&((row.statut==='deposee'&&(!row.questions_envoyees_le||unanswered))||(pro&&['nouvelle','deposee','soumise','en_attente'].includes(row.statut)))));
         tr.className='meca-demandes-row';tr.dataset.intakeKind=kindOf(row);
         if(isProspect(row)){
           tr.dataset.prospect='true';
           if(prospectsView){tr.dataset.prospectView='true';tr.dataset.prospectKind=row.details?._meca_intake_kind||'prospect';}
         }
         const vehicle=[row.details?.brand,row.details?.model,row.details?.year].filter(Boolean).join(' ')||'—';
         const statut=row.cloture_admin_le?'Clôturé':isProspect(row)?'Prospect à suivre':row.revision_demandee_le?'⚠ RÉVISION DEMANDÉE':sendUnconfirmed?'Devis préparé · envoi non confirmé':sentLabel|| (row.statut==='deposee'&&unanswered?'✓ Client a répondu · réponse à traiter':row.statut==='deposee'&&row.questions_envoyees_le?'✉ Questions envoyées · attente réponse':demandesStatus==='clients_a_contacter_48h'?'☎ Devis non ouvert · appel à effectuer':row.statut==='devis_envoye'&&row.devis_decision==='en_attente'?'Devis envoyé · en attente':row.statut||'—');
         const target=row.details||{};
         const vehicleFocus=[target.vehicleType,(target.searchZone==='rayon'&&target.postalCode&&target.radiusKm)?target.radiusKm+' km autour de '+target.postalCode:({france:'France',international:'International',monde:'International'}[target.searchZone]||target.searchZone),Number(target.budget)>0?eur(Number(target.budget)*100)+' max':''].filter(Boolean).join(' · ');
         const inspectionFocus=['Inspection sur place',target.city,target.country].filter(Boolean).join(' · ');
         const part=isInspectionIntake(row)?{short:inspectionFocus,full:inspectionFocus}:isVehicleIntake(row)?{short:vehicleFocus||'Critères du véhicule',full:vehicleFocus||'Critères du véhicule'}:window.mecaSummarizeRequestedPart?.(row)||{short:String(row.details?.part||row.piece||'—'),full:String(row.details?.part||row.piece||'')};
         const values=[(pro?'PRO · ':row.type_dossier==='professionnel_unitaire'?'PRO à l’unité · ':'PART · ')+(row.reference||row.id),row.contact||'—',vehicle,part.short,'',statut,row.cree_le?new Date(row.cree_le).toLocaleString('fr-FR'):'—'];
         let followupSummary,workBadge;
         const updateWorkPlacement=details=>{
           if(!workBadge)return;
           followup.updateWorkBadge(workBadge,details);
           tr.dataset.hasWorkBadge=String(!workBadge.hidden);
         };
         for(const [index,value] of values.entries()){
           const td=document.createElement('td');td.dataset.atelierLabel=['Dossier','Client','Véhicule','Objet','Type','Statut','Reçue le'][index];td.textContent=value;
           if(index===0&&prospectsView&&isProspect(row)&&!row.cloture_admin_le&&followup.updateWorkBadge){
             workBadge=document.createElement('span');workBadge.className='meca-prospect-work-badge';
             workBadge.setAttribute('aria-live','polite');td.prepend(workBadge);
             updateWorkPlacement(row.details);
           }
           if(index===1)td.className='atelier-request-client';
           if(index===5){
            const code={acompte_paye:'Acompte payé',recherche:'Recherche en cours',en_cours:'Recherche en cours',devis_envoye:'Devis envoyé',reussite:'Résultat trouvé',refuse:'Refusée',annulee:'Annulée',qualifiee:'Qualifiée',deposee:'Nouvelle demande'}[statut]||statut;
            const label=document.createElement('span');label.className='atelier-request-status';
            label.dataset.tone=row.cloture_admin_le?'neutral':row.revision_demandee_le?'red':fresh?'amber':row.factures_reglees>0?'green':'neutral';
            label.textContent=code;td.replaceChildren(label);
           }
           if(index===0&&row.devis_recherche){
             const reference=document.createElement('small');reference.style.cssText='display:block;color:#ffca88';reference.textContent='Devis : '+row.devis_recherche;td.append(reference);
           }
           if(index===0&&row.facture_references){
             const number=document.createElement('small');number.style.cssText='display:block;color:#ffca88';
             number.textContent='Facturation : '+row.facture_references;td.append(number);
           }
           if(index===4){
            const tag=kindTag(row);td.append(tag);
            if(prospectsView&&['part','vehicle'].includes(target._meca_intake_kind)){
              const label=document.createElement('small');label.className='meca-prospect-kind';
              label.textContent=target._meca_intake_kind==='vehicle'?'Véhicule':'Pièce';td.append(label);
            }
           }
           if(index===5&&row.factures_reglees>0){
            const paid=document.createElement('small');paid.className='meca-invoice-paid-label';
            paid.style.cssText='display:block;background:#d9f4e3;color:#144d32;font-weight:800;margin-top:3px;border-radius:4px;padding:2px 6px;width:fit-content';
            paid.textContent='✓ Facture réglée · '+eur(row.factures_reglees_centimes);td.append(paid);
           }
           if(index===5&&isProspect(row)){
            const source=document.createElement('small');source.style.display='block';source.textContent=prospectSource(row);td.append(source);
            followupSummary=document.createElement('small');followupSummary.className='meca-prospect-summary';
            if(followup)followup.updateSummary(followupSummary,row.details);else{
             const date=prospectDate(row.details?._meca_prospect_followup_on);
             followupSummary.textContent=date?'Relance le '+date:'Relance non planifiée';
            }
            td.append(followupSummary);
           }
           if(index===5&&fresh){const emphasis=document.createElement('small');emphasis.className='meca-intake-fresh';emphasis.textContent='À traiter';td.append(emphasis);}
           if(index===5&&treated&&!fresh&&!row.cloture_admin_le){
             const done=document.createElement('small');done.textContent='✓ Traité';done.style.cssText='display:block;color:#a6e2bb;font-weight:750;margin-top:3px';td.append(done);
           }
           if(index===3){
             td.className='meca-part-cell';
             const due=sentLabel?null:window.mecaIntakeReplyDeadline?.(row);
             if(due){
               const deadline=document.createElement('small');deadline.style.cssText='display:block;color:#ffca88';
               deadline.textContent='Premier retour (24 h) : '+due;td.append(deadline);
             }
             if(part.full){
               td.title=part.full;
               if(part.full!==part.short&&!due)td.setAttribute('aria-label',part.full);
             }
           }
           tr.append(td);
         }
         if(demandesStatus==='clients_a_contacter_48h'&&pro){
           const td=document.createElement('td');td.textContent='—';tr.append(td);
         }
         if(demandesStatus==='clients_a_contacter_48h'&&!pro){
           const td=document.createElement('td');
           td.style.cssText='padding:8px;min-width:155px';
           const phone=String(row.telephone||'').trim();
           if(phone){
             const number=document.createElement('a');number.href='tel:'+phone.replace(/[^+\d]/g,'');
             number.textContent='☎ '+phone;number.style.cssText='color:#ffc071;font-weight:800;display:block;margin-bottom:4px';td.append(number);
           }else{td.textContent='Téléphone non renseigné'}
           const sent=document.createElement('small');sent.style.cssText='display:block;color:#cad5df';
           sent.textContent='Devis envoyé : '+(row.devis_email_envoye_le?new Date(row.devis_email_envoye_le).toLocaleString('fr-FR'):'date inconnue');
           td.append(sent);tr.append(td);
         }

         const action=document.createElement('td'),open=document.createElement('button');
         action.dataset.atelierLabel='Action';action.className='atelier-request-action';
         open.type='button';open.className='btn '+(fresh?'orange':'dark')+' small';open.textContent=pro?'Voir la recherche Pro':row.cloture_admin_le?'Voir le dossier clôturé':row.revision_demandee_le?'Réexaminer le devis':sentLabel?'Voir le dossier':row.statut==='deposee'&&unanswered?'Examiner la réponse client':row.statut==='deposee'&&!row.questions_envoyees_le?'Traiter la nouvelle demande':row.questions_envoyees_le&&row.statut==='deposee'?'Voir les questions / suivi':'Voir le dossier';
         open.onclick=()=>{
           if(pro){
             let panel=main.querySelector('.meca-pro-dossier-detail');
             if(!panel){panel=document.createElement('section');panel.className='panel meca-pro-dossier-detail';panel.style.cssText='margin:15px 0;padding:20px;border:1px solid #789';host.after(panel)}
             panel.replaceChildren();
             const h=document.createElement('h2');h.textContent='Dossier professionnel '+(row.reference||'');
             const info=document.createElement('p');info.style.whiteSpace='pre-wrap';
             info.textContent='Établissement : '+(row.contact||'—')+'\\nVéhicule : '+vehicle+'\\nPièce recherchée : '+(row.details?.part||'—')+'\\nStatut : '+row.statut;
             const close=document.createElement('button');close.className='btn dark';close.type='button';close.textContent='Fermer la fiche';close.onclick=()=>{returnNotesToDossier();notesPanel.hidden=!select.value;if(select.value)loadNote(select.value).catch(()=>{});panel.remove()};
             panel.append(h,info,close);
             const proEngine=window.mecaDossierEngine?.create(row.id,'professionnel');if(proEngine)panel.append(proEngine.element);
             const passive=window.mecaCreatePassiveComposer?.();
             if(passive){panel.append(passive.trigger,passive.panel);passive.setDossier(row);}

             // Bloc-notes privé également disponible pour les dossiers professionnels.
             panel.append(notesPanel);loadNote(row.id).catch(()=>{});
             if(['nouvelle','en_attente'].includes(row.statut)){
               const archive=document.createElement('button');archive.type='button';archive.className='btn danger';archive.textContent='Clôturer le dossier';
               archive.style.marginLeft='12px';
               archive.onclick=async()=>{
                 if(!confirm('Clôturer le dossier professionnel '+(row.reference||'')+' ? Il sera retiré des demandes à traiter.'))return;
                 const reason=prompt('Motif de clôture :','Sans réponse du client');if(reason===null||!reason.trim())return;
                 archive.disabled=true;
                 try{await call({action:'close_dossier',id:row.id,type:'professionnel',reason:reason.trim()});panel.remove();await syncDemandesAfterAction('')}
                 catch(e){alert('Clôture non effectuée : '+e.message)}
                 finally{archive.disabled=false}
               };
               panel.append(archive);
             }else{
               const note=document.createElement('p');note.className='muted';note.textContent='Clôture directe indisponible si une recherche Pro est déjà engagée ou si ses crédits doivent être régularisés.';panel.append(note);
             }
             panel.scrollIntoView?.({block:'start',behavior:'smooth'});
           }else{
             const tab=row.facture_references?'facture':row.devis_recherche||row.revision_demandee_le||demandesStatus==='clients_a_contacter_48h'?'devis':
              row.statut==='deposee'&&(unanswered||row.questions_envoyees_le)?'echanges':'recherche';
             const query=new URLSearchParams({dossier:row.id,onglet:tab});
             if(demandesStatus!=='tous')query.set('rfiltre',demandesStatus);
             if(demandesKind!=='tous')query.set('rkind',demandesKind);
             location.hash='#/admin/demandes?'+query;
           }
         };
         const hasReply=!pro&&row.statut==='deposee'&&unanswered&&!row.cloture_admin_le;
         if(hasReply){
          const respond=document.createElement('a');respond.className='btn orange small';
          respond.href='#/admin/messages?dossier='+encodeURIComponent(row.id);respond.textContent='Répondre au client';
          respond.setAttribute('aria-label','Répondre au client · '+(row.contact||row.reference||'Dossier'));
          open.className='btn dark small';open.textContent='Voir le dossier';
          open.setAttribute('aria-label','Voir le dossier · '+(row.contact||row.reference||'Client'));
          action.append(respond);
         }
         action.append(open);
         tr.append(action);
         if(prospectsView){
           const cell=document.createElement('td');cell.className='meca-prospect-edit-cell';cell.dataset.atelierLabel='Suivi du prospect';
           if(isProspect(row)&&!row.cloture_admin_le)cell.append(followup.editor(row,call,updated=>{
             if(followupSummary)followup.updateSummary(followupSummary,updated.details);
             updateWorkPlacement(updated.details);
             const cached=dossiers.find(d=>d.id===updated.id);
             if(cached&&cached!==updated)for(const key of Object.values(followup.keys)){
               (cached.details??={})[key]=updated.details[key];
             }
           }));
           else cell.textContent='—';
           tr.append(cell);
         }
         table.append(tr);
       }
       if(!items.length){const empty=document.createElement('p');empty.className='empty meca-demandes-empty';empty.textContent=demandesStatus==='prospect_relances'?'Aucune relance planifiée ne correspond aux filtres.':'Aucune demande ne correspond aux filtres.';host.querySelector('.tablewrap')?.append(empty)}
       const pages=Math.max(1,Number(result.total_pages)||1),total=Math.max(0,Number(result.total)||0);
       marker.textContent=total+(prospectsView?' prospect(s)':' demande(s) correspondante(s)')+' · Page '+demandesPage+' sur '+pages+' · 20 par page';
       const pagination=document.createElement('div');pagination.className='meca-demandes-pagination';pagination.style.cssText='display:flex;gap:12px;justify-content:center;align-items:center;padding:16px';
       const previous=document.createElement('button');previous.type='button';previous.className='btn dark small';previous.textContent='← Précédent';previous.disabled=demandesPage<=1;
       const next=document.createElement('button');next.type='button';next.className='btn dark small';next.textContent='Suivant →';next.disabled=demandesPage>=pages;
       const position=document.createElement('span');position.textContent=demandesPage+' / '+pages;
       previous.onclick=()=>{demandesPage=Math.max(1,demandesPage-1);renderDemandesTable().catch(()=>{})};
       next.onclick=()=>{demandesPage=Math.min(pages,demandesPage+1);renderDemandesTable().catch(()=>{})};
       pagination.append(previous,position,next);host.append(pagination);
     }catch(e){if(request!==demandesRequest)return;marker.textContent='Impossible de récupérer la liste : '+e.message}
   }
   await renderDemandesTable();
   main.addEventListener('meca:coordonnees-modifiees',e=>{
    if(main.isConnected&&e.detail?.id)void syncDemandesAfterAction(e.detail.id).catch(()=>{});
   });
   main.addEventListener('meca:demande-traitee',()=>{if(main.isConnected)void renderDemandesTable();});

   async function syncDemandesAfterAction(id){
     // Synchronisation silencieuse : aucune navigation, aucun rafraîchissement document.
     const current=select.value||id;
     const latest=await call({action:'reporting'});
     if(!main.isConnected)return;
     d.nouvelles_demandes=Number(latest.nouvelles_demandes)||0;
     const updated=Array.isArray(latest.dossiers)?latest.dossiers:[];
     if(passiveDossier&&!updated.some(row=>row.id===current)){const retained=dossiers.find(row=>row.id===current);if(retained)updated.unshift(retained)}
     dossiers.splice(0,dossiers.length,...updated);
     for(const row of dossiers){
       let option=[...select.options].find(o=>o.value===row.id);
       if(!option){option=document.createElement('option');option.value=row.id;select.append(option)}
       option.textContent=(row.reference||row.id)+' — '+(row.contact||'Client')+(isInspectionIntake(row)?' · Inspection':isVehicleIntake(row)?' · Véhicule':'')+' ('+(row.statut||'')+')';
     }
     for(const option of [...select.options]){
       if(option.value&&!dossiers.some(row=>row.id===option.value))option.remove();
     }
     const badge=document.querySelector('.side a[href="#/admin/demandes"] .meca-demandes-unread');
     if(badge){
       const n=Number(latest.nouvelles_demandes)||0;
       badge.textContent=n?String(n):'';
       badge.hidden=n===0;
       badge.setAttribute('aria-label',n+' nouvelle(s) demande(s)');
     }
     await renderDemandesTable();
     if(dossiers.some(row=>row.id===current)){
       select.value=current;
       const currentRow=dossiers.find(row=>row.id===current);
       workspace?.setDossier(currentRow);
       if(workspace?.active()==='research')void workspace.refreshProposals?.();
       passiveProposal?.setDossier(currentRow?.type_dossier==='professionnel'||isNonPartIntake(currentRow)?null:currentRow);
       deepProPassiveProposal?.setDossier(currentRow?.type_dossier==='professionnel'?currentRow:null);
       refreshSelectedPaymentSummary(currentRow);
       showDossier(currentRow);
       showOptions();
       await refreshHistory();
     }
   }
   const send=document.createElement('button');send.type='button';send.className='btn orange';send.textContent='Envoyer la réponse dans la conversation';
   const status=document.createElement('p');status.setAttribute('role','status');
   form.after(status);form.after(send);
   sendButton=send;
   if(compactDemandes||path==='/admin/messages'){send.hidden=true;status.hidden=true}
   send.onclick=async()=>{
    const row=dossiers.find(x=>x.id===select.value);
    if(!row){status.textContent='Sélectionnez un dossier.';return}
    if(!row.initial_paid_at){status.textContent='Acompte non confirmé : réponse fournisseur indisponible.';return}
    const fields=Object.fromEntries(new FormData(form));
    const found=fields.result==='Pièce trouvée';
    const message=main.querySelector('#meca-compose-preview')?.textContent||'';
    if(found&&(!fields.price||!fields.delay||!fields.supplier)){status.textContent='Complétez prix, délai et fournisseur.';return}
    send.disabled=true;status.textContent='Enregistrement en cours…';
    try{const result=await call({action:'reply',id:row.id,found,message,country:fields.country==='Autre'?fields.other:fields.country,price:fields.price,delay:fields.delay,condition:fields.condition,fit:fields.fit,supplier:fields.supplier,details:fields.details,expressEligible:fields.expressEligible==='on',reservationConfirmed:fields.reservationConfirmed==='on'});status.textContent=result.message||(result.emailed?'Message enregistré et notification envoyée au client.':'Message enregistré. Notification e-mail non confirmée ; le client peut le lire via son lien personnel.');await refreshHistory()}
    catch(e){status.textContent=e.message}
    finally{send.disabled=false}
   };
   let missionComposer=null;
   if(compactDemandes&&window.mecaCreateDossierWorkspace){
    workspace=window.mecaCreateDossierWorkspace();
    dossierIntake=window.mecaDossierIntake?.(()=>workspace.select('messages',{focus:true}));
    paymentSummary=window.mecaDossierPayments?.();
    let dossierReview=null,directInvoices=null,reviewError=false,invoiceError=false;
    try{dossierReview=window.mecaDossierReview?.();}catch(error){reviewError=true;console.error('Avis client :',error);}
    try{
     directInvoices=window.mecaDirectInvoices?.(async id=>{
      const response=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'dossier_contact_preferences',id,scope:'unit'})});
      return response.ok?(await response.json()).data:null;
     });
    }catch(error){invoiceError=true;console.error('Factures :',error);}
    const card=(tag,cls='')=>{const node=document.createElement(tag);node.className=cls;return node};
    const disclosure=(text)=>{
      const group=card('details','meca-dossier-disclosure');
      const title=document.createElement('summary');title.textContent=text;group.append(title);return group;
    };
    const shortcuts=card('div','meca-dossier-shortcuts');
    const contacts=card('div','meca-dossier-contact-actions');
    const selectLabel=document.createElement('label');
    selectLabel.className='meca-dossier-switch';selectLabel.textContent='Changer de dossier';
    selectLabel.append(select);
    dossierDrawer=disclosure(dossierIntake?'Changer de dossier ou l’archiver':'Coordonnées et détails de la demande');
    if(!dossierIntake)dossierDrawer.append(detail);
    if(!passiveDossier)dossierDrawer.append(selectLabel);
    else dossierDrawer.querySelector('summary').textContent='Gestion du dossier';
    dossierDrawer.append(closeDossierButton,closeDossierInfo);
    if(backToRequests)shortcuts.append(backToRequests);
    const runSearchShortcut=card('button','btn orange small');runSearchShortcut.type='button';runSearchShortcut.textContent='🔎 Rechercher la pièce du client';
    runSearchShortcut.onclick=()=>{workspace.select('research',{focus:true});void estimateCurrentPrice(true);};
    shortcuts.append(runSearchShortcut);
    const vehicleSteps=card('section','meca-vehicle-mission');
    vehicleSteps.hidden=true;
    const vehicleTitle=document.createElement('h3');vehicleTitle.textContent='Recherche de véhicule · suivi de la mission';
    const steps=document.createElement('ol');
    for(const line of ['Confirmer les critères et adresser le devis au client. Conserver son accord dans le dossier.','Le client règle les 79 € sur Stripe après avoir accepté le devis. Vérifier la confirmation avant de démarrer.','Vérifier les annonces, demander les justificatifs et consigner les échanges vendeurs dans Notes et avis client.','En cas d’achat, facturer seulement le complément éventuel : appliquer le taux convenu sur le devis et déduire les 79 € déjà réglés.']){
     const li=document.createElement('li');li.textContent=line;steps.append(li);
    }
    const missionActions=card('div','meca-vehicle-mission__actions');
    const runVehicle=card('button','btn orange small');runVehicle.type='button';runVehicle.textContent='Rechercher le véhicule du client';
    runVehicle.onclick=()=>{
     const dossier=dossiers.find(x=>x.id===select.value);
     if(!dossier||!isVehicleIntake(dossier))return;
     const d=dossier.details;
     window.mecaVehicleWorkDraft={id:dossier.id,values:{
      zone:({rayon:'radius',monde:'international',europe:'international',international:'international',france:'france'})[d.searchZone],
      postalCode:d.postalCode,radiusKm:d.radiusKm,category:d.vehicleType,make:d.brand,model:d.model,vehicleTrim:d.trim,vehicleEngine:d.engine,
      budgetMax:d.budget,budgetMin:d.budgetMin,yearMin:d.yearMin,mileageMax:d.mileageMax,fuel:d.fuel,seats:d.seats,converted:d.converted,
      inspectionRequired:d.inspectionRequired,registrationRequired:d.registrationRequired,serviceHistoryRequired:d.serviceHistoryRequired,
      constraints:d.constraints,requiredOptions:d.requiredOptions,transmission:d.gearbox,location:d.location,deadline:d.deadline,bodyStyle:d.bodyStyle,
      condition:d.condition,repatriation:d.repatriation,tradeoffs:d.tradeoffs
     }};
     location.hash='#/admin/formulaire?type=vehicule&origine=dossier';
    };
    missionActions.append(runVehicle);
    for(const [tab,text] of [['quote','Préparer le devis véhicule'],['messages','Écrire au client'],['invoice','Suivre la facturation'],['tools','Ouvrir les notes']]){
     const item=card('button','btn dark small');item.type='button';item.textContent=text;item.onclick=()=>workspace.select(tab,{focus:true});missionActions.append(item);
    }
    vehicleSteps.append(vehicleTitle,steps,missionActions);workspace.panes.research.append(vehicleSteps);
    missionComposer=window.mecaOrdreMission?.(call,async()=>{
     const id=select.value;
     workspace.select('quote',{focus:true});
     try{await syncDemandesAfterAction(id);}catch{await refreshHistory();}
    });
    if(missionComposer){
     const shortcut=card('button','btn orange small');shortcut.type='button';shortcut.textContent='Ordre de mission';
     shortcut.hidden=true;shortcut.onclick=()=>{workspace.select('quote');missionComposer.open();};
     missionComposer.shortcut=shortcut;shortcuts.append(shortcut);
     workspace.panes.quote.prepend(missionComposer.element);
    }
    if(directInvoices){
     const invoiceShortcut=card('button','btn orange small');invoiceShortcut.type='button';invoiceShortcut.textContent='Préparer une facture';
     invoiceShortcut.onclick=()=>workspace.select('invoice',{focus:true});
     workspace.onChange(tab=>{invoiceShortcut.hidden=tab==='invoice'||directInvoices.element.hidden});
     shortcuts.append(invoiceShortcut);
     directInvoices.shortcut=invoiceShortcut;
    }
    shortcuts.append(contacts,dossierDrawer);
    if(dossierIntake)workspace.header.append(dossierIntake.element);
    const proposalsBrief=window.mecaDossierPropositions?.(workspace,call);
    if(proposalsBrief){workspace.header.append(proposalsBrief.element);workspace.refreshProposals=proposalsBrief.load;}
    workspace.header.append(shortcuts,archivePanel);
    const quoteOverview=card('section','panel meca-dossier-quote-overview');
    const quoteOverviewTitle=document.createElement('h3');quoteOverviewTitle.textContent='Proposition et suivi du devis';
    const quoteOverviewStatus=document.createElement('p');quoteOverviewStatus.className='muted';
    quoteMailHistory=card('div','meca-devis-envoyes');
    quoteReplyHistory=card('div','meca-devis-reponses');
    const quoteReplyTitle=document.createElement('h3');quoteReplyTitle.textContent='Réponses depuis le devis';
    const replyBlock=document.createElement('div');replyBlock.append(quoteReplyTitle,quoteReplyHistory);
    const phoneBox=card('div','panel');phoneBox.style.cssText='padding:14px;margin:12px 0;border:1px solid #c98642;border-radius:10px';
    const phoneTitle=card('h4');phoneTitle.textContent='Réponse du client par téléphone';phoneTitle.style.margin='0 0 8px';
    const phoneStatus=card('p','muted');phoneStatus.setAttribute('role','status');
    const phoneControls=card('div');phoneControls.style.cssText='display:flex;flex-wrap:wrap;gap:10px;align-items:end';
    const phoneLabel=card('label');phoneLabel.textContent='Montant TTC confirmé par le client';
    const phoneAmount=card('input');phoneAmount.type='text';phoneAmount.inputMode='decimal';phoneAmount.maxLength=10;phoneAmount.placeholder='Ex. 39,90';phoneLabel.append(phoneAmount);
    const phoneAccept=card('button','btn orange small'),phoneRefuse=card('button','btn dark small'),phoneInvoice=card('button','btn dark small');
    phoneAccept.textContent='Accepté par le client';phoneRefuse.textContent='Refusé par le client';phoneInvoice.textContent='Préparer la facture';
    for(const button of [phoneAccept,phoneRefuse,phoneInvoice])button.type='button';
    phoneControls.append(phoneLabel,phoneAccept,phoneRefuse);
    phoneBox.append(phoneTitle,phoneStatus,phoneControls,phoneInvoice);
    phoneInvoice.onclick=()=>workspace.select('invoice',{focus:true});
    const phoneEuro=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
    let phoneCurrent='',phoneSaving=false;
    const showPhoneDecision=row=>{
     const v=Number(row?.devis_version||1),p=row?.details?._meca_devis_reponse_telephone;
     const recorded=p?.version===v&&p.decision===row.devis_decision&&['accepte','refuse'].includes(p.decision);
     const possible=row&&row.statut==='devis_envoye'&&row.devis_decision==='en_attente'&&row.devis_envoye_le&&!row.cloture_admin_le&&!row.revision_demandee_le&&!row.initial_paid_at&&!row.solde_paid_at&&!row.initial_session&&!row.solde_session&&!row.empreinte_statut&&!row.details?._meca_human_hold_v1&&
      !isNonPartIntake(row)&&!row.garage_id&&row.type_dossier!=='professionnel'&&['ciblee','approfondie','expert'].includes(row.offre);
     const key=(row?.id||'')+':'+v;
     if(phoneCurrent!==key){phoneCurrent=key;phoneSaving=false;phoneAmount.value=row?.devis_total_personnalise_centimes?(row.devis_total_personnalise_centimes/100).toFixed(2).replace('.',','):'';}
     phoneBox.hidden=!recorded&&!possible;
     phoneControls.hidden=!possible;
     phoneControls.style.display=possible?'flex':'none';
     phoneInvoice.hidden=!recorded||p.decision!=='accepte';
     phoneAccept.disabled=phoneRefuse.disabled=phoneAmount.disabled=phoneSaving;
     if(recorded){
      phoneStatus.textContent=(p.decision==='accepte'?'Accord téléphonique enregistré : '+phoneEuro.format(p.montant_centimes/100)+' TTC':'Refus téléphonique enregistré')+' · '+clock.format(p.enregistre_le)+'. '+(p.decision==='accepte'?'Aucune facture envoyée automatiquement.':'Aucune facture à envoyer pour ce devis.');
     }else if(possible&&!phoneSaving){
      phoneStatus.textContent='Saisissez le montant réellement accepté au téléphone. L’accord rend la facture disponible et désactive le paiement de l’ancien devis. Cette action n’envoie rien au client.';
     }
    };
    async function recordPhoneDecision(decision){
     const row=dossiers.find(x=>x.id===select.value),key=phoneCurrent;
     if(!row||phoneSaving||phoneControls.hidden)return;
     const raw=phoneAmount.value.trim().replace(',','.');
     const amount=/^\d{1,6}(?:\.\d{1,2})?$/.test(raw)?Math.round(Number(raw)*100):0;
     if(decision==='accepte'&&amount<50){phoneStatus.textContent='Indiquez le montant TTC réellement accepté par le client.';phoneAmount.focus();return;}
     if(!confirm((decision==='accepte'?'Enregistrer l’accord téléphonique pour '+phoneEuro.format(amount/100)+' TTC':'Enregistrer le refus téléphonique')+' pour '+(row.contact||'ce client')+' ? Aucun e-mail ni paiement ne sera déclenché.'))return;
     phoneSaving=true;showPhoneDecision(row);phoneStatus.textContent='Enregistrement de la réponse…';
     try{
      const answer=await call({action:'devis_telephone',id:row.id,decision,quoteVersion:Number(row.devis_version||1),montant:decision==='accepte'?amount:null,confirmed:true});
      if(phoneCurrent!==key)return;
      row.devis_decision=answer.decision;
      if(answer.decision==='refuse')row.statut='refuse';
      row.details={...row.details,_meca_devis_reponse_telephone:{version:Number(row.devis_version||1),decision:answer.decision,montant_centimes:answer.montant,enregistre_le:answer.at}};
      updateQuoteOverview(row);showPhoneDecision(row);
      try{await syncDemandesAfterAction(row.id);}catch{}
     }catch(error){if(phoneCurrent===key)phoneStatus.textContent=error.message;}
     finally{if(phoneCurrent===key){phoneSaving=false;phoneAccept.disabled=phoneRefuse.disabled=phoneAmount.disabled=false;}}
    }
    phoneAccept.onclick=()=>void recordPhoneDecision('accepte');
    phoneRefuse.onclick=()=>void recordPhoneDecision('refuse');
    quoteOverview.append(quoteOverviewTitle,quoteOverviewStatus,phoneBox,quoteMailHistory,replyBlock);
    const updateQuoteOverview=row=>{
     showPhoneDecision(row);
     const telephone=row?.details?._meca_devis_reponse_telephone;
     quoteOverviewStatus.textContent=telephone?.version===Number(row?.devis_version||1)&&telephone?.decision===row?.devis_decision?'Décision consignée par Mécascope, et non prise en ligne.':row?.revision_demandee_le?'Le client demande une révision. Son message est ci-dessous ; le devis actuel est suspendu.':
      row?.devis_decision==='refuse'?'Le client a refusé le devis. Aucun paiement lancé.':
      row?.initial_paid_at&&isVehicleIntake(row)?'Démarrage à 79 € réglé. Le complément éventuel se prépare dans Facture, après achat.':
      row?.devis_email_envoye_le?'Historique des devis dont l’envoi est confirmé.':
      isInspectionIntake(row)?'Inspection : préparez le devis et ses deux échéances dans l’onglet Facture.':isVehicleIntake(row)?'Aucun devis véhicule envoyé. Prévisualisez puis confirmez l’envoi ci-dessus.':'Aucun devis de recherche humaine avec envoi confirmé.';

    };
    const refreshContacts=row=>{
     contacts.replaceChildren();
     const tel=String(row?.telephone||'').trim();
     if(/^[+]?[0-9 .()-]{9,24}$/.test(tel)){
      const a=card('a','btn dark small');a.textContent='Appeler le client';a.href='tel:'+tel.replace(/[^+\d]/g,'');contacts.append(a);
     }
    };
    const prospectPanel=card('section','panel meca-prospect-followup');prospectPanel.hidden=true;
    workspace.panes.research.prepend(prospectPanel);
    function showProspectFollowup(row){
     prospectPanel.hidden=!isProspect(row);prospectPanel.replaceChildren();
     if(prospectPanel.hidden)return;
     prospectPanel.dataset.dossier=row.id;
     const heading=card('h3'),hint=card('p'),status=card('p'),actions=card('div'),editor=card('div');
     heading.textContent='Suivi du prospect';
     hint.textContent='Origine : '+prospectSource(row)+' · Fiche créée le '+(clock.parse(row.cree_le)?clock.format(row.cree_le):'—');
     status.setAttribute('role','status');
     actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin:9px 0';
     prospectPanel.append(heading,hint);
     const followupSummary=card('p');
     if(window.mecaProspectFollowup){window.mecaProspectFollowup.updateSummary(followupSummary,row.details);prospectPanel.append(followupSummary);}
     const d=row.details||{},kind=d._meca_intake_kind,known=['part','vehicle'].includes(kind);
     if(known){
      const recap=card('p');
      recap.textContent='Recherche enregistrée : '+(kind==='part'?'Pièce':'Véhicule')+' · '+[d.part,[d.brand,d.model].filter(Boolean).join(' '),d.engine,d.trim,d.year||d.yearMin,d.budget?'Budget '+d.budget+' €':null].filter(Boolean).join(' · ');
      prospectPanel.append(recap);
     }
     if(d._meca_prospect_note){const note=card('p');note.textContent='Note interne : '+d._meca_prospect_note;prospectPanel.append(note);}
     if(d.notes){const text=card('p');text.textContent='Précisions enregistrées : '+d.notes;prospectPanel.append(text);}
     prospectPanel.append(actions,status,editor);
     if(row.cloture_admin_le){status.textContent='Suivi clôturé.';return;}
     const convert=card('button','btn orange small'),close=card('button','btn dark small');
     for(const button of [convert,close])button.type='button';
     convert.textContent=known?'Transformer en demande':'Créer une demande';
     close.textContent='Clôturer le suivi';actions.append(convert,close);
     const hasIdentity=row.email&&row.telephone&&d.firstName&&d.lastName&&['particulier','professionnel'].includes(d.clientType);
     let saving=false;
     async function saveFollowup(operation){
      if(saving||select.value!==row.id)return;
      if(operation==='convertir'&&!confirm('Transformer ce prospect en demande de recherche dans le même dossier ? Aucun message ni paiement ne sera envoyé.'))return;
      if(operation==='cloturer'&&!confirm('Clôturer ce suivi prospect ? La fiche reste dans l’historique.'))return;
      saving=true;convert.disabled=close.disabled=true;status.textContent='Enregistrement…';
      try{
       const reply=await call({action:'prospect_followup',id:row.id,operation});
       if(reply.ok!==true)throw Error(reply.message||'Enregistrement non confirmé.');
       await syncDemandesAfterAction(row.id);
       if(status.isConnected)status.textContent=reply.message;
      }catch(e){if(status.isConnected)status.textContent=e.message;}
      finally{saving=false;convert.disabled=close.disabled=false;}
     }
     convert.onclick=()=>{
      if(known&&hasIdentity){void saveFollowup('convertir');return}
      if(editor.childElementCount){editor.hidden=!editor.hidden;return}
      const client={name:[d.firstName,d.lastName].filter(Boolean).join(' '),firstName:d.firstName,lastName:d.lastName,email:row.email,phone:row.telephone,clientType:d.clientType,company:d.company,siret:d.siretContact};
      const wizard=window.mecaClientCreation?.(editor,{client,conversion:{id:row.id,kind,onConverted:async()=>{
       if(select.value===row.id&&main.isConnected)await syncDemandesAfterAction(row.id);
      }}});
      if(wizard)wizard.focus();else status.textContent='Impossible d’ouvrir le formulaire. Recharge le dossier.';
     };
     close.onclick=()=>void saveFollowup('cloturer');
    }
    const originalSetDossier=workspace.setDossier;
    workspace.setDossier=row=>{
     const vehicle=isVehicleIntake(row);
     showProspectFollowup(row);
     vehicleSteps.hidden=!vehicle||isProspect(row);runSearchShortcut.hidden=isNonPartIntake(row);assessmentPanel.hidden=isNonPartIntake(row);
     if(pieceHistory)pieceHistory.style.display=isNonPartIntake(row)?'none':'';
     prepareQuote.hidden=isNonPartIntake(row);
     originalSetDossier(row);dossierReview?.setDossier(row);if(!workspace.panes.tools.hidden)void dossierReview?.load();proposalsBrief?.setDossier(row);missionComposer?.setDossier(isInspectionIntake(row)?null:row);if(missionComposer){missionComposer.shortcut.hidden=missionComposer.element.hidden;missionComposer.shortcut.textContent=vehicle?'Devis véhicule':'Ordre de mission';}directInvoices?.setDossier(isProspect(row)?null:row);if(directInvoices?.shortcut)directInvoices.shortcut.hidden=directInvoices.element.hidden||!workspace.panes.invoice.hidden;if(!workspace.panes.invoice.hidden)directInvoices?.load();dossierIntake?.setDossier(row);if(!dossierIntake)refreshContacts(row);updateQuoteOverview(row)};
    workspace.panes.research.append(assessmentPanel);
    if(passiveDossier){
     passiveOfferStatus=card('div','meca-passive-offer-status');
     workspace.panes.research.append(passiveOfferStatus);
    }
    const pieceHistory=main.querySelector('#meca-piece-history-panel');
    if(pieceHistory)workspace.panes.research.prepend(pieceHistory);
    if(dossierIntake)workspace.panes.research.append(detail);
    photosDrawer=disclosure('Photos reçues du client');
    photosDrawer.append(photosPanel);
    passiveToolsDrawer=disclosure('Suivi de la veille passive');
    passiveToolsDrawer.hidden=true;
    workspace.panes.messages.append(conversationTitle,history,questionTracking,chatPanel,passiveToolsDrawer,photosDrawer);
    if(composerPanel)workspace.panes.messages.append(composerPanel);
    passiveCommercial=card('div','meca-propositions-commerciales');
    workspace.panes.quote.append(quoteOverview,deliveryBox,passiveCommercial);
    const prepareQuote=disclosure('Préparer ou réviser un devis de recherche humaine');
    prepareQuote.append(quotePanel);workspace.panes.research.append(prepareQuote);
    if(composerPanel)workspace.panes.research.append(composerPanel);
    workspace.onChange(tab=>{if(tab==='messages'||tab==='quote'){void refreshHistory();void passiveToolsDrawer?.querySelector('.meca-inline-passive-root')?.mecaReloadPassive?.();if(tab==='messages')void loadQuestionTracking();else void refreshDelivery(dossiers.find(x=>x.id===select.value));}});
    if(paymentSummary?.element)workspace.panes.payments.append(paymentSummary.element);
    if(directInvoices){
     workspace.panes.invoice.append(directInvoices.element);
     const goInvoice=card('button','btn dark small');goInvoice.type='button';goInvoice.textContent='Préparer ou retrouver une facture';goInvoice.onclick=()=>workspace.select('invoice',{focus:true});
     workspace.panes.payments.append(goInvoice);
    }
    if(invoiceError){const warning=card('p','muted');warning.textContent='Facturation momentanément indisponible. Recharge la page.';workspace.panes.invoice.append(warning);}
    workspace.panes.payments.append(bankPanel);
    notesHome=workspace.panes.tools;
    returnNotesToDossier();
    if(dossierReview)notesHome.append(dossierReview.element);
    if(reviewError){const warning=card('p','muted');warning.textContent='Avis momentanément indisponible. Recharge la page.';notesHome.append(warning);}
    workspace.onChange(tab=>{
      if(tab==='invoice')void directInvoices?.load();
      if(tab==='tools')void dossierReview?.load();
      if(tab!=='payments')return;
      const row=dossiers.find(x=>x.id===select.value);
      refreshSelectedPaymentSummary(row);
    });
    wrap.classList.add('meca-dossier-wrap');
    wrap.append(workspace.element);
   }
   const deepParams=new URLSearchParams(location.hash.split('?')[1]||'');
   const deep=deepParams.get('dossier');
   const remembered=deep&&/^[a-f0-9-]{36}$/i.test(deep)?deep:sessionStorage.getItem('meca-dossier-selected');
   if(remembered&&dossiers.some(x=>x.id===remembered)){
    if(remembered===deep&&window.mecaConsumePassiveSearch?.(location.hash))autoSearchDossier=remembered;
    openTreatment(remembered);sessionStorage.removeItem('meca-dossier-selected');
    if(remembered===deep&&workspace?.element.isConnected&&!wrap.hidden){
     const demandesList=main.querySelector('#list-content')?.closest('.panel');
     if(demandesList&&!demandesList.contains(wrap))demandesList.hidden=true;
    }
    if(deepParams.get('onglet')==='echanges')workspace?.select('messages');
    if(deepParams.get('ordre')==='1'&&missionComposer&&!missionComposer.element.hidden){workspace?.select('quote',{focus:true});missionComposer.open();}
    if(deepParams.get('onglet')==='devis')workspace?.select('quote');
    if(deepParams.get('onglet')==='facture')workspace?.select('invoice');
    if(['avis','notes'].includes(deepParams.get('onglet')))workspace?.select('tools');
    if(deepParams.get('onglet')==='paiements')workspace?.select('payments');
   }else if(deep){
    const missing=document.createElement('p');missing.className='meca-admin-live-status';
    missing.textContent=passiveDossier?'Ce dossier client passif n’est pas accessible.':'Ce dossier n’est pas accessible dans la liste des demandes.';
    if(passiveDossier){
     const back=document.createElement('a');back.className='btn dark';back.textContent='Retour aux clients';
     back.href='#/admin/clients';missing.append(' ',back);
    }
    main.prepend(missing);
   }
   else if(!compactDemandes&&path!=='/admin/messages'&&dossiers.length){select.value=dossiers[0].id;select.dispatchEvent(new Event('change'))}
  }
 }catch(e){const p=document.createElement('p');p.className='meca-admin-live-status';p.textContent='Synchronisation indisponible : '+e.message;main.prepend(p)}
};