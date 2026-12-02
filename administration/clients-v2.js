'use strict';
window.mecaAdminClientsV2=async function(root){
 const pane=document.createElement('section');pane.id='meca-v2-registry';
 pane.style.cssText='padding:19px;border:2px solid #d5a666;border-radius:14px;background:#1a2938;color:#eaf1f5;margin:18px 0 25px';
 const css=document.createElement('style');css.textContent='#meca-v2-registry h2{color:#ffdcaa;margin:0 0 7px}#meca-v2-registry button{padding:10px 15px;border:0;border-radius:8px;background:#ffb56d;color:#291c13;font-weight:800;cursor:pointer}#meca-v2-registry button:disabled{opacity:.5}#meca-v2-registry input{padding:12px;background:#0d1927;color:#fff;border:1px solid #7894aa;border-radius:8px;flex:1;min-width:190px}#meca-v2-registry .mc2-tools{display:flex;flex-wrap:wrap;gap:12px;margin:17px 0}#meca-v2-registry .mc2-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:17px}#meca-v2-registry .mc2-stats>div{background:#263f54;border-radius:9px;padding:12px}#meca-v2-registry .mc2-stats strong{display:block;color:#ffdea7;font-size:24px}#meca-v2-registry .mc2-client{background:#122439;border:1px solid #526f8a;border-radius:10px;padding:13px;margin:10px 0}#meca-v2-registry .mc2-client>summary{cursor:pointer;color:#ffe0b6;font-size:16px;font-weight:750}#meca-v2-registry .mc2-search{padding:12px;margin:11px 0;border-radius:9px;background:#253c4c;border:1px solid #668299}#meca-v2-registry .mc2-search p{margin:8px 0;font-size:13px}#meca-v2-registry .mc2-proof{border:1px solid #d5a666;border-radius:9px;background:#0c1c2a;padding:14px;margin-top:12px;max-height:70vh;overflow:auto}#meca-v2-registry pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;background:#09131e;padding:12px;border-radius:6px;color:#e8f4ff}#meca-v2-registry a{color:#a1dbff}';
 root.append(css);
 const h=document.createElement('h2');h.textContent='Clients Mécascope 2.0 — toutes les recherches';
 const info=document.createElement('p');info.textContent='Fiches web et humaines liées, saisie du formulaire, résultats exacts du moteur, historiques de preuves et paiements. Les anciens dossiers restent affichés en dessous.';
 const tools=document.createElement('div');tools.className='mc2-tools';
 const filter=document.createElement('input');filter.type='search';filter.placeholder='Client, e-mail, téléphone, marque, modèle, pièce, référence…';filter.setAttribute('aria-label','Rechercher un dossier Mécascope 2.0');
 const refresh=document.createElement('button');refresh.textContent='Actualiser';refresh.type='button';tools.append(filter,refresh);
 const state=document.createElement('p');state.setAttribute('role','status');
 const stats=document.createElement('div');stats.className='mc2-stats';
 const cards=document.createElement('div');pane.append(h,info,tools,state,stats,cards);
 root.insertBefore(pane,root.children[1]||null);
 const el=(tag,val)=>{const a=document.createElement(tag);a.textContent=String(val??'');return a};
 const date=x=>x?new Date(x).toLocaleString('fr-FR'):'—';
 const euro=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(Number(n||0)/100);
 const api=async(action,other={})=>{
  const r=await fetch('/api/prix-piece',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...other})});
  const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.message||'Données 2.0 indisponibles');return data;
 };
 const json=(node,label,value)=>{
  const d=document.createElement('details');const sum=el('summary',label);sum.style.cssText='color:#ffdfaa;cursor:pointer;font-weight:800;margin:8px 0';
  d.append(sum,el('pre',JSON.stringify(value??{},null,2)));node.append(d);
 };
 let records=[];
 const showProof=async(item,btn,entry)=>{
  const previous=item.querySelector('.mc2-proof');if(previous){previous.remove();btn.textContent='Ouvrir la fiche et les résultats';return}
  btn.disabled=true;btn.textContent='Chargement…';
  const panel=document.createElement('div');panel.className='mc2-proof';
  try{
   const {dossier}=await api('auto-client-detail',{id:entry.id});if(!dossier)throw Error('Dossier introuvable');
   const history=Array.isArray(dossier.preuves)?dossier.preuves:[];
   const first=history.find(x=>x.phase==='depot')||history[0];
   const paymentContact=dossier.coordonnees_paiement;
   panel.append(el('h3',paymentContact?'Coordonnées renseignées au paiement':'Coordonnées et formulaire au lancement'));
   const details=document.createElement('dl');
   for(const [label,value] of [
    ['Nom',paymentContact?paymentContact.nom:first?.coordonnees?.nom??entry.nom],
    ...(paymentContact?[['Prénom',paymentContact.prenom]]:[]),
    ['E-mail',paymentContact?paymentContact.email:first?.coordonnees?.email??entry.email],
    ['Téléphone',paymentContact?paymentContact.telephone:first?.coordonnees?.telephone??entry.telephone]
   ]){
    const row=document.createElement('div');const dt=el('dt',label+' : ');const dd=el('dd',value||'Non renseigné');
    dt.style.cssText='display:inline;font-weight:700';dd.style.cssText='display:inline;margin:0;overflow-wrap:anywhere';
    row.append(dt,dd);details.append(row);
   }
   panel.append(details);

   if(first?.phase==='reprise_historique')panel.append(el('p','Attention : ancien dossier repris depuis la base. Les coordonnées correspondent à la fiche actuelle et ne constituent pas une photographie certifiée du jour du dépôt.'));
   json(panel,'Saisie et coordonnées archivées',first?{
     phase:first.phase,enregistre_le:first.enregistre_le,coordonnees:first.coordonnees,criteres:first.criteres
   }:{note:'Historique non disponible pour ce dossier'});
   json(panel,'Critères complets actuels',dossier.criteres);
   if(Number(dossier.criteres?.saisie_formulaire?.photoCount)>0)
    panel.append(el('p','Le formulaire indique '+dossier.criteres.saisie_formulaire.photoCount+' photo(s) sélectionnée(s). Les fichiers image ne sont pas encore archivés par le parcours web automatique.'));
   const p=Array.isArray(dossier.resultats?.pistes)?dossier.resultats.pistes:[];
   panel.append(el('h3','Résultats sauvegardés : '+p.length+' piste(s)'));
   if(!p.length)panel.append(el('p','Aucune piste enregistrée pour cette recherche.'));
   for(const hit of p){
    const row=document.createElement('div');row.style.cssText='border-top:1px solid #49657a;padding:9px 0';
    row.append(el('strong',String(hit.titre||hit.piece||'Annonce')+' · '+String(hit.pertinence_etoiles||'?')+' ★'));
    row.append(el('p',[hit.pays_annonce,hit.stock_declare,hit.prix_eur||hit.prix].filter(Boolean).join(' · ')));
    try{const u=new URL(String(hit.url||''));if(['https:','http:'].includes(u.protocol)){
     const a=document.createElement('a');a.textContent='Source de l’annonce';a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';row.append(a);
    }}catch{}
    json(row,'Données et vérifications de cette piste',hit);panel.append(row);
   }
   json(panel,'Résultats complets et preuves des fournisseurs',dossier.resultats);
   json(panel,'Paiements web',dossier.commandes);
   json(panel,'Paiement groupé et pièces supplémentaires',dossier.paniers);
   json(panel,'Chaque pièce complémentaire et ses résultats',dossier.complements);
   json(panel,'Liens fournisseurs validés manuellement',dossier.liens_verifies);
   json(panel,'Offres des recherches humaines',dossier.offres_humaines);
   json(panel,'Suivi recherche humaine',dossier.recherches_humaines);
   json(panel,'Journal chronologique des preuves',history);
  }catch(e){panel.append(el('p','Dossier non chargé : '+e.message))}
  item.append(panel);btn.disabled=false;btn.textContent='Masquer / afficher la fiche';
 };
 function render(){
  const q=filter.value.trim().toLocaleLowerCase('fr-FR');
  const matched=records.filter(r=>!q||[r.nom,r.email,r.telephone,r.id,r.criteres?.brand,r.criteres?.model,r.criteres?.part,r.criteres?.ref,r.criteres?.vin].some(x=>String(x||'').toLocaleLowerCase('fr-FR').includes(q)));
  const groups=new Map();
  for(const record of matched){const k=String(record.email||'').toLowerCase().trim()||String(record.telephone||'').replace(/\D/g,'')||String(record.utilisateur);
   if(!groups.has(k))groups.set(k,[]);groups.get(k).push(record)}
  stats.replaceChildren();for(const [name,n] of [
   ['Clients / visiteurs',groups.size],['Recherches',matched.length],
   ['Avec pistes',matched.filter(r=>Number(r.nombre_pistes)>0).length],
   ['Recherches humaines',matched.filter(r=>r.formule_humaine).length],
   ['Paiements web confirmés',matched.filter(r=>r.statut_paiement==='payee').length]
  ]){const b=document.createElement('div');b.append(el('small',name),el('strong',n));stats.append(b)}
  cards.replaceChildren();if(!matched.length){cards.append(el('p','Aucun dossier correspondant.'));return}
  for(const list of groups.values()){
   const client=list[0],d=document.createElement('details');d.className='mc2-client';
   d.append(el('summary',(client.nom||client.email||'Visiteur sans nom')+' — '+list.length+' recherche(s) · '+(client.email||client.telephone||'Coordonnées non complètes')));
   for(const r of list){
    const c=r.criteres||{},item=document.createElement('div');item.className='mc2-search';
    item.append(el('strong',(c.brand||'Véhicule')+' '+(c.model||'')+' — '+(c.part||'Pièce non indiquée')));
    item.append(el('p','ID : '+r.id+' · '+date(r.cree_le)+' · '+(r.formule_web==='monde_990'?'Web Monde 9,90 €':'Web France 4,90 €')+
      ' · '+r.statut+' · '+Number(r.nombre_pistes||0)+' piste(s)'));
    item.append(el('p','Paiement web : '+(r.statut_paiement||'non effectué')+(r.montant_web_centimes!=null?' · '+euro(r.montant_web_centimes):'')+
     (r.nombre_complements?' · '+r.nombre_complements+' complément(s)':'')+
     (r.formule_humaine?' · humaine '+r.formule_humaine+' : '+r.statut_humain:'')));
    const btn=document.createElement('button');btn.type='button';btn.textContent='Ouvrir la fiche et les résultats';btn.onclick=()=>showProof(item,btn,r);
    item.append(btn);d.append(item);
   }cards.append(d);
  }
  state.textContent=records.length+' recherche(s) Mécascope 2.0 chargée(s).';
 }
 async function load(){
  refresh.disabled=true;state.textContent='Chargement du registre Mécascope 2.0…';
  try{const result=await api('auto-client-list',{limit:500});records=Array.isArray(result.recherches)?result.recherches:[];render()}
  catch(e){state.textContent='Impossible de charger le registre 2.0 : '+e.message;cards.replaceChildren()}
  finally{refresh.disabled=false}
 }
 filter.oninput=render;refresh.onclick=load;await load();
};
