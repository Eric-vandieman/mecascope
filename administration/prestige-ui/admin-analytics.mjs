const pages={home:'Accueil Prestige',concierge:'Conciergerie',privilege:'Carte Privilège',feed:'Fil du Cercle',salon:'Cercle privé',collection:'Mon garage',recherches:'Mes recherches / VDR',radar:'Radar Prestige',marche:'Marché Prestige',observatoire:'Observatoire',garages:'Garage des membres',paddock:'Paddock des passionnés',outils:'Outils',account:'Mon compte',actualites:'Gazette',experts:'Experts',annuaire:'Annuaire du Cercle',partenaires:'Partenaires Prestige',demandes:'Mes demandes'};
const decisions={reject:'Blocage de contenu à examiner',concierge:'Redirection vers la conciergerie',market:'Redirection vers le marché'};
const statuses={pending:'À examiner',confirmed:'Manquement confirmé par Éric',dismissed:'Sans suite',contacted:'Membre contacté'};
const fr=n=>Number(n||0).toLocaleString('fr-FR');
export function createAnalytics({el,btn,body,detail,call,getData,navigate,contact,feedback}){
 const card=(title,desc)=>{const a=el('article',undefined,'workspace-card analytics-card');a.append(el('h2',title));if(desc)a.append(el('p',desc,'muted'));return a};
 const member=id=>getData().members?.find(x=>x.user_id===id);
 const name=id=>member(id)?.full_name||member(id)?.pseudo||'Membre';
 const validMembers=rows=>(rows||[]).filter(r=>!member(r.user_id)?.president);
 const cell=(tr,t,head=false)=>tr.append(el(head?'th':'td',String(t)));
 const table=(headers,rows)=>{const w=el('div',undefined,'analytics-table-scroll'),t=el('table',undefined,'analytics-table'),head=el('tr');headers.forEach(h=>cell(head,h,true));t.append(head);for(const arr of rows){const tr=el('tr');arr.forEach(v=>{if(typeof v==='object'){const td=el('td');td.append(v);tr.append(td)}else cell(tr,v)});t.append(tr)}w.append(t);return w};
 const linkMember=(id,topic='Autre')=>{const a=el('div',undefined,'analytics-member-actions');a.append(btn('Contacter',()=>contact(id,topic,'Bonjour, je souhaite échanger avec vous au sujet de la vie du Cercle.'),true),btn('Dossier membre',()=>navigate('members',id),true));return a};
 function publicBreakdown(p){
  const wrap=el('div',undefined,'analytics-table-scroll');
  const sources={facebook:'Facebook',instagram:'Instagram',linkedin:'LinkedIn',tiktok:'TikTok',google:'Google',mecascope:'Mécascope',direct:'Direct / origine inconnue',other:'Autres sources'};
  const devices={mobile:'Téléphone',tablet:'Tablette',desktop:'Ordinateur',unknown:'Non identifié'};
  if(p.sources?.length){wrap.append(el('h3','Provenance des consultations'),table(['Source','Vues'],p.sources.map(x=>[sources[x.source]||x.source,fr(x.views)])))}
  if(p.devices?.length){wrap.append(el('h3','Appareils'),table(['Appareil','Vues'],p.devices.map(x=>[devices[x.device]||x.device,fr(x.views)])))}
  return wrap;
 }
 function publicAudience(d){
  const a=card('Vitrine publique MS Prestige','Ouvertures de page mesurées automatiquement, sans identifiant individuel. Les sessions propriétaire reconnues et navigateurs exclus ne sont pas comptés.');
  const p=d?.public_audience;if(!p){a.append(el('p','Données de la vitrine momentanément indisponibles.'));return a}
  const grid=el('div',undefined,'workspace-kpi-grid');
  for(const [label,value,extra,color] of [['Vues · dernière heure',p.hour_views,'Consultations','blue'],['Vues · aujourd’hui',p.today_views,'Consultations','teal'],['Vues · 5 dernières minutes',p.recent_views,'Activité récente','amber'],['Vues · période',p.period_views,'Dont '+fr(p.automatic_views)+' automatiques','blue']]){const k=el('div',undefined,'workspace-kpi '+color);k.append(el('span',label),el('strong',value==null?'—':fr(value)),el('small',extra));grid.append(k)}
  a.append(grid,el('p','Actualisé à '+new Date(p.as_of).toLocaleTimeString('fr-FR')+' · Les vues ne sont pas des personnes uniques.','muted'),publicBreakdown(p));return a;
 }
 function overview(){
  const d=getData().analytics;if(!d)return;
  body.append(publicAudience(d));
  const events=d.incidents||[],members=validMembers(d.members),top=members.find(x=>Number(x.publications)+Number(x.comments)>0),alerts=events.filter(x=>x.decision==='reject'&&x.review_status==='pending');
  const a=card('Vie du Cercle · 30 derniers jours','Indicateurs factuels, sans sanction automatique.');const grid=el('div',undefined,'workspace-kpi-grid');
  for(const [label,val,color] of [['Pages consultées avec accord',(d.pages||[]).reduce((n,x)=>n+Number(x.views),0),'blue'],['Contributions publiées',members.reduce((n,x)=>n+Number(x.publications)+Number(x.comments)+Number(x.forum),0),'teal'],['Blocages à examiner',alerts.length,'rose'],['Manquements confirmés',members.reduce((n,x)=>n+Number(x.confirmed),0),'amber']]){const b=el('button',undefined,'workspace-kpi '+color);b.append(el('span',label),el('strong',fr(val)),el('small','Consulter →'));b.onclick=()=>navigate('analytics');grid.append(b)}a.append(grid);
  if(top)a.append(el('p','Membre le plus actif sur les publications du Fil : '+top.full_name+' · '+fr(top.publications)+' publications, '+fr(top.comments)+' commentaires.'));for(const x of alerts.slice(0,3))a.append(el('p','À examiner · '+name(x.owner_id)+' · '+new Date(x.created_at).toLocaleString('fr-FR')+' · '+decisions[x.decision]));
  a.append(btn('Ouvrir les statistiques et les événements',()=>navigate('analytics'),true));body.append(a)
 }
 let period=30,renderToken=0;
 async function show(){
  const token=++renderToken;body.replaceChildren();const a=card('Statistiques & vie du Cercle','Comprendre les rubriques les plus utilisées, identifier les contributions réelles et examiner les événements de modération.');const select=el('select');for(const n of [7,30,90]){const o=el('option',n+' derniers jours');o.value=n;select.append(o)}select.value=period;select.onchange=()=>{period=Number(select.value);show()};a.append(select);body.append(a);
  const area=el('section');area.append(el('p','Chargement…'));body.append(area);let d;try{d=await call('admin-analytics',undefined,true,{days:period})}catch(e){if(token===renderToken&&area.isConnected)area.replaceChildren(el('p',e.message));return}if(token!==renderToken||!area.isConnected)return;area.replaceChildren();
  function audienceCard(data){
   const audience=card('Fréquentation des rubriques','Vitrine publique : comptage automatique des ouvertures. Espace membre : consultations mesurées avec accord. Les visites du président sont exclues lorsqu’elles sont reconnues. Les vues ne sont pas des visiteurs uniques.');
   const p=data.public_audience,views=new Map((data.pages||[]).map(x=>[x.page,Number(x.views)]));
   const entries=Object.entries(pages).map(([key,title])=>({key,title,n:views.get(key)||0}));
   const all=[{key:'public',title:'Vitrine publique MS Prestige',n:p?Number(p.period_views):null},entries.find(x=>x.key==='home'),...entries.filter(x=>x.key!=='home').sort((a,b)=>b.n-a.n)];
   const total=all.reduce((n,x)=>n+(x.n??0),0),max=Math.max(1,...all.map(x=>x.n??0));
   audience.append(el('p',fr(total)+' vues mesurées · '+fr(data.opted_in)+' autorisations membres actives'));
   for(const x of all){
    const line=el('div',undefined,'analytics-bar-row'),bar=el('div',undefined,'analytics-bar'),fill=el('div',undefined,'analytics-bar-fill');
    fill.style.width=(100*(x.n??0)/max)+'%';bar.append(fill);
    const label=el(x.key==='public'?'strong':'span',x.title);
    line.append(label,bar,el('strong',x.n===null?'Indisponible':fr(x.n)+' · '+(total?(100*x.n/total).toFixed(1):'0')+' %'));
    audience.append(line);
   }
   const detail=el('p',p?'Vitrine publique : '+fr(p.hour_views)+' vues sur la dernière heure · '+fr(p.today_views)+' vues aujourd’hui · '+fr(p.recent_views)+' vues sur les 5 dernières minutes · '+fr(p.automatic_views)+' vues automatiques sur la période.':'Vitrine publique : données momentanément indisponibles.','muted');
   audience.append(detail);if(p)audience.append(publicBreakdown(p));
   return audience;
  }
  let audience=audienceCard(d);area.append(audience);
  const refresh=async()=>{if(!area.isConnected){clearInterval(timer);return}try{const next=await call('admin-analytics',undefined,true,{days:period});if(area.isConnected){const fresh=audienceCard(next);audience.replaceWith(fresh);audience=fresh}}catch{}};
  const timer=setInterval(()=>{if(!area.isConnected){clearInterval(timer);return}if(document.visibilityState==='visible')void refresh()},60000);
  const routes=card('Parcours les plus fréquents','Transitions agrégées entre deux rubriques successives. Aucun historique de navigation par membre.');if(!d.transitions?.length)routes.append(el('p','Pas encore de données de parcours.'));else routes.append(table(['Rubrique de départ','Rubrique suivante','Passages'],d.transitions.slice(0,25).map(x=>[pages[x.previous_page]||x.previous_page,pages[x.page]||x.page,fr(x.views)])));area.append(routes);
  const participation=card('Contributions des membres','Tri par publications puis commentaires, sans note de comportement. Les réactions reçues concernent les publications de la période ; les auteurs des réactions ne sont pas dévoilés.');
  const members=validMembers(d.members);
  const metric=el('select');for(const [v,t] of [['publications','Publications'],['comments','Commentaires'],['reactions_received','Réactions reçues'],['games','Participations Paddock'],['forum','Messages du Cercle privé']]){const o=el('option',t);o.value=v;metric.append(o)}participation.append(metric);
  const ranking=el('div');participation.append(ranking);
  function paintRanking(){ranking.replaceChildren();const sorted=members.slice().sort((x,y)=>Number(y[metric.value])-Number(x[metric.value])||Number(y.publications)-Number(x.publications));if(!sorted.length){ranking.append(el('p','Aucun membre enregistré hors président.'));return}ranking.append(table(['Membre / pseudonyme','Publications','Commentaires','Réactions reçues','Paddock','Cercle privé','Actions'],sorted.map(x=>[x.full_name+' · '+x.pseudo,fr(x.publications),fr(x.comments),fr(x.reactions_received),fr(x.games),fr(x.forum),linkMember(x.user_id)])));}
  metric.value='publications';metric.onchange=paintRanking;paintRanking();area.append(participation);
  const context=card('Contributions récentes','Exemples des contributions publiées, à consulter dans leur contexte.');const positive=(getData().workspace?.feed||[]).filter(x=>x.status==='published'&&!member(x.owner_id)?.president&&Date.parse(x.created_at)>=Date.now()-period*86400000).slice(0,15);if(!positive.length)context.append(el('p','Aucune contribution récente.'));for(const x of positive){const r=el('div',undefined,'analytics-evidence');r.append(el('strong',name(x.owner_id)+' · '+(x.parent_id?'Commentaire':'Publication')),el('p',x.body),el('small',new Date(x.created_at).toLocaleString('fr-FR')),linkMember(x.owner_id));context.append(r)}area.append(context);
  const reports=card('Signalements du Fil du Cercle','Un signalement est une information à vérifier, pas une culpabilité établie.');const reported=(getData().workspace?.feed||[]).map(f=>({f,reports:(getData().workspace?.reports||[]).filter(r=>r.entry_id===f.id&&Date.parse(r.created_at)>=Date.now()-period*86400000)})).filter(x=>x.reports.length);
  if(!reported.length)reports.append(el('p','Aucun signalement enregistré sur la période.'));for(const {f,reports:rs} of reported){const r=el('div',undefined,'analytics-evidence');r.append(el('strong',name(f.owner_id)+' · '+rs.length+' signalement(s)'),el('p',f.body),el('small',rs.map(x=>x.reason+' · '+new Date(x.created_at).toLocaleString('fr-FR')).join(' / ')),linkMember(f.owner_id),btn('Examiner la modération',()=>navigate('feed'),true));reports.append(r)}area.append(reports);
  const conduct=card('Journal des événements de modération','Blocages et redirections des tentatives effectivement soumises. 90 jours maximum. Les redirections commerciales ordinaires ne sont pas des manquements.');
  const filter=el('select');for(const [k,l] of [['reject','Blocages à examiner / examinés'],['concierge','Redirections conciergerie'],['market','Redirections marché'],['all','Tous les événements']]){const o=el('option',l);o.value=k;filter.append(o)}filter.value='reject';conduct.append(filter);
  const events=el('div');conduct.append(events);function paintEvents(){events.replaceChildren();const found=(d.incidents||[]).filter(x=>filter.value==='all'||x.decision===filter.value);if(!found.length)events.append(el('p','Aucun événement correspondant.'));for(const x of found){const r=el('div',undefined,'analytics-evidence '+(x.decision==='reject'?'analytics-alert':''));r.append(el('strong',name(x.owner_id)+' · '+decisions[x.decision]),el('p',new Date(x.created_at).toLocaleString('fr-FR')+' · '+(x.source==='feed'?'Fil du Cercle':'Cercle privé')+' · '+x.category+' · '+(statuses[x.review_status]||x.review_status)),el('p',x.excerpt||'Contenu non textuel / extrait vide. Aucun média refusé conservé.'),el('small','Référence : '+x.id+(x.parent_id?' · Discussion : '+x.parent_id:'')),linkMember(x.owner_id));
  const note=el('textarea');note.placeholder='Circonstances, échanges avec le membre, justification de votre décision…';note.maxLength=1000;note.value=x.review_note||'';r.append(note);for(const [value,label] of [['contacted','Membre contacté'],['dismissed','Classer sans suite'],...(x.decision==='reject'?[['confirmed','Confirmer le manquement après examen']]:[])]){const b=btn(label,async()=>{b.disabled=true;try{await call('admin-conduct-review',{id:x.id,status:value,note:note.value});feedback('Examen enregistré. Aucune sanction automatique.');await show()}catch(e){feedback(e.message);b.disabled=false}},true);r.append(b)}events.append(r)}}filter.onchange=paintEvents;paintEvents();area.append(conduct);
  const summary=card('Suivi des manquements confirmés','Uniquement ceux confirmés manuellement avec justification ; aucune exclusion ou remboursement automatique.');const confirmed=members.filter(x=>Number(x.confirmed)>0).sort((a,b)=>b.confirmed-a.confirmed);if(!confirmed.length)summary.append(el('p','Aucun manquement confirmé sur la période.'));else summary.append(table(['Membre','Manquements confirmés','Actions'],confirmed.map(x=>[x.full_name+' · '+x.pseudo,fr(x.confirmed),linkMember(x.user_id)])));area.append(summary)
 }
 return {overview,show};
}
