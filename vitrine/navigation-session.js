'use strict';
/* Navigation partagée : identifiant visible sur toutes les pages, sans exposer les jetons de session. */
(function(){
  const header=document.querySelector('.meca-new-top');
  if(!header)return;
  // Lien public partagé : conserver les en-têtes historiques inchangés.
  const mainNav=header.querySelector('nav.nav');
  if(mainNav && !mainNav.querySelector('a[href="/qui-sommes-nous.html"]')){
    const accueil=mainNav.querySelector('a[href="/"]');
    const about=document.createElement('a');
    about.href='/qui-sommes-nous.html';
    about.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/></svg><span>Qui sommes-nous ?</span>';
    if(location.pathname==='/qui-sommes-nous.html'){about.classList.add('current');about.setAttribute('aria-current','page');}
    if(accueil)accueil.after(about);else mainNav.prepend(about);
  }
  if(mainNav){const piece=[...mainNav.querySelectorAll('a')].find(a=>a.textContent?.trim()==='Rechercher une pièce');if(piece)piece.href='/rechercher-une-piece.html';if(piece&&!mainNav.querySelector('a[href="/rechercher-un-vehicule.html"]')){const vehicle=document.createElement('a');vehicle.href='/rechercher-un-vehicule.html';vehicle.innerHTML="<svg width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 13 6 8h12l2 5M3 13h18v6H3z\"/><circle cx=\"7\" cy=\"19\" r=\"1\"/><circle cx=\"17\" cy=\"19\" r=\"1\"/></svg><span>Rechercher un véhicule</span>";piece.after(vehicle);}}
  if(mainNav){
    const vehicle=mainNav.querySelector('a[href="/rechercher-un-vehicule.html"]');
    if(vehicle){
      let inspection=mainNav.querySelector('a[href="/inspection-preachat.html"]');
      if(!inspection){
        inspection=document.createElement('a');
        inspection.href='/inspection-preachat.html';
        inspection.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 13l2 2 4-5"/></svg><span>Inspection de pré-achat</span>';
        vehicle.after(inspection);
      }
      mainNav.classList.add('meca-nav-preachat');
      const originalGap=()=>innerWidth>=1211?Math.max(4,Math.min(innerWidth*.0035,8)):9;
      const resize=()=>{
        if(innerWidth>=961){
          const links=[...mainNav.querySelectorAll(':scope>a')];
          const legacyWidth=links.filter(link=>link!==inspection).reduce((sum,link)=>sum+link.getBoundingClientRect().width,0);
          const addedWidth=inspection.getBoundingClientRect().width;
          const originalPad=innerWidth>=1211?Math.max(12,Math.min(innerWidth*.01,22)):18;
          const oldExtra=Math.max(0,(mainNav.clientWidth-2*originalPad-legacyWidth-originalGap()*(links.length-2))/links.length);
          const maxInset=(mainNav.clientWidth-legacyWidth-addedWidth-3*(links.length-1))/2;
          const inset=Math.max(originalPad,Math.min(originalPad+oldExtra,maxInset));
          mainNav.style.setProperty('--meca-nav-edge',inset+'px');
        }else mainNav.style.removeProperty('--meca-nav-edge');
        mainNav.classList.toggle('meca-nav-preachat-scroll', mainNav.scrollWidth>mainNav.clientWidth+1);
        if(['/inspection-preachat.html','/demande-inspection.html'].includes(location.pathname)&&mainNav.scrollWidth>mainNav.clientWidth){
          mainNav.scrollLeft=Math.max(0,inspection.offsetLeft-mainNav.offsetLeft-(mainNav.clientWidth-inspection.offsetWidth)/2);
        }
      };
      if(typeof ResizeObserver==='function'){
        const observer=new ResizeObserver(resize);observer.observe(mainNav);
        for(const link of mainNav.querySelectorAll(':scope>a'))observer.observe(link);
      }
      window.addEventListener('resize',resize);
      document.fonts?.ready.then(resize);
      resize();
    }
  }
  // Remplacer l'ancien onglet professionnel par la nouvelle rubrique publique.
  if(mainNav){
    const legacy=[...mainNav.querySelectorAll('a')].find(a=>
      a.getAttribute('href')==='/compte.html#professionnel' ||
      a.getAttribute('href')==='/espace-pro.html' ||
      a.textContent?.trim().toLowerCase()==='espace pro'
    );
    let link=mainNav.querySelector('a[href="/conseils-mecaniques.html"]');
    if(legacy){
      link=legacy;
      link.href='/conseils-mecaniques.html';
      link.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/></svg><span>Conseils mécaniques</span>';
    }else if(!link){
      const hist=mainNav.querySelector('a[href="/historique-pieces-rares.html"]');
      if(hist){
        link=document.createElement('a');
        link.href='/conseils-mecaniques.html';
        link.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/></svg><span>Conseils mécaniques</span>';
        hist.after(link);
      }
    }
  }
  // L'inscription reste accessible aux comptes existants, mais n'est plus promue dans l'en-tête.
  header.querySelector('.meca-register')?.setAttribute('hidden','');
  // Un seul onglet actif en fonction de l'URL réelle.
  // Le hash #demande désigne la recherche sur la page d'accueil.
  const path=window.location.pathname.replace(/\/+$/,'')||'/';
  const hash=window.location.hash;
  const activeHref=path==='/qui-sommes-nous.html'?'/qui-sommes-nous.html'
    :path==='/tarifs.html'?'/tarifs.html'
    :path==='/rechercher-une-piece.html'?'/rechercher-une-piece.html'
    :path==='/rechercher-un-vehicule.html'?'/rechercher-un-vehicule.html'
    :path==='/conseils-mecaniques.html'?'/conseils-mecaniques.html'
    :['/inspection-preachat.html','/demande-inspection.html'].includes(path)?'/inspection-preachat.html'
    :path==='/'||path==='/index.html'?(hash==='#demande'?'/#demande':'/')
    :['/compte.html','/espace-pro.html'].includes(path)?'/compte.html#professionnel'
    :null;
  const navigation=header.querySelector('nav.nav');
  if(navigation){
    for(const a of navigation.querySelectorAll('a')){
      const selected=activeHref!==null&&a.getAttribute('href')===activeHref;
      a.classList.toggle('current',selected);
      if(selected)a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
  }
  const login=header.querySelector('.meca-login');
  const register=header.querySelector('.meca-register');
  if(!login)return;
  const label=login.querySelector('span')||login;
  let selected=null;
  let logout=null;
  let creditBadge=null;
  async function check(url){
    try{
      const response=await fetch(url,{credentials:'same-origin',cache:'no-store'});
      if(!response.ok)return null;
      return await response.json();
    }catch{return null}
  }
  function proNavigationLink(){
    return header.querySelector('.meca-login');
  }
  async function loadCredits(){
    const link=proNavigationLink();
    if(!selected || selected.kind!=='pro' || selected.needsProfile || !link){
      if(creditBadge)creditBadge.hidden=true;
      return;
    }
    try{
      const response=await fetch('/api/pro-collaboration?view=credits',{credentials:'same-origin',cache:'no-store'});
      if(!response.ok)throw Error('Solde indisponible');
      const data=await response.json();
      if(!Number.isSafeInteger(data.credits)||data.credits<0)throw Error('Solde invalide');
      if(!creditBadge){
        creditBadge=document.createElement('span');
        creditBadge.className='meca-credit-badge';
        creditBadge.title='Solde de crédits partagé de votre établissement';
        creditBadge.setAttribute('aria-label','Crédits disponibles pour votre entreprise');
        creditBadge.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"></circle><circle cx="12" cy="12" r="5.7"></circle><path d="M9.5 12h5M12 9.5v5"></path></svg><span class="meca-credit-amount"></span>';
      }
      if(creditBadge.parentElement!==link)link.append(creditBadge);
      creditBadge.querySelector('.meca-credit-amount').textContent=String(data.credits);
      creditBadge.hidden=false;
    }catch{
      if(creditBadge)creditBadge.hidden=true;
    }
  }
  function render(){
    if(!selected){
      label.textContent='Espace pro';
      login.href='/compte.html#professionnel';
      login.title='Accéder à l’espace professionnel';
      login.classList.remove('meca-logged-in');
      if(register)register.hidden=true;
      if(logout)logout.hidden=true;
      if(creditBadge)creditBadge.hidden=true;
      return;
    }
    const professional=selected.kind==='pro';
    const p=selected.profile||{};
    const displayName=professional
      ? (p.etablissement||p.contact||'Mon compte professionnel')
      : ([selected.prenom,selected.nom].filter(Boolean).join(' ')||selected.email||'Mon compte');
    label.textContent=professional?'Espace pro':'Mon espace';
    login.dataset.accountName=displayName;
    login.href=professional?(selected.needsProfile?'/compte.html#professionnel':'/espace-pro.html'):'/mon-espace.html';
    login.title=professional?'Accéder à mon espace professionnel':'Accéder à mon tableau de bord particulier';
    login.setAttribute('aria-label',login.title+' — '+displayName);
    login.classList.add('meca-logged-in');
    if(professional&&!selected.needsProfile){
      header.querySelectorAll('a[href="/compte.html#professionnel"]').forEach(a=>{
        a.href='/espace-pro.html';
      });
    }
    if(register)register.hidden=true;
    if(!logout){
      logout=document.createElement('button');
      logout.type='button';
      logout.className='btn dark meca-global-logout';
      logout.textContent='Déconnexion';
      logout.addEventListener('click',async()=>{
        logout.disabled=true;
        const url=selected?.kind==='pro'?'/api/pro-auth':'/api/particulier-auth';
        try{
          await fetch(url,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'logout'})});
        }finally{
          location.assign('/');
        }
      });
      header.querySelector('.topright')?.append(logout);
    }
    logout.hidden=false;
  }
  async function refresh(){
    const [pro,individual]=await Promise.all([check('/api/pro-auth'),check('/api/particulier-auth')]);
    const proInfo=(pro?.authenticated||pro?.needsProfile)?{kind:'pro',profile:pro.profile||{},needsProfile:!!pro?.needsProfile}:null;
    const individualInfo=individual?.authenticated?{kind:'particulier',...individual}:null;
    const isPersonalPage=/\/(?:mon-espace|inscription|connexion)\.html$/.test(location.pathname);
    selected=(isPersonalPage?individualInfo||proInfo:proInfo||individualInfo);
    render();
    await loadCredits();
  }
  window.addEventListener('meca-auth-updated',refresh);
  refresh();
})();
// Charge le suivi partagé sur les pages qui ne le chargent pas déjà.
(function(){
 try{
  if(document.querySelector('script[data-meca-presence-live],script[src^="/presence-live.js"]'))return;
  const script=document.createElement('script');
  script.dataset.mecaPresenceLive='1';
  script.src='/presence-live.js?v=20261203-audience-v2';
  script.defer=true;
  document.head.append(script);
 }catch{}
})();
