'use strict';
/* Statistiques pièces – données agrégées anonymisées, aucun contact client exposé ici. */
window.mecaAdminStatistiquesPieces=async function(main){
 const root=main.querySelector('#meca-pieces-stats-root');if(!root)return;
 root.replaceChildren();
 const css=document.createElement('style');css.textContent=`
 .mp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:20px}
 .mp-kpi{padding:17px;border-radius:12px;border:1px solid #587289;background:#1a3043}
 .mp-kpi small{display:block;color:#ccdae7;font-size:12px;line-height:1.45}
 .mp-kpi strong{display:block;color:#ffcc91;font-size:26px;margin-top:8px}
 .mp-panel{background:#172633;border:1px solid #50697e;border-radius:12px;padding:17px;margin:17px 0}
 .mp-panel h2{color:#ffd69c;margin:0 0 11px;font-size:19px}
 .mp-tablewrap{overflow:auto;max-height:70vh}
 .mp-table{border-collapse:collapse;width:100%;min-width:760px;font-size:13px}
 .mp-table th,.mp-table td{text-align:left;padding:11px 9px;border-bottom:1px solid #38556c}
 .mp-table th{color:#ffcf91;position:sticky;top:0;background:#20384e;z-index:1}
 .mp-table td{color:#e8f0f7}
 .mp-table td:nth-child(n+2):nth-child(-n+6){white-space:nowrap}
 .mp-input{width:min(100%,480px);box-sizing:border-box;padding:12px;border:1px solid #7894aa;border-radius:9px;background:#0e1b29;color:#fff;margin-bottom:14px}
 .mp-muted{color:#afc3d1;font-size:12px;line-height:1.55}
 .mp-status-good{color:#94e4af}.mp-status-weak{color:#ffb5a3}
 `;root.append(css);
 const heading=document.createElement('p');heading.className='mp-muted';heading.textContent='Demandes depuis la mise en service du moteur. Une recherche peut avoir plusieurs pistes : « avec pistes » ne signifie pas que la pièce a été achetée ni que sa compatibilité est garantie. Les tests techniques nommés et les recherches du propriétaire sont écartés.';
 root.append(heading);
 const grid=document.createElement('div');grid.className='mp-grid';root.append(grid);
 const panel=document.createElement('section');panel.className='mp-panel';root.append(panel);
 const title=document.createElement('h2');title.textContent='Pièces les plus recherchées';panel.append(title);
 const search=document.createElement('input');search.type='search';search.className='mp-input';search.placeholder='Filtrer par pièce ou marque…';search.setAttribute('aria-label','Rechercher un type de pièce');panel.append(search);
 const sub=document.createElement('p');sub.className='mp-muted';panel.append(sub);
 const tablewrap=document.createElement('div');tablewrap.className='mp-tablewrap';
 const table=document.createElement('table');table.className='mp-table';tablewrap.append(table);panel.append(tablewrap);
 const recentPanel=document.createElement('section');recentPanel.className='mp-panel';root.append(recentPanel);
 const recentTitle=document.createElement('h2');recentTitle.textContent='Dernières demandes de pièces (sans identité)';recentPanel.append(recentTitle);
 const recentTableWrap=document.createElement('div');recentTableWrap.className='mp-tablewrap';recentPanel.append(recentTableWrap);
 const status=document.createElement('p');status.className='mp-muted';status.setAttribute('role','status');root.append(status);
 const addCell=(tr,value,tag='td')=>{const el=document.createElement(tag);el.textContent=String(value??'—');tr.append(el);return el};
 const makeTable=(el,labels,records)=>{
   el.replaceChildren();const head=document.createElement('thead'),hr=document.createElement('tr');labels.forEach(t=>addCell(hr,t,'th'));head.append(hr);el.append(head);
   const body=document.createElement('tbody');records.forEach(vals=>{const tr=document.createElement('tr');vals.forEach(v=>addCell(tr,v));body.append(tr)});el.append(body);
 };
 const response=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'pieces_stats'})});
 const result=await response.json().catch(()=>({}));if(!response.ok)throw Error(result.message||'Statistiques indisponibles');
 if(!root.isConnected)return;
 const total=Number(result.recherches||0),withHits=Number(result.avec_pistes||0);
 const cards=[
  ['Recherches de pièces',total],
  ['Types de pièces distincts',Number(result.types_pieces||0)],
  ['Recherches sur 30 jours',Number(result.recherches_30j||0)],
  ['Avec au moins une piste',withHits],
  ['Sans aucune piste',Number(result.sans_pistes||0)],
  ['Recherches en cours',Number(result.en_cours||0)],
  ['Taux avec pistes',total?(100*withHits/total).toFixed(1)+' %':'—']
 ];
 cards.forEach(([label,value])=>{const b=document.createElement('div');b.className='mp-kpi';const l=document.createElement('small');l.textContent=label;const n=document.createElement('strong');n.textContent=value;b.append(l,n);grid.append(b)});
 const parts=Array.isArray(result.pieces)?result.pieces:[];
 const recent=Array.isArray(result.recherches_recentes)?result.recherches_recentes:[];
 const frDate=x=>x?new Date(x).toLocaleDateString('fr-FR'):'—';
 function render(){
  const q=search.value.trim().toLocaleLowerCase('fr-FR');
  const matched=parts.filter(p=>!q||[p.piece,...(p.marques||[])].join(' ').toLocaleLowerCase('fr-FR').includes(q));
  sub.textContent=matched.length+' type(s) de pièces · classés par nombre de recherches (toutes périodes).';
  makeTable(table,['Pièce recherchée','Demandes','30 jours','Avec pistes','Sans piste','En cours','Marques fréquentes','Dernière demande'],matched.map(p=>[
   p.piece,p.demandes,p.demandes_30j,p.avec_pistes,p.sans_pistes,p.en_cours,(p.marques||[]).filter(Boolean).join(', ')||'—',frDate(p.derniere_recherche)
  ]));
 }
 search.addEventListener('input',render);render();
 const recentTable=document.createElement('table');recentTable.className='mp-table';recentTableWrap.append(recentTable);
 makeTable(recentTable,['Date','Pièce','Marque','Modèle','État du moteur','Pistes'],recent.map(p=>[
   frDate(p.date),p.piece,p.marque||'—',p.modele||'—',p.statut,p.avec_pistes?'Oui':'Non'
 ]));
 status.textContent='Données enregistrées automatiquement à chaque recherche lancée, même sans création de compte ou paiement. Les coordonnées restent uniquement dans le fichier clients si elles ont été fournies.';
};