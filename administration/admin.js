const form=document.querySelector('form');
async function appeler(payload){
  return fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
}
async function ouvrir(payload){
  try {
    const r=await appeler(payload);
    if(!r.ok){const status=document.querySelector('[role=status]');if(status)status.textContent=(await r.json().catch(()=>({}))).message||'Connexion impossible.';return;}
    const data=await r.json();
    const layoutResponse=await fetch('/console.json?v=20261130-analytics-v12',{cache:'no-store'});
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
    let renderSequence=0;
    const afficher=()=>{
      const sequence=++renderSequence;
      const requested=location.hash.slice(1).split('?')[0];
      const path=Object.hasOwn(layout.pages,requested)?requested:'/admin';
      document.querySelector('main').outerHTML=layout.pages[path];
      document.querySelectorAll('.side a').forEach(a=>a.classList.toggle('active',a.hash==='#'+path));
      const main=document.querySelector('main');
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
      main.querySelectorAll('.metric .value,.stat-tile strong').forEach(value=>value.textContent='—');
      main.querySelectorAll('.note').forEach(element=>{
        element.textContent=element.textContent.replace(/démonstration|démo|fictif|fictifs/gi,'non connecté');
      });
      if(path!=='/admin/messages'&&path!=='/admin/clients'){
        const summary=document.createElement('div');
        summary.className='meca-admin-live-status';
        summary.textContent='Suivi réel des comptes professionnels : '+Number(data.entreprises||0)+' entreprises · '+Number(data.etablissements||0)+' établissements · '+Number(data.aVerifier||0)+' entreprises à vérifier. Les autres indicateurs attendent une source vérifiée.';
        main.querySelector('.pagehead')?.after(summary);
        window.mecaAdminComposer?.(main);
      }
      // Diagnostic Search Console indépendant du rendu des autres statistiques.
      if(path==='/admin/statistiques'){
        const gsc=main.querySelector('#meca-google-stats');
        if(gsc){
          const probe=document.createElement('div');probe.id='meca-gsc-connection-alert';
          probe.setAttribute('role','status');
          probe.style.cssText='padding:14px 16px;margin:12px 0;background:#243648;color:#fff;border:2px solid #db9d4f;border-radius:10px;font-size:15px;line-height:1.55';
          probe.textContent='Diagnostic Google Search Console : contrôle de la connexion en cours…';
          const title=gsc.querySelector('.meca-stats-head');
          if(title)title.after(probe);else gsc.prepend(probe);
          // La couche Google du tableau de bord met à jour son propre statut.
          // Ce bloc d’alerte remonte ce résultat même si les tuiles restent vides.
          let checks=0;
          const observer=new MutationObserver(()=>{
            const status=main.querySelector('#meca-gsc-status'),details=main.querySelector('#meca-gsc-note');
            const line=String(status?.textContent||'');
            if(!line||/^(Chargement|Connexion à Google en cours)/i.test(line))return;
            const detail=String(details?.textContent||'').trim();
            probe.textContent='Diagnostic Google : '+line+(detail?' — '+detail:'');
            observer.disconnect();
          });
          observer.observe(gsc,{subtree:true,characterData:true,childList:true});
          // Si l’autre module n’a pas fonctionné, afficher la cause sans l’inventer.
          Promise.resolve().then(()=>{const status=main.querySelector('#meca-gsc-status');if(!status)probe.textContent='Le panneau Google Search Console est absent de la page.'});
        }
      }
      const tasks=[];
      const showError=(name,e)=>{
        if(sequence!==renderSequence||!main.isConnected)return;
        const p=document.createElement('p');p.className='meca-admin-live-status';
        p.textContent=name+' : '+String(e?.message||e||'indisponible');
        main.append(p);
      };
      if(path==='/admin/sms'){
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
