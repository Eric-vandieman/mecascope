'use strict';
(()=>{
 const mk=(tag,cls='',value='')=>{const el=document.createElement(tag);if(cls)el.className=cls;if(value!=='')el.textContent=value;return el};
 const paths={
  '/admin':['Accueil','⌂','Ce qui demande ton attention, sans chercher dans les statistiques.','Espace de travail'],
  '/admin/demandes':['Demandes','▤','Identifie la prochaine action et ouvre le dossier dans le bon onglet.','Suivi client'],
  '/admin/messages':['Messages','▣','Conversations, réponses et pièces jointes au même endroit.','Suivi client'],
  '/admin/clients':['Clients','◎','Retrouve un client, un prospect ou un dossier par son numéro.','Suivi client'],
  '/admin/formulaire':['Formulaire','＋','Lance une recherche de pièce ou de véhicule depuis l’administration.','Recherche & réseau'],
  '/admin/moteur-de-recherche':['Moteur de recherche','⌕','Accès aux catalogues et sources de recherche.','Recherche & réseau'],
  '/admin/fournisseurs':['Fournisseurs','◫','Retrouve les professionnels et les catalogues utiles.','Recherche & réseau'],
  '/admin/factures':['Facture','€','Retrouve les factures émises, les dates de règlement et les devis liés.','Suivi financier'],
  '/admin/paiements':['Paiements','€','Suis les règlements et les abonnements.','Pilotage'],
  '/admin/statistiques':['Statistiques','▥','Mesure l’activité, la conversion et les encaissements vérifiés.','Pilotage'],
  '/admin/notifications':['Notifications','◉','Choisis les alertes qui doivent t’atteindre.','Suivi et archives']
 };
 function searchLink(label,href){const a=mk('a','btn dark small',label);a.href=href;return a;}
 function group(label,links,collapsible=false){
  if(!links.length)return null;
  const section=mk(collapsible?'details':'div','atelier-nav-group');
  section.append(mk(collapsible?'summary':'p','atelier-nav-caption',label));
  const body=mk('div','atelier-nav-links');body.append(...links);section.append(body);return section;
 }
 let pendingLookup='';
 const keys=links=>links.map(p=>document.querySelector('.side a[href="#'+p+'"]')).filter(Boolean);
 function mount(){
  const shell=document.querySelector('.admin-mode'),aside=shell?.querySelector('.side');
  if(!shell||!aside)return;
  shell.classList.add('atelier-admin');aside.id='meca-atelier-menu';aside.setAttribute('aria-label','Menu administrateur');
  const sections=[
   group('Au quotidien',keys(['/admin','/admin/demandes','/admin/messages','/admin/clients'])),
   group('Recherche et réseau',keys(['/admin/formulaire','/admin/moteur-de-recherche','/admin/fournisseurs','/admin/partenaires']),true),
   group('Pilotage',keys(['/admin/paiements','/admin/statistiques','/admin/marketing','/admin/entreprises','/admin/equipe','/admin/reclamations','/admin/qualite','/admin/politiques','/admin/parametres','/admin/sms']),true),
   group('Suivi et archives',keys(['/admin/notifications','/admin/factures']))
  ];
  const logout=aside.querySelector('[data-logout]'),known=new Set(sections.filter(Boolean).flatMap(s=>Array.from(s.querySelectorAll('a'))));
  const remaining=Array.from(aside.querySelectorAll('a')).filter(a=>!known.has(a)&&a!==logout);
  const links=[...known,...remaining].filter(a=>a.hash.startsWith('#/admin'));
  for(const a of links){
   const config=paths[a.hash.slice(1)];
   if(config){
    const l=a.querySelector('.side-label');if(l)l.textContent=config[0];
    const icon=a.querySelector('.mark');if(icon){icon.textContent=config[1];icon.setAttribute('aria-hidden','true');}
    if(a.hash==='#/admin')a.setAttribute('aria-label','Accueil');
   }
  }
  aside.replaceChildren(...sections.filter(Boolean),...remaining,...(logout?[logout]:[]));
  const toggle=mk('button','atelier-menu-toggle','Menu');toggle.type='button';toggle.setAttribute('aria-controls',aside.id);toggle.setAttribute('aria-expanded','false');
  toggle.onclick=()=>{const open=aside.classList.toggle('atelier-nav-open');toggle.setAttribute('aria-expanded',String(open));};
  const top=shell.querySelector('.admin-top');if(top)top.prepend(toggle);
  const oldSearch=top?.querySelector('.admin-top-search');
  if(oldSearch){
   const form=mk('form','admin-top-search atelier-top-search');form.setAttribute('role','search');
   const input=mk('input');input.type='search';input.autocomplete='off';input.maxLength=120;
   input.placeholder='Client, dossier, devis ou facture…';input.setAttribute('aria-label','Rechercher un client ou un document');
   const submit=mk('button','btn dark small','Rechercher');submit.type='submit';form.append(input,submit);
   form.addEventListener('submit',e=>{
    e.preventDefault();const term=input.value.trim();if(!term){input.focus();return;}
    pendingLookup=term;input.value='';
    if(location.hash.split('?')[0]==='#/admin/clients'){
     const root=document.querySelector('#meca-clients-root');if(root)applyLookup(root);
    }else location.hash='#/admin/clients';
   });
   oldSearch.replaceWith(form);
  }
  const msg=top?.querySelector('button[data-go="/admin/messages"]');
  if(msg){msg.setAttribute('aria-label','Ouvrir les messages clients');msg.title='Messages clients';}
  aside.addEventListener('click',e=>{if(e.target.closest('a')){aside.classList.remove('atelier-nav-open');toggle.setAttribute('aria-expanded','false');}});
 }
 function decorate(main,path){
  main.classList.add('atelier-page');main.dataset.atelierRoute=path.slice(7)||'home';
  const pagehead=main.querySelector('.pagehead');
  if(pagehead){
   const headline=pagehead.querySelector('h1'),config=paths[path];
   if(headline){
    const scope=mk('span','atelier-eyebrow',config?.[3]||'Administration Mécascope');
    headline.before(scope);
    if(path==='/admin')headline.textContent='Aujourd’hui sur Mécascope';
    const desc=pagehead.querySelector('.muted');
    if(config&&desc)desc.textContent=config[2];
   }
  }
  const link=document.querySelector('.atelier-admin .side a.active');
  for(const a of document.querySelectorAll('.atelier-admin .side a[aria-current]'))a.removeAttribute('aria-current');
  if(link){link.setAttribute('aria-current','page');const group=link.closest('details');if(group)group.open=true;}
 }
 const pendingMoney=new WeakMap(),revenueByPage=new WeakMap();
 const euro=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
 const cents=value=>typeof value==='number'&&Number.isSafeInteger(value)?value:null;
 function updateRevenue(main,report,subscriptions,state='known'){
  if(!main.isConnected)return;
  const single=[cents(report.ca_unitaire_mois_centimes),cents(report.ca_unitaire_centimes)];
  const pro=[cents(subscriptions?.abonnements_ca_mois_centimes),cents(subscriptions?.abonnements_ca_centimes)];
  const checked=pro.every(x=>x!==null),full=checked&&single.every(x=>x!==null);
  const items=single.map((amount,i)=>amount===null?'—':euro.format((amount+(checked?pro[i]:0))/100));
  const note=full?'Prestations et abonnements encaissés. Mois calculé à l’heure de Paris.':
   single.some(x=>x!==null)?(state==='loading'?'Prestations encaissées affichées. Vérification des abonnements en cours.':
    checked?'Abonnements vérifiés, mais les encaissements des prestations sont incomplets.':'Prestations encaissées uniquement. Abonnements non vérifiés.'):
    'Montants momentanément indisponibles.';
  revenueByPage.set(main,{items,note});
  paintRevenue(main);
 }
 function paintRevenue(main){
  const data=revenueByPage.get(main);
  if(!data)return;
  for(const [index,key] of ['month','total'].entries()){
   const value=main.querySelector('[data-revenue="'+key+'"]');
   if(value)value.textContent=data.items[index];
  }
  const note=main.querySelector('.atelier-revenue-note');
  if(note)note.textContent=data.note;
 }
 function priority(root,defs){
  const grid=mk('div','atelier-priority-grid');
  for(const def of defs){
   const card=mk('a','atelier-priority-card');card.href=def.href;card.dataset.tone=def.tone;
   const val=mk('strong','atelier-priority-value',String(def.value??'—'));val.dataset.priority=def.key;
   card.append(mk('span','atelier-priority-label',def.label),val,mk('span','atelier-priority-hint',def.hint));
   grid.append(card);
  }
  root.append(grid);return grid;
 }
 function home(main,d,unreadCount){
  const head=main.querySelector('.pagehead');if(!head||main.querySelector('.atelier-today'))return;
  const panel=mk('section','atelier-today');
  const title=mk('h2','','À traiter en priorité');
  const note=mk('p','muted','Un raccourci par action, avec les compteurs confirmés.');
  panel.append(title,note);
  priority(panel,[
   {key:'new',tone:'green',label:'Nouvelles demandes',value:d.nouvelles_demandes,href:'#/admin/demandes?filtre=deposee',hint:'Ouvrir les nouvelles demandes'},
   {key:'messages',tone:'blue',label:'Messages non lus',value:unreadCount,href:'#/admin/messages?filtre=non_lus',hint:'Ouvrir les conversations non lues'},
   {key:'quote',tone:'plum',label:'Devis à relancer',value:d.clients_a_contacter_48h,href:'#/admin/demandes?filtre=clients_a_contacter_48h',hint:'Devis non ouverts depuis 48 h'},
   {key:'pending',tone:'amber',label:'Paiement en attente',value:pendingMoney.get(main),href:'#/admin/factures?filtre=open',hint:'Ouvrir les factures à régler'}
  ]);
  const quick=mk('div','atelier-home-shortcuts');
  quick.append(searchLink('Nouvelle recherche','#/admin/formulaire'),searchLink('Fichier clients','#/admin/clients'),searchLink('Statistiques','#/admin/statistiques'));
  panel.append(quick);head.after(panel);
  const sales=mk('section','atelier-revenue');
  const salesHead=mk('h2','','Chiffre d’affaires encaissé');
  const grid=mk('div','atelier-revenue-grid');
  for(const [key,label] of [['month','Ce mois-ci'],['total','Depuis le début']]){
   const card=mk('div','atelier-revenue-card'),val=mk('strong','atelier-revenue-value','—');
   val.dataset.revenue=key;card.append(mk('span','atelier-revenue-label',label),val);grid.append(card);
  }
  const foot=mk('p','atelier-revenue-note','Vérification des encaissements…');foot.setAttribute('role','status');
  sales.append(salesHead,grid,foot);panel.after(sales);paintRevenue(main);
  const active=main.querySelector('.meca-active-dossiers');
  if(active&&!active.closest('details'))sales.after(active);
  const metrics=[...main.querySelectorAll(':scope > .metrics, :scope > .meca-single-section, :scope > .meca-admin-traffic')];
  if(metrics.length&&!main.querySelector('.atelier-home-indicators')){
   const extra=mk('details','atelier-home-indicators panel');
   extra.append(mk('summary','','Indicateurs d’activité et encaissements'));
   metrics[0].before(extra);extra.append(...metrics);
  }
 }
 function updatePending(main,value){
  pendingMoney.set(main,value);
  const el=main.querySelector('[data-priority="pending"]');if(el)el.textContent=value;
 }
 function applyLookup(root){
  const value=pendingLookup;
  if(!value)return;
  const number=value.toUpperCase().replace(/\s+/g,'').match(/^MS-?([DF])([0-9]{7,16})$/);
  const target=number?root.querySelector('[aria-label="'+(number[1]==='D'?'Numéro de devis':'Numéro de facture')+'"]'):root.querySelector('.mc-toolbar input[type="search"]');
  if(!target)return;
  pendingLookup='';target.value=number?number[2]:value;
  target.dispatchEvent(new Event('input',{bubbles:true}));target.focus();
 }
 function makeDrafts(){
  const cache=new Map();
  return {
   get(key){return cache.get(key)||{text:'',files:[]}},
   write(key,text,files){
    if(!key)return;
    cache.delete(key);
    if(text||files.length)cache.set(key,{text,files:[...files]});
    if(cache.size>12)cache.delete(cache.keys().next().value);
   },
   clear(key){cache.delete(key);}
  };
 }
 window.mecaAtelier={mount,decorate,home,updatePending,updateRevenue,applyLookup,drafts:makeDrafts()};
})();
