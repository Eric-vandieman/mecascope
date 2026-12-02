'use strict';
/* Les nouvelles demandes Mécascope 2.0 sont choisies par le client.
   Ce module ne permet ni proposition de formule, ni envoi de devis historique. */
window.mecaAdminDemandesV2=async function(main){
 const root=main.querySelector('#meca-demandes-v2');if(!root)return;
 const css=document.createElement('style');css.textContent=`
 .md2-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:17px 0}
 .md2-tile{background:#1b3447;border:1px solid #5b7c94;border-radius:12px;padding:17px}
 .md2-tile small{display:block;color:#d1dce5;line-height:1.5}.md2-tile strong{display:block;font-size:26px;margin-top:8px;color:#ffd9a3}
 .md2-section{margin:18px 0;padding:19px;border:1px solid #617c91;border-radius:13px;background:#172a38}
 .md2-section h2{color:#ffd7a4;font-size:19px;margin:0 0 12px}
 .md2-bar{display:flex;flex-wrap:wrap;gap:12px;margin:13px 0}
 .md2-bar input,.md2-bar select{background:#0d1d2b;color:#fff;border:1px solid #8099ad;border-radius:9px;padding:11px;min-width:170px;max-width:100%}
 .md2-list{display:grid;gap:10px;max-height:70vh;overflow:auto}
 .md2-entry{background:#21384a;border:1px solid #526f84;border-radius:10px;padding:14px}
 .md2-entry h3{margin:0 0 6px;font-size:16px;color:#ffe0b5;overflow-wrap:anywhere}
 .md2-muted{font-size:13px;color:#c6d6e0;line-height:1.6;margin:5px 0}
 .md2-actions{display:flex;gap:12px;flex-wrap:wrap;margin:15px 0}
 .md2-actions a{padding:11px 14px;border:1px solid #cf9c5e;border-radius:8px;background:#3d301f;color:#ffe0b6;font-weight:700;text-decoration:none}
 .md2-actions button{padding:10px 15px;border:1px solid #87a7bf;border-radius:9px;background:#20384d;color:white;cursor:pointer}
 `;root.replaceChildren(css);
 const intro=document.createElement('p');intro.className='md2-muted';
 intro.textContent='Mécascope 2.0 : le client choisit lui-même sa recherche. Ici, vous consultez les résultats, les paiements et les recherches humaines à traiter. Aucune formule ni proposition de devis à envoyer depuis ce tableau.';
 root.append(intro);
 const actions=document.createElement('div');actions.className='md2-actions';
 const open=document.createElement('a');open.href='/recherches-autonomes.html';open.textContent='Gérer les recherches et vérifier les pièces trouvées';
 const old=document.createElement('a');old.href='#/admin/clients';old.textContent='Consulter les dossiers historiques dans Clients';
 const reload=document.createElement('button');reload.type='button';reload.textContent='Actualiser';
 actions.append(open,old,reload);root.append(actions);
 const metrics=document.createElement('div');metrics.className='md2-tiles';root.append(metrics);
 const humanSection=document.createElement('section');humanSection.className='md2-section';
 const humanTitle=document.createElement('h2');humanTitle.textContent='Recherches humaines demandées par les clients';
 const humanList=document.createElement('div');humanList.className='md2-list';humanSection.append(humanTitle,humanList);
 root.append(humanSection);
 const webSection=document.createElement('section');webSection.className='md2-section';
 const webTitle=document.createElement('h2');webTitle.textContent='Recherches web automatiques';
 const filter=document.createElement('input');filter.type='search';filter.placeholder='Pièce, marque, modèle, référence…';filter.setAttribute('aria-label','Rechercher parmi les recherches web');
 const statusFilter=document.createElement('select');statusFilter.setAttribute('aria-label','Filtrer les résultats');for(const [v,t] of [['all','Tous les résultats'],['found','Avec pistes'],['missing','Sans pistes'],['pending','En cours']]){const op=document.createElement('option');op.value=v;op.textContent=t;statusFilter.append(op)}
 const bar=document.createElement('div');bar.className='md2-bar';bar.append(filter,statusFilter);
 const webList=document.createElement('div');webList.className='md2-list';webSection.append(webTitle,bar,webList);root.append(webSection);
 const status=document.createElement('p');status.className='md2-muted';status.setAttribute('role','status');root.append(status);
 const add=(parent,tag,value,cls)=>{const e=document.createElement(tag);e.textContent=String(value??'');if(cls)e.className=cls;parent.append(e);return e};
 const fmt=x=>x?new Date(x).toLocaleString('fr-FR'):'—';
 const euros=n=>(Number(n||0)/100).toLocaleString('fr-FR',{style:'currency',currency:'EUR'});
 let results=[],human=[];
 function renderWeb(){
  const q=filter.value.trim().toLocaleLowerCase('fr-FR'),mode=statusFilter.value;
  const subset=results.filter(item=>{
   const d=item.criteres||{},p=Array.isArray(item.pistes)?item.pistes:[];
   const found=p.length>0;
   const pending=!['terminee','echouee','erreur'].includes(String(item.statut||'').toLowerCase());
   if(mode==='found'&&!found||mode==='missing'&&(found||pending)||mode==='pending'&&!pending)return false;
   return !q||[d.brand,d.model,d.part,d.ref,d.vin].some(x=>String(x||'').toLocaleLowerCase('fr-FR').includes(q));
  });
  webList.replaceChildren();
  if(!subset.length)add(webList,'p','Aucune recherche correspondant aux filtres.','md2-muted');
  for(const item of subset.slice(0,200)){
   const d=item.criteres||{},p=Array.isArray(item.pistes)?item.pistes:[];
   const el=document.createElement('article');el.className='md2-entry';
   add(el,'h3',[d.brand,d.model,d.part].filter(Boolean).join(' · ')||'Recherche de pièce');
   add(el,'p',fmt(item.date_recherche||item.cree_le)+' · '+(item.statut||'Statut inconnu')+' · '+p.length+' piste(s)','md2-muted');
   add(el,'p','Référence : '+(d.ref||d.vin||'non fournie')+' · '+(item.commande_statut||'Sans commande confirmée'),'md2-muted');
   webList.append(el);
  }
  status.textContent=subset.length+' recherche(s) web affichée(s).';
 }
 async function load(){
  reload.disabled=true;status.textContent='Chargement des données Mécascope 2.0…';
  try{
   const response=await fetch('/api/prix-piece',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'auto-list'})});
   const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.message||'Recherche indisponible');
   results=Array.isArray(data.recherches)?data.recherches:[];
   human=Array.isArray(data.recherches_humaines)?data.recherches_humaines:[];
   const kpis=[['Recherches web',results.length],['Avec au moins une piste',results.filter(x=>Array.isArray(x.pistes)&&x.pistes.length>0).length],['Recherches humaines',human.length],['Humaines à traiter',human.filter(x=>['a_traiter','en_cours','resultat_a_verifier'].includes(x.statut)).length]];
   metrics.replaceChildren();for(const [label,value] of kpis){const box=document.createElement('div');box.className='md2-tile';add(box,'small',label);add(box,'strong',value);metrics.append(box)}
   humanList.replaceChildren();
   if(!human.length)add(humanList,'p','Aucune recherche humaine 2.0 enregistrée.','md2-muted');
   for(const h of human.slice(0,100)){
    const d=h.criteres||{},el=document.createElement('article');el.className='md2-entry';
    add(el,'h3',[d.brand,d.model,d.part].filter(Boolean).join(' · ')||'Recherche humaine');
    const chosen=h.formule==='expert'?'Investigation Expert':h.formule==='ciblee'?'Recherche humaine ciblée':(h.formule||'Formule choisie par le client');
    add(el,'p','Choix du client : '+chosen+(Number.isInteger(h.montant_centimes)?' · '+euros(h.montant_centimes):'')+' · '+(h.statut||'À traiter'),'md2-muted');
    add(el,'p',fmt(h.cree_le)+' · '+(d.zone||'Zone non renseignée'),'md2-muted');
    humanList.append(el);
   }
   renderWeb();
  }catch(e){status.textContent='Impossible de charger les demandes 2.0 : '+e.message}
  finally{reload.disabled=false}
 }
 reload.onclick=load;filter.oninput=renderWeb;statusFilter.onchange=renderWeb;await load();
};