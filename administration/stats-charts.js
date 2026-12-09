'use strict';
/* Graphiques du Command Center. Données exclusivement issues de la RPC administrateur sécurisée. */
window.mecaAdminCharts=async function(main){
 if(!main || !main.isConnected || !main.querySelector(".meca-stats-shortcuts"))return;
 const root=main.querySelector("#meca-stats-monthly");
 const nav=main.querySelector(".meca-stats-shortcuts");
 if(!root||!nav)return;
 if(root.dataset.chartsInitialized)return;
 root.dataset.chartsInitialized="1";
 const palette=["#f7ad53","#5fd3c0","#6daafa","#cb9cff","#ff8095","#9fdf85"];
 const metrics=[
  {id:"auto_recherches",title:"Nouvelles recherches web enregistrées",description:"Un dossier créé par recherche. Tests identifiés exclus. Les reprises et les simples visites ne créent pas un nouveau dossier."},
  {id:"auto_tentatives",title:"Tentatives de recherche web",description:"Formulaires valides envoyés, qu’ils aboutissent ou non. Suivi ajouté le 7 décembre, sans estimation rétroactive."},
  {id:"auto_reutilisees",title:"Recherches web reprises",description:"Un dossier pour les mêmes critères existait déjà. Ces reprises ne gonflent pas le nombre de nouveaux dossiers."},
  {id:"auto_blocages",title:"Blocages avant le lancement",description:"Erreurs détectées de session, de critères serveur ou d’enregistrement du dossier."},
  {id:"auto_terminees",title:"Recherches automatiques terminées",description:"Recherches dont le statut actuel est terminé (classées à la date de création)"},
  {id:"auto_web_paiements",title:"Commandes web payées",description:"Commandes automatiques avec paiement confirmé"},
  {id:"auto_humaines_paiements",title:"Prestations humaines 2.0 payées",description:"Paiements confirmés des dossiers humains"},
  {id:"auto_express_paiements",title:"Options Express payées",description:"Paiements Express effectivement enregistrés"},
  {id:"auto_complements_paiements",title:"Pièces web supplémentaires payées",description:"Commandes complémentaires encaissées"},
  {id:"auto_total_eur",title:"Encaissements Mécascope 2.0 (€)",description:"Brut enregistré, avant remboursements et frais Stripe",unit:"eur"},
  {id:"auto_web_eur",title:"Encaissements recherches web (€)",description:"Montants encaissés sur les commandes web",unit:"eur"},
  {id:"auto_humaines_eur",title:"Encaissements prestations humaines (€)",description:"Montants réglés des prestations humaines",unit:"eur"},
  {id:"auto_express_eur",title:"Encaissements options Express (€)",description:"Options Express encaissées",unit:"eur"},
  {id:"auto_complements_eur",title:"Encaissements compléments (€)",description:"Pièces supplémentaires réellement payées",unit:"eur"},
  {id:"visiteurs",title:"Visiteurs uniques par jour",description:"Jusqu’à la correction du 3 décembre : par onglet ; ensuite : par navigateur"},
  {id:"pages",title:"Pages consultées",description:"Total de pages vues par jour"},
  {id:"demandes_pieces",title:"Demandes de recherche de pièces",description:"Dossiers pièces déposés, y compris les dossiers historiques et les recherches Pro avec crédits.",color:"#70cbb4"},
  {id:"demandes_vehicules",title:"Demandes de recherche de véhicules",description:"Dossiers déposés pour un véhicule complet, distincts des pièces.",color:"#c6a9f6"},
  {id:"demandes",title:"Demandes à l’unité · historique",description:"Série historique qui exclut les recherches Pro avec crédits. Ne pas additionner aux deux catégories."},
  {id:"demandes_pro",title:"Demandes professionnelles",description:"Recherches des garages"},
  {id:"urgentes",title:"Demandes signalées urgentes",description:"Dossiers particuliers marqués urgents"},
  {id:"devis_envoyes",title:"Devis envoyés",description:"Date réelle d'envoi"},
  {id:"devis_acceptes",title:"Devis acceptés",description:"Date de l'acceptation explicite"},
  {id:"devis_refuses",title:"Devis refusés",description:"Date du refus explicite"},
  {id:"devis_consultes",title:"Dossiers dont le devis a été consulté",description:"Première date de consultation enregistrée"},
  {id:"revisions",title:"Révisions demandées",description:"Date de la demande de révision"},
  {id:"recherches",title:"Recherches humaines effectuées",description:"Recherches réellement lancées après autorisation de l’empreinte bancaire ou paiement initial confirmé"},
  {id:"resultats_verifies",title:"Résultats vérifiés",description:"Pièces validées au niveau du dossier"},
  {id:"resultats_acceptes",title:"Résultats acceptés par les clients",description:"Date d'acceptation"},
  {id:"empreintes_autorisees",title:"Empreintes bancaires autorisées",description:"Autorisations sans débit immédiat"},
  {id:"empreintes_capturees",title:"Empreintes bancaires capturées",description:"Captures effectivement enregistrées"},
  {id:"paiements_initiaux",title:"Paiements initiaux historiques",description:"Paiements réellement horodatés"},
  {id:"paiements_soldes",title:"Paiements de solde historiques",description:"Paiements réellement horodatés"}
 ];
 const style=document.createElement("style");style.textContent=
 ".meca-stats-shortcuts{display:flex;flex-wrap:wrap;gap:8px;position:sticky;top:0;z-index:7;background:#122231;padding:12px;border-radius:12px;border:1px solid #34506a;margin:12px 0}.meca-stats-shortcuts a[role=tab]{border-radius:8px;padding:10px 14px;text-decoration:none;color:#d4e5f3;border:1px solid #426078;font-weight:650;cursor:pointer}.meca-stats-shortcuts a[aria-selected=true]{background:#e8a958;color:#192431;border-color:#ffc37e}.meca-stats-redesign [data-stat-tab-hidden]{display:none!important}.meca-chart-controls{display:flex;align-items:end;gap:12px;flex-wrap:wrap;margin:16px 0}.meca-chart-controls label{display:flex;flex-direction:column;gap:6px;color:#cbd9e6;font-size:13px;font-weight:650}.meca-chart-controls select{background:#152a3a;color:#fff;border:1px solid #638299;border-radius:8px;padding:10px 12px;font:inherit;min-width:145px}.meca-chart-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}.meca-chart-card{background:linear-gradient(145deg,#172e42,#122231);border:1px solid #36556c;border-radius:13px;padding:15px;min-width:0}.meca-chart-card h3{margin:0 0 4px;font-size:16px;color:#f5f8ff}.meca-chart-card p{margin:0 0 10px;font-size:12px;color:#adbecf}.meca-chart-total{font-weight:800;font-size:25px;color:#ffe1b7;margin-bottom:4px}.meca-chart-card svg{display:block;width:100%;height:auto;overflow:visible}.meca-chart-legend{display:flex;justify-content:space-between;font-size:11px;color:#a8bed2;gap:7px}.meca-chart-notice{margin:10px 0;color:#cbd9e6;font-size:13px}.meca-chart-card svg text{font:12px system-ui;fill:#9eb8cb}.meca-chart-summary{display:flex;gap:12px;flex-wrap:wrap}.meca-chart-summary>div{background:#1e384a;padding:12px 17px;border-radius:9px;border:1px solid #436477}.meca-chart-summary strong{display:block;font-size:22px;color:#ffe1b7}.meca-chart-summary span{font-size:12px;color:#d3dfe9}@media(max-width:850px){.meca-chart-grid{grid-template-columns:1fr}.meca-stats-shortcuts{position:static}}";
 main.append(style);
 const subtitle=root.querySelector(".meca-module-header p");if(subtitle)subtitle.textContent="Courbes, barres et aires : comparez les performances sur la période de votre choix.";
 const title=root.querySelector(".meca-module-header h2");if(title)title.textContent="Évolution des performances";
 const control=document.createElement("div");control.className="meca-chart-controls";
 const periodLabel=document.createElement("label");periodLabel.textContent="Période à afficher";
 const period=document.createElement("select");period.setAttribute("aria-label","Période des graphiques");
 [[7,"7 jours"],[15,"15 jours"],[30,"30 jours"],[60,"60 jours"],[90,"90 jours"],[180,"6 mois"],[365,"1 an"]].forEach(([n,t])=>{let o=document.createElement("option");o.value=n;o.textContent=t;period.append(o)});
 period.value="30";periodLabel.append(period);
 const typeLabel=document.createElement("label");typeLabel.textContent="Type de graphique";
 const type=document.createElement("select");type.setAttribute("aria-label","Type de graphique");
 [["line","Courbe"],["bar","Barres verticales"],["area","Aire"],["cumulative","Courbe cumulée"]].forEach(([n,t])=>{let o=document.createElement("option");o.value=n;o.textContent=t;type.append(o)});
 typeLabel.append(type);

 const groupLabel=document.createElement("label");groupLabel.textContent="Famille de graphiques";
 const group=document.createElement("select");group.setAttribute("aria-label","Famille de graphiques");
 [["all","Tous les graphiques"],["audience","Audience"],["demandes","Demandes"],["devis","Devis et résultats"],["recherches","Moteur et recherches"],["paiements","Paiements et encaissements"]].forEach(([n,t])=>{let o=document.createElement("option");o.value=n;o.textContent=t;group.append(o)});
 group.value="all";groupLabel.append(group);
 const reload=document.createElement("button");reload.type="button";reload.className="btn dark";reload.textContent="↻ Actualiser maintenant";reload.style.margin="0";
 control.append(periodLabel,typeLabel,groupLabel,reload);
 const status=document.createElement("p");status.className="meca-chart-notice";status.setAttribute("role","status");status.textContent="Chargement des séries journalières…";
 const summary=document.createElement("div");summary.className="meca-chart-summary";
 const gallery=document.createElement("div");gallery.className="meca-chart-grid";
 const existing=root.querySelector(".meca-stats-scroll");
 if(existing){const t=document.createElement("h3");t.textContent="Historique mensuel détaillé";existing.before(t)}
 root.querySelector(".meca-module-header")?.after(control,status,summary,gallery);
 const ns="http://www.w3.org/2000/svg";
 const el=(name,attrs={})=>{const x=document.createElementNS(ns,name);Object.entries(attrs).forEach(([k,v])=>x.setAttribute(k,String(v)));return x};
 const rowsCache=new Map();let rows=[],lastUpdate=0,requestSerial=0;
 const today=()=>new Date().toLocaleDateString("fr-CA",{timeZone:"Europe/Paris"});
 const format=n=>new Intl.NumberFormat("fr-FR").format(n);
 const dayLabel=s=>{const d=new Date(s+"T12:00:00");return Number.isNaN(d.getTime())?s:new Intl.DateTimeFormat("fr-FR",{day:"2-digit",month:"short"}).format(d)};
 const usable=r=>r.mesure===true;
 function draw(card,m,index){
  const series=rows.map(r=>usable(r)&&r[m.id]!=null?Math.max(0,Number(r[m.id])||0):null);
  const known=series.filter(v=>v!==null);
  const total=known.reduce((a,b)=>a+b,0);
  const top=card.querySelector(".meca-chart-total");top.textContent=known.length?(m.unit==="eur"?total.toLocaleString("fr-FR",{style:"currency",currency:"EUR"}):format(total))+" sur la période":"Non mesuré sur cette période";
  const old=card.querySelector("svg");if(old)old.remove();
  const svg=el("svg",{viewBox:"0 0 560 220",role:"img","aria-label":m.title+" : "+format(total)+" sur la période"});svg.style.maxHeight="235px";
  const xmin=38,xmax=545,ytop=18,ybase=185;
  let presented=series.slice(),drawType=type.value;
  if(drawType==="cumulative"){let accumulated=0;presented=presented.map(v=>v===null?null:(accumulated+=v))}
  const chartMax=Math.max(1,...presented.filter(v=>v!==null));
  const ticks=m.unit==="eur"?4:Math.min(4,Math.ceil(chartMax));
  for(let i=0;i<=ticks;i++){
   const tick=m.unit==="eur"?chartMax*i/ticks:Math.round(chartMax*i/ticks);
   const y=ybase-(ybase-ytop)*tick/chartMax;
   svg.append(el("line",{x1:xmin,y1:y,x2:xmax,y2:y,stroke:"#426078","stroke-width":.6,"stroke-dasharray":"3 5"}));
   const label=el("text",{x:30,y:y+4,"text-anchor":"end"});
   label.textContent=m.unit==="eur"?new Intl.NumberFormat("fr-FR",{maximumFractionDigits:1}).format(tick)+" €":format(tick);
   svg.append(label);
  }
  const x=i=>xmin+(xmax-xmin)*(rows.length===1?.5:i/Math.max(1,rows.length-1));
  const yy=v=>ybase-(Math.max(0,v)/chartMax)*(ybase-ytop);
  const color=m.color||palette[index%palette.length];
  const pairs=presented.map((v,i)=>v===null?null:[x(i),yy(v),v,i]).filter(Boolean);
  if(drawType==="bar"){
   const width=Math.max(1,Math.min(18,(xmax-xmin)/Math.max(1,rows.length)*.72));
   for(const [xx,py,v,i] of pairs){const rect=el("rect",{x:xx-width/2,y:py,width,height:Math.max(0,ybase-py),rx:width>4?2:0,fill:color,opacity:.85});const label=el("title");label.textContent=rows[i].jour+" : "+(m.unit==="eur"?v.toLocaleString("fr-FR",{style:"currency",currency:"EUR"}):format(v));rect.append(label);svg.append(rect)}
  }else if(pairs.length){
   // Les jours non mesurés ne sont jamais interprétés comme des zéros.
   const segments=[];let current=[],previous=-2;for(const p of pairs){if(p[3]!==previous+1&&current.length){segments.push(current);current=[]}current.push(p);previous=p[3]}if(current.length)segments.push(current);
   for(const segment of segments){
    const path=segment.map((p,i)=>(i?"L":"M")+p[0].toFixed(2)+" "+p[1].toFixed(2)).join(" ");
    if(drawType==="area"&&segment.length>1){let area=el("path",{d:path+" L"+segment[segment.length-1][0]+" "+ybase+" L"+segment[0][0]+" "+ybase+" Z",fill:color,opacity:.18});svg.append(area)}
    svg.append(el("path",{d:path,stroke:color,fill:"none","stroke-width":2.7,"stroke-linecap":"round","stroke-linejoin":"round"}));
   }
   if(rows.length<=30)for(const [xx,py,v,i] of pairs){const dot=el("circle",{cx:xx,cy:py,r:3.1,fill:color});const hint=el("title");hint.textContent=rows[i].jour+" : "+(m.unit==="eur"?v.toLocaleString("fr-FR",{style:"currency",currency:"EUR"}):format(v));dot.append(hint);svg.append(dot)}
  }
  const labeled=rows.filter((r,i)=>series[i]!==null);
  if(labeled.length){const left=el("text",{x:xmin,y:207,"text-anchor":"start"});left.textContent=dayLabel(labeled[0].jour);const right=el("text",{x:xmax,y:207,"text-anchor":"end"});right.textContent=dayLabel(labeled[labeled.length-1].jour);svg.append(left,right)}
  const slot=card.querySelector(".meca-chart-plot");slot.replaceChildren(svg);
 }
 const cards=metrics.map((m,i)=>{
  const card=document.createElement("article");card.className="meca-chart-card";
  const heading=document.createElement("h3");heading.textContent=m.title;
  const desc=document.createElement("p");desc.textContent=m.description;
  const value=document.createElement("div");value.className="meca-chart-total";value.textContent="—";
  const plot=document.createElement("div");plot.className="meca-chart-plot";
  card.append(heading,desc,value,plot);gallery.append(card);return card
 });

 const categories={
 audience:["visiteurs","pages"],
 demandes:["demandes_pieces","demandes_vehicules","demandes","demandes_pro","urgentes"],
 devis:["devis_envoyes","devis_acceptes","devis_refuses","devis_consultes","revisions","resultats_verifies","resultats_acceptes"],
 recherches:["auto_recherches","auto_tentatives","auto_reutilisees","auto_blocages","auto_terminees","recherches"],
 paiements:["auto_web_paiements","auto_humaines_paiements","auto_express_paiements","auto_complements_paiements","auto_total_eur","auto_web_eur","auto_humaines_eur","auto_express_eur","auto_complements_eur","empreintes_autorisees","empreintes_capturees","paiements_initiaux","paiements_soldes"]
 };
 function filterCards(){const active=group.value;cards.forEach((card,i)=>{card.hidden=active!=="all"&&!(categories[active]||[]).includes(metrics[i].id);card.style.display=card.hidden?"none":""})}
 group.addEventListener("change",filterCards);
 function paint(){
  if(!main.isConnected)return;
  cards.forEach((card,i)=>draw(card,metrics[i],i));
  filterCards();
  const measured=rows.filter(usable);
  const unique=measured.reduce((n,r)=>n+(Number(r.visiteurs)||0),0);
  const views=measured.reduce((n,r)=>n+(Number(r.pages)||0),0);
  const typeValue=key=>{const value=window.mecaIntakeDashboard?.total(measured,key);return value==null?"Indisponible":format(value);};
  const autoSearches=measured.reduce((n,r)=>n+(Number(r.auto_recherches)||0),0);
  const lastSearch=measured.filter(r=>Number(r.auto_recherches)>0).at(-1)?.jour;
  const attempted=measured.filter(r=>r.auto_tentatives!=null);
  const totalAttempted=attempted.length?format(attempted.reduce((n,r)=>n+Number(r.auto_tentatives),0)):"Non mesuré";
  const autoEuro=measured.reduce((n,r)=>n+(Number(r.auto_total_eur)||0),0);
  summary.replaceChildren();
  [["Journées mesurées",measured.length+" / "+rows.length],["Visiteurs quotidiens cumulés",format(unique)],["Pages vues",format(views)],["Demandes de pièces",typeValue("demandes_pieces")],["Demandes de véhicules",typeValue("demandes_vehicules")],["Nouvelles recherches Web enregistrées",format(autoSearches)],["Dernière recherche Web enregistrée sur la période",lastSearch?dayLabel(lastSearch):"Aucune"],["Tentatives Web mesurées",totalAttempted],["Encaissements 2.0 bruts",autoEuro.toLocaleString("fr-FR",{style:"currency",currency:"EUR"})]].forEach(([l,v])=>{const item=document.createElement("div");const val=document.createElement("strong");val.textContent=v;const label=document.createElement("span");label.textContent=l;item.append(val,label);summary.append(item)});
  status.textContent="Données enregistrées · actualisées le "+new Date(lastUpdate||Date.now()).toLocaleString("fr-FR",{timeZone:"Europe/Paris"})+" · suivi depuis le 25/11/2026. Avant cette date : non mesuré. Les visiteurs quotidiens cumulés ne représentent pas des visiteurs uniques sur toute la période. Les tentatives Web sont mesurées à partir du déploiement du 07/12/2026 ; cette journée est partielle.";
 }
 async function load(force=false){
  const n=Number(period.value);const key=String(n);const requestId=++requestSerial;
  if(!force&&rowsCache.has(key)&&Date.now()-rowsCache.get(key).at<30000){
   rows=rowsCache.get(key).rows;lastUpdate=rowsCache.get(key).at;reload.disabled=false;paint();return
  }
  status.textContent="Actualisation des graphiques…";reload.disabled=true;
  try{
   const [r,types]=await Promise.all([fetch("/api/reporting",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"stats_journalieres",jours:n})}),window.mecaIntakeDashboard?.load(n).catch(()=>null)]);
   const data=await r.json().catch(()=>({}));
   if(!r.ok||!Array.isArray(data.journal))throw Error(data.message||"Source journalière indisponible");
   if(requestId!==requestSerial||!main.isConnected)return;
   const indexed=new Map((types?.journal||[]).map(row=>[row.jour,row]));
   rows=data.journal.map(row=>{const intake=indexed.get(row.jour);return intake?{...row,demandes_pieces:intake.demandes_pieces,demandes_vehicules:intake.demandes_vehicules}:row;});lastUpdate=Date.now();rowsCache.set(key,{rows,at:lastUpdate});paint();
  }catch(e){if(requestId===requestSerial&&main.isConnected)status.textContent="Statistiques journalières indisponibles : "+String(e.message||e)+". Aucun chiffre inventé."}
  finally{if(requestId===requestSerial)reload.disabled=false}
 }
 period.addEventListener("change",()=>load(false));
 type.addEventListener("change",paint);
 reload.addEventListener("click",()=>load(true));
 const sections={
  "frequentation":["meca-v2-stats-page","meca-analytics","meca-pages-report"],
  "conversion":["meca-stats-conversion","meca-stats-volumes"],
  "evolution":["meca-stats-monthly"],
  "prestations":["meca-stats-services","meca-stats-pro"],
  "google":["meca-google-stats"]
 };
 const allIds=Object.values(sections).flat();
 const selectors=[["frequentation","Fréquentation"],["conversion","Conversion"],["evolution","Évolution"],["prestations","Prestations"],["google","Google"]];
 nav.replaceChildren();
 const tabs=new Map();
 function activate(tab){
  for(const id of allIds){const node=main.querySelector("#"+id);if(!node)continue;if((sections[tab]||[]).includes(id))node.removeAttribute("data-stat-tab-hidden");else node.setAttribute("data-stat-tab-hidden","")}
  for(const [key,a] of tabs){const active=key===tab;a.setAttribute("aria-selected",active?"true":"false");a.tabIndex=active?0:-1}
  if(tab==="evolution")load(false);
 }
 nav.setAttribute("role","tablist");
 for(const [key,label] of selectors){
  const a=document.createElement("a");a.href="#meca-stats-"+(key==="evolution"?"monthly":key==="frequentation"?"traffic":key);
  a.textContent=label;a.setAttribute("role","tab");a.setAttribute("aria-selected","false");a.tabIndex=-1;
  a.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();activate(key)});
  tabs.set(key,a);nav.append(a)
 }
 // Sections sans identifiant stable ne sont jamais masquées ni supprimées.
 activate("frequentation");
 // Une mesure par chargement et chaque changement de jour ou retour sur l'onglet.
 const refreshOnVisible=()=>{if(!main.isConnected){document.removeEventListener("visibilitychange",refreshOnVisible);return}if(document.visibilityState==="visible"&&today()!==new Date(lastUpdate).toLocaleDateString("fr-CA",{timeZone:"Europe/Paris"}))load(true)};
 document.addEventListener("visibilitychange",refreshOnVisible);
 const daily=setInterval(()=>{if(!main.isConnected){clearInterval(daily);document.removeEventListener("visibilitychange",refreshOnVisible);return}if(document.visibilityState==="visible"&&today()!==new Date(lastUpdate).toLocaleDateString("fr-CA",{timeZone:"Europe/Paris"}))load(true)},15*60*1000);
};