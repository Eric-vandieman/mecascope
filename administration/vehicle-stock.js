'use strict';

(() => {
  const nf = new Intl.NumberFormat('fr-FR');
  const eur = new Intl.NumberFormat('fr-FR', {style:'currency', currency:'EUR'});
  const dt = new Intl.DateTimeFormat('fr-FR', {
    dateStyle:'short', timeStyle:'short', timeZone:'Europe/Paris'
  });
  const val = value => String(value ?? '').trim();
  const number = value => val(value) !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
  const nice = value => number(value) === null ? '—' : nf.format(Number(value));
  const when = value => {
    const time = value ? Date.parse(value) : NaN;
    return Number.isFinite(time) ? dt.format(time) : '—';
  };
  const id = value => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(val(value));
  const https = (value, photo = false) => {
    try {
      const url = new URL(val(value));
      if ((url.protocol==='https:' || (!photo && url.protocol==='http:')) && !url.username && !url.password) return url.href;
    } catch { /* URL absente ou non exploitable. */ }
    return '';
  };
  const node = (tag, cls, value) => {
    const element = document.createElement(tag);
    if (cls) element.className = cls;
    if (value !== undefined) element.textContent = value;
    return element;
  };
  const button = (label, cls = 'btn dark') => {
    const b = node('button', cls, label);
    b.type = 'button';
    return b;
  };
  const link = (href, label, cls = '', external = false) => {
    const a = node('a', cls, label);
    a.href = href;
    if (external) { a.target='_blank'; a.rel='noopener noreferrer'; }
    return a;
  };
  const announce = (parent, text, failure = false) => {
    parent.textContent = text;
    parent.classList.toggle('vs-error', failure);
  };
  const listings = new Map([
    ['available','Disponible selon le flux'], ['active','Disponible selon le flux'],
    ['review','À vérifier'], ['needs_review','À vérifier'], ['pending','À vérifier'],
    ['removed','Retiré'], ['withdrawn','Retiré']
  ]);
  const sources = new Map([
    ['connected','Connectée'], ['authorized','Connectée'], ['active','Connectée'],
    ['identified','Référencée, non connectée'], ['not_connected','Non connectée'],
    ['link_only','Lien uniquement'], ['blocked','Non connectée'],
    ['awaiting_permission','Autorisation à obtenir'], ['pending','À vérifier'],
    ['error','Erreur'], ['disabled','Désactivée']
  ]);
  const runs = new Map([
    ['success','Réussie'], ['ok','Réussie'], ['done','Terminée'], ['completed','Terminée'],
    ['queued','En attente'], ['running','En cours'], ['partial','Partielle'],
    ['skipped','Aucune source connectée'], ['no_sources','Aucune source connectée'],
    ['error','En échec'], ['failed','En échec']
  ]);
  const sorts = [
    ['checked_desc','Vérification la plus récente'], ['listed_desc','Mise en vente la plus récente'],
    ['price_asc','Prix croissant'], ['price_desc','Prix décroissant'],
    ['mileage_asc','Kilométrage croissant'], ['mileage_desc','Kilométrage décroissant'],
    ['year_desc','Année décroissante'], ['year_asc','Année croissante']
  ];
  const stats = [
    ['dealers','Concessions référencées'], ['connected','Concessions connectées'],
    ['active','Véhicules disponibles'], ['added','Nouvelles annonces'],
    ['last_sync','Dernière actualisation réussie'], ['errors','Sources en erreur']
  ];
  const inputOptions = (select, options) => {
    const current = select.value;
    select.replaceChildren(...options.map(([value, name]) => new Option(name, value)));
    if (options.some(([value]) => value === current)) select.value = current;
  };
  function field(parent, label, name, options = {}) {
    const wrapper = node('label');
    const control = node(options.items ? 'select' : 'input');
    const {items, ...properties} = options;
    control.name = name;
    if (items) inputOptions(control, items);
    else Object.assign(control, properties);
    wrapper.append(node('span', '', label), control);
    parent.append(wrapper);
    return control;
  }
  async function api(action, payload = {}) {
    const response = await fetch('/api/vehicle-stock', {
      method:'POST', credentials:'same-origin', cache:'no-store',
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({action,...payload}),
      signal:AbortSignal.timeout(action==='marketplace_search'?30000:18000)
    });
    let body;
    try { body = await response.json(); } catch { body = {}; }
    if (!response.ok || !Object.hasOwn(body, 'result')) {
      if (response.status === 401) throw new Error('Session expirée. Reconnecte-toi puis réessaie.');
      throw new Error(typeof body.message === 'string' ? body.message.slice(0,320) : 'Le moteur est temporairement indisponible.');
    }
    return body.result;
  }
  const compact = form => Object.fromEntries([...new FormData(form)]
    .map(([key,value]) => [key, val(value)]).filter(([,value]) => value !== ''));
  const vehicleName = listing => [listing.make, listing.model, listing.trim].map(val).filter(Boolean).join(' ') || 'Véhicule';
  const displayState = (byCode, code) => byCode.get(val(code).toLowerCase()) ?? (val(code) || '—');
  const details = (pairs) => {
    const list = node('dl', 'vs-details');
    for (const [label, value] of pairs) {
      const item=node('div');
      item.append(node('dt','',label),node('dd','',val(value)||'—'));
      list.append(item);
    }
    return list;
  };

  window.mecaMountVehicleMatches = parent => {
    const section = node('details','vs-advanced vs-matches');
    section.hidden=true;
    const caption = node('summary','', 'Véhicules associés au dossier');
    const status = node('p','vs-status');
    status.setAttribute('role','status');
    const results = node('ul');
    const retry = button('Recharger les véhicules','btn dark small');
    const search = link('#/admin/moteur-de-recherche','Ouvrir le moteur de recherche','btn dark small');
    const controls = node('div','vs-actions');
    controls.append(search,retry);
    section.append(caption,status,results,controls);
    parent.append(section);
    let dossierId='', painted='', revision=0;
    async function refresh() {
      if (!dossierId || !section.open || painted===dossierId) return;
      const current=dossierId, token=++revision;
      announce(status,'Chargement des véhicules…');
      results.replaceChildren();
      retry.disabled=true;
      try {
        const response=await api('matches',{dossier_id:current});
        if (!section.isConnected || revision!==token) return;
        const rows=Array.isArray(response)?response:[];
        for (const row of rows) {
          const item=node('li');
          const price=number(row.price)===null?'':eur.format(Number(row.price));
          const label=[vehicleName(row),price,val(row.dealer_name),displayState(listings,row.status)].filter(Boolean).join(' · ');
          const href=https(row.url);
          if(href) item.append(link(href,label,'',true)); else item.textContent=label;
          results.append(item);
        }
        painted=current;
        announce(status,rows.length?'':'Aucun véhicule associé.');
      } catch (e) {
        if (section.isConnected && revision===token) announce(status,e.message,true);
      } finally {
        if (section.isConnected && revision===token) retry.disabled=false;
      }
    }
    section.addEventListener('toggle',()=> {if(section.open) void refresh();});
    retry.onclick=()=> { painted=''; return refresh(); };
    return row => {
      const current = row?.details?._meca_intake_kind==='vehicle'&&id(row.id) ? row.id : '';
      if (current===dossierId) return;
      ++revision;
      dossierId=current;
      painted='';
      section.open=false;
      section.hidden=!current;
      retry.disabled=false;
      announce(status,'');
      results.replaceChildren();
    };
  };

  window.mecaVehicleStockRoute='/admin/moteur-de-recherche';
  window.mecaVehicleStockPage='<main class="main"><div class="pagehead"><div><h1>Moteur de recherche</h1><div class="muted">Inventaire des professionnels de l’automobile · accès administrateur</div></div></div><div id="meca-vehicle-stock"></div></main>';
  window.mecaVehicleStock = async main => {
    const root = main.querySelector('#meca-vehicle-stock');
    if (!root) return;
    let overviewEpoch = 0;
    let searchEpoch = 0;
    let dossierEpoch = 0;
    let applied = {sort:'checked_desc'};
    let currentPage = 1;
    let selectedVehicle;
    // 1. Indicateurs et critères.
    const metrics = node('section','vs-metrics');
    metrics.setAttribute('aria-label','Indicateurs du moteur');
    const metricValues = new Map(stats.map(([name,label]) => {
      const tile = node('article','vs-metric');
      const value = node('strong','', '—');
      tile.append(node('span','',label), value);
      metrics.append(tile);
      return [name,value];
    }));
    const apiStatus = node('p','vs-status');
    apiStatus.setAttribute('role','status');
    const filters = node('section','panel vs-panel');
    filters.append(node('h2','', 'Recherche de véhicules'));
    const form = node('form','vs-filter');
    const core = node('div','vs-grid');
    field(core,'Marque','make',{maxLength:70,placeholder:'Renault'});
    field(core,'Modèle','model',{maxLength:80,placeholder:'Clio'});
    field(core,'Finition ou version','trim',{maxLength:100,placeholder:'Esprit Alpine'});
    field(core,'Prix maximum (€)','price_max',{type:'number',min:0,max:10000000,step:'0.01',inputMode:'decimal'});
    field(core,'Kilométrage maximum','mileage_max',{type:'number',min:0,max:9000000,inputMode:'numeric'});
    field(core,'Carburant','fuel',{items:[
      ['','Tous'],['essence','Essence'],['diesel','Diesel'],['hybride','Hybride'],['hybride rechargeable','Hybride rechargeable'],
      ['électrique','Électrique'],['GPL','GPL'],['E85','Bioéthanol (E85)'],['hydrogène','Hydrogène']
    ]});
    field(core,'Boîte de vitesses','transmission',{items:[['','Toutes'],['manuelle','Manuelle'],['automatique','Automatique']]});
    field(core,'Trier les résultats','sort',{items:sorts});
    const more = node('details','vs-advanced');
    more.append(node('summary','', 'Plus de critères'));
    const advanced = node('div','vs-grid');
    field(advanced,'Prix minimum (€)','price_min',{type:'number',min:0,max:10000000,step:'0.01',inputMode:'decimal'});
    field(advanced,'Année minimum','year_min',{type:'number',min:1886,max:2100,inputMode:'numeric'});
    field(advanced,'Année maximum','year_max',{type:'number',min:1886,max:2100,inputMode:'numeric'});
    field(advanced,'Motorisation','engine',{maxLength:100,placeholder:'1.6 E-Tech'});
    field(advanced,'Puissance minimum (kW)','power_min',{type:'number',min:1,max:2000,inputMode:'numeric'});
    const postal = field(advanced,'Code postal du point de départ','postal_code',{maxLength:5,pattern:'[0-9]{5}',inputMode:'numeric',disabled:true,placeholder:'Ex. 72000'});
    const radius = field(advanced,'Rayon géographique','radius',{items:[['','France entière'],['50','50 km'],['100','100 km'],['200','200 km'],['500','500 km']]});
    const dealer = field(advanced,'Concession ou garage','dealer_id',{items:[['','Tous']]});
    field(advanced,'Région','region',{maxLength:80,placeholder:'Ex. Pays de la Loire'});
    field(advanced,'Département','department',{maxLength:3,placeholder:'Ex. 72'});
    const sourceFilter = field(advanced,'Source de l’annonce','source_id',{items:[['','Toutes']]});
    field(advanced,'Statut','status',{items:[['','Tous'],['available','Disponible selon le flux'],['review','À vérifier'],['removed','Retiré']]});
    const toggleRadius = () => { postal.required = !!radius.value; postal.disabled = !radius.value; };
    radius.addEventListener('change',toggleRadius);
    more.append(advanced);
    const filterActions = node('div','vs-actions');
    const submit = button('Rechercher','btn orange');
    submit.type = 'submit';
    const clear = button('Réinitialiser');
    const favoriteOnly = field(filterActions,'Favoris seulement','favorite',{type:'checkbox',value:'1'});
    favoriteOnly.parentElement.className='vs-check';
    filterActions.prepend(submit,clear);
    form.append(core,more,filterActions);
    filters.append(form);
    const fbPanel = node('section','vs-panel');
    fbPanel.append(node('h3','','Facebook Marketplace'));
    fbPanel.append(node('p','vs-muted','Recherche par marque, modèle, budget, code postal et rayon. L’année est filtrée lorsqu’elle apparaît en début de titre. Kilométrage, moteur, boîte, places, sellerie et couleur restent à vérifier sur la fiche. Chaque page supplémentaire consomme un appel.'));
    const fbRun=button('Rechercher via le connecteur','btn dark');
    const fbNext=button('Page suivante · 1 appel','btn dark small');
    fbNext.hidden=true;
    const fbManual=button('Ouvrir Facebook directement','btn dark small');
    const fbStatus=node('p','vs-status');
    fbStatus.setAttribute('role','status');
    const fbList=node('div','vs-list');
    const fbActions=node('div','vs-actions');
    fbActions.append(fbRun,fbManual,fbNext);
    fbPanel.append(fbActions,fbStatus,fbList);
    let fbCursor='',fbFilters=null,fbSeen=new Set();
    fbManual.onclick=()=>{
      const f=compact(form);
      const query=[f.make,f.model,f.engine,f.trim].filter(Boolean).join(' ');
      if(!query){announce(fbStatus,'Indique une marque ou un modèle.',true);return;}
      const dest=new URL('https://www.facebook.com/marketplace/search/');
      dest.searchParams.set('query',query);
      if(f.price_min)dest.searchParams.set('minPrice',f.price_min);
      if(f.price_max)dest.searchParams.set('maxPrice',f.price_max);
      window.open(dest.href,'_blank','noopener,noreferrer');
      announce(fbStatus,'Recherche ouverte sur Facebook. Vérifie la localisation, le budget et les autres critères sur Marketplace.');
    };
    async function runFb(moreResults=false){
      if(fbRun.disabled)return;
      if(!moreResults){
        if(!form.reportValidity())return;
        const f=compact(form);
        if(!f.radius||!f.postal_code||!(f.make||f.model)){
          more.open=true;
          announce(fbStatus,'Renseigne la marque ou le modèle, le rayon et le code postal.',true);
          return;
        }
        fbFilters=f;fbCursor='';fbSeen=new Set();fbList.replaceChildren();
      }else if(!fbCursor||!fbFilters)return;
      fbRun.disabled=true;fbNext.disabled=true;fbNext.hidden=true;
      announce(fbStatus,'Recherche Facebook Marketplace en cours…');
      try{
        const data=await api('marketplace_search',{filters:fbFilters,...(fbCursor?{cursor:fbCursor}:{})});
        if(!main.isConnected)return;
        const rows=Array.isArray(data?.rows)?data.rows:[];
        for(const row of rows){
          if(!row.id||fbSeen.has(row.id))continue;
          fbSeen.add(row.id);
          const item=node('article','vs-panel');
          item.append(node('strong','',val(row.title)),node('p','', [val(row.price),val(row.city),'Facebook Marketplace · disponibilité et critères non confirmés'].filter(Boolean).join(' · ')));
          const url=https(row.listing_url);
          if(url)item.append(link(url,'Ouvrir l’annonce','btn dark small',true));
          fbList.append(item);
        }
        fbCursor=typeof data?.next_cursor==='string'?data.next_cursor:'';
        fbNext.hidden=!fbCursor||data?.credits_remaining===0;
        announce(fbStatus,nice(fbSeen.size)+' piste(s) à vérifier'+(Number.isSafeInteger(data?.credits_remaining)?' · '+nice(data.credits_remaining)+' crédit(s) restant(s)':'')+(fbCursor?' · D’autres pages sont disponibles.':''));
      }catch(e){if(main.isConnected){announce(fbStatus,e.message+' Tu peux utiliser le bouton d’ouverture directe.',true);fbNext.hidden=!fbCursor;}}
      finally{fbRun.disabled=false;fbNext.disabled=false;}
    }
    fbRun.onclick=()=>runFb(false);
    fbNext.onclick=()=>runFb(true);
    filters.append(fbPanel);
    // 2. Résultats, pagination et association à un dossier.
    const results = node('section','panel vs-panel');
    const resultHeader = node('div','vs-section-heading');
    const resultTitle = node('h2','', 'Résultats');
    const resultStatus = node('p','vs-status');
    resultStatus.setAttribute('role','status');
    resultHeader.append(resultTitle,resultStatus);
    const resultList = node('div','vs-list');
    const paging = node('div','vs-actions');
    results.append(resultHeader,resultList,paging);
    const dialog = node('dialog','vs-dialog');
    const dialogHeading = node('h2','', 'Ajouter à un dossier client');
    dialogHeading.id='vs-associate-heading';
    dialog.setAttribute('aria-labelledby',dialogHeading.id);
    const associateLabel = node('p','vs-muted');
    const finder = node('form','vs-filter');
    const searchDossier = field(finder,'Référence ou recherche de dossier','query',{maxLength:100});
    const findDossier = button('Chercher des dossiers','btn orange');
    findDossier.type='submit';
    finder.append(findDossier);
    const dossierStatus = node('p','vs-status');
    dossierStatus.setAttribute('role','status');
    const dossierList = node('div','vs-dossiers');
    const dismiss = button('Fermer');
    dismiss.onclick=() => dialog.close();
    dialog.addEventListener('close', () => { selectedVehicle=null; ++dossierEpoch; });
    dialog.append(dialogHeading,associateLabel,finder,dossierStatus,dossierList,dismiss);
    // 3. Sources métier et journal.
    const sourcePanel = node('section','panel vs-panel');
    const sourceHeading = node('div','vs-section-heading');
    const sync = button('Actualiser maintenant','btn orange');
    sourceHeading.append(node('h2','', 'Gestion des sources automobiles'),sync);
    const sourceStatus = node('p','vs-status');
    sourceStatus.setAttribute('role','status');
    const sourceList = node('div','vs-sources');
    const add = node('details','vs-advanced');
    add.append(node('summary','', 'Référencer une nouvelle concession'));
    const addForm = node('form','vs-filter');
    const addFields = node('div','vs-grid');
    field(addFields,'Nom du garage ou de la concession','name',{required:true,minLength:2,maxLength:160});
    field(addFields,'Marque(s) représentée(s)','brand',{required:true,maxLength:120});
    field(addFields,'Ville','city',{required:true,minLength:2,maxLength:100});
    field(addFields,'Département','department',{maxLength:3,pattern:'[0-9]{2,3}|2[AaBb]',placeholder:'Ex. 72'});
    field(addFields,'Région','region',{maxLength:80});
    field(addFields,'Code postal','postal_code',{maxLength:5,pattern:'[0-9]{5}',inputMode:'numeric'});
    field(addFields,'Site officiel (URL)','website',{type:'url',maxLength:800,required:true,placeholder:'https://…'});
    field(addFields,'Catalogue (URL)','catalog_url',{type:'url',maxLength:800,required:true,placeholder:'https://…'});
    const addSubmit = button('Enregistrer la concession','btn orange');
    addSubmit.type='submit';
    const addStatus = node('p','vs-status');
    addStatus.setAttribute('role','status');
    addForm.append(addFields,node('p','vs-muted','Référencer un site ne donne pas le droit de copier son stock et n’active aucun import.'),addSubmit,addStatus);
    add.append(addForm);
    const logBlock = node('details','vs-advanced');
    const logs = node('ul','vs-logs');
    logBlock.append(node('summary','', 'Historique des actualisations'),logs);
    sourcePanel.append(sourceHeading,node('p','vs-muted','Le stock repéré sur un catalogue diffère du stock importé. Seuls les flux dont la réutilisation est autorisée sont synchronisés.'),sourceStatus,sourceList,add,logBlock);
    const catalogs=window.mecaVehicleBrandCatalogs?.();
    const marketplace=window.mecaVehicleCarClassic?.();
    root.replaceChildren(metrics,apiStatus,...(marketplace?[marketplace]:[]),...(catalogs?[catalogs]:[]),filters,results,sourcePanel,dialog);

    const syncLabels = new Map([['manual','Manuelle'],['scheduled','Planifiée'],['daily','Planifiée'],['cron','Planifiée']]);
    function showOverview(data) {
      const overview = data?.stats || {};
      for (const [name, element] of metricValues) element.textContent = name==='last_sync' ? when(overview[name]) : nice(overview[name]);
      const rows = Array.isArray(data?.sources) ? data.sources : [];
      const garages = new Map();
      for (const source of rows) {
        const value = val(source.dealer_id || source.id);
        if (id(value)) garages.set(value,[val(source.name),val(source.city)].filter(Boolean).join(' · ') || 'Concession');
      }
      inputOptions(dealer,[['','Tous'],...garages]);
      inputOptions(sourceFilter,[['','Toutes'],...rows.filter(x => id(x.id)).map(x => [x.id,[x.name,x.city].map(val).filter(Boolean).join(' · ') || 'Source'])]);
      sourceList.replaceChildren();
      if (!rows.length) sourceList.append(node('p','vs-empty','Aucune concession référencée.'));
      for (const source of rows) {
        const card = node('article','vs-source');
        const head = node('div','vs-section-heading');
        head.append(node('h3','',val(source.name)||'Concession'),node('span','vs-pill',displayState(sources,source.status)));
        const place = [[source.postal_code,source.city].map(val).filter(Boolean).join(' '),source.department,source.region].map(val).filter(Boolean).join(' · ');
        card.append(head,node('p','vs-muted',[val(source.brand),place].filter(Boolean).join(' | ')));
        card.append(details([
          ['Repérés sur le site',nice(source.identified)],['Importés',nice(source.imported)],
          ['Uniques après dédoublonnage',nice(source.unique_imported)],['Catalogue contrôlé',when(source.checked_at)],
          ['Dernière synchronisation',when(source.last_sync)]
        ]));
        if (source.reason) card.append(node('p','vs-muted',val(source.reason)));
        const actions = node('div','vs-actions');
        for (const [url,label] of [[source.website,'Site officiel'],[source.catalog_url,'Catalogue d’origine'],[source.policy_url,'Conditions d’utilisation']]) {
          const href = https(url);
          if (href) actions.append(link(href,label,'btn dark small',true));
        }
        card.append(actions);
        sourceList.append(card);
      }
      logs.replaceChildren();
      const entries = Array.isArray(data?.logs) ? data.logs : [];
      if (!entries.length) logs.append(node('li','vs-muted','Aucune actualisation enregistrée.'));
      for (const entry of entries) {
        const parts = [when(entry.started_at),displayState(syncLabels,entry.trigger),displayState(runs,entry.status)];
        if (entry.source) parts.push(val(entry.source));
        if (number(entry.added) !== null) parts.push(nice(entry.added)+' ajout(s)');
        if (number(entry.errors) !== null) parts.push(nice(entry.errors)+' erreur(s)');
        logs.append(node('li','',parts.join(' · ')));
      }
    }
    async function refreshOverview() {
      const token = ++overviewEpoch;
      try {
        const data = await api('overview');
        if (main.isConnected && token === overviewEpoch) {
          showOverview(data);
          announce(apiStatus,'');
        }
      } catch (e) {
        if (main.isConnected && token === overviewEpoch) {
          announce(apiStatus,e.message,true);
          const retry=button('Recharger les indicateurs','btn dark small');
          retry.onclick=refreshOverview;
          apiStatus.append(' ',retry);
        }
      }
    }
    const rawFilters = () => {
      const f=compact(form);
      for (const key of ['year_min','year_max','price_min','price_max','mileage_max','power_min','radius']) {
        if (key in f) f[key]=Number(f[key]);
      }
      if ('favorite' in f) f.favorite=true;
      return f;
    };
    clear.onclick=() => {
      form.reset();
      toggleRadius();
      applied=rawFilters();
      loadResults(1);
    };
    form.addEventListener('submit', event => {
      event.preventDefault();
      const f=rawFilters();
      if ((f.price_min ?? 0) > (f.price_max ?? Infinity) || (f.year_min ?? 0) > (f.year_max ?? Infinity)) {
        announce(resultStatus,'Le minimum doit être inférieur ou égal au maximum.',true);
        return;
      }
      applied=f;
      loadResults(1);
    });
    favoriteOnly.addEventListener('change', () => { form.requestSubmit(); });

    function renderListing(row) {
      const card = node('article','vs-vehicle');
      const photo = https(row.photo_url,true);
      if (photo) {
        const img = node('img','vs-photo');
        Object.assign(img,{loading:'lazy',alt:vehicleName(row),referrerPolicy:'no-referrer'});
        img.addEventListener('error',() => img.remove(),{once:true});
        img.src=photo;
        card.append(img);
      }
      const head = node('div','vs-section-heading');
      head.append(node('h3','',vehicleName(row)),node('span','vs-pill',displayState(listings,row.status)));
      card.append(head);
      card.append(node('p','vs-muted',[row.dealer_name,row.city,row.department].map(val).filter(Boolean).join(' · ')));
      card.append(details([
        ['Prix',number(row.price)===null?'—':eur.format(Number(row.price))],['Année',val(row.year)],['Kilométrage',number(row.mileage)===null?'—':nice(row.mileage)+' km'],
        ['Carburant',row.fuel],['Boîte',row.transmission],['Motorisation',row.engine],
        ['Puissance',number(row.power_kw)===null?'—':nice(row.power_kw)+' kW'],
        ['Vérifié le',when(row.checked_at)],
        ...(number(row.distance_km)===null?[]:[['Distance à vol d’oiseau',nice(row.distance_km)+' km']])
      ]));
      const actions = node('div','vs-actions');
      const href = https(row.url);
      if (href) actions.append(link(href,'Voir l’annonce','btn orange small',true));
      if (id(row.id)) {
        const matches = button('Ajouter à un dossier client','btn dark small');
        matches.onclick=() => {
          selectedVehicle={id:row.id,label:vehicleName(row)};
          searchDossier.value='';
          associateLabel.textContent=selectedVehicle.label+' · association interne, sans message au client.';
          dialog.showModal();
          searchCases('');
        };
        let starred = row.favorite===true;
        const star = button('','btn dark small');
        const drawStar=() => {
          star.textContent=starred?'★ Favori':'☆ Favoris';
          star.setAttribute('aria-pressed',String(starred));
        };
        drawStar();
        star.onclick=async () => {
          star.disabled=true;
          try {
            await api('favorite',{id:row.id,enabled:!starred});
            starred=!starred;
            drawStar();
            if (applied.favorite && !starred) await loadResults(currentPage);
          } catch (e) { announce(resultStatus,e.message,true); }
          finally { star.disabled=false; }
        };
        actions.append(matches,star);
      }
      card.append(actions);
      return card;
    }
    async function loadResults(page) {
      const token=++searchEpoch;
      currentPage=page;
      paging.replaceChildren();
      results.setAttribute('aria-busy','true');
      resultList.replaceChildren();
      announce(resultStatus,'Recherche dans le stock importé…');
      try {
        const data=await api('search',{filters:{...applied,page}});
        if (!main.isConnected || token!==searchEpoch) return;
        const rows=Array.isArray(data?.rows)?data.rows:[];
        const total=number(data?.total);
        const size=number(data?.page_size);
        const effective=number(data?.page) || page;
        currentPage=effective;
        if (!rows.length && total>0 && effective>1 && size>0) return loadResults(Math.max(1,Math.ceil(total/size)));
        announce(resultStatus,total===null ? '' : nice(total)+(total===1?' véhicule':' véhicules'));
        if (!rows.length) resultList.append(node('p','vs-empty','Aucune annonce importée ne correspond à ces critères. Consultez les sources pour connaître l’état de leur connexion.'));
        else resultList.append(...rows.map(renderListing));
        if (size>0 && total>size) {
          const previous=button('Précédent','btn dark small'), next=button('Suivant','btn dark small');
          previous.disabled=effective<=1;
          next.disabled=effective*size>=total;
          previous.onclick=() => loadResults(effective-1);
          next.onclick=() => loadResults(effective+1);
          paging.replaceChildren(previous,node('span','vs-muted','Page '+nice(effective)+' / '+nice(Math.ceil(total/size))),next);
        }
      } catch (e) {
        if (!main.isConnected || token!==searchEpoch) return;
        announce(resultStatus,e.message,true);
        const retry=button('Réessayer','btn dark small');
        retry.onclick=() => loadResults(page);
        resultList.append(retry);
      } finally {
        if (main.isConnected && token===searchEpoch) results.removeAttribute('aria-busy');
      }
    }
    finder.addEventListener('submit',event => {event.preventDefault();searchCases(val(searchDossier.value));});
    async function searchCases(query) {
      const token=++dossierEpoch;
      const vehicle=selectedVehicle;
      if (!vehicle) return;
      announce(dossierStatus,'Recherche de dossiers…');
      dossierList.replaceChildren();
      try {
        const rows=await api('dossiers',{query});
        if (!dialog.open || token!==dossierEpoch) return;
        const cases=Array.isArray(rows)?rows.filter(row => id(row.id)):[];
        announce(dossierStatus,cases.length?'Choisis un dossier.':'Aucun dossier correspondant.');
        for (const dossier of cases) {
          const b=button([dossier.reference,dossier.label].map(val).filter(Boolean).join(' · ')||'Choisir ce dossier');
          b.onclick=async () => {
            for (const option of dossierList.querySelectorAll('button')) option.disabled=true;
            try {
              await api('match',{id:vehicle.id,dossier_id:dossier.id});
              if (!dialog.open || token!==dossierEpoch) return;
              announce(dossierStatus,'Véhicule associé au dossier.');
              dossierList.replaceChildren(link('#/admin/demandes?dossier='+encodeURIComponent(dossier.id),'Ouvrir le dossier','btn dark'));
            } catch (e) {
              if (token!==dossierEpoch) return;
              announce(dossierStatus,e.message,true);
              for (const option of dossierList.querySelectorAll('button')) option.disabled=false;
            }
          };
          dossierList.append(b);
        }
      } catch (e) {
        if (dialog.open && token===dossierEpoch) announce(dossierStatus,e.message,true);
      }
    }
    addForm.addEventListener('submit',async event => {
      event.preventDefault();
      const source=compact(addForm);
      if (!https(source.website,true) || !https(source.catalog_url,true)) {
        announce(addStatus,'Renseigne deux liens HTTPS valides.',true);
        return;
      }
      addSubmit.disabled=true;
      try {
        await api('source_add',{source});
        addForm.reset();
        announce(addStatus,'Concession référencée sans activer d’import.');
        await refreshOverview();
      } catch (e) { announce(addStatus,e.message,true); }
      finally { addSubmit.disabled=false; }
    });
    sync.onclick=async () => {
      sync.disabled=true;
      announce(sourceStatus,'Demande d’actualisation en cours…');
      try {
        const reply=await api('sync');
        const queued=number(reply?.queued);
        announce(sourceStatus,queued>0 || reply?.queued===true
          ? 'Actualisation lancée. Le résultat sera visible dans l’historique.'
          : 'Aucune source connectée à actualiser.');
        await Promise.all([refreshOverview(),loadResults(currentPage)]);
      } catch (e) { announce(sourceStatus,e.message,true); }
      finally { sync.disabled=false; }
    };
    await Promise.all([refreshOverview(),loadResults(1)]);
  };
})();
