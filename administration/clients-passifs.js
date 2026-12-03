'use strict';
const mecaPassifCall=async payload=>{
 const r=await fetch('/api/passif',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 const data=await r.json().catch(()=>({}));if(!r.ok||data.ok===false)throw Error(data.message||'Action indisponible');return data;
};
window.mecaPassiveDossierButton=function(row,css='btn small dark'){
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(row?.id||''))return document.createDocumentFragment();
 const button=document.createElement('button');button.type='button';button.className=css;button.textContent='Proposer le lien à 7,90 €';button.style.margin='6px 0';
 button.onclick=()=>{
  const dialog=document.createElement('dialog'),form=document.createElement('form');form.method='dialog';
  dialog.style.cssText='max-width:min(94vw,520px);border:1px solid #6b8aa1;border-radius:12px;padding:24px;color:white;background:#192f41';
  const display=(tag,str)=>{const n=document.createElement(tag);n.textContent=str;return n};
  const phone=String(row.telephone||row.details?.telephone||'').trim();
  const validPhone=/^\+?\d{9,15}$/.test(phone.replace(/[ ().-]/g,''));
  const override=document.createElement('input');override.type='tel';override.autocomplete='tel';override.maxLength=24;override.placeholder='Ex. 06 12 34 56 78';
  const overrideLabel=display('label','Téléphone confirmé pendant l’échange : ');overrideLabel.append(override);overrideLabel.style.cssText='display:block;margin:13px 0';
  const head=display('h2','Préparer le dossier passif'),intro=display('p','Confirmez d’abord que le client cherche toujours la pièce. Aucun message ni paiement n’est déclenché ici.');
  form.append(head,intro);
  if(validPhone){const call=display('a','Appeler '+phone);call.href='tel:'+phone.replace(/[^+\d]/g,'');call.style.color='#a7d8ff';form.append(call)}else{form.append(overrideLabel)}
  const mode=document.createElement('select');[['direct','Piste connue : préparer une proposition à 7,90 €'],['watch','Pas encore de piste : enregistrer une veille gratuite']].forEach(([v,label])=>mode.add(new Option(label,v)));
  const duration=document.createElement('select');[['7','7 jours'],['15','15 jours'],['30','30 jours'],['illimitee','Illimitée']].forEach(([v,label])=>duration.add(new Option(label,v)));
  const modeLabel=display('label','Choix : '),durationLabel=display('label','Durée convenue : '),okLabel=display('label',''),check=document.createElement('input'),checkCopy=document.createTextNode('');
  modeLabel.append(mode);durationLabel.append(duration);check.type='checkbox';check.required=true;okLabel.append(check,checkCopy);
  for(const label of [modeLabel,durationLabel,okLabel])label.style.cssText='display:block;margin:13px 0';
  const sync=()=>{durationLabel.hidden=mode.value==='direct';check.checked=false;checkCopy.textContent=mode.value==='watch'?' Le client a accepté la veille et la durée indiquée lors de notre échange.':' Le client cherche toujours cette pièce et souhaite recevoir une proposition à 7,90 € si elle est vérifiée.';};
  mode.onchange=sync;sync();
  const feedback=display('p','');feedback.setAttribute('role','status');
  const cancel=display('button','Annuler');cancel.type='button';cancel.className='btn dark';cancel.onclick=()=>dialog.close();
  const submit=display('button','Préparer sans envoyer');submit.type='submit';submit.className='btn orange';
  form.append(modeLabel,durationLabel,okLabel,feedback,submit,cancel);dialog.append(form);document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  form.onsubmit=async e=>{e.preventDefault();if(!check.checked)return;const direct=mode.value==='direct';if(!validPhone&&override.value.trim()&&!/^\+?\d{9,15}$/.test(override.value.trim().replace(/[ ().-]/g,''))){feedback.textContent='Téléphone invalide : vérifiez le numéro confirmé par le client.';override.focus();return;}submit.disabled=true;
   try{const data=await mecaPassifCall({action:'from-dossier',dossier_id:row.id,...(!validPhone&&override.value.trim()?{telephone:override.value.trim()}:{}),...(direct?{offre_directe:true}:{duree:duration.value,consent:true})});
    if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(data.id||''))throw Error('Le dossier passif n’a pas été confirmé.');
    dialog.close();location.hash='#/admin/clients-passifs?passif='+encodeURIComponent(data.id);
   }catch(error){feedback.textContent=error.message;}finally{submit.disabled=false;}
  };
  if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
 };
 return button;
};
window.mecaAdminPassifs=async function(main){
 const root=main.querySelector('#meca-passif-admin-root');if(!root)return;
 const css=document.createElement('style');css.textContent='.mp-wrap{max-width:1300px;margin:auto}.mp-head,.mp-detail,.mp-list button{border:1px solid #58758a;background:#192f41;padding:16px;border-radius:12px}.mp-head{margin-bottom:16px}.mp-head h2,.mp-detail h3{color:#ffcf91}.mp-summary{display:flex;flex-wrap:wrap;gap:12px;margin:12px 0}.mp-summary b{padding:9px 14px;background:#26445a;border-radius:8px}.mp-layout{display:grid;grid-template-columns:1fr 2fr;gap:15px}.mp-list{display:grid;gap:9px;align-content:start}.mp-list button{text-align:left;color:#fff;cursor:pointer;font:inherit}.mp-list button[aria-current=true]{border:2px solid #f1b15c}.mp-detail{min-width:0}.mp-detail section{padding:17px 0;border-top:1px solid #4d697f}.mp-detail input:not([type=checkbox]),.mp-detail textarea,.mp-head select{width:100%;display:block;padding:11px;background:#0e2234;border:1px solid #6b8aa1;border-radius:7px;color:white;font:inherit;box-sizing:border-box}.mp-detail textarea{min-height:110px}.mp-detail label{display:block;margin:10px 0;color:#d4e4ef;font-size:13px;font-weight:650}.mp-btn{padding:11px 15px;border:0;border-radius:8px;background:#eaae5b;color:#1b2b35;font-weight:800;cursor:pointer;margin:8px 8px 8px 0}.mp-btn:disabled{opacity:.5}.mp-muted{color:#b9cbda;font-size:13px}.mp-hit{border:1px solid #55788f;background:#243f52;padding:12px;margin:8px 0;border-radius:9px;word-break:break-word}.mp-detail a{color:#a7d8ff;word-break:break-all}.mp-warning{padding:12px;border:1px solid #b68b53;background:#463724;color:#ffe0b4;border-radius:7px}@media(max-width:850px){.mp-layout{grid-template-columns:1fr}}';root.replaceChildren(css);
 const shell=document.createElement('div');shell.className='mp-wrap';root.append(shell);
 const mk=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!==undefined)x.textContent=txt;return x};
 const head=mk('div','mp-head');head.append(mk('h2','', '🔔 Clients passifs — recherche en veille'),mk('p','mp-muted','Inscription gratuite, relance manuelle, contact personnalisé, proposition de 7,90 € uniquement après vérification.'));
 const summary=mk('div','mp-summary'),status=mk('p','mp-muted');head.append(summary);
 const filter=mk('select');filter.setAttribute('aria-label','Filtrer les dossiers passifs');status.setAttribute('role','status');[['','Tous sauf veille expirée'],['@new','Nouvelles correspondances'],['@all','Tous les dossiers'],['@expired','Veilles expirées'],['veille','En veille'],['piste_a_verifier','Piste vérifiée'],['contacte','Contactés'],['offre_envoyee','Offre envoyée'],['paye','Payés'],['cloture','Clôturés']].forEach(([v,l])=>filter.add(new Option(l,v)));
 const reload=mk('button','mp-btn','↻ Actualiser');head.append(filter,reload,status);shell.append(head);
 const layout=mk('div','mp-layout'),list=mk('div','mp-list'),detail=mk('div','mp-detail','Choisissez un client.');layout.append(list,detail);shell.append(layout);
 const query=new URLSearchParams(location.hash.split('?')[1]||'');
 const requested=query.get('passif');
 if(query.get('vue')==='nouvelles')filter.value='@new';
 let clients=[],selected=/^[a-f0-9-]{36}$/i.test(requested||'')?requested:'',drafts=new Map();
 const expiry=p=>p.expire_le||p.expiration_le||p.echeance_le||p.veille_expire_le;
 const expired=p=>p.expire===true||p.statut==='expire'||p.statut==='expiree'||(!!expiry(p)&&Date.parse(expiry(p))<=Date.now()&&['veille','contacte','piste_a_verifier'].includes(p.statut)&&!p.offre_directe&&!p.paiement_confirme_le);
 const unread=p=>p.correspondance_non_lue===true&&!expired(p)&&['veille','contacte'].includes(p.statut);
 const call=mecaPassifCall;
 async function acknowledge(p){
  const revision=Number(p.correspondance_revision);
  const result=await call({action:'ack-match',id:p.id,...(p.correspondance_revision!=null&&Number.isSafeInteger(revision)?{revision}:{})});
  if(result.ok!==true)throw Error('Impossible de confirmer la lecture des correspondances.');
  p.correspondance_non_lue=false;
  void window.mecaUpdatePassiveBadge?.();
 }
 const when=x=>x?new Date(x).toLocaleString('fr-FR'):'—';
 const btn=(name,action)=>{const b=mk('button','mp-btn',name);b.type='button';b.onclick=async()=>{b.disabled=true;try{await action()}catch(e){status.textContent=e.message||String(e)}finally{b.disabled=false}};return b};
 const field=(title,value='',area=false)=>{const label=mk('label','',title),control=mk(area?'textarea':'input');if(!area)control.type='text';control.value=String(value||'');label.append(control);return [label,control]};
 function draw(){
  summary.replaceChildren();
  [['Dossiers',clients.length],['En veille',clients.filter(x=>x.statut==='veille').length],['Nouvelles correspondances',clients.filter(unread).length],['Offres envoyées',clients.filter(x=>x.statut==='offre_envoyee').length],['Payés',clients.filter(x=>x.statut==='paye').length]].forEach(([k,v])=>summary.append(mk('b','',k+' : '+v)));
  list.replaceChildren();let filtered=clients.filter(x=>filter.value==='@all'||(filter.value==='@expired'?expired(x):filter.value==='@new'?unread(x):filter.value?x.statut===filter.value:!expired(x)));
  if(!filtered.length)list.append(mk('p','mp-muted',filter.value==='@new'?'Aucune nouvelle correspondance à examiner.':'Aucun client dans ce statut.'));
  for(const p of filtered){const b=mk('button','',p.prenom+' '+p.nom+' — '+(p.criteres?.brand||'')+' '+(p.criteres?.model||'')+' — '+p.statut+(unread(p)?' · Nouvelles correspondances':''));b.setAttribute('aria-current',String(p.id===selected));b.onclick=()=>{selected=p.id;draw();show(p)};list.append(b)}
 }
 async function load(){const d=await call({action:'list'});clients=Array.isArray(d.clients)?d.clients:[];draw();status.textContent=clients.length+' dossier(s) passif(s) chargé(s).';if(selected){const p=clients.find(x=>x.id===selected);if(p)show(p);else detail.textContent='Ce dossier passif est introuvable.'}}
 function show(p){
  detail.replaceChildren();detail.append(mk('h2','',[p.prenom,p.nom].filter(Boolean).join(' ')||'Client passif'),mk('p','mp-muted','État : '+p.statut+' · Depuis le '+when(p.cree_le)+' · Zone '+p.zone+' · '+(expiry(p)?'Fin de veille : '+when(expiry(p))+(p.duree_jours?' ('+p.duree_jours+' jours)':''):p.offre_directe?'Proposition directe, sans veille':p.statut==='veille'?'Veille sans échéance':'Aucune échéance renseignée')));
  if(p.email){const mail=mk('a','',p.email);mail.href='mailto:'+p.email;detail.append(mail,mk('p'))}
  if(p.telephone){const phone=mk('a','',p.telephone);phone.href='tel:'+String(p.telephone).replace(/[^+\d]/g,'');detail.append(phone)}
  const c=p.criteres||{};detail.append(mk('p','mp-muted','Recherche : '+[c.brand,c.model,c.year,c.engine,c.part,'OEM '+(c.ref||c.gearbox_ref||'non indiqué'),'VIN '+(c.vin||'non indiqué')].filter(Boolean).join(' · ')));
  const section=title=>{const s=mk('section');s.append(mk('h3','',title));detail.append(s);return s};
  const offer=section('1. Vérifier la pièce et le fournisseur');offer.className='mp-offer';
  const [ul,offerUrl]=field('Lien HTTPS fournisseur',p.fournisseur_url||''),[tl,offerTitle]=field('Désignation de la pièce',p.titre_piece||''),[nl,note]=field('Notes de vérification',p.fournisseur_note||'',true);offer.append(ul,tl,nl);
  const checkLabel=mk('label');const verified=mk('input');verified.type='checkbox';checkLabel.append(verified,document.createTextNode(' Je confirme avoir vérifié manuellement la pièce, le stock annoncé et sa compatibilité.'));offer.append(checkLabel);
  const save=btn('Enregistrer la piste vérifiée',async()=>{if(!verified.checked)throw Error('Confirmez votre contrôle préalable.');const d=await call({action:'save-offer',id:p.id,url:offerUrl.value,titre:offerTitle.value,note:note.value,verifie:true});let ackError='';if(unread(p)){try{await acknowledge(p)}catch(e){ackError=' Lecture des correspondances non confirmée : '+e.message;}}await load();void window.mecaUpdatePassiveBadge?.();status.textContent=(d.message||'Piste vérifiée enregistrée.')+ackError});offer.append(save);
  const research=section('2. Relancer le moteur Mécascope 2.0');
  research.append(mk('p','mp-muted','Dernier contrôle : '+when(p.derniere_recherche_le)+' · résultats jamais envoyés directement au client.'));
  const hits=mk('div');
  function showHits(found){
   hits.replaceChildren();
   if(!found.length)hits.append(mk('p','mp-muted','Aucune piste compatible à ce contrôle.'));
   for(const hit of found){
    let u;try{u=new URL(hit.url)}catch{continue}
    if(u.protocol!=='https:')continue;
    const box=mk('div','mp-hit');box.append(mk('strong','',hit.titre||'Annonce'),mk('p','mp-muted',(hit.etoiles||0)+' étoiles · '+(hit.points_a_verifier||[]).join(' · ')));
    const link=mk('a','',u.href);link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';
    box.append(link,mk('p'),btn('Reprendre cette piste',async()=>{offerUrl.value=u.href;offerTitle.value=hit.titre||'';verified.checked=false;offerUrl.focus();status.textContent='Annonce préremplie : vérifiez-la manuellement avant enregistrement.'}));
    hits.append(box);
   }
  }
  showHits(Array.isArray(p.pistes)?p.pistes:[]);
  const refreshHits=btn('🔎 Rechercher de nouvelles annonces',async()=>{
   status.textContent='Recherche du moteur en cours…';const d=await call({action:'search',id:p.id});
   const found=Array.isArray(d.pistes)?d.pistes:[];p.pistes=found;showHits(found);
   const pending=[offerUrl.value,offerTitle.value,note.value,verified.checked];
   const current=selected===p.id;
   try{await load();if(current&&selected===p.id){const fields=detail.querySelectorAll('.mp-offer input,.mp-offer textarea');if(fields.length===4){fields[0].value=pending[0];fields[1].value=pending[1];fields[2].value=pending[2];fields[3].checked=pending[3];}}}
   finally{void window.mecaUpdatePassiveBadge?.();}
   status.textContent=found.length+' piste(s) à contrôler.';
  });
  const blocked=expired(p)||p.statut==='cloture'||!!p.paiement_confirme_le;
  for(const b of [refreshHits,save])b.disabled=blocked;
  research.append(refreshHits,hits);
  if(unread(p)){
   research.append(mk('p','mp-warning','Nouvelles correspondances à examiner. Consultez les pistes et vérifiez leur compatibilité.'));
   research.append(btn('Marquer ces correspondances comme examinées',async()=>{
    await acknowledge(p);draw();
    if(selected===p.id){
     if(filter.value==='@new'){selected='';draw();detail.textContent='Correspondances examinées. Choisissez un autre dossier ou changez de filtre.';}
     else show(p);
    }
    status.textContent='Correspondances marquées comme examinées. Aucun message envoyé.';
   }));
  }
  if(expired(p))research.append(mk('p','mp-warning','Veille expirée : ne relancez pas cette recherche ni son offre sans nouveau choix du client.'));
  const msg=section('3. Envoyer un message personnalisé');
  const [sl,subject]=field('Objet','Mécascope — suivi de votre recherche passive'),[bl,body]=field('Texte du message','Bonjour, nous avons une mise à jour sur votre recherche. Cherchez-vous toujours cette pièce ?',true);
  const draft=drafts.get(p.id);
  if(draft){subject.value=draft.subject;body.value=draft.body;}
  const remember=()=>drafts.set(p.id,{subject:subject.value,body:body.value});
  subject.oninput=remember;body.oninput=remember;
  msg.append(sl,bl,btn('Préremplir : confirmer le besoin',async()=>{if(body.value.trim()&&!confirm('Remplacer le brouillon actuel ?'))return;subject.value='Mécascope — votre recherche est-elle toujours d’actualité ?';body.value=p.preuve_verifiee_le?'Nous avons vérifié une piste pour votre pièce. La cherchez-vous toujours ? Si oui, souhaitez-vous recevoir une proposition à 7,90 € pour accéder au lien vérifié ? Aucun paiement ne sera déclenché sans votre choix.':'Nous faisons le point sur votre recherche. Cherchez-vous toujours cette pièce ? Si oui, merci de nous le confirmer.';remember();body.focus()}),mk('p','mp-muted','Envoi par Resend dans le gabarit Mécascope avec en-tête et pied de page.'),btn('✉ Envoyer un e-mail',async()=>{const d=await call({action:'message',id:p.id,sujet:subject.value,contenu:body.value});drafts.delete(p.id);status.textContent=d.message;await load()}));
  const human=section('Accompagnement : recherche humaine');
  const humanLink=mk('input');const insertLink=btn('Insérer le lien dans le brouillon',async()=>{if(!humanLink.value)return;body.value=body.value.trim()+'\n\nSi vous souhaitez confier cette recherche à un spécialiste Mécascope, voici votre lien de reprise : '+humanLink.value;remember();body.focus()});insertLink.hidden=true;humanLink.readOnly=true;humanLink.hidden=true;humanLink.setAttribute('aria-label','Lien de reprise de la recherche humaine');
  human.append(mk('p','mp-muted','Le client choisit la formule et valide lui-même son empreinte. Préparer le lien ne déclenche aucun e-mail.'),btn('Préparer le lien de recherche humaine',async()=>{const d=await call({action:'human-link',id:p.id});let link;try{link=new URL(d.url||d.lien||d.human_url||d.human_link||d.lien_humain||'')}catch{throw Error('Le lien sécurisé n’a pas été retourné.')}if(link.protocol!=='https:'||!['xn--mcascope-b1a.fr','www.xn--mcascope-b1a.fr'].includes(link.hostname))throw Error('Lien de reprise invalide.');humanLink.hidden=false;insertLink.hidden=false;humanLink.value=link.href;humanLink.focus();humanLink.select();status.textContent='Lien prêt à copier. Aucun e-mail envoyé.'}),humanLink,insertLink);
  const payment=section('4. Proposition Stripe 7,90 €');
  payment.append(mk('p','mp-warning','N’envoyez cette proposition que si le client confirme rechercher toujours la pièce. Aucun lien fournisseur divulgué avant paiement confirmé.'));
  const accept=mk('label');const yes=mk('input');yes.type='checkbox';accept.append(yes,document.createTextNode(' Le client a confirmé vouloir recevoir cette proposition payante.'));payment.append(accept);
  const sendOffer=btn('Envoyer la proposition de paiement',async()=>{if(!yes.checked)throw Error('Confirmez la demande actuelle du client.');if(!confirm('Envoyer une proposition à 7,90 € par e-mail ?'))return;const d=await call({action:'send-offer',id:p.id,confirmation_client:true});status.textContent=d.message;await load()});sendOffer.disabled=blocked||!p.preuve_verifiee_le||!p.fournisseur_url;payment.append(sendOffer,mk('p','mp-muted','Proposition envoyée : '+when(p.proposition_envoyee_le)+' · Paiement confirmé : '+when(p.paiement_confirme_le)));
  if(!p.paiement_confirme_le&&p.statut!=='cloture')detail.append(btn('Clôturer la veille',async()=>{if(!confirm('Clôturer ce dossier sans supprimer l’historique ?'))return;await call({action:'close',id:p.id});await load();void window.mecaUpdatePassiveBadge?.()}));
 }
 filter.onchange=()=>{const url=new URL(location.href);const params=new URLSearchParams(url.hash.split('?')[1]||'');if(filter.value==='@new')params.set('vue','nouvelles');else params.delete('vue');url.hash='/admin/clients-passifs'+(params.size?'?'+params:'');history.replaceState(history.state,'',url);const p=clients.find(x=>x.id===selected);if(filter.value==='@new'&&p&&!unread(p)){selected='';detail.textContent='Choisissez un client.';}draw()};reload.onclick=()=>load().then(()=>window.mecaUpdatePassiveBadge?.()).catch(e=>status.textContent=e.message);
 await load().catch(e=>status.textContent='Chargement impossible : '+e.message);
};