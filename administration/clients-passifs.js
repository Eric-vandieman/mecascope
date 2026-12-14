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
const mecaPassifUuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const linkedPassif=p=>mecaPassifUuid.test(p?.dossier_id||'')&&!['web','professionnel','pro'].includes(p.origine_dossier);
const passifViews={
 '@all':'tous','@new':'nouvelles','@complaints':'contestations','@read':'contestations-lues','@expired':'expirees',
 veille:'en-veille',piste_a_verifier:'a-verifier',contacte:'contactes',offre_envoyee:'offres-envoyees',
 paye:'payes','@declined':'refusees','@accepted':'acceptees','@lost':'perdues',cloture:'clotures'
};
const passifViewSlug=v=>passifViews[v]||'';
const passiveListUrl=slug=>'#/admin/clients-passifs'+(Object.values(passifViews).includes(slug)?'?vue='+slug:'');
const paidOffer=p=>!!p.paiement_confirme_le;
const sentOffer=p=>!!(p.proposition_envoyee_le||p.offre_signalee_envoyee_le)||paidOffer(p);
const declinedOffer=p=>!paidOffer(p)&&!!p.offre_refusee_le;
const acceptedOffer=p=>!paidOffer(p)&&!!p.offre_acceptee_le;
const passiveClosed=p=>p.statut==='cloture'||!!p.suivi_cloture_le;
const lostPassive=p=>passiveClosed(p)&&p.dossier_cloture===true&&!paidOffer(p);
const tileTone=p=>paidOffer(p)?'paid':passiveClosed(p)||declinedOffer(p)?'declined':acceptedOffer(p)?'paid':sentOffer(p)?'offered':'waiting';
const passiveFolderUrl=(p,filter,search=false)=>{
 const q=new URLSearchParams(linkedPassif(p)?{dossier:p.dossier_id}:{passif:p.id});
 if(passifViewSlug(filter))q.set('vue',passifViewSlug(filter));
 if(!search&&linkedPassif(p)&&p.contestation_non_lue)q.set('onglet','devis');
 return '#/admin/clients-passifs?'+q;
};
const searchKey='meca-passif-search-on-open';
const beginPassiveSearch=url=>{
 sessionStorage.setItem(searchKey,url);
 location.hash=url;
};
window.mecaPassiveListUrl=passiveListUrl;
window.mecaBeginDossierSearch=beginPassiveSearch;
window.mecaConsumePassiveSearch=hash=>{
 try{
  if(sessionStorage.getItem(searchKey)!==hash)return false;
  sessionStorage.removeItem(searchKey);
  return true;
 }catch{return false}
};
window.mecaMountPassiveDossierTools=(host,id,composer,onResearch,offerStatus,commercial)=>window.mecaAdminPassifs(null,{host,id,composer,onResearch,offerStatus,commercial});
window.mecaAdminPassifs=async function(main,embedded=null){
 const root=embedded?.host||main?.querySelector('#meca-passif-admin-root');if(!root)return;
 const css=document.createElement('style');css.textContent='.mp-wrap{max-width:1300px;margin:auto}.mp-head,.mp-detail,.mp-list a{border:1px solid #58758a;background:#192f41;padding:16px;border-radius:12px}.mp-head{margin-bottom:16px}.mp-head h2,.mp-detail h3{color:#ffcf91}.mp-summary{display:flex;flex-wrap:wrap;gap:12px;margin:12px 0}.mp-summary b{padding:9px 14px;background:#26445a;border-radius:8px}.mp-layout{display:grid;grid-template-columns:1fr 2fr;gap:15px}.mp-list{display:grid;gap:9px;align-content:start}.mp-list a{text-align:left;color:#fff;cursor:pointer;font:inherit}.mp-list a[aria-current=true]{border:2px solid #f1b15c}.mp-detail{min-width:0}.mp-detail section{padding:17px 0;border-top:1px solid #4d697f}.mp-detail input:not([type=checkbox]),.mp-detail textarea,.mp-head select{width:100%;display:block;padding:11px;background:#0e2234;border:1px solid #6b8aa1;border-radius:7px;color:white;font:inherit;box-sizing:border-box}.mp-detail textarea{min-height:110px}.mp-detail label{display:block;margin:10px 0;color:#d4e4ef;font-size:13px;font-weight:650}.mp-btn{padding:11px 15px;border:0;border-radius:8px;background:#eaae5b;color:#1b2b35;font-weight:800;cursor:pointer;margin:8px 8px 8px 0}.mp-btn:disabled{opacity:.5}.mp-muted{color:#b9cbda;font-size:13px}.mp-hit{border:1px solid #55788f;background:#243f52;padding:12px;margin:8px 0;border-radius:9px;word-break:break-word}.mp-detail a{color:#a7d8ff;word-break:break-all}.mp-warning{padding:12px;border:1px solid #b68b53;background:#463724;color:#ffe0b4;border-radius:7px}@media(max-width:850px){.mp-layout{grid-template-columns:1fr}}';css.textContent+=`
 .mp-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:8px}
 .mp-summary .mp-metric{margin:0;padding:12px 9px;border:1px solid #6b8aa1;border-radius:8px;background:#26445a;color:#fff;font-weight:720;cursor:pointer;text-align:left;white-space:normal}
 .mp-summary .mp-metric[aria-pressed=true]{background:#ffda46;color:#111;border-color:#312600}
 .mp-client-card{display:flex;align-items:stretch;flex-direction:column;justify-content:space-between;gap:13px;padding:18px 19px;border:1px solid #668398;border-radius:11px;background:#21394d;color:#fff;min-width:0}
 .mp-client-card--offered{background:#ffad59;color:#241609;border-color:#f47d1e}
 .mp-client-card--declined{background:#871e28;color:#fff;border-color:#ff8e97}
 .mp-client-card--paid{background:#185337;color:#fff;border-color:#7ed7a7}
 .mp-list .mp-client-name{display:inline;padding:0;border:0;border-radius:0;background:transparent;color:inherit;font-weight:800;text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere}
 .mp-client-identity{min-width:0;overflow-wrap:anywhere}.mp-client-part{margin:4px 0}.mp-card-state{font-size:.87rem;font-weight:750}
 .mp-card-actions{display:flex;flex-wrap:wrap;gap:7px;align-items:center}
 .mp-card-actions .mp-btn[data-current=true]{outline:2px solid currentColor;outline-offset:-4px}
 .mp-client-card .mp-btn{margin:0;background:#162433;color:#fff;white-space:normal}
 @media(max-width:540px){.mp-client-card{align-items:stretch;flex-direction:column;gap:8px}.mp-client-card .mp-btn{width:100%}}
 `;root.replaceChildren(css);
 const shell=document.createElement('div');shell.className='mp-wrap';root.append(shell);
 const mk=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!==undefined)x.textContent=txt;return x};
 const head=mk('div','mp-head');head.append(mk('h2','', '🔔 Clients passifs — recherche en veille'),mk('p','mp-muted','Inscription gratuite, relance manuelle, contact personnalisé, proposition de 7,90 € uniquement après vérification.'));
 const summary=mk('div','mp-summary'),status=mk('p','mp-muted');head.append(summary);
 const filter=mk('select');filter.setAttribute('aria-label','Filtrer les dossiers passifs');status.setAttribute('role','status');[['','Tous sauf veille expirée'],['@new','Nouvelles correspondances'],['@complaints','Contestations non lues'],['@read','Contestations lues'],['@declined','Refus clients'],['@accepted','Acceptées sans paiement'],['@lost','Recherches perdues'],['@all','Tous les dossiers'],['@expired','Veilles expirées'],['veille','En veille'],['piste_a_verifier','Piste à vérifier'],['contacte','Contactés'],['offre_envoyee','Offre envoyée'],['paye','Payés'],['cloture','Clôturés']].forEach(([v,l])=>filter.add(new Option(l,v)));
 const reload=mk('button','mp-btn','↻ Actualiser');head.append(filter,reload,status);shell.append(head);
 const layout=mk('div',embedded?'mp-embedded':'mp-layout'),list=mk('div','mp-list'),detail=mk('div','mp-detail','Choisissez un client.');
 if(!embedded)detail.id='meca-passif-detail';
 if(embedded){layout.append(detail);root.hidden=true;head.replaceChildren(status);head.style.cssText='padding:0;border:0;background:none;margin:0';}
 else{layout.append(list,detail);layout.style.gridTemplateColumns='1fr';detail.hidden=true;}
 shell.append(layout);
 const query=new URLSearchParams(location.hash.split('?')[1]||'');
 const requested=embedded?.id||query.get('passif');
 filter.value=Object.keys(passifViews).find(v=>passifViewSlug(v)===query.get('vue'))||'';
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
 const btn=(name,action)=>{const b=mk('button','mp-btn',name);b.type='button';b.onclick=async()=>{b.disabled=true;try{await action()}catch(e){(detail.querySelector('.mp-action-status')||status).textContent=e.message||String(e)}finally{b.disabled=false}};return b};
 const field=(title,value='',area=false)=>{const label=mk('label','',title),control=mk(area?'textarea':'input');if(!area)control.type='text';control.value=String(value||'');label.append(control);return [label,control]};
 const matches=(p,view)=>{
  switch(view){
   case '@all':return true;
   case '@expired':return expired(p);
   case '@new':return unread(p);
   case '@complaints':return !!p.contestation_non_lue;
   case '@read':return !!p.contestation_recue_le&&!p.contestation_non_lue;
   case 'offre_envoyee':return sentOffer(p);
   case '@declined':return declinedOffer(p);
   case '@accepted':return acceptedOffer(p)&&!passiveClosed(p);
   case '@lost':return lostPassive(p);
   case 'cloture':return passiveClosed(p);
   case 'paye':return paidOffer(p);
   case 'veille':return p.statut==='veille'&&!expired(p);
   default:return view?p.statut===view:!expired(p);
  }
 };
 const stateLabel=p=>paidOffer(p)?'Paiement confirmé'
  :lostPassive(p)?'Recherche perdue : dossier et suivi passif clôturés'
  :expired(p)?'Veille expirée'
  :passiveClosed(p)?'Demande passive clôturée'
  :declinedOffer(p)?'Refus client'
  :acceptedOffer(p)?'Demande acceptée · paiement non confirmé'
  :p.proposition_envoyee_le?'Offre envoyée par Mécascope'
  :sentOffer(p)?'Envoi noté manuellement'
  :({veille:'En veille',piste_a_verifier:'Piste à vérifier',contacte:'Contacté'}[p.statut]||'À suivre');
 function applyFilter(view){
  filter.value=view;
  history.replaceState(history.state,'',passiveListUrl(passifViewSlug(view)));
  selected='';detail.hidden=true;draw();
 }
 function draw(){
  summary.replaceChildren();
  for(const [view,label] of [['@all','Dossiers'],['veille','En veille'],['offre_envoyee','Offres envoyées'],['@new','Nouvelles correspondances'],['@complaints','Contestations non lues'],['@read','Contestations lues'],['@declined','Refus clients'],['@accepted','Acceptées sans paiement'],['cloture','Clôturées'],['@lost','Recherches perdues'],['paye','Payés']]){
   const tile=mk('button','mp-metric',label+' : '+clients.filter(p=>matches(p,view)).length);
   tile.type='button';tile.setAttribute('aria-pressed',String(filter.value===view));
   tile.onclick=()=>applyFilter(view);summary.append(tile);
  }
  list.replaceChildren();const filtered=clients.filter(p=>matches(p,filter.value));
  if(!filtered.length)list.append(mk('p','mp-muted',filter.value==='@new'?'Aucune nouvelle correspondance à examiner.':'Aucun dossier dans ce filtre.'));
  for(const p of filtered){
   const tone=tileTone(p);
   const card=mk('article','mp-client-card mp-client-card--'+tone);
   const name=[p.prenom,p.nom].filter(Boolean).join(' ')||'Client passif';
   const identity=mk('div','mp-client-identity');
   const title=mk('a','mp-client-name',name);title.href=passiveFolderUrl(p,filter.value);
   title.setAttribute('aria-current',String(p.id===selected));
   const c=p.criteres||{};
   identity.append(title,mk('div','mp-client-part',[c.part,[c.brand,c.model,c.year].filter(Boolean).join(' ')].filter(Boolean).join(' · ')||'Pièce non renseignée'));
   const state=mk('div','mp-card-state',stateLabel(p)+(unread(p)?' · Nouvelle correspondance':'')+(p.contestation_non_lue?' · Réponse commerciale non lue':''));
   identity.append(state);card.append(identity);
   const search=btn('Lancer la recherche',async()=>beginPassiveSearch(passiveFolderUrl(p,filter.value,true)));
   search.setAttribute('aria-label','Lancer la recherche pour '+name);

   const actions=mk('div','mp-card-actions');
   actions.append(search);
   if(!paidOffer(p)&&!passiveClosed(p)&&!expired(p)){
    const cardAction=(label,payload,question,current=false)=>{
     const control=btn(label,async()=>{
      if(!confirm(question))return;
      actions.querySelectorAll('button').forEach(b=>b.disabled=true);
      try{
       await call({...payload,id:p.id});
       await load();
       status.textContent='Suivi enregistré. Aucun e-mail ni paiement déclenché.';
       void window.mecaUpdatePassiveBadge?.();
      }finally{actions.querySelectorAll('button').forEach(b=>b.disabled=false);}
     });
     control.setAttribute('aria-label',label+' pour '+name);
     control.dataset.current=String(current);
     return control;
    };
    actions.append(
     cardAction('Clôturer la demande passive',{action:'close'},'Clôturer la recherche passive ? Le dossier principal et l’historique sont conservés. Un lien de paiement déjà envoyé reste utilisable.'),
     cardAction(declinedOffer(p)?'Retirer le refus':'Refus client',{action:'track-offer',choice:declinedOffer(p)?'undo-decline':'declined'},declinedOffer(p)?'Retirer le refus noté ?':'Noter le refus confirmé par le client ?',declinedOffer(p))
    );
    if(!sentOffer(p))actions.append(cardAction('Demande envoyée',{action:'track-offer',choice:'sent'},'Noter que tu as déjà envoyé la proposition ? Ce bouton ne l’envoie pas.'));
    else {const sent=btn('Demande envoyée',async()=>{});sent.disabled=true;sent.dataset.current='true';actions.append(sent);}

    actions.append(cardAction(acceptedOffer(p)?'Retirer l’acceptation':'Demande acceptée',{action:'track-offer',choice:acceptedOffer(p)?'undo-accept':'accepted'},acceptedOffer(p)?'Retirer l’acceptation notée ?':'Noter l’accord du client sans le marquer comme payé ?',acceptedOffer(p)));
   }
   card.append(actions);list.append(card);
  }
 }
 let passiveMessages=[],loadRevision=0;
 async function load(){
  const rev=++loadRevision;
  if(embedded){
   const d=await call({action:'offer-context',dossier_id:embedded.id});
   if(rev!==loadRevision||!root.isConnected)return;
   root.hidden=!d.passif;
   if(d.passif){passiveMessages=d.messages||[];show(d.passif);}
   return;
  }
  const d=await call({action:'list'});if(rev!==loadRevision)return;
  clients=Array.isArray(d.clients)?d.clients:[];draw();status.textContent=clients.length+' dossier(s) passif(s) chargé(s).';
  if(!selected)return;
  const p=clients.find(x=>x.id===selected);
  if(!p){detail.hidden=false;detail.textContent='Ce dossier passif est introuvable.';return;}
  if(linkedPassif(p)){location.replace(passiveFolderUrl(p,filter.value));return;}
  const context=await call({action:'offer-context',passif_id:p.id}).catch(()=>null);
  if(rev!==loadRevision)return;
  passiveMessages=context?.messages||[];detail.hidden=false;show(p);
 }
 function show(p){
  const notice=embedded&&p.contestation_non_lue; if(notice&&embedded.host.parentElement?.tagName==='DETAILS')embedded.host.parentElement.open=true;
  detail.replaceChildren();const identity=mk('div');identity.append(mk('h2','',[p.prenom,p.nom].filter(Boolean).join(' ')||'Client passif'));detail.append(mk('p','mp-muted','État : '+p.statut+' · Depuis le '+when(p.cree_le)+' · Zone '+p.zone+' · '+(expiry(p)?'Fin de veille : '+when(expiry(p))+(p.duree_jours?' ('+p.duree_jours+' jours)':''):p.offre_directe?'Proposition directe, sans veille':p.statut==='veille'?'Veille sans échéance':'Aucune échéance renseignée')));
  if(p.email){const mail=mk('a','',p.email);mail.href='mailto:'+p.email;identity.append(mail,mk('p'))}
  if(p.telephone){const phone=mk('a','',p.telephone);phone.href='tel:'+String(p.telephone).replace(/[^+\d]/g,'');identity.append(phone)}
  if(p.contestation_non_lue){
   const complaintAlert=mk('p','mp-warning','⚠️ Une réponse ou une contestation est à consulter dans l’onglet Devis.');
   detail.append(complaintAlert);
   const acknowledge=btn('Marquer la contestation comme lue',async()=>{await call({action:'ack-contestation',id:p.id});p.contestation_non_lue=false;await load();status.textContent='Contestation marquée comme lue, conversation conservée.'});
   detail.append(acknowledge);
  }
    const c=p.criteres||{};identity.append(mk('p','mp-muted','Recherche : '+[c.brand,c.model,c.year,c.engine,c.part,'OEM '+(c.ref||c.gearbox_ref||'non indiqué'),'VIN '+(c.vin||'non indiqué')].filter(Boolean).join(' · ')));
  const shared=!embedded&&window.mecaCreateDossierWorkspace?.();
  let pane=detail;
  if(shared){
   const row={...p,_meca_admin_passive:true,reference:'Veille passive',contact:[p.prenom,p.nom].filter(Boolean).join(' '),details:p.criteres||{}};
   const intake=window.mecaDossierIntake?.(()=>shared.select('messages',{focus:true}));
   if(intake){intake.setDossier(row);shared.header.append(intake.element)}else shared.header.append(identity);
   const back=mk('a','btn dark small','← Retour aux clients passifs');back.href=passiveListUrl(passifViewSlug(filter.value));shared.header.append(back);
   shared.setDossier(row);
   const proposalsBrief=window.mecaDossierPropositions?.(shared);
   if(proposalsBrief){shared.header.append(proposalsBrief.element);proposalsBrief.setDossier(p,'passif');}
   detail.append(shared.element);
   shared.panes.quote.append(mk('p','mp-muted','Aucun devis de recherche humaine lié à cette veille.'));
   shared.panes.payments.append(mk('p','mp-muted',p.paiement_confirme_le?'Paiement de 7,90 € confirmé le '+when(p.paiement_confirme_le)+'.':p.statut==='offre_envoyee'?'Proposition à 7,90 € envoyée, paiement non confirmé.':'Aucun paiement confirmé.'));
   if(p.contestation_non_lue)shared.select('quote');
  }else if(!embedded)detail.prepend(identity);
  const localStatus=mk('p','mp-muted mp-action-status');localStatus.setAttribute('role','status');detail.append(localStatus);
  const section=title=>{const s=mk('section');s.append(mk('h3','',title));pane.append(s);return s};
  const composer=embedded?.composer||window.mecaCreatePassiveComposer?.({standalone:true,onSent:()=>selected===p.id&&load().then(()=>window.mecaUpdatePassiveBadge?.()).catch(e=>localStatus.textContent=e.message)});
  if(!embedded)composer?.setDossier(p);
  if(composer&&!embedded&&(p.paiement_confirme_le||p.contestation_non_lue))composer.trigger.textContent='Voir la conversation et les aperçus';
  if(shared)pane=shared.panes.research;
  const research=section('Relancer le moteur Mécascope 2.0');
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
    box.append(link,mk('p'),btn('Reprendre cette piste',async()=>{embedded?.onResearch?.();composer?.selectCandidate(u.href);localStatus.textContent='Annonce préremplie dans la proposition : vérifiez-la avant enregistrement.'}));
    hits.append(box);
   }
  }
  showHits(Array.isArray(p.pistes)?p.pistes:[]);
  const refreshHits=btn('🔎 Actualiser les pistes de veille',async()=>{
   localStatus.textContent='Recherche du moteur en cours…';const d=await call({action:'search',id:p.id});
   const found=Array.isArray(d.pistes)?d.pistes:[];p.pistes=found;showHits(found);
   void window.mecaUpdatePassiveBadge?.();
   localStatus.textContent=found.length+' piste(s) à contrôler.';
  });
  const blocked=expired(p)||passiveClosed(p)||p.statut==='offre_envoyee'||paidOffer(p);
  refreshHits.disabled=blocked;
  research.append(refreshHits,hits);
  if(!embedded){
   const engine=window.mecaDossierEngine?.create(p.id,'passif');
   if(engine){research.prepend(engine.element);
    if(window.mecaConsumePassiveSearch(location.hash)){shared?.select('research');detail.scrollIntoView?.({block:'start'});void engine.run();}
   }
  }
  const offerStatus=embedded?.offerStatus||research;
  if(embedded?.offerStatus)offerStatus.replaceChildren();
  if((sentOffer(p)||declinedOffer(p))&&!paidOffer(p)&&!passiveClosed(p)&&!expired(p)){
   const refused=declinedOffer(p);
   offerStatus.append(mk('p','mp-muted',refused?'Refus noté le '+when(p.offre_refusee_le)+'.':'Ne noter un refus que si le client l’a confirmé.'));
   offerStatus.append(btn(refused?'Retirer la mention de refus':'Noter le refus du client',async()=>{
    if(!confirm(refused?'Retirer la mention de refus ?':'Noter le refus confirmé par le client ? Cette mention ne change pas le lien de paiement et ne lui envoie rien.'))return;
    await call({action:'record-decline',id:p.id,declined:!refused});
    await load();
   }));
  }
  if(unread(p)){
   research.append(mk('p','mp-warning','Nouvelles correspondances à examiner. Consultez les pistes et vérifiez leur compatibilité.'));
   research.append(btn('Marquer ces correspondances comme examinées',async()=>{
    await acknowledge(p);
    if(embedded){await load();status.textContent='Correspondances examinées. Aucun message envoyé.';return;}
    draw();
    if(selected===p.id){
     if(filter.value==='@new'){selected='';draw();detail.textContent='Correspondances examinées. Choisissez un autre dossier ou changez de filtre.';}
     else show(p);
    }
    status.textContent='Correspondances marquées comme examinées. Aucun message envoyé.';
   }));
  }
  if(expired(p))research.append(mk('p','mp-warning','Veille expirée : ne relancez pas cette recherche ni son offre sans nouveau choix du client.'));
  if(shared)pane=shared.panes.messages;
  const commercialType=entry=>['offre','question_offre','contestation','reponse_contestation','reponse_offre'].includes(entry.type);
  const incoming=entry=>['question_offre','contestation','reponse_client'].includes(entry.type);
  const msg=section('Échanges hors proposition');
  const hostedQuote=embedded?.commercial||shared?.panes?.quote;
  if(embedded?.commercial)hostedQuote.replaceChildren();
  if(shared)pane=shared.panes.quote;
  const quotes=hostedQuote?mk('section'):section('Proposition commerciale à 7,90 €');
  if(hostedQuote){quotes.append(mk('h3','','Proposition commerciale à 7,90 €'));hostedQuote.append(quotes);}
  const commercialMessages=passiveMessages.filter(commercialType);
  quotes.hidden=!commercialMessages.length&&!p.proposition_envoyee_le;
  if(!quotes.hidden){
   const state=paidOffer(p)?'Paiement confirmé le '+when(p.paiement_confirme_le):declinedOffer(p)?'Offre refusée le '+when(p.offre_refusee_le):acceptedOffer(p)?'Accord noté le '+when(p.offre_acceptee_le)+' · paiement non confirmé':'Paiement non confirmé';
   quotes.append(mk('p','mp-muted',state));
   if(!commercialMessages.some(x=>x.type==='offre')&&p.proposition_envoyee_le)quotes.append(mk('p','mp-muted','Proposition envoyée le '+when(p.proposition_envoyee_le)+' · texte d’origine non enregistré.'));
   if(p.contestation_non_lue)quotes.append(btn('Marquer la réponse commerciale comme lue',async()=>{await call({action:'ack-contestation',id:p.id});await load();}));
   if(composer&&!embedded&&p.paiement_confirme_le)quotes.append(btn('Voir les aperçus de la proposition',async()=>{
    shared?.select('research',{focus:true});if(composer.panel.hidden)composer.trigger.click();
   }));
  }
  for(const entry of passiveMessages){
   const bubble=mk('div','mp-hit');const content=mk('p','',entry.contenu||'');content.style.whiteSpace='pre-wrap';
   bubble.append(window.mecaInteractionClock.header(entry.sujet||'Message',entry.envoye_le,incoming(entry)?'Reçu le ':'Envoyé le '),content);
   if(!incoming(entry))bubble.append(window.mecaInteractionClock.mail(entry));
   (commercialType(entry)?quotes:msg).append(bubble);
  }
  const installComposer=(area,commercial=false)=>{
   const [sl,subject]=field('Objet',commercial?'Mécascope — votre proposition à 7,90 €':'Mécascope — suivi de votre recherche passive'),
    [bl,body]=field('Texte du message',commercial?'Bonjour, voici notre réponse au sujet de votre proposition :\n\n':'Bonjour, cherchez-vous toujours cette pièce ?',true);
   const key=p.id+(commercial?':offre':'');
   const draft=drafts.get(key);
   if(draft){subject.value=draft.subject;body.value=draft.body;}
   const remember=()=>drafts.set(key,{subject:subject.value,body:body.value});
   subject.oninput=remember;body.oninput=remember;
   const reply=btn(commercial?'✉ Répondre au sujet de cette offre':'✉ Envoyer un e-mail',async()=>{
    if(!confirm('Envoyer ce message au client ?'))return;
    const d=await call({action:'message',id:p.id,sujet:subject.value,contenu:body.value,commercial,reponse_contestation:commercial&&p.contestation_non_lue===true});
    drafts.delete(key);await load();status.textContent=d.message;
   });
   area.append(sl,bl,reply);
   return {body,remember};
  };
  if(!quotes.hidden)installComposer(quotes,true);
  const {body,remember}=installComposer(msg);
  if(shared)pane=shared.panes.tools;
  const human=section('Accompagnement : recherche humaine');
  const humanLink=mk('input');const insertLink=btn('Insérer le lien dans le brouillon',async()=>{if(!humanLink.value)return;body.value=body.value.trim()+'\n\nSi vous souhaitez confier cette recherche à un spécialiste Mécascope, voici votre lien de reprise : '+humanLink.value;remember();shared?.select('messages');body.focus()});insertLink.hidden=true;humanLink.readOnly=true;humanLink.hidden=true;humanLink.setAttribute('aria-label','Lien de reprise de la recherche humaine');
  human.append(mk('p','mp-muted','Le client choisit la formule et valide lui-même son empreinte. Préparer le lien ne déclenche aucun e-mail.'),btn('Préparer le lien de recherche humaine',async()=>{const d=await call({action:'human-link',id:p.id});let link;try{link=new URL(d.url||d.lien||d.human_url||d.human_link||d.lien_humain||'')}catch{throw Error('Le lien sécurisé n’a pas été retourné.')}if(link.protocol!=='https:'||!['xn--mcascope-b1a.fr','www.xn--mcascope-b1a.fr'].includes(link.hostname))throw Error('Lien de reprise invalide.');humanLink.hidden=false;insertLink.hidden=false;humanLink.value=link.href;humanLink.focus();humanLink.select();status.textContent='Lien prêt à copier. Aucun e-mail envoyé.'}),humanLink,insertLink);
  if(!embedded){
   if(shared)pane=shared.panes.research;
   const payment=section('Proposition à 7,90 €');
   if(composer)payment.append(composer.trigger,composer.panel);
   payment.append(mk('p','mp-muted','Proposition envoyée : '+when(p.proposition_envoyee_le)+' · Paiement confirmé : '+when(p.paiement_confirme_le)));
  }
  if(!p.paiement_confirme_le&&['veille','contacte','piste_a_verifier'].includes(p.statut)&&!expired(p))detail.append(btn('Clôturer la veille',async()=>{if(!confirm('Clôturer ce dossier sans supprimer l’historique ?'))return;await call({action:'close',id:p.id});await load();void window.mecaUpdatePassiveBadge?.()}));
 }
 filter.onchange=()=>applyFilter(filter.value);
 reload.onclick=()=>load().then(()=>window.mecaUpdatePassiveBadge?.()).catch(e=>status.textContent=e.message);
 root.mecaReloadPassive=()=>load().catch(e=>{status.textContent='Chargement impossible : '+e.message});
 await root.mecaReloadPassive();
};
