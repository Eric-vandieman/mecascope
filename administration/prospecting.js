(()=>{
 const route='/admin/prospection';
 window.mecaProspectionRoute=route;
 window.mecaProspectionPage='<main><div class="pagehead"><h1>Prospection commerciale</h1><p class="muted">Veilles commerciales et recherches de véhicules · France</p></div><div id="meca-prospection" class="panel"></div></main>';
 const api=async(action,extra={})=>{
  const r=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra})});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.message||'Prospection indisponible');return d;
 };
 const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n};
 const btn=(txt,fn)=>{const b=el('button',txt,'btn');b.type='button';b.onclick=fn;return b};
 const age=v=>{const m=Math.max(0,Math.floor((Date.now()-Date.parse(v))/60000));return m<60?m+' min':Math.floor(m/60)+' h'};
 async function renderTouran(host,focused){
  const panel=el('section');panel.style.cssText='border:1px solid #536173;border-radius:12px;padding:16px;margin:0 0 22px;overflow-wrap:anywhere';
  const heading=el('h2','🚗 Veille Touran 7 places – Limoges');heading.style.marginTop='0';
  const criteria=el('p','Touran restylé 2010–2015 · 2.0 TDI 140 ch · 7 places · boîte manuelle · moins de 200 000 km · sans cuir · toutes couleurs sauf blanc · budget 7 500 €, annonces jusqu’à 8 500 € négociables · France entière · hors Leboncoin et enchères.','muted');
  const note=el('p','Contrôle horaire : annonces publiques, résultats vérifiés selon les informations disponibles. Les pistes incomplètes sont séparées des correspondances confirmées. La disponibilité réelle reste à vérifier auprès du vendeur.','muted');
  const bar=el('div');bar.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap';
  const status=el('p','Chargement de la veille…');status.setAttribute('role','status');
  const counts=el('div');counts.style.cssText='display:flex;gap:10px;flex-wrap:wrap;margin:15px 0';
  const list=el('div'),select=el('select');
  for(const [v,t] of [['new','Nouvelles pistes'],['confirmed','Correspondances confirmées'],['review','À vérifier'],['seen','Consultées'],['ignored','Ignorées'],['all','Toutes']]){const o=el('option',t);o.value=v;select.append(o)}
  if(focused)select.value='all';
  let active=true,loading=false;
  const toggle=btn('Pause',async()=>{if(loading)return;try{loading=true;toggle.disabled=true;await api('touran_watch_toggle',{status:active?'paused':'active'});}catch(e){status.textContent=e.message;}finally{loading=false;toggle.disabled=false;}await load();});
  const refresh=btn('Actualiser',()=>load());
  bar.append(toggle,refresh,select);
  panel.append(heading,criteria,note,bar,status,counts,list);host.append(panel);
  const fmt=v=>v==null?'Non précisé':Number(v).toLocaleString('fr-FR');
  async function load(){
   try{
    const d=await api('touran_watch_list');if(!panel.isConnected)return;
    active=d.enabled===true;toggle.textContent=active?'Mettre en pause':'Réactiver la veille';
    const last=d.runs?.[0];status.textContent=(active?'Veille active · toutes les heures':'Veille en pause')+' · '+(last?'Dernier contrôle : '+new Date(last.checked_at).toLocaleString('fr-FR')+(last.error?' · Erreur : '+last.error:' · '+(last.added||0)+' nouvelle(s) piste(s)'):'Aucun contrôle enregistré');
    counts.replaceChildren();
    for(const [k,l,color] of [['new','Nouvelles pistes','#214d79'],['confirmed','Confirmées','#164d3a'],['review','À vérifier','#75352a']]){
     const card=el('div');card.style.cssText='background:'+color+';color:white;padding:13px;border-radius:10px;min-width:130px;flex:1';card.append(el('strong',String(d.counts?.[k]||0)),el('div',l));counts.append(card);
    }
    const rows=(d.items||[]).filter(x=>select.value==='all'||(select.value==='confirmed'||select.value==='review'?x.quality===select.value&&x.status==='new':x.status===select.value));
    list.replaceChildren();if(!rows.length)list.append(el('p','Aucune annonce dans cette catégorie.','muted'));
    for(const x of rows){
     const card=el('article');card.style.cssText='border:1px solid #536173;border-radius:11px;padding:14px;margin:10px 0';
     if(x.id===focused){card.id='touran-'+x.id;card.style.border='2px solid #ffb756';}
     card.append(el('h3',x.title),el('p',(x.quality==='confirmed'?'✓ Critères affichés confirmés':'⚠ Critères à vérifier')+' · '+x.location+(x.distance_km!=null?' · '+fmt(x.distance_km)+' km de Limoges':''),'muted'),el('p',fmt(x.price)+' € · '+fmt(x.year)+' · '+fmt(x.mileage)+' km'+(Number(x.price)>7500?' · Négociation nécessaire':'')),el('p',[x.seats?x.seats+' places':'Places à vérifier',x.gearbox||'Boîte à vérifier',x.color||'Couleur à vérifier',x.upholstery?x.upholstery.replaceAll('_',' '):'Sellerie à vérifier'].join(' · '),'muted'),el('p',x.evidence));
     const actions=el('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px';
     try{const u=new URL(x.url);if(u.protocol==='https:'){const link=el('a','Ouvrir l’annonce','btn');link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';actions.append(link)}}catch{}
     for(const [v,l] of [['seen','Marquer consultée'],['ignored','Ignorer'],['new','Réouvrir']])if(v!==x.status)actions.append(btn(l,async()=>{try{await api('touran_watch_status',{id:x.id,status:v});await load();badge()}catch(e){status.textContent=e.message}}));
     card.append(actions);list.append(card);
    }
    if(focused)document.getElementById('touran-'+focused)?.scrollIntoView({block:'center',behavior:'smooth'});
   }catch(e){status.textContent=e.message;}
  }
  select.onchange=()=>load();await load();
 }
 let timer;
 async function badge(){
  const link=document.querySelector('.side a[href="#'+route+'"]');if(!link)return;
  try{const [p,t]=await Promise.allSettled([api('prospecting_list'),api('touran_watch_list')]);const total=(p.value?.counts?.new||0)+(t.value?.counts?.new||0);let b=link.querySelector('.prospection-badge');if(!b){b=el('span','','prospection-badge');b.style.cssText='margin-left:7px;background:#ffb756;color:#17212a;border-radius:20px;padding:2px 7px;font-size:12px;font-weight:bold';link.append(b)}b.textContent=String(total);b.hidden=!total}catch{}
 }
 window.mecaInstallProspection=layout=>{
  layout.pages[route]=window.mecaProspectionPage;
  const nav=el('a');nav.href='#'+route;nav.append(el('span','🔎','mark'),el('span','Prospection commerciale','side-label'));
  const anchor=document.querySelector('.side a[href="#/admin/formulaire"]');if(anchor)anchor.after(nav);else document.querySelector('.side')?.append(nav);
  clearInterval(timer);timer=setInterval(()=>{if(document.visibilityState==='visible')badge()},30000);badge();
 };
 window.mecaProspection=async main=>{
  const host=main.querySelector('#meca-prospection');if(!host)return;
  const params=new URLSearchParams(location.hash.split('?')[1]||'');const focused=params.get('prospect');await renderTouran(host,params.get('touran'));host.append(el('h2','🔎 Prospection de nouveaux clients'));
  let filter=focused?'all':'new',busy=false;
  const toolbar=el('div');toolbar.style.cssText='display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px';
  const notice=el('p','Recherche horaire sur le web public indexé. La date du moteur est indicative : vérifier la publication originale avant de contacter. Facebook : uniquement publications publiques indexées, couverture non exhaustive.','muted');
  const status=el('p','Chargement…');status.setAttribute('role','status');
  const counts=el('div');counts.style.cssText='display:flex;gap:10px;flex-wrap:wrap;margin:15px 0';
  const list=el('div');
  const select=el('select');for(const [v,t] of [['new','Nouveaux'],['contacted','Contactés'],['ignored','Ignorés'],['converted','Convertis (manuel)'],['all','Tous']]){const o=el('option',t);o.value=v;select.append(o)}
  select.value=filter;
  const reload=btn('Actualiser',()=>load());
  const run=btn('Lancer une recherche',async()=>{if(busy)return;busy=true;run.disabled=true;status.textContent='Recherche en cours…';try{const d=await api('prospecting_scan');await load();if(d.skipped)status.textContent=d.message;}catch(e){status.textContent=e.message;}finally{busy=false;run.disabled=false;}});
  toolbar.append(run,reload,select);host.append(notice,toolbar,status,counts,list);
  select.onchange=()=>{filter=select.value;load()};
  async function load(){
   try{
    const d=await api('prospecting_list');if(!host.isConnected)return;
    const c=d.counts||{};counts.replaceChildren();
    for(const [k,l,color] of [['new','Nouveaux','#164d3a'],['recent','Indexés depuis moins d’une heure','#75352a'],['contacted','Contactés','#214d79'],['converted','Convertis','#583780']]){
     const card=el('div');card.style.cssText='background:'+color+';color:white;padding:13px;border-radius:10px;min-width:130px;flex:1';card.append(el('strong',String(c[k]||0)),el('div',l));counts.append(card);
    }
    const last=d.last_run;status.textContent=last?'Dernière recherche : '+new Date(last.started_at).toLocaleString('fr-FR')+' · '+(last.error?'Erreur : '+last.error:last.finished_at?'Terminée':'En cours'):'Aucun contrôle enregistré.';
    list.replaceChildren();const rows=(d.items||[]).filter(x=>filter==='all'||x.status===filter);
    if(!rows.length)list.append(el('p','Aucune piste dans cette catégorie.','muted'));
    for(const x of rows){
     const card=el('article');card.style.cssText='border:1px solid #536173;border-radius:11px;padding:14px;margin:10px 0;overflow-wrap:anywhere';
     if(x.id===focused){card.style.border='2px solid #ffb756';card.id='prospect-'+x.id;}
     card.append(el('h3',x.title),el('p',x.source+' · Date indexée : '+age(x.indexed_at)+' · '+(x.budget||'Budget non précisé'),'muted'),el('p',x.excerpt));
     const actions=el('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:8px';
     try{const u=new URL(x.url);if(u.protocol==='https:'){const link=el('a','Ouvrir la publication','btn');link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';actions.append(link)}}catch{}
     actions.append(btn('Copier mon message',async()=>{try{await navigator.clipboard.writeText('Bonjour, j’ai vu votre recherche de véhicule. Je suis Eric de Mécascope, spécialisé dans la recherche automobile. Si votre recherche est toujours en cours, je serais ravi de vous accompagner. Bonne journée !');status.textContent='Message copié.'}catch{status.textContent='Copie indisponible.'}}));
     for(const [v,l] of [['contacted','Contacté'],['ignored','Ignorer'],['converted','Converti manuellement'],['new','Réouvrir']])if(v!==x.status)actions.append(btn(l,async()=>{try{await api('prospecting_status',{id:x.id,status:v});await load()}catch(e){status.textContent=e.message}}));
     card.append(actions);list.append(card);
    }
    badge();
    if(focused)document.getElementById('prospect-'+focused)?.scrollIntoView({block:'center',behavior:'smooth'});
   }catch(e){status.textContent=e.message}
  }
  await load();
 };
})();