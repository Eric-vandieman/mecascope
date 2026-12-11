const form=document.querySelector('form');
async function appeler(payload){
  return fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
}
async function ouvrir(payload){
  try {
    const r=await appeler(payload);
    if(!r.ok){const status=document.querySelector('[role=status]');if(status)status.textContent=(await r.json().catch(()=>({}))).message||'Connexion impossible.';return;}
    const data=await r.json();
    const layoutResponse=await fetch('/console.json?v=20261202-pro-tarifs-v1',{cache:'no-store'});
    if(!layoutResponse.ok) throw new Error('Interface indisponible');
    const layout=await layoutResponse.json();
    window.mecaEnhanceAdminLayout?.(layout);
    const css=document.createElement('link');
    css.rel='stylesheet'; css.href='/console.css?v=20261130-analytics-v12';
    document.querySelector('style').remove();
    document.head.append(css);
    // Un écran de chargement neutre remplace les anciennes maquettes pendant
    // que chaque onglet récupère les données et assemble ses vrais composants.
    if(!document.querySelector('#meca-admin-hydration-css')){
      const transitionStyle=document.createElement('style');
      transitionStyle.id='meca-admin-hydration-css';
      transitionStyle.textContent='main.meca-admin-hydrating{min-height:55vh!important}main.meca-admin-hydrating>:not(.meca-admin-loading){display:none!important}.meca-admin-loading{min-height:44vh;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:15px;color:#d7e0e9;text-align:center}.meca-admin-loading-ring{width:37px;height:37px;border-radius:50%;border:3px solid #455665;border-top-color:#f4a245;animation:meca-admin-rotate .85s linear infinite}@keyframes meca-admin-rotate{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.meca-admin-loading-ring{animation:none}}';
      document.head.append(transitionStyle);
    }
    document.body.innerHTML=layout.shell;
    const vehicleStockPath=window.mecaVehicleStockRoute;
    if(vehicleStockPath&&typeof window.mecaVehicleStock==='function'){
      layout.pages[vehicleStockPath]=window.mecaVehicleStockPage;
      const nav=document.createElement('a');
      nav.href='#'+vehicleStockPath;
      nav.setAttribute('aria-label','Moteur de recherche');
      const icon=document.createElement('span');icon.className='mark';icon.setAttribute('aria-hidden','true');icon.textContent='🚗';
      const label=document.createElement('span');label.className='side-label';label.textContent='Moteur de recherche';
      nav.append(icon,label);
      const anchor=document.querySelector('.side a[href="#/admin/formulaire"]');
      if(anchor)anchor.after(nav);
      else document.querySelector('.side')?.append(nav);
    }
    // Badge des demandes nouvelles : uniquement les dossiers pas encore traités.
    let lastBadgeCount=null;
    async function updateDemandesBadge(){
      try{
        const r=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reporting'})});
        if(!r.ok)return;
        const data=await r.json();
        const n=Math.max(0,Number(data.nouvelles_demandes)||0);
        if(n===lastBadgeCount&&document.querySelector('.meca-demandes-unread'))return;
        lastBadgeCount=n;
        const link=document.querySelector('.side a[href="#/admin/demandes"]');
        if(!link)return;
        let badge=link.querySelector('.meca-demandes-unread');
        if(!badge){badge=document.createElement('span');badge.className='meca-demandes-unread';badge.style.cssText='display:inline-block;margin-left:8px;padding:2px 8px;border-radius:22px;font-size:13px;font-weight:800';link.append(badge)}
        badge.textContent=n?String(n):'';
        badge.hidden=n===0;
        badge.style.background=n?'#ed9c38':'transparent';badge.style.color='#18242d';
        badge.setAttribute('aria-label',n+' nouvelle(s) demande(s)');
      }catch{}
    }
    setInterval(()=>{if(document.visibilityState==='visible')updateDemandesBadge()},30000);
    const passiveLink=document.querySelector('.side a[href="#/admin/clients-passifs"]');
    let passiveBadgeSequence=0;
    async function updatePassiveBadge(){
      if(!passiveLink)return;
      const sequence=++passiveBadgeSequence;
      try{
        const r=await fetch('/api/passif',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'badge'})});
        if(!r.ok)return;
        const response=await r.json();
        if(sequence!==passiveBadgeSequence||response.ok!==true||!Number.isSafeInteger(response.count)||response.count<0)return;
        const n=response.count;
        let badge=passiveLink.querySelector('.meca-passif-unread');
        if(!n){badge?.remove();passiveLink.href='#/admin/clients-passifs';passiveLink.setAttribute('aria-label','Clients passifs');return;}
        if(!badge){
          badge=document.createElement('span');
          badge.className='meca-passif-unread';
          badge.style.cssText='display:inline-flex;flex:none;margin-inline-start:auto;justify-content:center;min-width:1.75em;padding:2px 6px;border-radius:22px;background:#ffbc63;color:#1b2b35;font-size:12px;font-weight:800';
          badge.setAttribute('aria-hidden','true');
          passiveLink.append(badge);
        }
        badge.textContent=String(n);
        passiveLink.href='#/admin/clients-passifs?vue=nouvelles';
        passiveLink.setAttribute('aria-label','Clients passifs : '+n+(n===1?' dossier avec des correspondances à examiner':' dossiers avec des correspondances à examiner'));
      }catch{/* Une indisponibilité ne doit pas masquer le dernier chiffre confirmé. */}
    }
    window.mecaUpdatePassiveBadge=updatePassiveBadge;
    setInterval(()=>{if(document.visibilityState==='visible')updatePassiveBadge()},30000);
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')updatePassiveBadge()});
    let renderSequence=0;
    const afficher=()=>{
      const sequence=++renderSequence;
      const requested=location.hash.slice(1).split('?')[0];
      const path=Object.hasOwn(layout.pages,requested)?requested:'/admin';
      const params=new URLSearchParams(location.hash.split('?')[1]||'');
      const passiveDossier=path==='/admin/clients-passifs'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(params.get('dossier')||'');
      document.querySelector('main').outerHTML=layout.pages[passiveDossier?'/admin/demandes':path];
      document.querySelectorAll('.side a').forEach(a=>a.classList.toggle('active',a.hash.split('?')[0]==='#'+path));
      const main=document.querySelector('main');
      if(passiveDossier){
        main.querySelector('.pagehead h1').textContent='Dossier client passif';
        main.querySelector('.pagehead .muted').textContent='Clients passifs · Recherche et suivi';
        const demandesList=main.querySelector('#list-content')?.closest('.panel');
        if(demandesList)demandesList.hidden=true;
      }
      main.classList.add('meca-admin-hydrating');
      main.setAttribute('aria-busy','true');
      const loading=document.createElement('div');
      loading.className='meca-admin-loading';
      loading.setAttribute('role','status');
      const ring=document.createElement('span');ring.className='meca-admin-loading-ring';ring.setAttribute('aria-hidden','true');
      const message=document.createElement('span');message.textContent='Chargement de '+(main.querySelector('h1')?.textContent||'l’administration')+'…';
      loading.append(ring,message);main.append(loading);
      const finish=()=>{
        if(sequence!==renderSequence||!main.isConnected)return;
        main.classList.remove('meca-admin-hydrating');
        main.removeAttribute('aria-busy');
        loading.remove();
      };
      updateDemandesBadge();
      updatePassiveBadge();
      main.querySelectorAll('.metric .value,.stat-tile strong').forEach(value=>value.textContent='—');
      main.querySelectorAll('.note').forEach(element=>{
        element.textContent=element.textContent.replace(/démonstration|démo|fictif|fictifs/gi,'non connecté');
      });
      if(path!=='/admin/messages'&&path!=='/admin/clients'&&path!=='/admin/formulaire'&&path!==vehicleStockPath){
        const summary=document.createElement('div');
        summary.className='meca-admin-live-status';
        summary.textContent='Suivi réel des comptes professionnels : '+Number(data.entreprises||0)+' entreprises · '+Number(data.etablissements||0)+' établissements · '+Number(data.aVerifier||0)+' entreprises à vérifier. Les autres indicateurs attendent une source vérifiée.';
        main.querySelector('.pagehead')?.after(summary);
        window.mecaAdminComposer?.(main);
      }
      const tasks=[];
      const showError=(name,e)=>{
        if(sequence!==renderSequence||!main.isConnected)return;
        const p=document.createElement('p');p.className='meca-admin-live-status';
        p.textContent=name+' : '+String(e?.message||e||'indisponible');
        main.append(p);
      };
      if(path==='/admin/statistiques')tasks.push(Promise.resolve().then(()=>window.mecaAdminCharts?.(main)).catch(e=>showError('Graphiques',e)));
      if(passiveDossier){
        tasks.push(Promise.resolve().then(()=>window.mecaAdminLive?.(main,'/admin/demandes',{passiveDossier:true})).catch(e=>showError('Dossier client passif',e)));
      }else if(path==='/admin/formulaire'){
        tasks.push(Promise.resolve().then(()=>window.mecaAdminFormulaire(main,params.get('type')==='vehicule'?'vehicle':'part')).catch(e=>showError('Formulaire',e)));
      }else if(path===vehicleStockPath){
        tasks.push(Promise.resolve().then(()=>window.mecaVehicleStock(main)).catch(e=>showError('Moteur de recherche',e)));
      }else if(path==='/admin/clients-passifs'){
        tasks.push(Promise.resolve().then(()=>window.mecaAdminPassifs?.(main)).catch(e=>showError('Clients passifs',e)));
      }else if(path==='/admin/marketing'){
        tasks.push(Promise.resolve().then(()=>window.mecaAdminMarketing?.(main))
          .catch(e=>showError('Marketing',e)));
      }else if(path==='/admin/statistiques-pieces'){
        tasks.push(Promise.resolve().then(()=>window.mecaAdminStatistiquesPieces?.(main))
          .catch(e=>showError('Statistiques pièces',e)));
      }else if(path==='/admin/sms'){
        tasks.push(Promise.resolve().then(()=>window.mecaSmsModels?.(main)).catch(e=>showError('Messages SMS',e)));
      }else if(path==='/admin/clients'){
        tasks.push(Promise.resolve().then(()=>window.mecaAdminClients?.(main)).catch(e=>showError('Fichier clients',e)));
      }else{
        tasks.push(Promise.resolve().then(()=>window.mecaAdminLive?.(main,path))
          .catch(e=>showError('Données administrateur',e))
          .then(()=>window.mecaSuppliers?.(main,path))
          .catch(e=>showError('Fournisseurs',e)));
      }
      tasks.push(Promise.resolve().then(()=>window.mecaPushSetup?.(main,path)).catch(e=>showError('Notifications',e)));
      Promise.allSettled(tasks).then(finish);
    };
    document.addEventListener('click',async e=>{
      const shortcut=e.target.closest('.meca-stats-shortcuts a[href^="#"]');
      if(shortcut){e.preventDefault();const destination=document.querySelector(shortcut.getAttribute('href'));destination?.scrollIntoView({behavior:'smooth',block:'start'});return}
      const target=e.target.closest('[data-go],[data-logout]');
      if(!target)return;
      e.preventDefault();
      if(target.hasAttribute('data-logout')){
        if((await appeler({action:'logout'})).ok)location.replace('/');
      } else location.hash=target.dataset.go;
    });
    window.addEventListener('hashchange',afficher);
    afficher();
  } catch {document.querySelector('[role=status]').textContent='Connexion interrompue.';}
}
form.onsubmit=e=>{e.preventDefault();ouvrir({action:'login',...Object.fromEntries(new FormData(form))});};
document.querySelector('#sortir').onclick=async()=>{if((await appeler({action:'logout'})).ok) location.reload();};
ouvrir({action:'session'});
