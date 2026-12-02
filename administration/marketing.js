'use strict';
window.mecaAdminMarketing=async function(main){
 const root=main.querySelector('#meca-marketing-root');if(!root)return;
 const css=document.createElement('style');css.textContent='.mark-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}.mark-stat,.mark-panel{background:#1b3042;border:1px solid #58748b;border-radius:12px;padding:17px;margin:12px 0}.mark-stat strong{display:block;color:#ffce93;font-size:26px;margin-top:8px}.mark-panel h2{color:#ffdcac}.mark-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}.mark-form label{display:flex;flex-direction:column;gap:7px}.mark-form input,.mark-form textarea,.mark-form select,.mark-filter{background:#0d1d2c;color:white;border:1px solid #7899b3;border-radius:8px;padding:11px;width:100%;box-sizing:border-box;font:inherit}.mark-form textarea{min-height:180px;resize:vertical}.mark-wide{grid-column:1/-1}.mark-actions{display:flex;flex-wrap:wrap;gap:10px;margin:15px 0}.mark-button{border:1px solid #cfa47a;border-radius:8px;background:#d79b50;color:#192637;padding:11px 14px;cursor:pointer;font-weight:700}.mark-button:disabled{opacity:.5}.mark-secondary{background:#2b455b;color:#eff6fc}.mark-table-wrap{max-height:420px;overflow:auto}.mark-table{width:100%;min-width:650px;border-collapse:collapse;font-size:13px}.mark-table th,.mark-table td{padding:10px;border-bottom:1px solid #435c70;text-align:left}.mark-table th{color:#ffdcac;background:#263f53;position:sticky;top:0}.mark-muted{color:#c4d2df;font-size:13px;line-height:1.55}.mark-preview{background:#f5f7fa;color:#172734;border-radius:10px;padding:23px;max-width:640px;white-space:pre-wrap}';
 root.replaceChildren(css);
 const node=(type,value,cls)=>{const a=document.createElement(type);if(value!==undefined&&value!==null)a.textContent=String(value);if(cls)a.className=cls;return a};
 root.append(node('p','Centralisez les coordonnées recueillies sur Mécascope, préparez vos campagnes et envoyez uniquement aux personnes ayant accepté la publicité par e-mail.','mark-muted'));
 const stats=node('div',null,'mark-grid');root.append(stats);
 const studio=node('section',null,'mark-panel');studio.append(node('h2','Créer une campagne'));root.append(studio);
 const form=node('div',null,'mark-form');studio.append(form);
 function field(title,tag,wide){
  const l=node('label');l.append(node('span',title));const e=document.createElement(tag);l.append(e);if(wide)l.classList.add('mark-wide');form.append(l);return e;
 }
 const name=field('Nom interne','input'),type=field('Modèle d’e-mail','select'),subject=field('Objet','input',true),message=field('Contenu du message','textarea',true);
 subject.maxLength=160;message.maxLength=12000;message.rows=9;
 const templates=[
  ['presentation','Présentation de Mécascope','Mécascope : la pièce introuvable, nous la cherchons','Bonjour,\n\nBesoin de retrouver une pièce difficile à identifier ? Mécascope vous accompagne dans vos recherches de références et de fournisseurs.\n\nDécouvrez notre service sur mécascope.fr.\n\nL’équipe Mécascope'],
  ['nouveaute','Nouveautés du moteur','Découvrez les nouveautés de Mécascope','Bonjour,\n\nNotre moteur de recherche de pièces détachées évolue régulièrement. Découvrez les nouveautés sur mécascope.fr.\n\nL’équipe Mécascope'],
  ['conseils','Conseils et astuces','Bien identifier la référence de votre pièce','Bonjour,\n\nAvant votre recherche, relevez si possible la référence OEM, le VIN, la marque et le modèle. Cela aide à retrouver la bonne pièce et à éviter les incompatibilités.\n\nL’équipe Mécascope'],
  ['libre','Campagne personnalisée','','']
 ];
 for(const item of templates){const o=node('option',item[1]);o.value=item[0];type.append(o)}
 const changeTemplate=()=>{const t=templates.find(x=>x[0]===type.value);if(!t)return;subject.value=t[2];message.value=t[3];name.value=t[1]};type.onchange=changeTemplate;changeTemplate();
 studio.append(node('p','L’identité Mécascope et le lien de désinscription sont ajoutés automatiquement. Enregistrer un brouillon n’envoie rien.','mark-muted'));
 const actions=node('div',null,'mark-actions');studio.append(actions);
 const button=(label,fn,secondary)=>{const b=node('button',label,'mark-button'+(secondary?' mark-secondary':''));b.type='button';b.onclick=fn;actions.append(b);return b};
 const preview=node('div');studio.append(preview);
 const feedback=node('p','', 'mark-muted');feedback.setAttribute('role','status');studio.append(feedback);
 const campaignsPanel=node('section',null,'mark-panel');campaignsPanel.append(node('h2','Campagnes Resend'));root.append(campaignsPanel);
 const campList=node('div');campaignsPanel.append(campList);
 const contactsPanel=node('section',null,'mark-panel');contactsPanel.append(node('h2','Base des adresses e-mail'));contactsPanel.append(node('p','Les coordonnées obtenues pour le suivi des dossiers sont affichées, mais ne sont pas automatiquement utilisables pour la prospection.','mark-muted'));root.append(contactsPanel);
 const filters=node('div',null,'mark-actions');contactsPanel.append(filters);
 const search=node('input');search.type='search';search.placeholder='Rechercher un nom, e-mail ou téléphone';search.className='mark-filter';search.style.maxWidth='400px';
 const filter=node('select');filter.className='mark-filter';filter.style.maxWidth='225px';
 for(const [v,t] of [['all','Tous les contacts'],['yes','Marketing autorisé'],['no','Sans accord marketing']]){const o=node('option',t);o.value=v;filter.append(o)}
 filters.append(search,filter);
 const prev=node('button','Précédent','mark-button mark-secondary'),next=node('button','Suivant','mark-button mark-secondary');prev.type=next.type='button';filters.append(prev,next);
 const pageStatus=node('p','','mark-muted');contactsPanel.append(pageStatus);
 const wrap=node('div',null,'mark-table-wrap'),table=node('table',null,'mark-table');wrap.append(table);contactsPanel.append(wrap);
 let contacts=[],campaigns=[],page=0;const limit=20;
 async function api(action,extra={}){
  const r=await fetch('/api/marketing',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra})});
  const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.message||'Service marketing indisponible');return data;
 }
 function renderStats(data){
  stats.replaceChildren();for(const [label,val] of [['Adresses distinctes',data.contacts||0],['Consentements marketing',data.consentants||0],['Sans consentement',data.sans_consentement||0],['Campagnes Resend',campaigns.length]]){
   const el=node('div',null,'mark-stat');el.append(node('small',label),node('strong',val));stats.append(el);
  }
 }
 function renderContacts(){
  const q=search.value.trim().toLowerCase();
  const match=contacts.filter(c=>(filter.value==='all'||(filter.value==='yes')===c.consentement)&&(!q||[c.nom,c.email,c.telephone,...(c.sources||[])].join(' ').toLowerCase().includes(q)));
  const pages=Math.max(1,Math.ceil(match.length/limit));page=Math.max(0,Math.min(page,pages-1));
  pageStatus.textContent=match.length+' contact(s) · page '+(page+1)+'/'+pages;
  prev.disabled=page===0;next.disabled=page>=pages-1;table.replaceChildren();
  const hr=node('tr');for(const label of ['Nom','E-mail','Téléphone','Source','Marketing'])hr.append(node('th',label));
  const head=node('thead');head.append(hr);table.append(head);
  const tbody=node('tbody');
  for(const c of match.slice(page*limit,(page+1)*limit)){
   const row=node('tr');for(const v of [c.nom||'—',c.email,c.telephone||'—',(c.sources||[]).join(', '),c.consentement?'Autorisé':'Non autorisé'])row.append(node('td',v));tbody.append(row)
  }table.append(tbody);
 }
 function renderCampaigns(){
  campList.replaceChildren();
  if(!campaigns.length){campList.append(node('p','Aucun brouillon enregistré pour le moment.','mark-muted'));return}
  for(const c of campaigns){
   const row=node('div',null,'mark-panel');row.append(node('strong',c.name||c.subject||'Campagne'));
   row.append(node('p','Objet : '+(c.subject||'—')+' · '+(c.status||'brouillon'),'mark-muted'));
   const a=node('a','Ouvrir dans Resend','mark-button mark-secondary');a.href='https://resend.com/broadcasts/'+encodeURIComponent(c.id);a.target='_blank';a.rel='noopener noreferrer';row.append(a);
   if(['draft','created'].includes(String(c.status||'draft').toLowerCase())){
    const send=node('button','Envoyer aux abonnés autorisés','mark-button');send.style.marginLeft='12px';send.disabled=!contacts.some(x=>x.consentement);
    send.onclick=async()=>{
     const n=contacts.filter(x=>x.consentement).length;
     if(!n||!confirm('Envoyer définitivement cette campagne aux '+n+' abonnés consentants ?'))return;
     if(prompt('Saisir ENVOYER pour confirmer :')!=='ENVOYER')return;
     send.disabled=true;feedback.textContent='Contrôle et synchronisation des consentements avant envoi…';
     try{const answer=await api('send',{id:c.id,confirmation:'ENVOYER'});feedback.textContent=answer.message;await load()}
     catch(e){feedback.textContent='Envoi non confirmé : '+e.message}finally{send.disabled=false}
    };row.append(send)
   }
   campList.append(row);
  }
 }
 async function load(){
  const data=await api('overview');contacts=Array.isArray(data.contacts)?data.contacts:[];campaigns=Array.isArray(data.campagnes)?data.campagnes:[];
  renderStats(data.statistiques||{});renderContacts();renderCampaigns();
 }
 button('Voir l’aperçu',()=>{
  preview.replaceChildren();const e=node('div','','mark-preview');
  e.append(node('h2','MÉCASCOPE'));e.append(node('h3',subject.value||'Objet'));e.append(node('p',message.value||'Texte à renseigner'));
  e.append(node('p','Découvrir Mécascope : mécascope.fr\n\nLien de désinscription inclus dans l’e-mail réel.'));preview.append(e);
  feedback.textContent='Aperçu local affiché. Aucun e-mail envoyé.';
 },true);
 const draft=button('Créer un brouillon Resend',async()=>{
  draft.disabled=true;feedback.textContent='Enregistrement du brouillon…';
  try{const result=await api('create_draft',{name:name.value,subject:subject.value,message:message.value});
   feedback.textContent=result.message;await load();if(result.id&&!campaigns.some(x=>x.id===result.id)){campaigns.unshift({id:result.id,name:name.value,subject:subject.value,status:'draft'});renderCampaigns()}
  }catch(e){feedback.textContent='Brouillon non enregistré : '+e.message}finally{draft.disabled=false}
 });
 button('Actualiser les contacts',async()=>{try{await load();feedback.textContent='Contacts actualisés.'}catch(e){feedback.textContent=e.message}},true);
 search.oninput=()=>{page=0;renderContacts()};filter.onchange=()=>{page=0;renderContacts()};
 prev.onclick=()=>{page--;renderContacts()};next.onclick=()=>{page++;renderContacts()};
 try{await load()}catch(e){feedback.textContent='Chargement impossible : '+e.message}
};