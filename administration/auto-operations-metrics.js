'use strict';

window.mecaRenderAutoOperations = function(target, stats, journal) {
 if(!target) return;
 const make=(tag,value,css)=>{const el=document.createElement(tag);if(value!=null)el.textContent=String(value);if(css)el.style.cssText=css;return el};
 const days=Array.isArray(stats?.recherches_par_jour)?stats.recherches_par_jour:[];
 const num=n=>n==null?'—':Number(n).toLocaleString('fr-FR');
 const euro=n=>n==null?'—':Number(n).toLocaleString('fr-FR',{style:'currency',currency:'EUR'});
 const date=day=>new Date(day+'T12:00:00Z').toLocaleDateString('fr-FR',{day:'numeric',month:'long',timeZone:'Europe/Paris'});
 const link=(day,caption)=>{const a=make('a',caption,'color:#ffd39e;text-decoration:underline');a.href='/recherches-autonomes.html?jour='+encodeURIComponent(day)+'#liste-recherches';return a};
 if(!days.length){target.replaceChildren(make('p','Statistiques quotidiennes momentanément indisponibles.'));return;}
 const [today,yesterday]=days;
 const yesterdayJournal=journal?.journal?.find(d=>d.jour===yesterday?.jour);
 target.replaceChildren(make('h3','Recherches automatiques (Web)'));
 target.append(make('p','Nouveaux dossiers Web enregistrés, gratuits ou payés. Tests identifiés exclus : les vues de page et les reprises ne sont pas de nouvelles recherches. Jours calendaires, heure de Paris ; les périodes incluent aujourd’hui.','color:#cbd7e0;margin:6px 0 12px'));
 const cards=make('div',null,'display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px');
 const tile=(caption,total,note,day)=>{
  const box=make('div',null,'padding:13px;border:1px solid #718a9f;border-radius:10px;background:#234765;min-width:0');
  box.append(make('div',caption),make('strong',num(total),'display:block;color:#ffdfad;font-size:26px;margin:6px 0'),make('small',note,'display:block;color:#dce7ed;margin-bottom:4px'));
  if(day)box.append(link(day,'Voir les recherches'));
  return box;
 };
 cards.append(
  tile('Aujourd’hui',today.total,'Depuis minuit',today.jour),
  tile('Hier',yesterday?.total,yesterday?date(yesterday.jour):'',yesterday?.jour),
  tile('7 jours',stats.recherches_7j,'Aujourd’hui + 6 jours'),
  tile('30 jours',stats.recherches_30j,'Aujourd’hui + 29 jours')
 );
 target.append(cards);
 const details=(title)=>{
  const el=make('details',null,'margin-top:12px;padding:10px 12px;border:1px solid #718a9f;border-radius:9px');
  el.append(make('summary',title,'cursor:pointer;font-weight:700'));
  target.append(el);
  return el;
 };
 if(yesterday){
  const recap=details('Bilan d’hier · '+date(yesterday.jour));
  const rows=[
   ['Visiteurs mesurés',num(yesterdayJournal?.visiteurs)],['Pages vues',num(yesterdayJournal?.pages)],
   ['Recherches Web',num(yesterday.total)],['France',num(yesterday.france)],['Monde',num(yesterday.monde)],
   ['Terminées',num(yesterday.terminees)],['Avec une piste',num(yesterday.pistes)],
   ['Demandes reçues',num(yesterdayJournal?.demandes)],['Demandes urgentes',num(yesterdayJournal?.urgentes)],['Demandes Pro',num(yesterdayJournal?.demandes_pro)],
   ['Recherches humaines 2.0',num(yesterdayJournal?.auto_humaines)],['Devis consultés',num(yesterdayJournal?.devis_consultes)],
   ['Devis envoyés',num(yesterdayJournal?.devis_envoyes)],['Devis acceptés',num(yesterdayJournal?.devis_acceptes)],['Devis refusés',num(yesterdayJournal?.devis_refuses)],
   ['Recherches humaines lancées',num(yesterdayJournal?.recherches)],['Résultats vérifiés',num(yesterdayJournal?.resultats_verifies)],
   ['Résultats acceptés',num(yesterdayJournal?.resultats_acceptes)],['Révisions demandées',num(yesterdayJournal?.revisions)],
   ['Empreintes autorisées',num(yesterdayJournal?.empreintes_autorisees)],['Empreintes encaissées',num(yesterdayJournal?.empreintes_capturees)],
   ['Paiements classiques initiaux',num(yesterdayJournal?.paiements_initiaux)],['Soldes classiques payés',num(yesterdayJournal?.paiements_soldes)],
   ['Paiements Web',num(yesterdayJournal?.auto_web_paiements)],['Encaissements Web',euro(yesterdayJournal?.auto_web_eur)],
   ['Paiements humains 2.0',num(yesterdayJournal?.auto_humaines_paiements)],['Encaissements humains 2.0',euro(yesterdayJournal?.auto_humaines_eur)],
   ['Paiements Express',num(yesterdayJournal?.auto_express_paiements)],['Encaissements Express',euro(yesterdayJournal?.auto_express_eur)],
   ['Paiements de compléments',num(yesterdayJournal?.auto_complements_paiements)],['Encaissements des compléments',euro(yesterdayJournal?.auto_complements_eur)],
   ['Total encaissé via Mécascope 2.0',euro(yesterdayJournal?.auto_total_eur)]
  ];
  const grid=make('dl',null,'display:grid;grid-template-columns:repeat(auto-fit,minmax(172px,1fr));gap:8px 14px;margin:12px 0 3px');
  for(const [k,v] of rows){
   const cell=make('div');cell.append(make('dt',k,'font-size:13px;color:#cbd7e0'),make('dd',v,'margin:3px 0;font-weight:700'));grid.append(cell);
  }
  recap.append(grid);
 }
 const history=details('Voir les recherches jour par jour · 30 jours');
 const wrap=make('div',null,'overflow-x:auto;margin-top:8px'),table=make('table',null,'width:100%;border-collapse:collapse;font-size:13px');
 const head=make('thead'),row=make('tr'),body=make('tbody');
 const cellStyle='padding:7px 8px;text-align:left;border-bottom:1px solid #526c81;white-space:nowrap';
 for(const name of ['Jour','Total','France','Monde','Terminées','Avec piste']){
  const th=make('th',name,cellStyle);th.scope='col';row.append(th);
 }
 head.append(row);
 for(const d of days){
  const tr=make('tr'),td=make('td',null,cellStyle);
  td.append(d.total>0?link(d.jour,date(d.jour)):make('span',date(d.jour)));tr.append(td);
  for(const val of [d.total,d.france,d.monde,d.terminees,d.pistes])tr.append(make('td',num(val),cellStyle));
  body.append(tr);
 }
 table.append(head,body);wrap.append(table);history.append(wrap);
};
