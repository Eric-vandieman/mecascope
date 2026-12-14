(()=>{
 'use strict';
 const endpoint='/api/empreinte';
 const eur=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
 const money=c=>eur.format(c/100);
 const statuses={preparation:'Préparation interrompue',open:'En attente de règlement',paid:'Réglée',void:'Annulée',uncollectible:'Irrécouvrable'};
 const labels={france:'Recherche manuelle de pièces · France',expert:'Investigation Expert',vehicule_depart:'Recherche de véhicule · démarrage',vehicule_solde:'Recherche de véhicule · complément',inspection_acompte:'Inspection préachat · acompte de 70 %',inspection_solde:'Inspection préachat · solde de 30 %'};
 const prices={france:3990,expert:6990,vehicule_depart:7900};
 const extras={
  link:[790,'Proposition de lien vérifié'],
  verdict:[5900,'Mécascope Verdict'],
  devis_clair:[4900,'Devis Clair'],
  fiabilite:[4900,'Fiabilité Moteur'],
  express48:[2000,'Option Express 48 h'],
  express24:[5000,'Option Express 24 h'],
  reservation:[500,'Réservation fournisseur'],
  livraison:[2000,'Gestion de la livraison']
 };
 const defaultDetails={
  france:'Recherche manuelle de pièces en France selon les critères du dossier.\nComparaison des annonces et références pertinentes.\nTransmission des pistes retenues au client.',
  expert:'Recherche approfondie selon les critères du dossier.\nVérification des références et des pistes disponibles.\nSynthèse des options retenues.',
  vehicule_depart:'Démarrage de la recherche de véhicule sur les critères convenus au devis.\nLes 79 € sont déduits des honoraires éventuels à l’achat.',
  vehicule_solde:'Accompagnement à la recherche du véhicule selon le devis.\nComplément calculé sur le prix d’achat final, après déduction des 79 € déjà réglés.',
  inspection_acompte:'Acompte de 70 % sur l’inspection de préachat convenue.\nDéplacement, vérifications sur place et synthèse selon le devis.',
  inspection_solde:'Solde de 30 % de la mission d’inspection et du rapport remis au client.',
  link:'Recherche d’une annonce correspondant à la demande.\nTransmission du lien retenu au client.'
 };
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 const firstText=(...values)=>values.find(value=>typeof value==='string'&&value.trim())?.trim()||'';
 const mailTime=new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 function invoiceMailStatus(title,mail,sentAt,provider,unavailable){
  const box=mk('section');
  box.style.cssText='margin:.6rem 0;padding:.6rem .8rem;border:1px solid currentColor;border-radius:8px;line-height:1.55;font-size:.86rem';
  box.append(mk('strong',title));
  const steps=mk('ul');steps.style.cssText='padding-inline-start:1.15rem;margin:.25rem 0 0';
  const event=(label,date,unknown)=>{
   const li=mk('li');const parsed=typeof date==='string'?new Date(date):null;
   if(parsed&&Number.isFinite(parsed.getTime())){
    const time=mk('time',mailTime.format(parsed));time.dateTime=parsed.toISOString();
    li.append(label+' : ',time);
   }else if(unknown)li.textContent=unknown;
   else return;
   steps.append(li);
  };
  if(mail){
   event('Envoyé à Resend',mail.acceptedAt,'Envoi non daté');
   event('Livré au serveur destinataire',mail.events?.['email.delivered'],'Livraison non confirmée');
   event('Ouverture détectée',mail.events?.['email.opened'],'Aucune ouverture détectée');
   event('Clic détecté',mail.events?.['email.clicked']);
   steps.append(mk('li','Une ouverture détectée ne prouve pas la lecture.'));
  }else{
   event(provider==='Stripe'?'Envoi demandé à Stripe':'Envoi enregistré',sentAt,'Envoi non confirmé');
   steps.append(mk('li',unavailable?'Suivi temporairement indisponible. Actualisez les factures.':provider==='Stripe'?'Envoi géré par Stripe, sans suivi Resend.':'Suivi Resend non relié à cet envoi.'));
  }
  box.append(steps);
  return box;
 }
 function billingPrefill(row){
  const d=row?.details||{},c=d.coordonnees||{},b=d.adresse_facturation||{};
  return {name:firstText(b.nom,row?.contact),line1:firstText(b.line1,b.adresse,row?.adresse,c.adresse),
   postal:firstText(b.postal_code,b.code_postal,row?.code_postal,c.code_postal,d.contactPostal,d.code_postal_contact),
   city:firstText(b.city,b.ville,row?.ville,c.ville,d.contactCity,d.ville_contact),
   country:firstText(b.country,b.pays,c.pays).toUpperCase()};
 }
 const mk=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
 const btn=text=>{const b=mk('button',text);b.type='button';b.className='btn dark small';return b};
 const parseAmount=value=>{
  const parsed=/^(\d{1,6})(?:[,\.](\d{1,2}))?$/.exec(String(value).trim());
  return parsed?Number(parsed[1])*100+Number((parsed[2]||'').padEnd(2,'0')):0;
 };
 const vehicleComplement=(price,rate=3)=>Math.max(0,Math.floor((price*rate+50)/100)-7900);
 function serviceBlock(value){
  const lines=String(value||'').replace(/\r\n?/g,'\n').split('\n');
  const start=lines.findIndex(line=>/^\s*(?:Ce que la prestation a inclus|Ce que prévoit la mission)\s*:\s*$/i.test(line));
  if(start<0)return null;
  let end=start+1;
  while(end<lines.length&&lines[end].trim())end++;
  return {lines,start,end,services:lines.slice(start+1,end).map(line=>line.replace(/^\s*(?:[•*–-]\s+|\d+[.)]\s+)/,'').trim()).filter(Boolean)};
 }
 function formatServices(value){
  return String(value||'').split('\n').map(line=>line.replace(/^\s*(?:[•*–-]\s+|\d+[.)]\s+)/,'').trim()).filter(Boolean);
 }
 function replaceServices(body,value,advance){
  const block=serviceBlock(body);
  const title=advance?'Ce que prévoit la mission :':'Ce que la prestation a inclus :';
  const lines=formatServices(value).map(line=>'• '+line);
  if(!block)return lines.length?[body.trim(),[title,...lines].join('\n')].filter(Boolean).join('\n\n'):body;
  return [...block.lines.slice(0,block.start),...(lines.length?[block.lines[block.start],...lines]:[]),...block.lines.slice(block.end)].join('\n');
 }
 const inspectionAmounts=total=>{const deposit=Math.floor((total*70+50)/100);return {deposit,balance:total-deposit}};
 const inspectionPlan=plan=>['inspection_acompte','inspection_solde'].includes(plan);
 const inspectionInvoice=(data,stage)=>data?.invoices?.find(i=>i.inspectionStage===stage&&i.status!=='void');
 const startPaid=invoices=>Array.isArray(invoices)&&invoices.some(invoice=>invoice.vehicleStage==='vehicule_depart'&&invoice.status==='paid');
 function build(loadContactPreferences){
  const root=mk('section');root.className='panel';root.hidden=true;root.style.cssText='max-width:100%;overflow-wrap:anywhere';
  const title=mk('h3','Facture et lien de paiement');const note=mk('p','Préparez la facture puis vérifiez l’aperçu. Le numéro officiel et la référence de suivi mensuelle seront attribués à l’émission, pas sur le brouillon. Le client règle lui-même sur Stripe, sans empreinte bancaire ni débit automatique. Les abonnements Pro restent gérés séparément.');
  const lookup=mk('p');lookup.setAttribute('role','status');
  const restriction=mk('p');restriction.setAttribute('role','note');restriction.hidden=true;
  const results=mk('ul');
  const reviewBox=mk('section');reviewBox.style.cssText='padding:14px;margin:14px 0;border:1px solid #6f7882;border-radius:10px';
  const reviewTitle=mk('h4','Avis client');
  const reviewStatus=mk('p');reviewStatus.setAttribute('role','status');
  const reviewDetails=mk('div');
  const previewForm=mk('a','Voir le formulaire de satisfaction');previewForm.className='btn dark small';
  previewForm.href='https://xn--mcascope-b1a.fr/avis-client.html?apercu=1';previewForm.target='_blank';previewForm.rel='noopener noreferrer';
  reviewBox.append(reviewTitle,reviewStatus,reviewDetails,previewForm);
  const refresh=btn('Actualiser les factures');
  const inspectionShortcut=btn('Option inspection préachat');inspectionShortcut.style.marginInlineStart='8px';inspectionShortcut.disabled=true;
  const disclosure=mk('details');const summary=mk('summary','Préparer une facture avec lien de paiement');const form=mk('form');form.noValidate=true;
  const billingFields=mk('fieldset');billingFields.style.cssText='display:contents';form.append(billingFields);
  form.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:10px;margin:12px 0';
  const field=(label,control)=>{
   const l=mk('label',label);
   l.style.cssText='display:grid;grid-template-columns:minmax(0,1fr);gap:4px;min-width:0';
   // La largeur native d'un select dépend de son option la plus longue.
   Object.assign(control.style,{width:'100%',minWidth:'0',maxWidth:'100%',boxSizing:'border-box'});
   control.setAttribute('aria-label',label);l.append(control);billingFields.append(l);return l;
  };
  const input=(key,label,max,required=true)=>{const i=mk('input');i.name=key;i.maxLength=max;i.required=required;field(label,i);return i};
  const select=mk('select');select.name='plan';
  const planOptions=(vehicle,inspection=false)=>{
   select.replaceChildren();
   const plans=inspection?[]:vehicle?[['vehicule_depart','Recherche de véhicule · démarrage à 79 €'],['vehicule_solde','Recherche de véhicule · complément après achat']]:
    [['france','Recherche humaine de pièces · France · 39,90 €'],['expert','Investigation Expert · 69,90 €']];
   if(!vehicle&&!inspection)for(const [key,[cents,desc]] of Object.entries(extras))plans.push([key,desc+' · '+money(cents)]);
   if(vehicle)plans.push(['carte_grise','Carte grise et plaques · à partir de 39 €']);
   plans.push(['custom','Tarif et libellé libres']);
   plans.push(['inspection_acompte','Option inspection préachat · acompte de 70 %'],['inspection_solde','Option inspection préachat · solde de 30 %']);
   for(const [key,label] of plans){const o=mk('option',label);o.value=key;select.append(o);}
   select.value=plans[0][0];
  };
  planOptions(false);field('Prestation',select);
  const amount=mk('input');amount.name='amount';amount.inputMode='decimal';amount.placeholder='Ex. 54,90';amount.maxLength=9;
  const amountField=field('Montant total en euros',amount);
  const label=mk('input');label.name='label';label.maxLength=160;
  const labelField=field('Libellé à facturer',label);
  const purchasePrice=mk('input');purchasePrice.name='prix_vehicule';purchasePrice.inputMode='decimal';purchasePrice.maxLength=9;
  const purchasePriceField=field('Prix d’achat final du véhicule (€)',purchasePrice);
  const inspectionPlace=mk('input');inspectionPlace.name='inspectionLocation';inspectionPlace.maxLength=120;
  const placeField=field('Lieu de l’inspection (ville et pays)',inspectionPlace);
  const inspectionHelp=mk('p');inspectionHelp.setAttribute('role','status');billingFields.append(inspectionHelp);
  const optionHelp=mk('p');optionHelp.hidden=true;billingFields.append(optionHelp);
  const vehicleHelp=mk('p');vehicleHelp.hidden=true;billingFields.append(vehicleHelp);
  const name=input('name','Nom ou raison sociale de facturation',120);
  const line1=input('line1','Adresse de facturation',180);
  const postal=input('postal','Code postal',20);
  const city=input('city','Ville',100);
  const country=input('country','Code pays (FR, BE, etc.)',2);country.defaultValue='FR';country.value='FR';country.pattern='[A-Za-z]{2}';
  const serviceDate=mk('input');serviceDate.name='serviceDate';serviceDate.type='date';
  serviceDate.max=new Intl.DateTimeFormat('fr-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const serviceDateField=field('Date réelle de la prestation',serviceDate);
  serviceDateField.append(mk('small','Obligatoire pour envoyer une facture après prestation.'));
  const scope=mk('textarea');scope.name='invoiceIncludes';scope.maxLength=800;scope.rows=4;
  scope.placeholder='Une ligne par prestation ou vérification effectuée.';
  const scopeField=field('Ce que la prestation a inclus',scope);scopeField.style.gridColumn='1/-1';
  const scopeHelp=mk('small','Adaptez le texte à ce qui a réellement été fait. Le détail figurera sur le PDF.');scopeField.append(scopeHelp);
  const previewButton=mk('button','Prévisualiser la facture');previewButton.type='submit';previewButton.className='btn dark';
  const preview=mk('div');preview.hidden=true;preview.style.cssText='padding:14px;border:1px solid #e8a05a;border-radius:10px;overflow-wrap:anywhere';
  const heading=mk('h4','Mécascope · Aperçu de la facture');heading.style.margin='0 0 8px';
  const text=mk('p');text.style.whiteSpace='pre-line';
  const warning=mk('p');warning.setAttribute('role','status');warning.style.color='#ffca87';warning.hidden=true;
  const detailTitle=mk('h4','Factures de ce dossier');
  const pdfBox=mk('div');pdfBox.hidden=true;pdfBox.style.margin='12px 0';
  const pdfState=mk('p');pdfState.setAttribute('role','status');
  const pdfLink=mk('a','Ouvrir ou télécharger l’aperçu PDF');pdfLink.className='btn dark small';pdfLink.target='_blank';pdfLink.rel='noopener';pdfLink.hidden=true;
  const pdfFrame=mk('iframe');pdfFrame.title='Aperçu de la facture Mécascope';pdfFrame.style.cssText='display:block;width:100%;height:min(75vh,720px);min-height:320px;margin:12px 0;border:1px solid #6f7882;border-radius:8px;background:#fff';pdfFrame.hidden=true;
  pdfFrame.style.display='none';pdfBox.append(pdfState,pdfLink,pdfFrame);
  const mailBox=mk('section');mailBox.hidden=true;mailBox.style.cssText='padding:14px 0;margin:8px 0';
  const mailTitle=mk('h4','E-mails au client');
  const mailInfo=mk('p','Personnalisez les objets et messages avant l’envoi. Le bouton Stripe et le montant sont ajoutés automatiquement. Le PDF accompagne uniquement l’e-mail envoyé après règlement.');
  const mailStatus=mk('p');mailStatus.setAttribute('role','status');
  const refreshMail=btn('Actualiser les aperçus'),resetMail=btn('Reprendre les messages types');
  const createMailEditor=(title,key,opened)=>{
   const group=mk('details');group.open=opened;group.style.cssText='padding:10px;margin:10px 0;border:1px solid #6f7882;border-radius:8px';
   group.append(mk('summary',title));
   const subject=mk('input');subject.maxLength=112;
   const body=mk('textarea');body.maxLength=1500;body.rows=6;
   for(const [caption,control] of [['Objet',subject],['Message',body]]){
    const l=mk('label',caption);l.style.cssText='display:grid;gap:4px;margin:10px 0';control.setAttribute('aria-label',caption+' '+key);l.append(control);group.append(l);
   }
   const frame=mk('iframe');frame.title='Aperçu '+key;frame.setAttribute('sandbox','');frame.referrerPolicy='no-referrer';
   frame.style.cssText='display:block;width:100%;height:420px;box-sizing:border-box;border:1px solid #6f7882;border-radius:8px;background:#edf0f5';group.append(frame);
   return {group,subject,body,frame};
  };
  const paymentEditor=createMailEditor('1. Demande de paiement','du mail de paiement',true);
  const services=mk('textarea');services.rows=4;services.maxLength=800;
  const servicesLabel=mk('label','Prestations réalisées (facture PDF et e-mail)');
  servicesLabel.style.cssText='display:grid;gap:4px;margin:10px 0';
  services.setAttribute('aria-label','Prestations réalisées (facture PDF et e-mail)');
  servicesLabel.append(services,mk('small','Une prestation par ligne (six maximum). Tu peux aussi modifier les lignes sous « Ce que la prestation a inclus » dans le message.'));
  paymentEditor.group.querySelector('summary').after(servicesLabel);
  const receiptEditor=createMailEditor('2. Confirmation et PDF après paiement','du mail avec le PDF',false);
  const visitForm=mk('a','Voir ce que le client verra dans le formulaire d’avis');visitForm.className='btn dark small';
  visitForm.href=previewForm.href;visitForm.target='_blank';visitForm.rel='noopener noreferrer';
  mailBox.append(mailTitle,mailInfo,paymentEditor.group,receiptEditor.group,refreshMail,resetMail,visitForm,mailStatus);
  const quote=mk('textarea');quote.readOnly=true;quote.rows=7;quote.hidden=true;quote.style.width='100%';
  quote.setAttribute('aria-label','Récapitulatif à transmettre au client avant l’acompte');
  const agree=mk('input');agree.type='checkbox';agree.disabled=true;
  const confirmHelp=mk('p');confirmHelp.id='meca-facture-confirmation-aide';confirmHelp.setAttribute('role','status');
  confirmHelp.style.cssText='margin:14px 0 8px;line-height:1.55';
  agree.setAttribute('aria-describedby',confirmHelp.id);
  const complete=btn('Compléter les champs');complete.className='btn dark small';complete.hidden=true;
  function showConfirmation(message,field=null){
   confirmHelp.textContent=message;
   complete.hidden=!field;complete.style.display=field?'':'none';
   complete.onclick=field?()=>{field.scrollIntoView({block:'center'});field.focus();}:null;
  }
  const check=mk('label'),checkText=mk('span');check.append(agree,checkText);
  const send=btn('Envoyer le lien de paiement Stripe');send.className='btn orange';send.disabled=true;
  const result=mk('p');result.setAttribute('role','status');
  billingFields.append(previewButton);preview.append(heading,text,warning,mailBox,pdfBox,quote,confirmHelp,complete,check,mk('p'),send);
  disclosure.append(summary,form,preview,result);root.append(title,note,lookup,restriction,disclosure,detailTitle,results,refresh,inspectionShortcut,reviewBox);
  let vehicle=false,current=null,data=null,prepared=null,revision=0,sending=false,loadCycle=0;
  const call=async payload=>{
   const session=await fetch('/api/admin',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'session'}),cache:'no-store'});
   if(!session.ok)throw Error('Connectez-vous à l’administration.');
   const r=await fetch(endpoint,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'facture_directe',...payload}),cache:'no-store'});
   const reply=await r.json().catch(()=>({}));if(!r.ok)throw Error(reply.message||'Facturation indisponible.');
   return reply;
  };
  let pdfUrl='',pdfPass=0,mailPass=0,mailDraft={},mailPlan='',mailContext=null,mailTimer=null;
  const editors={payment:paymentEditor,receipt:receiptEditor};
  function showMail(emails,force=false){
   for(const [key,editor] of Object.entries(editors)){
    const value=emails?.[key];
    if(!value||typeof value.html!=='string'||typeof value.body!=='string'||typeof value.subject!=='string')throw Error('Aperçu e-mail indisponible.');
    if(force||document.activeElement!==editor.subject)editor.subject.value=value.subject;
    if(force||document.activeElement!==editor.body)editor.body.value=value.body;
    editor.frame.srcdoc=value.html;
   }
   mailBox.hidden=false;
   mailStatus.textContent='Aperçus uniquement : aucun e-mail n’a été envoyé.';
  }
  function acceptedDraft(emails){
   return Object.fromEntries(Object.keys(editors).map(key=>[key,{subject:emails[key].subject,body:emails[key].body}]));
  }
  function writeServiceDraft(value){
   if(!mailContext)return;
   const includes=formatServices(value).join('\n');
   scope.value=includes;
   mailContext.payload.document.includes=includes;
  }
  function queuePreview(){
   clearTimeout(mailTimer);
   ++mailPass;prepared=null;agree.checked=false;agree.disabled=true;send.disabled=true;
   mailStatus.textContent='Mise à jour des aperçus…';
   if(mailContext?.ready)showConfirmation('Les aperçus se mettent à jour. Tu pourras ensuite confirmer l’envoi.');
   mailTimer=setTimeout(()=>void updateMail(),700);
  }
  function dirtyMail(key,name){
   const value=editors[key][name].value;
   mailDraft={...mailDraft,[key]:{...mailDraft[key],[name]:value}};
   if(key==='payment'&&name==='body'){
    const block=serviceBlock(value);
    if(block){services.value=block.services.join('\n');writeServiceDraft(services.value);}
   }
   queuePreview();
  }
  for(const [key,editor] of Object.entries(editors))for(const name of ['subject','body'])editor[name].addEventListener('input',()=>dirtyMail(key,name));
  services.addEventListener('input',()=>{
   if(!mailContext)return;
   writeServiceDraft(services.value);
   const body=replaceServices(paymentEditor.body.value,services.value,['vehicule_depart','inspection_acompte'].includes(mailContext.payload.plan));
   paymentEditor.body.value=body;
   mailDraft={...mailDraft,payment:{...mailDraft.payment,body}};
   queuePreview();
  });
  async function updateMail(reset=false){
   clearTimeout(mailTimer);mailTimer=null;
   const ctx=mailContext;if(!ctx||sending)return;
   const ticket=++mailPass;prepared=null;agree.checked=false;agree.disabled=true;send.disabled=true;
   const includes=ctx.payload.document.includes;
   const lines=formatServices(includes);
   if(lines.length>6||lines.some(line=>line.length>180)||includes.length>800){
    const error='Garde au maximum six prestations de 180 caractères chacune, et 800 caractères au total.';
    mailStatus.textContent=error;showConfirmation(error,services);return;
   }
   const refreshPdf=ctx.pdfIncludes!==includes;
   mailStatus.textContent='Actualisation des aperçus…';
   if(refreshPdf)pdfState.textContent='Mise à jour du PDF…';
   if(ctx.ready)showConfirmation('Actualisation des aperçus en cours…');
   try{
    const reply=await call({operation:'preview_pdf',...ctx.payload,label:ctx.label,amount:ctx.cents,
     document:{...ctx.payload.document,messages:reset?{}:mailDraft},emailOnly:!refreshPdf});
    if(ticket!==mailPass||ctx!==mailContext||!root.isConnected)return;
    if(refreshPdf){paintPdf(reply);ctx.pdfIncludes=includes;}
    if(reset)mailDraft={};
    showMail(reply.emails,reset);
    ctx.payload.document.messages=acceptedDraft(reply.emails);
    if(ctx.ready&&lines.length){prepared=ctx.payload;agree.disabled=false;showConfirmation('Aperçus prêts. Vérifie le destinataire, puis coche la case pour activer l’envoi.');}
    else if(ctx.ready)showConfirmation('Indique au moins une prestation avant de confirmer l’envoi.',services);
   }catch(error){if(ticket===mailPass){
    mailStatus.textContent=error.message;
    if(refreshPdf)pdfState.textContent='PDF non actualisé. Corrige le texte ou actualise les aperçus.';
    if(ctx.ready)showConfirmation('Impossible d’actualiser les aperçus : '+error.message);
   }}
  }
  refreshMail.onclick=()=>void updateMail();
  resetMail.onclick=()=>void updateMail(true);
  function resetPreview(){
   clearTimeout(mailTimer);mailTimer=null;
   prepared=null;preview.hidden=true;agree.checked=false;agree.disabled=true;send.disabled=true;pdfBox.hidden=true;pdfPass++;mailPass++;mailBox.hidden=true;mailContext=null;
   if(pdfUrl)URL.revokeObjectURL(pdfUrl);pdfUrl='';pdfFrame.removeAttribute?.('src');pdfFrame.style.display='none';pdfFrame.hidden=true;pdfLink.hidden=true;
  }
  function objectPdf(pdf){
   return URL.createObjectURL(new Blob([Uint8Array.from(atob(pdf),c=>c.charCodeAt(0))],{type:'application/pdf'}));
  }
  function paintPdf(reply){
    if(typeof reply.pdf!=='string'||!reply.pdf.startsWith('JVBER'))throw Error('Document indisponible.');
    if(pdfUrl)URL.revokeObjectURL(pdfUrl);
    pdfUrl=objectPdf(reply.pdf);pdfFrame.src=pdfUrl;pdfFrame.hidden=false;pdfFrame.style.display='block';
    pdfLink.href=pdfUrl;pdfLink.download=reply.filename||'Mecascope-Apercu-Facture.pdf';pdfLink.hidden=false;
    pdfState.textContent='Brouillon : ni émis, ni envoyé.';
  }
  async function displayPdf(payload,label,cents){
   const seq=++pdfPass;services.value=payload.document.includes;pdfBox.hidden=false;pdfState.textContent='Génération de l’aperçu PDF…';
   try{
    const reply=await call({operation:'preview_pdf',...payload,label,amount:cents});
    if(seq!==pdfPass||!root.isConnected)return false;
    paintPdf(reply);
    showMail(reply.emails);
    payload.document.messages=acceptedDraft(reply.emails);
    return true;
   }catch(error){if(seq===pdfPass)pdfState.textContent='Aperçu indisponible. '+error.message+' Prévisualisez à nouveau avant l’envoi.';return false;}
  }
  function updateVehicleStages(){
   const paid=data?.vehicleCheckoutPaid||startPaid(data?.invoices);
   const deposit=inspectionInvoice(data,'acompte'),balance=inspectionInvoice(data,'solde');
   for(const option of select.options){
    const value=option.value;
    if(value==='inspection_acompte')option.disabled=!!deposit;
    else if(value==='inspection_solde')option.disabled=deposit?.status!=='paid'||!!balance;
    else if(value==='vehicule_depart')option.disabled=data?.vehicleQuote===true;
    else if(value==='vehicule_solde')option.disabled=!paid;
    else option.disabled=false;
   }
   if(select.value==='vehicule_solde'&&!paid&&data?.vehicleQuote!==true)select.value='vehicule_depart';
   if(data?.vehicleQuote&&select.value==='vehicule_depart')select.value=paid?'vehicule_solde':select.value;
   changePlan();
  }
  function changePlan(){
   const plan=select.value,isInspection=inspectionPlan(plan),deposit=plan==='inspection_acompte',custom=plan==='custom',registration=plan==='carte_grise';
   if(mailPlan!==plan){mailDraft={};mailPlan=plan;}
   const advance=deposit||plan==='vehicule_depart';
   serviceDateField.hidden=advance;serviceDateField.style.display=advance?'none':'grid';
   if(scope.dataset?.plan!==plan){scope.value=defaultDetails[plan]||'';if(scope.dataset)scope.dataset.plan=plan;}
   amountField.hidden=!custom&&!deposit&&!registration;labelField.hidden=!custom;
   amountField.style.display=custom||deposit||registration?'grid':'none';labelField.style.display=custom?'grid':'none';
   placeField.style.display=deposit?'grid':'none';inspectionPlace.required=deposit;
   amount.required=custom||deposit||registration;label.required=custom;
   optionHelp.hidden=plan!=='link'&&!registration;
   optionHelp.textContent=plan==='link'?'Cette facture ne révèle pas automatiquement une annonce. Pour débloquer le lien après paiement, utilisez le parcours Proposition dans le dossier.':'Indiquez le montant convenu avec le client (à partir de 39 €).';
   inspectionHelp.hidden=!isInspection;
   if(isInspection){
    const start=inspectionInvoice(data,'acompte');
    inspectionHelp.textContent=deposit?'Indiquez le total TTC du devis d’inspection, frais inclus. L’acompte de 70 % est payé avant tout déplacement.':
     (start?'Total convenu : '+money(start.inspectionTotal)+' · '+start.inspectionLocation+' · ':'')+'Le solde de 30 % se facture après remise du rapport même si le client n’achète pas le véhicule.';
   }
   const complement=plan==='vehicule_solde';purchasePrice.required=complement;purchasePriceField.hidden=!complement;
   purchasePriceField.style.display=complement?'grid':'none';vehicleHelp.hidden=!['vehicule_depart','vehicule_solde'].includes(plan);
   const rate=data?.vehicleRate===1?1:3;
   vehicleHelp.textContent=complement?'Uniquement après achat : '+rate+' % du prix d’achat final, avec un minimum total de 79 €. Les 79 € déjà réglés sont déduits.':'Uniquement après acceptation du devis par le client : 79 € au démarrage, déduits des honoraires totaux ('+rate+' % du prix final, minimum 79 €).';
   if(vehicle&&!complement&&!startPaid(data?.invoices))vehicleHelp.textContent+=' Le complément sera disponible après le règlement du démarrage.';
   checkText.textContent=custom?' Je confirme qu’il s’agit d’une prestation distincte de tout règlement déjà demandé, et que le client a accepté ce montant et le destinataire.':isInspection?(deposit?' Je confirme que le client a accepté le devis, le lieu et l’échéancier et les conditions du devis, et que je peux envoyer la facture.':' Je confirme que la mission est terminée, que le rapport a été remis et que je peux envoyer le solde.'):
    ['vehicule_depart','vehicule_solde'].includes(plan)?(complement?' Je confirme que le véhicule a été acheté à ce prix, que le montant a été accepté et que l’envoi est autorisé.':' Je confirme que le client a accepté le devis, que le destinataire est correct et que l’envoi est autorisé.'):' Le client a accepté la prestation et ce montant. Je confirme le destinataire et l’envoi de la facture.';
   resetPreview();
  }
  const billingTouched=new Set();
  form.addEventListener('input',event=>{
   if(['line1','city','postal'].includes(event.target?.name))billingTouched.add(event.target.name);
   resetPreview();
  });select.addEventListener('change',changePlan);changePlan();
  function showReview(avis){
   reviewDetails.replaceChildren();
   reviewStatus.textContent=avis?'Avis reçu dans ce dossier. Rien n’est publié automatiquement.':'Aucun avis reçu pour ce dossier.';
   if(!avis)return;
   const received=avis.recu_le?new Date(avis.recu_le).toLocaleDateString('fr-FR',{timeZone:'Europe/Paris'}):'';
   const scores=mk('p','Prestation : '+avis.qualite+'/5 · Échanges : '+avis.relation+'/5'+(received?' · Reçu le '+received:''));
   const recommendation={oui:'Oui','peut-etre':'Peut-être',non:'Non'};
   reviewDetails.append(scores,mk('p','Recommandation : '+(recommendation[avis.recommander]||'non renseignée')));
   if(avis.souhaite)reviewDetails.append(mk('p','Idée de service : '+avis.souhaite));
   if(avis.commentaire){const quote=mk('blockquote',avis.commentaire);quote.style.whiteSpace='pre-wrap';reviewDetails.append(quote);}
   if(!avis.accord_publication){reviewDetails.append(mk('p','Commentaire privé : aucune autorisation de publication.'));return;}
   reviewDetails.append(mk('p','Publication autorisée sur mécascope.fr. Relisez le commentaire avant de l’utiliser : ne publiez ni coordonnées, ni plaque, ni VIN.'));
   const exportText=[avis.category+(avis.part?' : '+avis.part:''),[avis.publicName,avis.ville_publique].filter(Boolean).join(' · '),received?'Avis reçu le '+received:'','« '+avis.commentaire+' »'].filter(Boolean).join('\n');
   const copy=btn('Copier l’avis autorisé');
   const copyState=mk('p');copyState.setAttribute('role','status');
   copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(exportText);copyState.textContent='Avis copié. Il n’a pas été publié.';}
    catch{
     const content=mk('textarea');content.readOnly=true;content.setAttribute('aria-label','Avis autorisé à copier');content.value=exportText;
     content.style.width='100%';copyState.replaceChildren(content);content.focus();content.select();
    }
   };reviewDetails.append(copy,copyState);
  }
  function showRows(){
   results.replaceChildren();
   for(const inv of data.invoices||[]){
    const row=mk('li',(`${inv.trackingReference?'Réf. Mécascope '+inv.trackingReference+' · ':''}${inv.stripeNumber?'Facture n° '+inv.stripeNumber+' · ':''}${inv.quoteReference?'Devis '+inv.quoteReference+' · ':''}${inv.label} · ${money(inv.amount)} · ${statuses[inv.status]||inv.status} · ${inv.sentAt?(inv.branded?'Lien de paiement envoyé':'E-mail demandé à Stripe'):'E-mail non confirmé'}`));
    for(const [label,url] of [['Ouvrir le lien de paiement',inv.hostedUrl],['Facture PDF',inv.pdfUrl]])if(url){
     const a=mk('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';row.append(document.createTextNode(' · '),a);
    }
    if((!data.conflict||inv.inspectionStage)&&['preparation','open'].includes(inv.status)&&!inv.sentAt&&inv.requestId){
     const resume=btn('Reprendre cet envoi');resume.onclick=()=>{
      disclosure.open=true;
      if(inv.inspectionStage){select.value='inspection_'+inv.inspectionStage;changePlan();}
      else if(vehicle&&inv.vehicleStage){select.value=inv.vehicleStage;changePlan();}
      const purchase=Number.isSafeInteger(inv.purchasePriceCents)?String(inv.purchasePriceCents/100):'';
      review({id:current,recipient:inv.email,requestId:inv.requestId,plan:inv.inspectionStage?'inspection_'+inv.inspectionStage:inv.vehicleStage,inspectionTotal:inv.inspectionTotal,inspectionLocation:inv.inspectionLocation,...(purchase?{prix_vehicule:purchase}:{})},inv.label,inv.amount,'Coordonnées de facturation déjà validées.');
      if(send.disabled&&!agree.disabled)agree.focus();
     };row.append(document.createTextNode(' '),resume);
    }
    if(inv.branded&&inv.status==='paid'){
     const dl=btn('Télécharger la facture PDF');dl.onclick=async()=>{
      dl.disabled=true;
      try{
       const reply=await call({operation:'paid_pdf',id:current,invoiceId:inv.id});
       const url=objectPdf(reply.pdf),a=mk('a');a.href=url;a.download=reply.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
      }catch(error){result.textContent=error.message;}finally{dl.disabled=false;}
     };
     row.append(document.createTextNode(' · '+(inv.pdfSentAt?'Facture PDF envoyée':'Envoi PDF non confirmé')+' · '),dl);
    }
    if(inv.sentAt)row.append(invoiceMailStatus('Suivi e-mail · lien de paiement',inv.mailTracking?.payment,inv.sentAt,inv.branded?'Resend':'Stripe',inv.mailTrackingUnavailable));
    if(inv.pdfSentAt)row.append(invoiceMailStatus('Suivi e-mail · facture acquittée',inv.mailTracking?.receipt,inv.pdfSentAt,'Resend',inv.mailTrackingUnavailable));
    results.append(row);
   }
  }
  async function load(){
   if(!current)return;
   const seq=revision,attempt=++loadCycle,id=current;refresh.disabled=true;
   lookup.textContent='Vérification des factures Stripe…';
   try{
    const [reply,prefs]=await Promise.all([call({operation:'list',id}),loadContactPreferences?Promise.resolve(loadContactPreferences(id)).catch(()=>null):null]);
    if(seq!==revision||attempt!==loadCycle||!root.isConnected)return;
    const priorAmount=data?.telephoneAmount;
    data=reply;updateVehicleStages();
    if(reply.telephoneAmount&&reply.telephoneAmount!==priorAmount){
     const preferred=reply.telephoneOffer==='expert'?'expert':'france';
     select.value=prices[preferred]===reply.telephoneAmount&&reply.telephoneOffer!=='approfondie'?preferred:'custom';
     if(select.value==='custom'){
      amount.value=(reply.telephoneAmount/100).toFixed(2).replace('.',',');
      label.value=reply.telephoneOffer==='expert'?'Investigation Expert':'Recherche manuelle de pièces';
     }
     changePlan();
     if(select.value==='custom'&&!scope.value)scope.value=defaultDetails[preferred];
    }
    if(!name.value)name.value=reply.name||'';
    for(const [field,key] of [[line1,'street'],[city,'city'],[postal,'postal']]){
     if(typeof prefs?.[key]==='string'&&!billingTouched.has(field.name))field.value=prefs[key].slice(0,field.maxLength);
    }
    lookup.textContent=reply.recipient?'Destinataire du dossier : '+reply.recipient:'Aucun e-mail valide dans le dossier. Complétez la fiche client.';
    restriction.textContent=reply.conflict?.message||(reply.vehicleQuote?(reply.vehicleCheckoutPaid?'Démarrage de 79 € réglé par Stripe. Facturez uniquement le complément éventuel après achat.':'Le démarrage est payable sur le devis envoyé au client. Aucun autre paiement à créer.'): '');
    if(reply.vehicleCheckoutPaid&&Date.parse(reply.startAt)>Date.now())
     restriction.textContent+=' Date de démarrage prévue : '+new Date(reply.startAt).toLocaleDateString('fr-FR',{timeZone:'Europe/Paris'})+'.';
    restriction.hidden=!restriction.textContent;
    if(reply.telephoneAmount&&!reply.conflict)restriction.textContent='Accord par téléphone : '+money(reply.telephoneAmount)+' TTC. Vérifiez la facture avant de l’envoyer.';
    if(reply.vehicleQuote&&!reply.vehicleCheckoutPaid)restriction.textContent+=' L’inspection préachat est indépendante et reste disponible.';
    restriction.hidden=!restriction.textContent;
    billingFields.disabled=!reply.recipient;inspectionShortcut.disabled=!reply.recipient;
    if(billingFields.disabled)resetPreview();
    showRows();showReview(reply.review);
   }catch(error){if(seq===revision&&attempt===loadCycle)lookup.textContent=error.message}
   finally{if(seq===revision&&attempt===loadCycle)refresh.disabled=false;}
  }
  function review(payload,labelText,cents,details){
   const resume=payload.name===undefined;
   const missing=resume?[]:[['nom ou raison sociale',name],['adresse de facturation',line1],['code postal',postal],['ville',city],['code pays',country]]
    .filter(([,field])=>!String(field.value||'').trim()||field===country&&!/^[a-z]{2}$/i.test(field.value.trim()));
   const special=inspectionPlan(payload.plan)||['vehicule_depart','vehicule_solde'].includes(payload.plan);
   if(!resume){
    const advance=['inspection_acompte','vehicule_depart'].includes(payload.plan);
    if(!String(scope.value||'').trim())missing.push(['détail de la prestation',scope]);
    if(!advance&&!serviceDate.value)missing.push(['date réelle de la prestation',serviceDate]);
    payload.document={includes:scope.value||'',serviceDate:advance?'':serviceDate.value||'',messages:mailDraft};
   }
   const blocker=special?null:data?.customConflict||data?.conflict||(data?.telephoneAmount&&cents!==data.telephoneAmount?{message:'Reprenez le montant confirmé par téléphone : '+money(data.telephoneAmount)+' TTC.'}:null);
   resetPreview();prepared=resume&&!blocker?payload:null;agree.checked=false;agree.disabled=!prepared;send.disabled=true;
   text.textContent='À : '+payload.recipient+'\nPrestation : '+labelText+'\nTotal à régler : '+money(cents)+'\n'+details+'\nPaiement ponctuel par lien Stripe. Le PDF définitif est généré à l’émission.';
   const blocked=[missing.length?'À compléter : '+missing.map(([label])=>label).join(', ')+'. Puis clique à nouveau sur « Prévisualiser la facture ».':'',blocker?.message].filter(Boolean).join(' ');
   showConfirmation(blocked||(resume?'Vérifie le destinataire, puis coche la case pour reprendre l’envoi.':'Aperçu en cours. La case sera disponible dès que le PDF et les e-mails seront prêts.'),missing[0]?.[1]);
   warning.textContent=blocked;
   warning.hidden=!warning.textContent;
   quote.hidden=payload.plan!=='inspection_acompte';
   if(!quote.hidden){
    const split=inspectionAmounts(payload.inspectionTotal);
    quote.value=['Option inspection préachat Mécascope', 'Lieu : '+payload.inspectionLocation,
     'Déplacement, vérification des documents et des éléments mécaniques accessibles, photos et rapport. Essai si le vendeur l’autorise et si la couverture est confirmée.',
     'Total TTC, frais inclus : '+money(payload.inspectionTotal)+'. Acompte avant déplacement : '+money(split.deposit)+'. Solde à la remise du rapport : '+money(split.balance)+', même sans achat.',
     'La visite ne remplace ni un contrôle technique ni une expertise réglementée. Merci de confirmer votre accord après lecture du devis et des conditions d’annulation et de rétractation : https://xn--mcascope-b1a.fr/legal.html#inspection-preachat',
     'Si vous souhaitez une intervention avant la fin du délai légal de rétractation, demandez-le expressément par écrit avant le démarrage.'].join('\n\n');
   }else quote.value='';
   preview.hidden=false;
   if(!resume){
    const generation=pdfPass+1;
    const context={payload,label:labelText,cents,ready:false,pdfIncludes:payload.document.includes};mailContext=context;
    void displayPdf(payload,labelText,cents).then(ok=>{
     if(generation!==pdfPass||mailContext!==context||blocked)return;
     if(!ok){showConfirmation(pdfState.textContent);return;}
     context.ready=true;prepared=payload;agree.disabled=false;
     showConfirmation('Aperçus prêts. Vérifie le destinataire, puis coche la case pour activer l’envoi.');
    });
   }
  }
  refresh.onclick=load;
  inspectionShortcut.onclick=()=>{
   disclosure.open=true;
   const deposit=inspectionInvoice(data,'acompte'),balance=inspectionInvoice(data,'solde');
   if(balance||deposit&&deposit.status!=='paid'){
    result.textContent=(balance||deposit)?.status==='uncollectible'?'Cette facture est marquée irrécouvrable dans Stripe mais peut encore être réglée. Annulez-la dans Stripe avant d’en créer une autre.':balance?'Le solde d’inspection figure dans l’historique ci-dessus.':'L’acompte figure dans l’historique ci-dessus. Actualisez les factures après règlement.';
    return;
   }
   select.value=deposit?'inspection_solde':'inspection_acompte';changePlan();
   (deposit?name:inspectionPlace).focus();
  };
  agree.onchange=()=>{send.disabled=!prepared||!agree.checked||sending};
  form.onsubmit=event=>{
   event.preventDefault();if(!current||!data?.recipient||sending||select.selectedOptions[0]?.disabled)return;
   const plan=select.value;
   if(inspectionPlan(plan)){
    const start=inspectionInvoice(data,'acompte'),deposit=plan==='inspection_acompte';
    const total=deposit?parseAmount(amount.value):start?.inspectionTotal;
    const location=deposit?inspectionPlace.value.trim():start?.inspectionLocation;
    if(!total||total<34900||!location||location.length<2){result.textContent='Renseignez le lieu et le total TTC du devis (au moins 349 €).';return;}
    if(!deposit&&start?.status!=='paid'){result.textContent='Le règlement Stripe de l’acompte doit être confirmé.';return;}
    const split=inspectionAmounts(total);
    review({id:current,recipient:data.recipient,requestId:crypto.randomUUID(),plan,inspectionTotal:total,inspectionLocation:location,
     name:name.value,line1:line1.value,postal:postal.value,city:city.value,country:country.value},
     labels[plan],deposit?split.deposit:split.balance,'Lieu : '+location+'\nTotal : '+money(total)+' · 70 % : '+money(split.deposit)+' · 30 % : '+money(split.balance)+'\nLa mission est payable même sans achat.');
    result.textContent='';agree.focus();return;
   }
   if(!plan)return;
   const registration=plan==='carte_grise',vehicleStage=['vehicule_depart','vehicule_solde'].includes(plan),extra=Object.hasOwn(extras,plan)?extras[plan]:null;
   if(vehicleStage&&data.vehicleQuote&&plan==='vehicule_depart')return;
   const complement=plan==='vehicule_solde',price=complement?parseAmount(purchasePrice.value):0;
   if(complement&&!price){result.textContent='Renseignez le prix d’achat final du véhicule.';return;}
   const rate=data.vehicleRate===1?1:3;
   const cents=complement?vehicleComplement(price,rate):prices[plan]||extra?.[0]||parseAmount(amount.value);
   if(complement&&!data.vehicleCheckoutPaid&&!startPaid(data.invoices)){result.textContent='Confirmez d’abord le règlement de la facture de démarrage.';return;}
   if(complement&&!cents){result.textContent='Aucun complément à facturer : '+rate+' % ne dépasse pas les 79 € déjà prévus.';return;}
   if(complement&&cents<50){result.textContent='Complément inférieur à 0,50 € : aucune facture à envoyer.';return;}
   const desc=labels[plan]||extra?.[1]||(registration?'Accompagnement carte grise et plaques':label.value.trim());
   if(registration&&cents<3900){result.textContent='Le tarif carte grise et plaques commence à 39 €.';return;}
   if(cents<50||cents>99999999||desc.length<3){result.textContent='Montant ou libellé invalide.';return;}
   review({id:current,recipient:data.recipient,requestId:crypto.randomUUID(),plan:extra||registration?'custom':plan,amount:cents,label:desc,...(vehicleStage?{vehicleRate:rate}:{}),...(complement?{prix_vehicule:purchasePrice.value.trim()}:{}),
    name:name.value,line1:line1.value,postal:postal.value,city:city.value,country:country.value},
    desc,cents,[...(complement?['Prix d’achat : '+money(price),'Taux convenu : '+rate+' % · 79 € déduits']:[]),name.value,line1.value,postal.value+' '+city.value,country.value.toUpperCase()].join('\n'));
   result.textContent='';agree.focus();
  };
  send.onclick=async()=>{
   if(!prepared||!agree.checked||sending)return;
   const seq=revision;const payload=prepared;sending=true;send.disabled=true;
   result.textContent='Préparation du lien de paiement…';
   try{
    const out=await call({operation:'send',...payload,confirmed:true,...(payload.plan==='inspection_acompte'?{accord_inspection:true}:payload.plan==='inspection_solde'?{inspection_terminee:true}:payload.plan==='vehicule_depart'?{accord_vehicule:true}:payload.plan==='vehicule_solde'?{achat_vehicule:true}:{})});
    if(seq!==revision)return;
    resetPreview();
    result.textContent=out.invoice?.sentAt?'Lien de paiement envoyé. La facture PDF suit après confirmation du règlement.':out.invoice?.status==='paid'?'Facture déjà réglée.':'Facture enregistrée, envoi non confirmé.';
    await load();
   }catch(error){
    if(seq!==revision)return;
    agree.checked=false;result.textContent=error.message;
    await load();
   }finally{if(seq===revision){sending=false;send.disabled=!prepared||!agree.checked}}
  };
  function setDossier(row){
   const id=uuid.test(row?.id||'')&&row.type_dossier!=='professionnel'?row.id:null;
   if(id===current)return;
   const inspection=row?.details?._meca_intake_kind==='inspection';vehicle=row?.details?._meca_intake_kind==='vehicle';current=id;data=null;revision++;sending=false;root.hidden=!id;
   form.reset();billingTouched.clear();mailDraft={};mailPlan='';if(scope.dataset)delete scope.dataset.plan;planOptions(vehicle,inspection);
   const values=billingPrefill(row);
   for(const [field,key] of [[name,'name'],[line1,'line1'],[postal,'postal'],[city,'city'],[country,'country']])field.value=values[key]||(key==='country'?'FR':'');
   updateVehicleStages();resetPreview();changePlan();if(inspection)inspectionPlace.value=[row.details.city,row.details.country].filter(Boolean).join(', ').slice(0,120);disclosure.open=!!id;billingFields.disabled=true;inspectionShortcut.disabled=true;restriction.hidden=true;restriction.textContent='';
   results.replaceChildren();reviewDetails.replaceChildren();reviewStatus.textContent='Avis à charger.';result.textContent='';lookup.textContent='Ouvrez l’onglet Facture ou actualisez les factures.';
  }
  return {element:root,setDossier,load};
 }
 if(typeof window!=='undefined')window.mecaDirectInvoices=build;
 if(typeof module!=='undefined')module.exports={parseAmount,vehicleComplement,startPaid,inspectionAmounts,billingPrefill,serviceBlock,replaceServices};
})();
