'use strict';
/* Statistiques Mécascope 2.0 : agrégats SQL de toute la base, sans chiffres d'exemple. */
window.mecaAdminStatsV2=async function(main,path){
 if(path!=='/admin'&&path!=='/admin/statistiques')return;
 const target=path==='/admin'?main.querySelector('#meca-admin-v2'):main.querySelector('#meca-v2-analytics-cards');
 if(!target)return;
 const response=await fetch('/api/prix-piece',{method:'POST',credentials:'same-origin',cache:'no-store',
  headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'auto-metrics'})});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(result.message||'Statistiques 2.0 indisponibles');
 if(!main.isConnected)return;
 const stat=result.statistiques||{},api=result.statistiques_api||{};
 const eur=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(Number(n||0)/100);
 const pct=(n,total)=>Number(total)>0?Math.round(Number(n||0)/Number(total)*100)+' %':'—';
 const lines=[
  ['Clients / visiteurs ayant cherché',stat.clients_visiteurs_2_0,'#1b3853'],
  ['Recherches web cumulées',stat.recherches_total,'#234765'],
  ['France 4,90 € · recherches 30 j',stat.recherches_france_30j,'#28556a'],
  ['France 4,90 € · avec liens 30 j',stat.avec_liens_france_30j,'#2d655e'],
  ['Monde 9,90 € · recherches 30 j',stat.recherches_monde_30j,'#31536d'],
  ['Monde 9,90 € · avec liens 30 j',stat.avec_liens_monde_30j,'#28644d'],
  ['Recherches web terminées 30 j',stat.terminees_30j,'#24445c'],
  ['Avec au moins une piste 30 j',stat.avec_pistes_30j,'#285849'],
  ['Avec au moins un lien 30 j',stat.avec_liens_30j,'#376354'],
  ['Taux pistes 30 j',pct(stat.avec_pistes_30j,stat.recherches_30j),'#315b53'],
  ['Taux liens 30 j',pct(stat.avec_liens_30j,stat.recherches_30j),'#3c6555'],
  ['Recherches humaines cumulées',stat.recherches_humaines_total,'#59466b'],
  ['Dossiers humains en traitement',stat.humaines_en_attente,'#654667'],
  ['Pièces trouvées par investigation humaine',stat.humaines_piece_trouvee,'#35614a'],
  ['Paniers multi-pièces 30 j',stat.paniers_30j,'#59466b'],
  ['Pièces supplémentaires 30 j',stat.pieces_complementaires_30j,'#654563'],
  ['Paniers payés 30 j',stat.paniers_payes_30j,'#3b5a48'],
  ['Paiements web confirmés 30 j',stat.prestations_payees_30j,'#3b5a48'],
  ['CA web confirmé (suivi séparé)',eur(stat.ca_prestations_centimes_30j),'#36574b'],
  ['CA paniers confirmés (suivi séparé)',eur(stat.ca_paniers_centimes_30j),'#36574b'],
  ['Requêtes Tavily 30 j',api.tavily_recherches_30j??'—','#38465b'],
  ['Extractions Tavily 30 j',api.tavily_extractions_30j??'—','#38465b'],
  ['Coût réel API',api.prix_api_non_connus===true?'Non mesuré':api.cout_api_eur??'—','#624738']
 ];
 const overview=path==='/admin'?target.querySelector('#meca-auto-operations'):(()=>{
  const existing=main.querySelector('#meca-auto-operations');
  if(existing)return existing;
  const section=document.createElement('section');section.id='meca-auto-operations';
  target.before(section);return section;
 })();
 window.mecaRenderAutoOperations?.(overview,stat,result.journal);
 let container;
 if(path==='/admin'){
  container=main.querySelector('#meca-v2-dashboard-metrics');
  if(!container){container=document.createElement('div');container.id='meca-v2-dashboard-metrics';container.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:18px';target.append(container)}
 }else container=target;
 container.replaceChildren();
 const visible=path==='/admin'?lines.filter(([label])=>/^(Clients|France|Monde|Taux|Recherches humaines|Coût)/.test(label)):lines;
 for(const [label,val,bg] of visible){
  const box=document.createElement('div');box.style.cssText='padding:13px;border:1px solid #718a9f;border-radius:10px;background:'+bg;
  const name=document.createElement('div');name.style.cssText='font-size:12px;line-height:1.45;color:#dce7ed';name.textContent=label;
  const value=document.createElement('strong');value.style.cssText='display:block;color:#ffdfad;font-size:23px;margin-top:7px';value.textContent=val==null?'—':String(val);
  box.append(name,value);container.append(box);
 }
 const status=main.querySelector(path==='/admin'?'#meca-v2-dashboard-status':'#meca-v2-analytics-status');
 if(status)status.textContent='Mesures réelles Mécascope 2.0, actualisées à l’ouverture · '+new Date().toLocaleString('fr-FR',{timeZone:'Europe/Paris'});
};
