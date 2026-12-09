'use strict';
window.mecaEnhanceAdminLayout=layout=>{
 const formPath='/admin/formulaire';
 const formNav='<a href="#/admin/formulaire" aria-label="Formulaire"><span class="mark" aria-hidden="true">⌕</span><span class="side-label">Formulaire</span></a>';
 if(!layout.shell.includes('href="#/admin/formulaire"')){
  const index=layout.shell.indexOf('href="#/admin/demandes"');
  const end=index<0?-1:layout.shell.indexOf('</a>',index);
  layout.shell=end<0?layout.shell.replace('</aside>',formNav+'</aside>'):layout.shell.slice(0,end+4)+formNav+layout.shell.slice(end+4);
 }
 layout.pages[formPath]='<main class="main"><div class="pagehead"><div><h1>Formulaire</h1><p class="muted">Recherche interne de pièces et de véhicules complets</p></div></div><section id="meca-form-workspace"></section></main>';
 // File d'attente de veille passive distincte des dossiers humains payants.
 const passivePath='/admin/clients-passifs';
 const passiveNav='<a href="#/admin/clients-passifs" aria-label="Clients passifs"><span class="mark" style="font-size:20px">🔔</span><span class="side-label">Clients passifs</span></a>';
 if(!layout.shell.includes('href="#/admin/clients-passifs"')){
  const index=layout.shell.indexOf('href="#/admin/clients"');
  if(index>=0){const end=layout.shell.indexOf('</a>',index);layout.shell=layout.shell.slice(0,end+4)+passiveNav+layout.shell.slice(end+4)}
  else layout.shell=layout.shell.replace('</aside>',passiveNav+'</aside>');
 }
 layout.pages[passivePath]='<main class="main"><div class="pagehead"><div><h1>Clients passifs</h1><div class="muted">Veille et relance des recherches de pièces sans résultat</div></div></div><section id="meca-passif-admin-root"></section></main>';

 // Conserver l'écran des dossiers humains historiques : seul le choix de formule est désactivé dans leur fiche.

 // Tableau stratégique séparé des contacts : besoins réels de pièces et taux de pistes.
 const piecesPath='/admin/statistiques-pieces';
 const piecesNav='<a href="#/admin/statistiques-pieces" aria-label="Statistiques pièces"><span class="mark" style="font-size:20px">⚙</span><span class="side-label">Statistiques pièces</span></a>';
 if(!layout.shell.includes('href="#/admin/statistiques-pieces"')){
   const after='href="#/admin/statistiques"';
   const index=layout.shell.indexOf('<a '+after);
   if(index>=0)layout.shell=layout.shell.slice(0,index)+piecesNav+layout.shell.slice(index);
   else layout.shell=layout.shell.replace('</aside>',piecesNav+'</aside>');
 }
 layout.pages[piecesPath]='<main class="main"><div class="pagehead"><div><h1>Statistiques pièces</h1><div class="muted">Les pièces les plus recherchées, les demandes et les pistes trouvées par le moteur</div></div></div><section id="meca-pieces-stats-root" aria-label="Statistiques des pièces" style="margin-top:20px"><p>Chargement des statistiques…</p></section></main>';

 const marketingPath='/admin/marketing';
 const marketingNav='<a href="#/admin/marketing" aria-label="Marketing"><span class="mark" style="font-size:20px">✉</span><span class="side-label">Marketing</span></a>';
 if(!layout.shell.includes('href="#/admin/marketing"')){
  const index=layout.shell.indexOf('href="#/admin/statistiques"');
  if(index>=0){
    const end=layout.shell.indexOf('</a>',index);
    layout.shell=layout.shell.slice(0,end+4)+marketingNav+layout.shell.slice(end+4);
  }else layout.shell=layout.shell.replace('</aside>',marketingNav+'</aside>');
 }
 layout.pages[marketingPath]='<main class="main"><div class="pagehead"><div><h1>Marketing</h1><div class="muted">Contacts clients, consentements, modèles et campagnes d’e-mailing Mécascope</div></div></div><section id="meca-marketing-root" aria-label="Marketing Mécascope"></section></main>';

 const smsPath='/admin/sms';
 const autoNav='<a href="/recherches-autonomes.html" aria-label="Opérations Mécascope 2.0"><span class="mark" style="font-size:20px">⚙</span><span class="side-label">Mécascope 2.0</span></a>';
 if(!layout.shell.includes('href="/recherches-autonomes.html"'))layout.shell=layout.shell.replace('</aside>',autoNav+'</aside>');

 const smsNav='<a href="#/admin/sms" aria-label="SMS automatiques"><span class="mark" style="font-size:20px">✉</span><span class="side-label">SMS automatiques</span></a>';
 if(!layout.shell.includes('href="#/admin/sms"')){
  const base='href="#/admin/parametres"';
  const index=layout.shell.indexOf('<a '+base);
  if(index>=0)layout.shell=layout.shell.slice(0,index)+smsNav+layout.shell.slice(index);
  else layout.shell=layout.shell.replace('</aside>',smsNav+'</aside>');
 }
 layout.pages[smsPath]='<main class="main"><div class="pagehead"><div><h1>SMS automatiques</h1><div class="muted">Paramètres · Messages envoyés automatiquement aux clients</div></div></div><section class="panel" style="margin-top:18px"><h2>Longueur maximale d\'un SMS</h2><p style="line-height:1.8">Pour rester sur <strong>un seul SMS</strong> : <strong>160 unités en GSM-7</strong> ou <strong>70 unités en Unicode</strong>. Certains accents (par exemple ê) et symboles déclenchent le mode Unicode. Les caractères spéciaux ^ { } \\ [ ] ~ | € occupent deux unités en GSM-7. Le compteur calcule automatiquement la capacité restante et bloque l\'enregistrement si le texte dépasse la limite.</p><p style="line-height:1.7;color:#c9cbd1">Modifiez les textes ci-dessous, puis cliquez sur Enregistrer. Aucune modification dans OVHcloud n\'est nécessaire : les prochains SMS utiliseront ces textes. Un SMS n\'est jamais envoyé par le simple fait de modifier un message.</p><p id="meca-sms-load-status" role="status"></p></section><div id="meca-sms-editor"></div></main>';
 const tile=(label,id,sub)=>'<div class="metric"><div><div class="label">'+label+'</div><div class="value" id="'+id+'">—</div><small>'+sub+'</small></div></div>';
 const singles='<section class="meca-single-section"><h2>Prestations uniques</h2><div class="meca-single-cards">'+tile('Ce mois','meca-single-month','Paiements confirmés')+tile('Mois précédent','meca-single-previous','Comparatif')+tile('Depuis toujours','meca-single-total','Total historique')+'</div></section>';
 const note='<div class="meca-admin-live-status"><strong>Données réelles uniquement :</strong> les recherches web et humaines Mécascope 2.0 sont visibles dans Clients et Statistiques ; les anciennes prestations restent dans les archives. Seuls les paiements confirmés sont comptés. Les valeurs indisponibles restent affichées par « — ».</div>';
 let p=layout.pages['/admin'];
 function retirerTuileKpi(html,label){
  const pos=html.indexOf('<div class="label">'+label+'</div>');
  if(pos<0)return html;
  const start=html.lastIndexOf('<div class="metric">',pos);
  if(start<0||pos-start>420)throw Error('Tuile à retirer introuvable : '+label);
  const tags=/<\/?div\b[^>]*>/g;tags.lastIndex=start;
  let depth=0,match,end=-1;
  while((match=tags.exec(html))){
   if(match[0].startsWith('</'))depth--;
   else depth++;
   if(depth===0){end=tags.lastIndex;break}
  }
  if(end<0)throw Error('Fin de tuile introuvable : '+label);
  return html.slice(0,start)+html.slice(end);
 }
 for(const label of ['En qualification','Résultats à débloquer','Demandes urgentes'])p=retirerTuileKpi(p,label);
 const kpiClasses=[['Nouvelles demandes','meca-kpi-new'],['Recherches en cours','meca-kpi-searching'],['Chiffre d’affaires','meca-kpi-revenue']];
 for(const [label,color] of kpiClasses){
  const pos=p.indexOf('<div class="label">'+label+'</div>');
  const start=pos>=0?p.lastIndexOf('<div class="metric">',pos):-1;
  if(start>=0&&pos-start<380)p=p.slice(0,start)+p.slice(start).replace('<div class="metric">','<div class="metric '+color+'">');
 }

 p=p.replace('<div class="panel admin-glow',note+singles+'<div class="panel admin-glow');
 p=p.replace('Montants de démonstration. Aucun encaissement réel.','Paiements : rapprochement bancaire à connecter.');
 p=p.replace('Récurrence mensuelle théorique','Récurrence mensuelle');
 p=p.replace(/Aucun dossier\./g,'Aucun dossier synchronisé dans ce tableau de bord.')
 .replace(/Aucun dossier</g,'Dossiers non synchronisés<')
 .replace(/Indicateurs calculés sur les abonnements configurés dans les fiches clients\. Montant théorique, sans encaissement automatique\./g,'Les abonnements ne sont comptabilisés qu’après confirmation et rapprochement du paiement.');
 // Mise en avant des dossiers actifs : directement sous les indicateurs du haut.
 // On déplace le bloc existant afin de préserver son contenu et ses actions.
 const dossiersTitle='Demandes / Dossiers en cours (0)';
 const dossiersTitleAt=p.indexOf(dossiersTitle);
 if(dossiersTitleAt!==-1){
  const blockStart=p.lastIndexOf('<div class="panel"',dossiersTitleAt);
  const blockEnd=p.indexOf('<div class="grid3">',dossiersTitleAt);
  const insertAt=p.indexOf(note+singles);
  if(blockStart>=0&&blockEnd>blockStart&&insertAt>=0&&insertAt<blockStart){
   const original=p.slice(blockStart,blockEnd);
   const highlighted=original.replace('<div class="panel"','<div class="panel meca-active-dossiers"');
   p=p.slice(0,blockStart)+p.slice(blockEnd);
   p=p.slice(0,insertAt)+highlighted+p.slice(insertAt);
  }
 }
 // Supprimer définitivement les anciens encarts de maquette sous les données réelles.
 const legacyGridStart=p.indexOf('<div class="grid3">');
 if(legacyGridStart>=0){
  const mainEnd=p.lastIndexOf('</main>');
  if(mainEnd>legacyGridStart)p=p.slice(0,legacyGridStart)+p.slice(mainEnd);
 }
 // Les filtres et boutons désactivés de la maquette ne doivent pas apparaître.
 const deadButton='<button class="btn orange small" disabled>＋ Nouvelle demande</button>';
 p=p.replace(deadButton,'');
 const deadBarStart=p.indexOf('<div class="bar"><select disabled>');
 if(deadBarStart>=0){
  const deadBarEnd=p.indexOf('</select></div>',deadBarStart);
  if(deadBarEnd>=0)p=p.slice(0,deadBarStart)+p.slice(deadBarEnd+'</select></div>'.length);
 }
 // Retour de la carte de fréquentation sur la page d'accueil administrateur.
 const operations2='<section class="panel" id="meca-admin-v2" style="margin-top:16px;border:1px solid #6f899c;padding:18px;border-radius:12px;background:linear-gradient(125deg,#142c40,#18232f)"><div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap"><div><h2 style="margin:0 0 6px">Mécascope 2.0 — suivi des opérations</h2><p class="muted" style="margin:0">Recherches, résultats, crédits, remboursements et délais Express — données réelles</p></div><a href="/recherches-autonomes.html" style="display:inline-block;padding:12px 16px;border-radius:9px;background:#ffb86b;color:#171923;font-weight:800;text-decoration:none">Ouvrir les opérations 2.0</a></div><p id="meca-v2-dashboard-status" role="status" style="font-size:13px;color:#cbd7e0;margin:12px 0">Synchronisation des opérations…</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px"><a href="/recherches-autonomes.html#human-requests-panel" style="padding:13px;border-radius:9px;background:#46385c;color:#fff;text-decoration:none"><div>Recherches humaines à traiter</div><strong id="meca-v2-human-count" style="display:block;font-size:27px;margin-top:8px">—</strong></a><a href="/recherches-autonomes.html#customer-complaints-panel" style="padding:13px;border-radius:9px;background:#59392f;color:#fff;text-decoration:none"><div>Crédits et remboursements à examiner</div><strong id="meca-v2-claims-count" style="display:block;font-size:27px;margin-top:8px">—</strong></a><a href="/recherches-autonomes.html#express-payments-panel" style="padding:13px;border-radius:9px;background:#5a3f20;color:#fff;text-decoration:none"><div>Express hors délai</div><strong id="meca-v2-express-count" style="display:block;font-size:27px;margin-top:8px">—</strong></a></div><section id="meca-auto-operations" style="margin-top:17px" aria-label="Statistiques des recherches automatiques"><p class="muted">Chargement des recherches par période…</p></section><small style="display:block;margin-top:12px;color:#bfd0df">Offres du site : dépôt gratuit · lien vérifié facultatif 7,90 € · recherche humaine France 39,90 € · Expert 69,90 € · véhicule complet 79 € au démarrage puis éventuel complément à l’achat. Les anciennes commandes Web sont conservées pour le suivi.</small></section>';
 const trafficCard='<section class="panel meca-admin-traffic" id="meca-admin-traffic"><div class="meca-stats-head"><div><h2>Fréquentation de mécascope.fr</h2><p class="muted">Historique conservé depuis le 25 novembre. Jusqu’au 3 décembre avant la correction, le trafic pouvait être compté par onglet. Depuis, les visites sont dédoublonnées par navigateur.</p></div><span class="meca-stats-sync" id="meca-dash-traffic-status">Chargement…</span></div><p class="muted"><a href="https://xn--mcascope-b1a.fr/?meca_exclure_mes_visites=1" target="_blank" rel="noopener noreferrer">Exclure mes visites sur ce navigateur</a></p><div class="meca-stats-grid"><div class="meca-stats-kpi"><span>Visiteurs uniques aujourd’hui</span><strong id="meca-dash-unique-today">—</strong><small>Journée en cours, heure de Paris</small></div><div class="meca-stats-kpi"><span>Visiteurs uniques depuis le 25 novembre</span><strong id="meca-dash-unique-total">—</strong><small>Depuis le début du suivi</small></div><div class="meca-stats-kpi"><span>Pages vues depuis le 25 novembre</span><strong id="meca-dash-page-total">—</strong><small>Toutes pages confondues</small></div></div></section>';
 // Premier indicateur : visiteurs réellement actifs dans les 90 dernières secondes.
 const liveTile='<div class="metric meca-live-users-tile" style="border:2px solid #47c9a0;background:linear-gradient(130deg,#133f3d,#194e52,#233b47);box-shadow:0 0 15px rgba(49,184,147,.2)"><div class="label" style="display:flex;align-items:center;gap:8px;color:#d4fff0"><span aria-hidden="true" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#50f0b0;box-shadow:0 0 9px #55e9ab"></span>Utilisateurs en direct</div><div class="value" id="meca-live-users" aria-live="polite" style="color:#e0fff3;font-size:34px">—</div><small id="meca-live-users-status" style="color:#c3e9e1;line-height:1.45">Visiteurs actifs · 90 dernières secondes · actualisation automatique</small></div>';
 if(!p.includes('id="meca-live-users"'))p=p.replace('<div class="metrics six">','<div class="metrics six">'+liveTile);
 const kpiStart=p.indexOf('<div class="metrics six">');
 if(kpiStart<0)throw Error('Indicateurs du tableau de bord introuvables');
 const tokens=/<\/?div\b[^>]*>/g;tokens.lastIndex=kpiStart;let depth=0,ending=-1,t;
 while((t=tokens.exec(p))){depth+=t[0].startsWith('</')?-1:1;if(depth===0){ending=tokens.lastIndex;break}}
 if(ending<0)throw Error('Fin des indicateurs introuvable');
 p=p.slice(0,ending)+trafficCard+operations2+p.slice(ending);
 layout.pages['/admin']=p;
 layout.pages['/admin/statistiques']=layout.pages['/admin/statistiques'].replace('<div class="stats-page">',note+singles+'<div class="stats-page">').replace('Statistiques calculées sur les dossiers de démonstration enregistrés dans ce navigateur.','Statistiques réelles exclusivement.');
 const stat20='<section class="panel" id="meca-v2-stats-page" style="border:2px solid #d5ab73;background:linear-gradient(125deg,#142c40,#273443);padding:19px;border-radius:12px;margin:17px 0"><h2>Mécascope 2.0 — historique Web et opérations</h2><p class="muted">Historique de l’ancien parcours automatique : recherches Web, commandes, compléments, paiements et résultats. Les demandes de pièces ou de véhicules sont comptées séparément.</p><div id="meca-v2-analytics-status" role="status">Synchronisation…</div><div id="meca-v2-analytics-cards" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:11px;margin-top:12px"></div><p style="color:#bbd1df;font-size:12px;margin-top:15px">Piste trouvée ≠ lien éligible ≠ pièce compatible ou stock confirmé. CA réel uniquement, aucun paiement de test pris en compte.</p></section>';
 layout.pages['/admin/statistiques']='<main class="main"><div class="pagehead"><div><h1>Statistiques</h1><div class="muted">Activité réelle de Mécascope</div></div></div>'+stat20+note+singles+'<section class="panel"><h2>Archives · anciennes prestations à l’unité</h2><div class="meca-single-cards">'+tile('Historique · ciblée','meca-type-targeted','Anciens contrats · 39 €')+tile('Historique · approfondie','meca-type-deep','Anciens contrats · 79 €')+tile('Historique · Expert','meca-type-expert','Anciens contrats · 149 €')+'</div><h2>Encaissements réels</h2><div class="meca-single-cards">'+tile('Paiements initiaux','meca-start-payments','Prestations à l’unité')+tile('Soldes de réussite','meca-success-payments','Règlements confirmés')+tile('Chiffre d’affaires ponctuel','meca-oneoff-revenue','Depuis le lancement')+'</div><p class="note">Ces statistiques seront alimentées par les paiements validés et les dossiers rapprochés. Aucune valeur fictive ou estimation commerciale n’est enregistrée comme encaissement.</p></section><section class="panel"><h2>Abonnements professionnels</h2><div class="meca-single-cards">'+tile('Priorité Pro','meca-pro-priority','Abonnements actifs confirmés')+tile('Pro 5','meca-pro-five','Abonnements actifs confirmés')+tile('Pro 10','meca-pro-ten','Abonnements actifs confirmés')+'</div></section></main>';
 layout.pages['/admin/statistiques']=layout.pages['/admin/statistiques'].replace('<section class="panel"><h2>Archives · anciennes prestations à l’unité',"\n <section class=\"panel meca-analytics\" id=\"meca-analytics\">\n  <div class=\"meca-stats-head\"><div><h2>Statistiques mécascope.fr</h2><p class=\"muted\">Historique conservé depuis le 25 novembre. Jusqu’au 3 décembre avant la correction, le trafic pouvait être compté par onglet. Depuis, les visites sont dédoublonnées par navigateur.</p></div><span class=\"meca-stats-sync\" id=\"meca-analytics-sync\">Actualisation…</span></div>\n  <div class=\"meca-stats-grid\">\n   <div class=\"meca-stats-kpi\"><span>Visiteurs uniques aujourd’hui</span><strong id=\"meca-stat-today\">—</strong><small>Journée en cours, heure de Paris</small></div>\n   <div class=\"meca-stats-kpi\"><span>Visiteurs uniques depuis le 25/11</span><strong id=\"meca-stat-unique\">—</strong><small>Sur l’ensemble du site</small></div>\n   <div class=\"meca-stats-kpi\"><span>Visiteurs uniques · 30 jours</span><strong id=\"meca-stat-unique30\">—</strong><small>30 jours glissants</small></div>\n   <div class=\"meca-stats-kpi\"><span>Pages vues depuis le 25/11</span><strong id=\"meca-stat-views\">—</strong><small>Toutes les consultations</small></div>\n   <div class=\"meca-stats-kpi\"><span>Pages vues · 30 jours</span><strong id=\"meca-stat-views30\">—</strong><small>30 jours glissants</small></div>\n   <div class=\"meca-stats-kpi\"><span>Demandes reçues depuis le 25/11</span><strong id=\"meca-stat-requests\">—</strong><small>Recherches ponctuelles, tous statuts</small></div>\n  </div>\n  <div class=\"meca-stats-subline\"><span id=\"meca-stat-pages-today\">— pages vues aujourd’hui</span><span id=\"meca-stat-requests30\">— demandes sur 30 jours</span><span id=\"meca-stat-pro\">— demandes Pro distinctes</span></div>\n  <h3>Évolution mois par mois</h3>\n  <div class=\"meca-stats-scroll\"><table class=\"meca-stats-table\"><thead><tr><th>Mois</th><th>Visiteurs uniques</th><th>Pages vues</th><th>Demandes</th><th>Devis envoyés</th><th>Devis acceptés</th><th>Conversion visites → demandes</th></tr></thead><tbody id=\"meca-stats-months\"><tr><td colspan=\"7\">Chargement des statistiques…</td></tr></tbody></table></div>\n  <h3>Tunnel commercial · depuis le 25 novembre</h3>\n  <div class=\"meca-funnel-grid\" id=\"meca-funnel\"><p class=\"muted\">Chargement du parcours…</p></div>\n  <div class=\"meca-stats-ratios\"><div><span>Visiteurs → demandes</span><strong id=\"meca-rate-visits\">—</strong></div><div><span>Demandes → devis envoyés</span><strong id=\"meca-rate-quotes\">—</strong></div><div><span>Devis envoyés → devis acceptés</span><strong id=\"meca-rate-accepted\">—</strong></div><div><span>Demandes → recherches lancées</span><strong id=\"meca-rate-searches\">—</strong></div></div>\n  <p class=\"note\">Les pourcentages comparent des volumes agrégés, sans identification du visiteur à l’origine d’une demande : ils ne constituent pas une attribution individuelle. Les étapes après la demande décrivent les dossiers ponctuels reçus depuis le lancement, y compris les dossiers clôturés ou archivés. Une demande Pro est comptée séparément pour éviter les doubles comptes.</p>\n </section>"+'<section class="panel"><h2>Archives · anciennes prestations à l’unité');
 // Mesures de référencement issues de Google Search Console (distinctes des visiteurs du site).
 const googlePanel='<section class="panel meca-google-stats" id="meca-google-stats" style="margin:22px 0;padding:24px;border:1px solid #6c8499;border-radius:12px"><div class="meca-stats-head"><div><h2>Google Search Console · référencement et trafic Google</h2><p class="muted">Consultez directement les clics, les impressions, le taux de clic et la position moyenne de mécascope.fr dans Google Search Console.</p></div></div><a href="https://search.google.com/search-console/performance/search-analytics?resource_id=sc-domain%3Axn--mcascope-b1a.fr" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;justify-content:center;gap:10px;margin:18px 0 12px;padding:14px 21px;border-radius:10px;background:#eda34b;color:#17212b;font-size:16px;font-weight:800;text-decoration:none;box-shadow:0 3px 12px rgba(0,0,0,.2)">↗ Ouvrir mes statistiques Google Search Console</a><p class="note">Vous serez redirigé vers le rapport officiel de la propriété mécascope.fr. Connectez-vous à Google si nécessaire. Aucune clé OAuth n’est demandée dans Mécascope.</p></section>';
 // Le titre « Détail des prestations uniques » n'existe plus dans la page refondue : insertion certaine avant </main>.
 if(!layout.pages['/admin/statistiques'].includes('id="meca-google-stats"'))layout.pages['/admin/statistiques']=layout.pages['/admin/statistiques'].replace('</main>',googlePanel+'</main>');
 // Compteurs de pages : seulement dans Statistiques, jamais sur l'accueil admin.
 layout.pages['/admin/statistiques']=layout.pages['/admin/statistiques'].replace('</main>','<section class="panel" id="meca-pages-report" style="margin-top:18px"><h2>Consultations par page</h2><p class="muted">Pages vues et visiteurs enregistrés depuis le 25 novembre, selon la méthode de comptage en vigueur au moment de la visite.</p><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;text-align:left"><thead><tr><th style="padding:12px 8px">Page</th><th style="padding:12px 8px;text-align:right">Pages vues</th><th style="padding:12px 8px;text-align:right">Visiteurs distincts</th></tr></thead><tbody id="meca-pages-report-rows"><tr><td colspan="3" style="padding:12px 8px">Chargement…</td></tr></tbody></table></div><p class="note" id="meca-pages-report-status"></p></section></main>');
 // Réorganisation éditoriale de la page Statistiques (toutes les cibles de données sont conservées).
 // Manipulation de la maquette au montage uniquement, sans requête réseau ni remplacement de chiffres.
 {
  const tpl=document.createElement('template');
  tpl.innerHTML=layout.pages['/admin/statistiques'];
  const root=tpl.content.querySelector('main');
  if(root){
   root.classList.add('meca-stats-redesign');
   const head=root.querySelector('.pagehead');
   if(head){
    head.classList.add('meca-stats-hero');
    head.innerHTML='<div class="meca-stats-hero-top"><span class="meca-stats-eyebrow">MÉCASCOPE · COMMAND CENTER</span><span class="meca-stats-live-pill"><span class="meca-stats-pulse"></span> Données réelles</span></div><h1>Statistiques &amp; performances</h1><p>Une vision claire de votre fréquentation, de vos demandes et de vos résultats commerciaux.</p><div class="meca-stats-hero-tags"><span>◷ Depuis le 25 novembre 2026</span><span>↻ Actualisées à l’ouverture</span></div>';
   }
   // Accès direct toujours visible au-dessus des statistiques, même sur mobile.
   // Le bouton pointe vers la propriété Google Search Console de Mécascope.
   if(head&&!head.querySelector('.meca-gsc-direct')){
    const direct=document.createElement('a');
    direct.className='meca-gsc-direct';
    direct.href='https://search.google.com/search-console/performance/search-analytics?resource_id=sc-domain%3Axn--mcascope-b1a.fr';
    direct.target='_blank';
    direct.rel='noopener noreferrer';
    direct.textContent='↗ Ouvrir Google Search Console';
    direct.setAttribute('aria-label','Ouvrir Google Search Console pour Mécascope dans un nouvel onglet');
    direct.style.cssText='display:inline-flex;align-items:center;justify-content:center;max-width:100%;margin-top:16px;padding:13px 19px;background:#ffc36a;color:#1b2430;border:1px solid #ffd996;border-radius:10px;font-size:15px;font-weight:800;text-decoration:none;box-shadow:0 3px 14px #0005';
    head.append(direct);
   }
   const v2=root.querySelector('#meca-v2-stats-page');
   const activity=root.querySelector('#meca-analytics');
   const google=root.querySelector('#meca-google-stats');
   const pages=root.querySelector('#meca-pages-report');
   const singles=root.querySelector('.meca-single-section');
   const panels=[...root.querySelectorAll(':scope > section.panel')];
   const service=panels.find(x=>x.querySelector('#meca-type-targeted'));
   const pro=panels.find(x=>x.querySelector('#meca-pro-priority'));
   const legacyNotice=root.querySelector(':scope > .meca-admin-live-status');
   if(activity){
    const headers=[...activity.querySelectorAll('h3')];
    const monthly=document.createElement('section');monthly.className='panel meca-stats-module meca-stats-monthly';monthly.id='meca-stats-monthly';
    monthly.innerHTML='<div class="meca-module-header"><span class="meca-module-icon">▥</span><div><span class="meca-module-kicker">ÉVOLUTION</span><h2>Les résultats mois par mois</h2><p>Suivi des visites, des demandes et des devis.</p></div></div>';
    const conversion=document.createElement('section');conversion.className='panel meca-stats-module meca-stats-conversion';conversion.id='meca-stats-conversion';
    conversion.innerHTML='<div class="meca-module-header"><span class="meca-module-icon">↗</span><div><span class="meca-module-kicker">PARCOURS CLIENT</span><h2>Du visiteur à la demande</h2><p>Comprendre la transformation du trafic en opportunités.</p></div></div>';
    if(headers[0])headers[0].remove();
    if(headers[1])headers[1].remove();
    for(const selector of ['.meca-stats-scroll']){const el=activity.querySelector(selector);if(el)monthly.append(el)}
    for(const selector of ['#meca-funnel','.meca-stats-ratios',':scope > .note']){const el=activity.querySelector(selector);if(el)conversion.append(el)}
    activity.classList.add('meca-stats-module','meca-stats-traffic');
    const title=activity.querySelector('.meca-stats-head h2');if(title)title.textContent='Votre fréquentation en un coup d’œil';
    const intro=activity.querySelector('.meca-stats-head .muted');if(intro)intro.textContent='Visiteurs, pages consultées et demandes enregistrées sur mécascope.fr.';
    const kicker=document.createElement('span');kicker.className='meca-module-kicker';kicker.textContent='AUDIENCE · MÉCASCOPE.FR';
    title?.parentNode?.insertBefore(kicker,title);
    activity.after(conversion,monthly);
   }
   if(google){
    google.classList.add('meca-stats-module','meca-stats-seo');
    const gTitle=google.querySelector('h2');if(gTitle)gTitle.textContent='Référencement sur Google';
    const desc=google.querySelector('.muted');if(desc)desc.textContent='Retrouvez les impressions, clics et positions de votre site dans l’espace officiel Google Search Console.';
   }
   if(service){
    service.id='meca-stats-services';service.classList.add('meca-stats-module','meca-stats-business');
    const h=service.querySelector('h2');if(h)h.textContent='Prestations & encaissements';
    const mark=document.createElement('p');mark.className='meca-stats-section-intro';mark.textContent='Suivez les prestations, les paiements confirmés et le chiffre d’affaires ponctuel.';h?.after(mark);
    const sub=[...service.querySelectorAll('h2')].find(x=>x.textContent.includes('Encaissements'));if(sub)sub.outerHTML='<h3 class="meca-stats-inner-title">Paiements & chiffre d’affaires</h3>';
   }
   if(pro){
    pro.id='meca-stats-pro';pro.classList.add('meca-stats-module','meca-stats-pro');
    const h=pro.querySelector('h2');if(h)h.textContent='Abonnements professionnels';
    const desc=document.createElement('p');desc.className='meca-stats-section-intro';desc.textContent='Nombre d’abonnements professionnels actifs, par formule.';h?.after(desc);
   }
   if(singles){
    singles.id='meca-stats-volumes';
    singles.classList.add('meca-stats-module','meca-stats-volumes');
    const h=singles.querySelector('h2');if(h)h.textContent='Volume des prestations ponctuelles';
   }
   if(pages){
    pages.classList.add('meca-stats-module','meca-stats-pages');
    const h=pages.querySelector('h2');if(h)h.textContent='Quelles pages sont consultées ?';
   }
   const nav=document.createElement('nav');nav.className='meca-stats-shortcuts';nav.setAttribute('aria-label','Accès rapide aux statistiques');
   nav.innerHTML='<a href="#meca-analytics">◉ Fréquentation</a><a href="#meca-stats-conversion">↗ Conversion</a><a href="#meca-stats-monthly">▥ Évolution</a><a href="#meca-stats-services">€ Prestations</a><a href="#meca-google-stats">◎ Google</a>';
   // En-tête Command Center toujours premier, avant les statistiques Mécascope 2.0.
   const sections=[head,nav,v2,activity,root.querySelector('#meca-stats-conversion'),root.querySelector('#meca-stats-monthly'),google,service,pro,singles,pages,legacyNotice];
   for(const node of sections){if(node)root.append(node)}
   // Les raccourcis sont des ancres de la page, pas des routes de navigation admin.
   layout.pages['/admin/statistiques']=root.outerHTML;
  }
 }
 const composer='<section class="panel"><h2>Compte rendu fournisseur — réponse au client</h2><p class="muted">Brouillon structuré. L’envoi en conversation nécessite le raccordement aux dossiers et aux paiements confirmés.</p><form class="meca-compose-grid" id="meca-result-form"><label>Référence dossier<input name="ref" placeholder="MECA-..." required></label><label>Résultat<select name="result"><option>Pièce trouvée</option><option>Recherche infructueuse</option><option>Message simple / informations complémentaires</option></select></label><label>Pays<select name="country"><option>France</option><option>Belgique</option><option>Allemagne</option><option>Italie</option><option>Espagne</option><option>Pays-Bas</option><option>Royaume-Uni</option><option>Suisse</option><option>Autre</option></select></label><label>Pays (si autre)<input name="other" maxlength="100"></label><label>Prix pièce (€)<input name="price" type="number" min="0" step="0.01"></label><label>Délai estimé<input name="delay" maxlength="120"></label><label>État<select name="condition"><option>À confirmer</option><option>Neuve</option><option>Occasion</option><option>Reconditionnée</option></select></label><label>Compatibilité<select name="fit"><option>À confirmer</option><option>Vérifiée</option><option>Non vérifiée</option></select></label><label class="wide">Message complémentaire<textarea name="details" maxlength="2400" rows="4"></textarea></label><label class="wide">Fournisseur — note strictement privée<input name="supplier" maxlength="200"></label></form><pre class="meca-compose-preview" id="meca-compose-preview"></pre><button class="btn orange" id="meca-compose-copy" type="button">Copier le message au client</button><p class="note">Le nom et les coordonnées du fournisseur ne sont pas ajoutés au message client. Ce brouillon ne valide aucun paiement et n’envoie aucun message.</p></section>';
 layout.pages['/admin/demandes']=layout.pages['/admin/demandes'].replace('</main>',composer.replace('<section class="panel">','<section class="panel" hidden style="display:none">')+'</main>');
 for(const [route,html] of Object.entries(layout.pages)){if(route==='/admin'||route==='/admin/statistiques')continue;layout.pages[route]=html.replaceAll('Aperçu de la maquette · opérations en attente de raccordement.','Gestion des données réelles : raccordement serveur requis.').replaceAll('Environnement démonstration — aucun paiement, aucune notification SMS/e-mail réelle.','Paiements et notifications réels : raccordement à vérifier.').replaceAll('Documents de simulation générés : 0. Factures réelles à déclencher côté serveur après paiement confirmé.','Facturation à enregistrer uniquement après confirmation serveur.').replaceAll('Compte ajouté à la simulation. Une invitation sécurisée devra être envoyée depuis le serveur avant activation réelle.','Invitation non activée : vérification serveur nécessaire.').replaceAll('Données locales de démonstration','Fournisseurs à synchroniser avec la base réelle');}
 // Masquer les modules non activés sans supprimer les fonctions opérationnelles.
 const inactive=['/admin/equipe','/admin/paiements','/admin/parametres','/admin/entreprises','/admin/reclamations','/admin/qualite','/admin/partenaires','/admin/politiques'];
 for(const route of inactive){
  const marker='href="#'+route+'"';
  const index=layout.shell.indexOf(marker);
  if(index>=0){const begin=layout.shell.lastIndexOf('<a ',index),end=layout.shell.indexOf('</a>',index);if(begin>=0&&end>=0)layout.shell=layout.shell.slice(0,begin)+layout.shell.slice(end+4)}
  layout.pages[route]='<main class="main"><div class="pagehead"><h1>Module non activé</h1></div><section class="panel">Cette fonctionnalité reste en développement et ne présente pas de données opérationnelles.</section></main>';
 }
 return layout;
};
window.mecaAdminComposer=root=>{
 const f=root.querySelector('#meca-result-form'),out=root.querySelector('#meca-compose-preview'),copy=root.querySelector('#meca-compose-copy');if(!f||!out)return;
 const make=()=>{const d=Object.fromEntries(new FormData(f));return 'Mécascope — dossier '+(d.ref||'à renseigner')+'\n'+d.result+'\nPays : '+(d.country==='Autre'?d.other||'à confirmer':d.country)+'\nPrix pièce : '+(d.price||'à confirmer')+' €\nDélai : '+(d.delay||'à confirmer')+'\nÉtat : '+d.condition+'\nCompatibilité : '+d.fit+'\n'+(d.details||'')+'\n\nCoordonnées fournisseur communiquées uniquement après paiement du solde exigible, conformément aux conditions acceptées.'};
 f.addEventListener('input',()=>out.textContent=make());out.textContent=make();copy.addEventListener('click',()=>navigator.clipboard.writeText(make()).then(()=>copy.textContent='Copié').catch(()=>copy.textContent='Sélectionnez le texte'));
};
