'use strict';
window.mecaAdminPassifs=async function(main){
 const root=main.querySelector('#meca-passif-admin-root');if(!root)return;
 const css=document.createElement('style');css.textContent='.mp-wrap{max-width:1300px;margin:auto}.mp-head,.mp-detail,.mp-list button{border:1px solid #58758a;background:#192f41;padding:16px;border-radius:12px}.mp-head{margin-bottom:16px}.mp-head h2,.mp-detail h3{color:#ffcf91}.mp-summary{display:flex;flex-wrap:wrap;gap:12px;margin:12px 0}.mp-summary b{padding:9px 14px;background:#26445a;border-radius:8px}.mp-layout{display:grid;grid-template-columns:1fr 2fr;gap:15px}.mp-list{display:grid;gap:9px;align-content:start}.mp-list button{text-align:left;color:#fff;cursor:pointer;font:inherit}.mp-list button[aria-current=true]{border:2px solid #f1b15c}.mp-detail{min-width:0}.mp-detail section{padding:17px 0;border-top:1px solid #4d697f}.mp-detail input:not([type=checkbox]),.mp-detail textarea,.mp-head select{width:100%;display:block;padding:11px;background:#0e2234;border:1px solid #6b8aa1;border-radius:7px;color:white;font:inherit;box-sizing:border-box}.mp-detail textarea{min-height:110px}.mp-detail label{display:block;margin:10px 0;color:#d4e4ef;font-size:13px;font-weight:650}.mp-btn{padding:11px 15px;border:0;border-radius:8px;background:#eaae5b;color:#1b2b35;font-weight:800;cursor:pointer;margin:8px 8px 8px 0}.mp-btn:disabled{opacity:.5}.mp-muted{color:#b9cbda;font-size:13px}.mp-hit{border:1px solid #55788f;background:#243f52;padding:12px;margin:8px 0;border-radius:9px;word-break:break-word}.mp-detail a{color:#a7d8ff;word-break:break-all}.mp-warning{padding:12px;border:1px solid #b68b53;background:#463724;color:#ffe0b4;border-radius:7px}@media(max-width:850px){.mp-layout{grid-template-columns:1fr}}';root.replaceChildren(css);
 const shell=document.createElement('div');shell.className='mp-wrap';root.append(shell);
 const mk=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!==undefined)x.textContent=txt;return x};
 const head=mk('div','mp-head');head.append(mk('h2','', '🔔 Clients passifs — recherche en veille'),mk('p','mp-muted','Inscription gratuite, relance manuelle, contact personnalisé, proposition de 7,90 € uniquement après vérification.'));
 const summary=mk('div','mp-summary'),status=mk('p','mp-muted');head.append(summary);
 const filter=mk('select');[['','Tous les statuts'],['veille','En veille'],['piste_a_verifier','Piste vérifiée'],['contacte','Contactés'],['offre_envoyee','Offre envoyée'],['paye','Payés'],['cloture','Clôturés']].forEach(([v,l])=>filter.add(new Option(l,v)));
 const reload=mk('button','mp-btn','↻ Actualiser');head.append(filter,reload,status);shell.append(head);
 const layout=mk('div','mp-layout'),list=mk('div','mp-list'),detail=mk('div','mp-detail','Choisissez un client.');layout.append(list,detail);shell.append(layout);
 let clients=[],selected='';
 const call=async payload=>{const r=await fetch('/api/passif',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),d=await r.json().catch(()=>({}));if(!r.ok||d.ok===false)throw Error(d.message||'Action indisponible');return d};
 const when=x=>x?new Date(x).toLocaleString('fr-FR'):'—';
 const btn=(name,action)=>{const b=mk('button','mp-btn',name);b.type='button';b.onclick=async()=>{b.disabled=true;try{await action()}catch(e){status.textContent=e.message||String(e)}finally{b.disabled=false}};return b};
 const field=(title,value='',area=false)=>{const label=mk('label','',title),control=mk(area?'textarea':'input');if(!area)control.type='text';control.value=String(value||'');label.append(control);return [label,control]};
 function draw(){
  summary.replaceChildren();
  [['Dossiers',clients.length],['En veille',clients.filter(x=>x.statut==='veille').length],['Pistes à traiter',clients.filter(x=>['piste_a_verifier','contacte'].includes(x.statut)).length],['Offres envoyées',clients.filter(x=>x.statut==='offre_envoyee').length],['Payés',clients.filter(x=>x.statut==='paye').length]].forEach(([k,v])=>summary.append(mk('b','',k+' : '+v)));
  list.replaceChildren();let filtered=clients.filter(x=>!filter.value||x.statut===filter.value);
  if(!filtered.length)list.append(mk('p','mp-muted','Aucun client dans ce statut.'));
  for(const p of filtered){const b=mk('button','',p.prenom+' '+p.nom+' — '+(p.criteres?.brand||'')+' '+(p.criteres?.model||'')+' — '+p.statut);b.setAttribute('aria-current',String(p.id===selected));b.onclick=()=>{selected=p.id;draw();show(p)};list.append(b)}
 }
 async function load(){const d=await call({action:'list'});clients=Array.isArray(d.clients)?d.clients:[];draw();status.textContent=clients.length+' dossier(s) passif(s) chargé(s).';if(selected){const p=clients.find(x=>x.id===selected);if(p)show(p)}}
 function show(p){
  detail.replaceChildren();detail.append(mk('h2','',p.prenom+' '+p.nom),mk('p','mp-muted','État : '+p.statut+' · Depuis le '+when(p.cree_le)+' · Zone '+p.zone));
  const mail=mk('a','',p.email);mail.href='mailto:'+p.email;const phone=mk('a','',p.telephone);phone.href='tel:'+p.telephone.replace(/[^+\d]/g,'');detail.append(mail,mk('p'),phone);
  const c=p.criteres||{};detail.append(mk('p','mp-muted','Recherche : '+[c.brand,c.model,c.year,c.engine,c.part,'OEM '+(c.ref||c.gearbox_ref||'non indiqué'),'VIN '+(c.vin||'non indiqué')].filter(Boolean).join(' · ')));
  const section=title=>{const s=mk('section');s.append(mk('h3','',title));detail.append(s);return s};
  const offer=section('1. Vérifier la pièce et le fournisseur');
  const [ul,offerUrl]=field('Lien HTTPS fournisseur',p.fournisseur_url||''),[tl,offerTitle]=field('Désignation de la pièce',p.titre_piece||''),[nl,note]=field('Notes de vérification',p.fournisseur_note||'',true);offer.append(ul,tl,nl);
  const checkLabel=mk('label');const verified=mk('input');verified.type='checkbox';checkLabel.append(verified,document.createTextNode(' Je confirme avoir vérifié manuellement la pièce, le stock annoncé et sa compatibilité.'));offer.append(checkLabel);
  const save=btn('Enregistrer la piste vérifiée',async()=>{if(!verified.checked)throw Error('Confirmez votre contrôle préalable.');const d=await call({action:'save-offer',id:p.id,url:offerUrl.value,titre:offerTitle.value,note:note.value,verifie:true});status.textContent=d.message;await load()});offer.append(save);
  const research=section('2. Relancer le moteur Mécascope 2.0');
  research.append(mk('p','mp-muted','Dernier contrôle : '+when(p.derniere_recherche_le)+' · résultats jamais envoyés directement au client.'));
  const hits=mk('div');research.append(btn('🔎 Rechercher de nouvelles annonces',async()=>{
   status.textContent='Recherche du moteur en cours…';const d=await call({action:'search',id:p.id});hits.replaceChildren();
   const found=Array.isArray(d.pistes)?d.pistes:[];status.textContent=found.length+' piste(s) 4 à 5 étoiles à contrôler.';
   if(!found.length)hits.append(mk('p','mp-muted','Aucune piste compatible à ce contrôle.'));
   for(const hit of found){const box=mk('div','mp-hit');box.append(mk('strong','',hit.titre||'Annonce'),mk('p','mp-muted',(hit.etoiles||0)+' étoiles · '+(hit.points_a_verifier||[]).join(' · ')));const link=mk('a','',hit.url);link.href=hit.url;link.target='_blank';link.rel='noopener noreferrer';box.append(link,mk('p'),btn('Reprendre cette piste',async()=>{offerUrl.value=hit.url||'';offerTitle.value=hit.titre||'';verified.checked=false;status.textContent='Annonce préremplie : vérifiez-la manuellement avant enregistrement.'}));hits.append(box)}
  }),hits);
  const msg=section('3. Envoyer un message personnalisé');
  const [sl,subject]=field('Objet','Mécascope — suivi de votre recherche passive'),[bl,body]=field('Texte du message','Bonjour, nous avons une mise à jour sur votre recherche. Cherchez-vous toujours cette pièce ?',true);
  msg.append(sl,bl,mk('p','mp-muted','Envoi par Resend dans le gabarit Mécascope avec en-tête et pied de page.'),btn('✉ Envoyer un e-mail',async()=>{const d=await call({action:'message',id:p.id,sujet:subject.value,contenu:body.value});status.textContent=d.message;await load()}));
  const payment=section('4. Proposition Stripe 7,90 €');
  payment.append(mk('p','mp-warning','N’envoyez cette proposition que si le client confirme rechercher toujours la pièce. Aucun lien fournisseur divulgué avant paiement confirmé.'));
  const accept=mk('label');const yes=mk('input');yes.type='checkbox';accept.append(yes,document.createTextNode(' Le client a confirmé vouloir recevoir cette proposition payante.'));payment.append(accept);
  payment.append(btn('Envoyer la proposition de paiement',async()=>{if(!yes.checked)throw Error('Confirmez la demande actuelle du client.');if(!confirm('Envoyer une proposition à 7,90 € par e-mail ?'))return;const d=await call({action:'send-offer',id:p.id,confirmation_client:true});status.textContent=d.message;await load()}),mk('p','mp-muted','Proposition envoyée : '+when(p.proposition_envoyee_le)+' · Paiement confirmé : '+when(p.paiement_confirme_le)));
  if(!p.paiement_confirme_le&&p.statut!=='cloture')detail.append(btn('Clôturer la veille',async()=>{if(!confirm('Clôturer ce dossier sans supprimer l’historique ?'))return;await call({action:'close',id:p.id});await load()}));
 }
 filter.onchange=draw;reload.onclick=()=>load().catch(e=>status.textContent=e.message);
 await load().catch(e=>status.textContent='Chargement impossible : '+e.message);
};