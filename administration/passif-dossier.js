'use strict';
(()=>{
 const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 const checkoutOrigin='https://xn--mcascope-b1a.fr';
 const el=(tag,text,className)=>{const o=document.createElement(tag);if(text!=null)o.textContent=text;if(className)o.className=className;return o};
 const button=(text,primary=false)=>{const b=el('button',text,'btn '+(primary?'orange':'dark'));b.type='button';return b};
 const checked=(text)=>{
  const label=el('label');label.style.cssText='display:flex;align-items:flex-start;gap:8px;margin:12px 0;line-height:1.55';
  const input=el('input');input.type='checkbox';input.style.cssText='width:18px;height:18px;flex-shrink:0;margin-top:3px';
  label.append(input,el('span',text));return {label,input};
 };
 const field=(title,value='',type='text')=>{
  const label=el('label',title);label.style.cssText='display:grid;gap:5px;margin:9px 0;font-weight:650';
  const input=el('input');input.type=type;input.value=value;input.style.cssText='width:100%;box-sizing:border-box;padding:9px';
  label.append(input);return {label,input};
 };
 const choice=(title,choices,value)=>{
  const label=el('label',title);label.style.cssText='display:grid;gap:5px;margin:9px 0;font-weight:650';
  const input=el('select');input.style.cssText='width:100%;padding:8px';
  input.append(new Option('Ne pas indiquer',''),...choices.map(([value,name])=>new Option(name,value)));
  input.value=value||'';label.append(input);return {label,input};
 };
 const call=async payload=>{
  const r=await fetch('/api/passif',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const d=await r.json().catch(()=>({}));if(!r.ok||d.ok!==true)throw Error(d.message||'La proposition est momentanément indisponible.');
  return d;
 };
 const link=value=>{
  try{const u=new URL(String(value||''));return u.protocol==='https:'&&u.hostname.includes('.')&&!u.username&&!u.password?u:null}
  catch{return null}
 };
 const checkout=value=>{
  const u=link(value);return u?.origin===checkoutOrigin&&u.pathname==='/passif-paiement.html'&&/^[a-f0-9]{64}$/.test(u.searchParams.get('token')||'')?u:null;
 };
 const options=items=>{
  const list=new Map();
  for(const item of items){
   const u=link(item?.url);
   const name=String(item?.titre||item?.title||'').trim();
   if(u&&name.length>=6){u.hash='';if(!list.has(u.href))list.set(u.href,name)}
  }
  return [...list].slice(0,30);
 };

 let sequence=0;
 window.mecaCreatePassiveComposer=function({standalone=false,onSent=null}={}){
  let row=null,generation=0,loadedId=null,context=null,sentLink='',draftLink='',pick=null,pendingPick=null;
  const trigger=button('Proposer le lien à 7,90 €',true);
  trigger.style.cssText='margin-top:10px;max-width:100%;white-space:normal';
  trigger.hidden=true;trigger.style.display='none';trigger.setAttribute('aria-expanded','false');
  const panel=el('section',null,'meca-passif-dossier-composer');panel.hidden=true;
  panel.id='meca-passif-dossier-'+(++sequence);panel.style.cssText='margin:14px 0;padding:16px;border:1px solid #d5aa6d;border-radius:12px;background:#1f2936;overflow-wrap:anywhere;box-sizing:border-box';
  trigger.setAttribute('aria-controls',panel.id);
  const title=el('h3','Conversation client : proposition du lien à 7,90 €');title.tabIndex=-1;
  const status=el('p','','muted');status.setAttribute('role','status');
  const body=el('div');panel.append(title,status,body);
  const isCurrent=(id,rev)=>row?.id===id&&rev===generation;
  const setDossier=value=>{
   const next=UUID.test(value?.id||'')?value:null;
   if(next?.id===row?.id){row=next;return}
   row=next;generation++;context=null;sentLink='';draftLink='';loadedId=null;pick=null;pendingPick=null;body.replaceChildren();status.textContent='';
   panel.hidden=true;trigger.hidden=!row;trigger.style.display=row?'':'none';trigger.setAttribute('aria-expanded','false');
  };
  async function load(preserveNotice=false){
   const id=row?.id,rev=generation;if(!id)return;
   if(!preserveNotice)status.textContent='Chargement de la conversation et des pistes…';
   try{
    const result=await call({action:'offer-context',[standalone?'passif_id':'dossier_id']:id});
    if(!isCurrent(id,rev))return;
    if(!result.dossier?.id)throw Error('Dossier introuvable.');
    context=result;loadedId=id;
    if(!preserveNotice)status.textContent='';
    render(id,rev);
   }catch(error){if(isCurrent(id,rev)){loadedId=null;status.textContent=error.message;const retry=button('Réessayer');retry.onclick=()=>load();body.replaceChildren(retry)}}
  }
  trigger.onclick=()=>{
   if(!row)return;
   panel.hidden=!panel.hidden;trigger.setAttribute('aria-expanded',String(!panel.hidden));
   if(panel.hidden)return;
   title.focus({preventScroll:true});panel.scrollIntoView?.({block:'nearest',behavior:'smooth'});
   if(loadedId!==row.id)load();
  };
  function render(id,rev){
   const {dossier,messages=[],passif}=context;
   const localRow=row;
   body.replaceChildren();
   const person=[dossier.prenom,dossier.nom].filter(Boolean).join(' ');
   body.append(el('p','Destinataire : '+[person,dossier.email].filter(Boolean).join(' · ')));
   if(/^[+]?[0-9 .()-]{9,24}$/.test(dossier.telephone||'')){
    const a=el('a','Appeler le client : '+dossier.telephone);a.href='tel:'+dossier.telephone.replace(/[^+\d]/g,'');body.append(a);
   }
   const history=el('section',null,'meca-passif-dossier-history');
   history.append(el('h4','Historique de cette proposition'));
   if(!messages.length)history.append(el('p','Aucun e-mail envoyé pour cette proposition.','muted'));
   for(const m of messages){
    const bubble=el('article');bubble.style.cssText='margin:7px 0;padding:10px;border:1px solid #61778e;border-radius:8px;background:#21374e';
    bubble.append(window.mecaInteractionClock.header(m.sujet||'Message',m.envoye_le));
    const text=el('p',m.contenu||'');text.style.whiteSpace='pre-wrap';bubble.append(text);history.append(bubble);
   }
   body.append(history);
   if(['offre_envoyee','paye'].includes(passif?.statut)){
    const response=el('section');response.append(el('h4','Répondre au client au sujet de cette proposition'));
    const replySubject=field('Objet de la réponse','Votre proposition Mécascope à 7,90 €');replySubject.input.maxLength=150;
    const messageLabel=el('label','Votre réponse');const replyBody=el('textarea');
    replyBody.rows=5;replyBody.maxLength=3000;replyBody.style.cssText='display:block;width:100%;padding:10px';messageLabel.append(replyBody);
    const reply=button('Envoyer la réponse par e-mail',true);
    const refreshHistory=button('Actualiser les échanges');
    refreshHistory.onclick=()=>load();
    reply.onclick=async()=>{
     const sujet=replySubject.input.value.trim(),contenu=replyBody.value.trim();
     if(sujet.length<4||contenu.length<10){status.textContent='Renseignez un objet et une réponse d’au moins 10 caractères.';return;}
     if(!confirm('Envoyer cette réponse à '+dossier.email+' ?'))return;
     reply.disabled=true;refreshHistory.disabled=true;replySubject.input.disabled=true;replyBody.disabled=true;
     try{
      const data=await call({action:'message',id:passif.id,sujet,contenu,commercial:true,reponse_proposition:true});
      if(!isCurrent(id,rev))return;
      status.textContent=data.message;await load(true);
     }catch(error){if(isCurrent(id,rev))status.textContent=error.message}
     finally{reply.disabled=false;refreshHistory.disabled=false;replySubject.input.disabled=false;replyBody.disabled=false;}
    };
    response.append(replySubject.label,messageLabel,reply,refreshHistory);body.append(response);
   }
   const paySection=el('section');paySection.style.cssText='padding:12px;border:1px solid #6b8aa1;border-radius:8px;margin-top:12px';paySection.hidden=true;
   const updateLink=(url,sent)=>{
    paySection.hidden=false;paySection.replaceChildren(el('h4','Lien de paiement client : 7,90 €'));
    const target=checkout(url);
    paySection.append(el('p',sent?'Lien de règlement envoyé. La pièce n’est pas comprise dans les 7,90 €.':'Brouillon : le lien ne permet pas de payer avant l’envoi de l’offre.','muted'));
    if(target){
     const visible=field('Adresse du lien de paiement',target.href);visible.input.readOnly=true;paySection.append(visible.label);
     if(sent){
      const copy=button('Copier le lien de paiement');
      copy.onclick=async()=>{try{await navigator.clipboard.writeText(target.href);status.textContent='Lien de paiement copié.'}catch{visible.input.focus();visible.input.select();status.textContent='Le lien est sélectionné pour copie.'}};
      paySection.append(copy);
     }
    }
   };
   if(passif?.statut==='paye'||passif?.statut==='offre_envoyee'){
    body.append(el('p',passif.statut==='paye'?'Paiement confirmé : 7,90 €.':'Proposition envoyée : paiement en attente.', 'muted'),paySection);
    if(sentLink)updateLink(sentLink,true);
    else paySection.hidden=true;
    const historyPanel=el('section');historyPanel.style.cssText='padding:14px;border:1px solid #6b8aa1;border-radius:10px;margin-top:12px;background:#1d3447';
    historyPanel.append(el('h4','Aperçus des e-mails du dossier'));
    historyPanel.append(el('p','Les aperçus restent consultables après l’envoi ou le paiement. Ils n’envoient aucun e-mail et ne déclenchent aucun paiement.','muted'));
    const viewer=el('div');viewer.hidden=true;
    const viewerTitle=el('h4');
    const viewerFrame=el('iframe');viewerFrame.title='Aperçu sécurisé du courrier Mécascope';
    viewerFrame.setAttribute('sandbox','');viewerFrame.setAttribute('referrerpolicy','no-referrer');
    viewerFrame.style.cssText='width:100%;height:650px;max-width:100%;border:0;border-radius:10px;background:#fff';
    const viewerTextLabel=el('label','Texte intégral du courrier envoyé au client :');
    viewerTextLabel.style.cssText='display:grid;gap:8px;margin:12px 0;font-weight:650';
    const viewerText=el('textarea');viewerText.readOnly=true;viewerText.rows=13;viewerText.style.cssText='display:block;width:100%;min-height:240px;padding:13px;border:1px solid #6c849a;border-radius:8px;background:#fff;color:#20354b;box-sizing:border-box;font:14px/1.6 Arial,sans-serif;resize:vertical';
    viewerTextLabel.append(viewerText);
    const viewerLayout=el('div');viewerLayout.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:15px;align-items:start';
    viewerLayout.append(viewerTextLabel,viewerFrame);
    viewer.append(viewerTitle,viewerLayout);
    const see=kind=>{
     const action=kind==='paid'?'preview-after-payment':'preview-sent-offer';
     const item=button(kind==='paid'?'👁 Voir l’e-mail après paiement':'👁 Revoir la proposition à 7,90 €');
     item.onclick=async()=>{
      item.disabled=true;status.textContent='Chargement de l’aperçu…';
      try{
       const data=await call({action,id:passif.id});
       if(!isCurrent(id,rev))return;
       viewerTitle.textContent=data.subject||'Aperçu Mécascope';
       viewerText.value=data.text||'Le texte intégral de cet e-mail est intégré à l’aperçu visuel.';
       viewerFrame.srcdoc='<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src https://xn--mcascope-b1a.fr; style-src \'unsafe-inline\'">'+data.html.replace(/ href="[^"]*"/gi,'');
       viewer.hidden=false;status.textContent='Aperçu affiché. Aucun message envoyé.';
       viewer.scrollIntoView?.({behavior:'smooth',block:'nearest'});
      }catch(error){status.textContent='Impossible d’afficher l’aperçu : '+String(error.message||error)}
      finally{item.disabled=false}
     };
     return item;
    };
    historyPanel.append(see('offer'),see('paid'),viewer);body.append(historyPanel);
    return;
   }
   if(!dossier.email){body.append(el('p','Renseignez l’adresse e-mail du client dans son dossier avant de préparer une proposition.','muted'));return}
   if(standalone&&(context.expire||passif?.statut==='cloture')){
    body.append(el('p','Cette veille est clôturée. Il faut une nouvelle demande du client avant de proposer un lien.','muted'));return;
   }
   body.append(el('h4','1. Choisir l’annonce'));
   body.append(el('p','Collez l’annonce que vous avez trouvée, même si le moteur ne l’a pas proposée. Le client peut payer ou poser une question à Mécascope avant de payer. Le lien du fournisseur n’apparaît et n’est envoyé qu’après confirmation de Stripe.','muted'));
   const manualUrl=field('Lien HTTPS de l’annonce fournisseur',passif?.fournisseur_url||'','url');
   const partTitle=field('Désignation de la pièce (sans nom de vendeur)',passif?.titre_piece||dossier.criteres?.part||localRow.details?.part||'');
   const note=field('Précision au client, communiquée après le paiement (facultatif)',passif?.fournisseur_note||'');
   manualUrl.input.maxLength=1900;partTitle.input.maxLength=220;note.input.maxLength=1200;
   const estimate=localRow.estimation_prix_piece||{};
   const fill=el('select');fill.style.cssText='width:100%;padding:8px';
   fill.setAttribute('aria-label','Reprendre une annonce des recherches');
   const selectHint=el('label','Reprendre une annonce des recherches');
   selectHint.style.cssText='display:grid;gap:5px;margin:9px 0';
   selectHint.append(fill);
   function populate(){
    const report=row?.estimation_prix_piece||estimate;
    const available=options([...(passif?.pistes||[]),...(dossier.pistes||[]),...['sources','offres_archive','historique_annonces','tavily_resultats','serpapi_resultats'].flatMap(k=>Array.isArray(report[k])?report[k]:[])]);
    fill.replaceChildren(new Option(available.length?'Sélectionner une annonce à vérifier':'Aucun lien dans les résultats chargés : collez l’annonce ci-dessous',''));
    for(const [url,name] of available)fill.append(new Option(name+' · '+new URL(url).hostname,url));
    fill.onchange=()=>{
     const found=available.find(x=>x[0]===fill.value);
     if(found){manualUrl.input.value=found[0];if(!partTitle.input.value.trim())partTitle.input.value=dossier.criteres?.part||'';invalidate();renderApproval()}
    };
   }
   populate();
   const refresh=button('Actualiser les annonces chargées');refresh.onclick=populate;
   body.append(selectHint,refresh,manualUrl.label,partTitle.label);
   body.append(el('h4','2. Détails à afficher dans le mail'));
   body.append(el('p','Sélectionnez uniquement les points que vous avez contrôlés. Le nom du vendeur et l’adresse restent privés.','muted'));
   const d=passif?.proposition_details||{};
   const model=checked('Le modèle correspond');model.input.checked=d.model===true;
   const stock=checked('L’annonce indique la pièce disponible');stock.input.checked=d.stock===true;
   const fields={
    price:field('Prix annoncé de la pièce (€)',d.price||''),
    origin:choice('Pays du fournisseur',[['france','France'],['etranger','Étranger']],d.origin),
    delivery:choice('Livraison',[['oui','Livraison proposée'],['non','Pas de livraison']],d.delivery),
    deliveryPrice:field('Prix de la livraison (€)',d.deliveryPrice||''),
    civilite:choice('Formule de politesse',[['madame','Madame'],['monsieur','Monsieur'],['neutre','Bonjour + prénom / nom']],d.civilite||passif?.civilite||'neutre'),
    reference:choice('Référence OEM / pièce',[['exacte','Correspondance exacte'],['compatible','Différente, équivalence vérifiée']],d.reference),
    year:choice('Année du véhicule',[['exacte','Année exacte vérifiée'],['plage','Année différente ou plage compatible']],d.year),
    condition:choice('État annoncé',[['neuve','Neuve'],['occasion','D’occasion'],['reconditionnee','Reconditionnée']],d.condition),
    yearStart:field('Compatible à partir de',d.yearStart||''),
    yearEnd:field('Compatible jusqu’en',d.yearEnd||'')
   };
   fields.price.input.inputMode='decimal';fields.price.input.maxLength=16;
   fields.deliveryPrice.input.inputMode='decimal';fields.deliveryPrice.input.maxLength=16;fields.deliveryPrice.input.placeholder='Ex. 12,90';
   for(const k of ['yearStart','yearEnd']){fields[k].input.inputMode='numeric';fields[k].input.maxLength=4;fields[k].input.placeholder=k==='yearStart'?'2003':'2011'}
   const grid=el('div');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:0 12px';
   grid.append(...Object.values(fields).map(f=>f.label));body.append(grid,model.label,stock.label);
   const area=el('label','Précision complémentaire facultative (le courrier intégral modifiable se trouve juste en dessous)');
   area.style.cssText='display:grid;gap:5px;margin:9px 0;font-weight:650';
   const personal=el('textarea');personal.rows=3;personal.maxLength=900;personal.value=d.message||'';personal.style.cssText='width:100%;box-sizing:border-box;padding:9px';
   const fullMailLabel=el('label','3. Texte complet de l’e-mail proposé au client (modifiable avant aperçu)');
   fullMailLabel.style.cssText='display:grid;gap:8px;margin:18px 0;font-size:15px;font-weight:750;color:#ffddae';
   const fullMail=el('textarea');fullMail.rows=17;fullMail.maxLength=5000;
   fullMail.style.cssText='width:100%;box-sizing:border-box;min-height:330px;padding:16px;border:1px solid #87a7bf;border-radius:10px;background:#f8fafc;color:#20354a;font:14px/1.65 Arial,sans-serif;resize:vertical';
   fullMail.placeholder='Le texte complet de la proposition se charge automatiquement depuis le modèle Mécascope…';
   fullMail.value=d.fullText||'';
   const fullMailHint=el('p',d.fullText?'Texte personnalisé du brouillon conservé.':'Le courrier complet est généré à partir de la fiche du client et des options sélectionnées. Tu peux modifier son texte.','muted');
   const refreshMail=button('↻ Recalculer le texte à partir des champs');
   fullMailLabel.append(fullMail,fullMailHint);
   area.append(personal);body.append(area,note.label,fullMailLabel,refreshMail);
   const yearVisibility=()=>{
    for(const key of ['yearStart','yearEnd'])fields[key].label.style.display=fields.year.input.value==='plage'?'grid':'none';
    const shipping=fields.delivery.input.value==='oui';
    fields.deliveryPrice.label.style.display=shipping?'grid':'none';
    fields.deliveryPrice.input.disabled=!shipping;
    if(!shipping)fields.deliveryPrice.input.value='';
   };
   yearVisibility();
   const verified=checked('J’ai vérifié la compatibilité et la disponibilité annoncée par le fournisseur.');
   const approval=checked('Le client a confirmé qu’il cherche toujours la pièce et accepte de recevoir la proposition à 7,90 €.');
   const approvalText=checked('J’ai relu et validé le texte intégral de l’e-mail proposé.');
   const approvalVisual=checked('J’ai vérifié et validé l’aperçu visuel du même e-mail.');
   const preview=el('section');preview.hidden=true;preview.style.cssText='padding:13px;border:1px solid #66859b;border-radius:8px;background:#152536;margin-top:12px';
   const previewTitle=el('h4','Aperçu complet du courriel reçu par le client — Mécascope 2.0');
   const previewRecipient=el('p');const subject=el('strong');
   const frame=el('iframe');frame.title='Rendu de l’e-mail Mécascope';frame.setAttribute('sandbox','');frame.setAttribute('referrerpolicy','no-referrer');
   frame.style.cssText='width:100%;height:570px;border:0;margin-top:12px;background:#edf1f4;border-radius:10px';
   const previewMailTextLabel=el('label','Texte intégral qui sera envoyé :');
   previewMailTextLabel.style.cssText='display:grid;gap:8px;font-weight:750;margin:12px 0';
   const previewMailText=el('textarea');previewMailText.rows=17;previewMailText.readOnly=true;
   previewMailText.style.cssText='width:100%;box-sizing:border-box;min-height:350px;padding:14px;border:1px solid #a9bed0;border-radius:8px;background:#fff;color:#1c3143;font:14px/1.6 Arial,sans-serif;resize:vertical';
   previewMailTextLabel.append(previewMailText);
   const previewLayout=el('div');previewLayout.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:15px;align-items:start';
   previewLayout.append(previewMailTextLabel,frame);
   preview.append(previewTitle,previewRecipient,subject,previewLayout);
   body.append(el('p','L’aperçu ci-dessous reprendra exactement l’en-tête Mécascope, le nom du client, la pièce recherchée et sa référence si renseignée, le prix de la pièce, les frais de livraison et les boutons de paiement et de contact. Aucun e-mail n’est envoyé avant votre validation.','muted'));
   const prep=button('Préparer le lien et l’aperçu');const send=button('Envoyer la proposition à 7,90 €',true);send.hidden=true;send.disabled=true;
   const prepFeedback=el('p','','meca-passif-prep-feedback');prepFeedback.setAttribute('role','status');prepFeedback.setAttribute('aria-live','polite');
   prepFeedback.style.cssText='padding:12px 14px;margin:10px 0;border-radius:8px;background:#24394d;color:#ffe0ac;border:1px solid #6a849a;font-weight:650;line-height:1.55';
   prepFeedback.textContent='Renseignez le lien de l’annonce et la désignation, puis cochez la vérification pour préparer l’aperçu. Aucun e-mail ne sera envoyé.';
   const feedback=(text,error=false)=>{const message=String(text||'');prepFeedback.textContent=message;prepFeedback.style.borderColor=error?'#d18a78':'#6a849a';status.textContent=message;};
   let token='',passifId=passif?.id||'',recipient='';
   const copyInputs=[...Object.values(fields).map(f=>f.input),model.input,stock.input,personal];
   const inputs=[manualUrl.input,partTitle.input,note.input,verified.input,fill,refresh,fullMail,refreshMail,...copyInputs];
   const getDetails=(withText=true)=>({...Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f.input.disabled?'':f.input.value.trim()])),model:model.input.checked,stock:stock.input.checked,message:personal.value.trim(),...(withText&&fullMail.value.trim()?{fullText:fullMail.value.trim()}:{})});
   let fullMailEdited=Boolean(d.fullText),textGeneration=0,liveRevision=0,liveTimer,showLive=false;
   const sourceId={[standalone?'passif_id':'dossier_id']:id};
   const displayPreview=({subject:heading,text,html},draft=false)=>{
    previewTitle.textContent=draft?'Aperçu de travail · à valider avant l’envoi':'Aperçu complet du courriel reçu par le client — Mécascope 2.0';
    subject.textContent=heading;previewMailText.value=text;
    // Show template buttons without permitting navigation from an admin preview.
    frame.srcdoc='<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src https://xn--mcascope-b1a.fr; style-src \'unsafe-inline\'">'+html.replace(/ href="[^"]*"/gi,'');
    preview.hidden=false;
   };
   const queueLivePreview=()=>{
    clearTimeout(liveTimer);
    const version=++liveRevision;
    if(!showLive&&!(verified.input.checked&&link(manualUrl.input.value)&&partTitle.input.value.trim().length>=6))return;
    const details=getDetails();
    if(!details.fullText){feedback('Saisissez le texte du message avant de l’afficher.',true);return;}
    feedback('Actualisation de l’aperçu…');
    liveTimer=setTimeout(async()=>{
     try{
      const data=await call({action:'offer-copy',...sourceId,preview:true,titre:partTitle.input.value,url:manualUrl.input.value,details});
      if(!isCurrent(id,rev)||version!==liveRevision||prep.disabled)return;
      previewRecipient.textContent='À : '+dossier.email;
      displayPreview(data,true);
      feedback('Aperçu mis à jour. Pour l’envoi, cliquez sur « Préparer le lien et l’aperçu » puis validez cette version.');
     }catch(error){if(isCurrent(id,rev)&&version===liveRevision&&!prep.disabled)feedback(error.message,true);}
    },350);
   };
   const refreshFullMail=async(force=false)=>{
    if(!force&&fullMailEdited)return;
    const generation=++textGeneration;
    fullMailHint.textContent='Génération du texte complet…';
    try{
     const response=await call({action:'offer-copy',[standalone?'passif_id':'dossier_id']:id,titre:partTitle.input.value,details:getDetails(false)});
     if(!isCurrent(id,rev)||generation!==textGeneration)return;
     if(!fullMailEdited||force){fullMail.value=response.text||'';fullMailEdited=false;fullMailHint.textContent='Texte du courrier à vérifier et modifier si besoin. Recalcule-le si tu changes un champ.';queueLivePreview();}
    }catch(error){if(!isCurrent(id,rev)||generation!==textGeneration)return;fullMailHint.textContent='Génération impossible : '+error.message+' · Tu peux néanmoins rédiger le texte ici.';}
   };
   refreshMail.onclick=()=>{invalidate(false);renderApproval();fullMailEdited=false;void refreshFullMail(true)};
   fullMail.addEventListener('input',()=>{fullMailEdited=true;++textGeneration;invalidate(false);renderApproval();fullMailHint.textContent='Texte personnalisé : il sera repris dans l’aperçu HTML et l’e-mail envoyé.';queueLivePreview();});
   void refreshFullMail();
   const blockInputs=value=>{inputs.forEach(input=>input.disabled=value)};
   const enableSend=()=>{send.disabled=!token||!approval.input.checked||!approvalText.input.checked||!approvalVisual.input.checked;};
   function invalidate(resetVerification=true){
    ++liveRevision;clearTimeout(liveTimer);token='';recipient='';draftLink='';preview.hidden=true;paySection.hidden=true;send.hidden=true;
    approval.input.checked=false;approvalText.input.checked=false;approvalVisual.input.checked=false;enableSend();if(resetVerification)verified.input.checked=false;
   }
   for(const input of [manualUrl.input,partTitle.input,note.input])input.addEventListener('input',()=>invalidate());
   for(const input of copyInputs)for(const event of ['change','input'])input.addEventListener(event,()=>{
    yearVisibility();invalidate(false);renderApproval();
    if(!fullMailEdited){clearTimeout(refreshMail._debounce);refreshMail._debounce=setTimeout(()=>void refreshFullMail(),250);}
    else fullMailHint.textContent='Un champ a changé. Vérifie ton texte personnalisé ou clique sur « Recalculer le texte ».';
   });
   verified.input.onchange=()=>{if(!verified.input.checked)invalidate(false)};
   pick=(url)=>{
    if(!link(url)||prep.disabled)return;
    manualUrl.input.value=url;
    if(!partTitle.input.value.trim())partTitle.input.value=dossier.criteres?.part||'';
    invalidate();renderApproval();manualUrl.input.focus();
   };
   approval.input.onchange=enableSend;approvalText.input.onchange=enableSend;approvalVisual.input.onchange=enableSend;
   prep.onclick=async()=>{
    const missing=[];
    if(!link(manualUrl.input.value))missing.push('un lien fournisseur HTTPS valide');
    if(partTitle.input.value.trim().length<6)missing.push('une désignation de la pièce d’au moins 6 caractères');
    if(!verified.input.checked)missing.push('la case « J’ai vérifié la compatibilité et la disponibilité »');
    if(missing.length){feedback('Impossible de préparer : il manque '+missing.join(', ')+'.',true);return;}
    if(!fullMail.value.trim()){feedback('Le texte complet n’est pas encore chargé. Cliquez sur « Recalculer le texte » ou rédigez-le avant de préparer.',true);return;}
    const selected={url:manualUrl.input.value.trim(),titre:partTitle.input.value.trim(),note:note.input.value.trim(),details:getDetails()};
    invalidate(false);++textGeneration;prep.disabled=true;blockInputs(true);prep.textContent='Préparation en cours…';feedback('Enregistrement de la pièce et préparation de l’e-mail complet…');
    try{
     if(!standalone&&!UUID.test(passifId||'')){
      const found=await call({action:'from-dossier',dossier_id:id,offre_directe:true});if(!isCurrent(id,rev))return;
      passifId=found.id;
     }
     if(!UUID.test(passifId||''))throw Error('Le dossier passif n’a pas été confirmé.');
     await call({action:'save-offer',id:passifId,...selected,verifie:true});
     if(!isCurrent(id,rev))return;
     const draft=await call({action:'prepare-offer',id:passifId});
     if(!isCurrent(id,rev))return;
     const target=checkout(draft.url);
     if(!target||target.searchParams.get('token')!==draft.token||!draft.subject||!draft.text||typeof draft.html!=='string'||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.to||''))throw Error('Le brouillon n’a pas été confirmé par le serveur.');
     token=draft.token;draftLink=target.href;recipient=draft.to;previewRecipient.textContent='À : '+recipient;
     showLive=true;displayPreview(draft);
     updateLink(draftLink,false);send.hidden=false;enableSend();
     feedback('Aperçu prêt ci-dessous : vérifiez le message et cochez ensuite l’accord du client pour autoriser l’envoi.');
     preview.scrollIntoView?.({behavior:'smooth',block:'nearest'});
    }catch(error){if(isCurrent(id,rev))feedback('Préparation impossible : '+String(error?.message||'erreur serveur')+'. Vérifiez les champs ou réessayez.',true)}
    finally{if(isCurrent(id,rev)){prep.disabled=false;prep.textContent='Préparer le lien et l’aperçu';blockInputs(false);yearVisibility();}}
   };
   send.onclick=async()=>{
    if(!token||!approval.input.checked||!approvalText.input.checked||!approvalVisual.input.checked||!confirm('Envoyer à '+recipient+' la proposition affichée à 7,90 € ?'))return;
    const approvedToken=token,approvedLink=draftLink;
    send.disabled=true;prep.disabled=true;approval.input.disabled=true;blockInputs(true);status.textContent='Envoi de la proposition…';
    try{
     const result=await call({action:'send-offer',id:passifId,draft_token:approvedToken,confirmation_client:true});
     (panel.isConnected?panel:document).dispatchEvent(new CustomEvent('meca:demande-traitee',{bubbles:true}));
     if(!isCurrent(id,rev))return;
     sentLink=approvedLink;token='';send.hidden=true;status.textContent=result.message||'Proposition envoyée. Aucun débit effectué.';
     await load(true);if(isCurrent(id,rev))onSent?.();
    }catch(error){if(isCurrent(id,rev)){status.textContent=error.message;prep.disabled=false;approval.input.disabled=false;blockInputs(false);enableSend()}}
   };
   const afterPreview=el('section');afterPreview.style.cssText='padding:14px;margin:18px 0;border:1px solid #6d8599;border-radius:10px;background:#1a3448';
   afterPreview.append(el('h4','4. Aperçu du courrier APRÈS paiement de 7,90 €'));
   afterPreview.append(el('p','Simulation accessible avant l’envoi : texte et rendu identiques au courrier post-paiement. Aucun paiement ni e-mail déclenché.','muted'));
   const showAfter=button('👁 Voir le texte ET l’aperçu après paiement');
   const afterText=el('textarea');afterText.readOnly=true;afterText.rows=14;afterText.style.cssText='display:block;width:100%;min-height:230px;padding:12px;background:#fff;color:#1d3448;border-radius:9px;box-sizing:border-box;font:14px/1.5 Arial,sans-serif';
   const afterFrame=el('iframe');afterFrame.title='Simulation du mail envoyé après règlement';afterFrame.setAttribute('sandbox','');afterFrame.setAttribute('referrerpolicy','no-referrer');afterFrame.style.cssText='width:100%;height:650px;border:0;border-radius:9px;background:#fff';
   const afterLayout=el('div');afterLayout.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:14px;margin-top:12px';afterLayout.append(afterText,afterFrame);afterLayout.hidden=true;
   showAfter.onclick=async()=>{
    showAfter.disabled=true;feedback('Chargement du texte et du modèle d’e-mail après paiement…');
    try{
     if(!UUID.test(passifId||''))throw Error('Prépare d’abord le lien et l’aperçu de la proposition : le dossier vérifié sera créé.');
     const data=await call({action:'preview-after-payment',id:passifId});
     afterText.value=data.text||'';
     afterFrame.srcdoc='<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src https://xn--mcascope-b1a.fr; style-src \'unsafe-inline\'">'+data.html.replace(/ href="[^"]*"/gi,'');
     afterLayout.hidden=false;feedback('Courrier de remerciement chargé. Ceci est une simulation, sans paiement réel.');
     afterLayout.scrollIntoView?.({behavior:'smooth',block:'nearest'});
    }catch(error){feedback('Impossible de prévisualiser le mail après paiement : '+error.message,true)}
    finally{showAfter.disabled=false}
   };
   afterPreview.append(showAfter,afterLayout);
   body.append(verified.label,prep,prepFeedback,preview,afterPreview,paySection);
   const confirmationSection=el('section');confirmationSection.append(el('h4','Valider le texte ET l’aperçu visuel'),approvalText.label,approvalVisual.label,approval.label,el('p','L’envoi est autorisé seulement après tes trois confirmations.','muted'),send);confirmationSection.hidden=true;body.append(confirmationSection);
   // Confirmation is visible only once an exact server-generated preview exists.
   const renderApproval=()=>{confirmationSection.hidden=send.hidden;};
   const prepHandler=prep.onclick;
   prep.onclick=async()=>{try{await prepHandler()}catch(error){feedback('Erreur lors de la préparation : '+String(error?.message||'erreur inconnue'),true)}finally{renderApproval()}};
   for(const input of [manualUrl.input,partTitle.input,note.input,fill,verified.input])input.addEventListener('change',renderApproval);
   for(const input of [manualUrl.input,partTitle.input,note.input])input.addEventListener('input',renderApproval);
   if(!standalone&&(row.telephone||dossier.telephone||!passif)){
    const watch=el('details');watch.style.marginTop='16px';watch.append(el('summary','Pas encore de pièce ? Activer une veille gratuite'));
    const dur=el('select');dur.setAttribute('aria-label','Durée de veille convenue');
    for(const [key,label] of [['7','7 jours'],['15','15 jours'],['30','30 jours'],['illimitee','Illimitée']])dur.append(new Option(label,key));
    const consent=checked('Le client a accepté la veille et la durée choisie.');
    const activate=button('Activer la veille');
    const override=field('Numéro de téléphone confirmé par le client','','tel');
    if(dossier.telephone)override.label.hidden=true;
    watch.append(dur,override.label,consent.label,activate);body.append(watch);
    activate.onclick=async()=>{
     if(!consent.input.checked){status.textContent='Confirmez l’accord du client pour la veille.';return}
     activate.disabled=true;
     try{
      await call({action:'from-dossier',dossier_id:id,duree:dur.value,consent:true,...(override.input.value.trim()?{telephone:override.input.value.trim()}:{})});
      if(isCurrent(id,rev)){status.textContent='Veille enregistrée ou déjà active. Aucun message envoyé.';watch.open=false;}
     }catch(error){if(isCurrent(id,rev))status.textContent=error.message}
     finally{activate.disabled=false}
    };
   }
   if(pendingPick){const url=pendingPick;pendingPick=null;pick(url);}
  }
  const selectCandidate=url=>{
   if(!link(url)||!row)return;
   if(panel.hidden)trigger.click();
   if(pick)pick(url);else pendingPick=url;
  };
  return {trigger,panel,setDossier,selectCandidate};
 };
})();
