'use strict';
(()=>{
 const fmt=new Intl.NumberFormat('fr-FR');
 function format(n){return fmt.format(n)}
 async function load(days){
  const r=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'stats_demandes_types',jours:days})});
  const data=await r.json().catch(()=>({}));
  if(!r.ok||!Array.isArray(data.journal))throw Error(data.message||'Répartition des demandes indisponible.');
  return data;
 }
 function total(rows,key){const measured=rows.filter(r=>Number.isSafeInteger(r?.[key])&&r[key]>=0);return measured.length?measured.reduce((a,r)=>a+r[key],0):null;}
 function make(tag,content,cls){const node=document.createElement(tag);if(content)node.textContent=content;if(cls)node.className=cls;return node;}
 function mount(main,call,mode){
  const anchor=mode==='home'?main.querySelector('.metrics.six')||main.querySelector('h1'):mode==='stats'?main.querySelector('.meca-stats-shortcuts'):main.querySelector('#list-content');
  if(!anchor||main.querySelector('#meca-intake-overview'))return;
  const panel=make('section',null,'meca-intake-overview');panel.id='meca-intake-overview';
  const heading=make('h2','Demandes de recherche');
  const subtitle=make('p','Dossiers déposés, clôturés ou non · heure de Paris.','muted');
  const cards=make('div',null,'meca-intake-overview__grid');
  const state=make('small',null,'muted');
  state.setAttribute('role','status');
  panel.append(heading,subtitle,cards,state);anchor.before(panel);
  const fields={};
  for(const [kind,title,key] of [['part','Recherche de pièces','demandes_pieces'],['vehicle','Recherche de véhicules','demandes_vehicules']]){
   const card=make('article',null,'meca-intake-tile');card.dataset.intakeKind=kind;
   const h=make('h3',title),dl=make('dl',null,'meca-intake-tile__counts');
   const go=make(mode==='list'?'button':'a','Voir les demandes','btn dark small');
   if(mode!=='list')go.href='#/admin/demandes?kind='+kind;
   else{go.type='button';go.onclick=()=>{const select=main.querySelector('.meca-demandes-toolbar select[data-intake-filter]');if(select){select.value=kind;select.dispatchEvent(new Event('change'));select.scrollIntoView({block:'nearest'});}}}
   fields[kind]=[key,...['Aujourd’hui','7 jours','30 jours'].map(l=>{const cell=make('div'),value=make('dd','—');cell.append(make('dt',l),value);dl.append(cell);return value;})];
   card.append(h,dl,go);cards.append(card);
  }
  async function refresh(){
   try{
    const data=await call({action:'stats_demandes_types',jours:30});
    if(!Array.isArray(data?.journal))throw Error();
    const rows=data.journal;
    for(const [key,a,b,c] of Object.values(fields)){
     for(const [node,subset] of [[a,rows.filter(r=>r.jour===data.aujourdhui)],[b,rows.slice(-7)],[c,rows]]){
      const n=total(subset,key);node.textContent=n===null?'—':format(n);
     }
    }
    state.textContent='';
   }catch{state.textContent='Répartition momentanément indisponible. Les demandes restent accessibles.';}
  }
  void refresh();
 }
 window.mecaIntakeDashboard={mount,load,total};
})();
