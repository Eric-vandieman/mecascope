(()=>{
 'use strict';
 const endpoint='/api/empreinte';
 const eur=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
 const money=c=>eur.format(c/100);
 const statuses={preparation:'Préparation interrompue',open:'En attente de règlement',paid:'Réglée',void:'Annulée',uncollectible:'Irrécouvrable'};
 const labels={france:'Recherche humaine France',expert:'Investigation Expert',vehicule_depart:'Recherche de véhicule · démarrage',vehicule_solde:'Recherche de véhicule · complément',inspection_acompte:'Inspection préachat · acompte de 70 %',inspection_solde:'Inspection préachat · solde de 30 %'};
 const prices={france:3990,expert:6990,vehicule_depart:7900};
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 const mk=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
 const btn=text=>{const b=mk('button',text);b.type='button';b.className='btn dark small';return b};
 const parseAmount=value=>{
  const parsed=/^(\d{1,6})(?:[,\.](\d{1,2}))?$/.exec(String(value).trim());
  return parsed?Number(parsed[1])*100+Number((parsed[2]||'').padEnd(2,'0')):0;
 };
 const vehicleComplement=(price,rate=3)=>Math.max(0,Math.floor((price*rate+50)/100)-7900);
 const inspectionAmounts=total=>{const deposit=Math.floor((total*70+50)/100);return {deposit,balance:total-deposit}};
 const inspectionPlan=plan=>['inspection_acompte','inspection_solde'].includes(plan);
 const inspectionInvoice=(data,stage)=>data?.invoices?.find(i=>i.inspectionStage===stage&&i.status!=='void');
 const startPaid=invoices=>Array.isArray(invoices)&&invoices.some(invoice=>invoice.vehicleStage==='vehicule_depart'&&invoice.status==='paid');
 function build(){
  const root=mk('section');root.className='panel';root.hidden=true;
  const title=mk('h3','Facture directe');const note=mk('p','Paiement ponctuel par le client sur Stripe. Pour l’inspection préachat, choisissez l’acompte de 70 %, puis le solde de 30 % après la mission. Ne facturez pas une prestation déjà réglée.');
  const lookup=mk('p');lookup.setAttribute('role','status');
  const restriction=mk('p');restriction.setAttribute('role','note');restriction.hidden=true;
  const results=mk('ul');const refresh=btn('Actualiser les factures');
  const inspectionShortcut=btn('Option inspection préachat');inspectionShortcut.style.marginInlineStart='8px';inspectionShortcut.disabled=true;
  const disclosure=mk('details');const summary=mk('summary','Préparer une facture avec lien de paiement');const form=mk('form');
  const billingFields=mk('fieldset');billingFields.style.cssText='display:contents';form.append(billingFields);
  form.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:10px;margin:12px 0';
  const field=(label,control)=>{const l=mk('label',label);l.style.cssText='display:grid;gap:4px';l.append(control);billingFields.append(l);return l};
  const input=(key,label,max,required=true)=>{const i=mk('input');i.name=key;i.maxLength=max;i.required=required;field(label,i);return i};
  const select=mk('select');select.name='plan';
  const planOptions=(vehicle,inspection=false)=>{
   select.replaceChildren();
   const plans=inspection?[]:vehicle?[['vehicule_depart','Recherche de véhicule · démarrage à 79 €'],['vehicule_solde','Recherche de véhicule · complément après achat']]:
    [['france','Recherche humaine France · 39,90 €'],['expert','Investigation Expert · 69,90 €'],['custom','Montant libre']];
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
  const vehicleHelp=mk('p');vehicleHelp.hidden=true;billingFields.append(vehicleHelp);
  const name=input('name','Nom ou raison sociale de facturation',120);
  const line1=input('line1','Adresse de facturation',180);
  const postal=input('postal','Code postal',20);
  const city=input('city','Ville',100);
  const country=input('country','Code pays (FR, BE, etc.)',2);country.defaultValue='FR';country.value='FR';country.pattern='[A-Za-z]{2}';
  const previewButton=mk('button','Vérifier la facture');previewButton.type='submit';previewButton.className='btn dark';
  const preview=mk('div');preview.hidden=true;preview.style.cssText='padding:14px;border:1px solid #e8a05a;border-radius:10px;overflow-wrap:anywhere';
  const text=mk('p');text.style.whiteSpace='pre-line';
  const quote=mk('textarea');quote.readOnly=true;quote.rows=7;quote.hidden=true;quote.style.width='100%';
  quote.setAttribute('aria-label','Récapitulatif à transmettre au client avant l’acompte');
  const agree=mk('input');agree.type='checkbox';
  const check=mk('label'),checkText=mk('span');check.append(agree,checkText);
  const send=btn('Créer la facture Stripe et envoyer l’e-mail');send.className='btn orange';send.disabled=true;
  const result=mk('p');result.setAttribute('role','status');
  billingFields.append(previewButton);preview.append(text,quote,check,mk('p'),send);
  disclosure.append(summary,form,preview,result);root.append(title,note,lookup,restriction,results,refresh,inspectionShortcut,disclosure);
  let vehicle=false,current=null,data=null,prepared=null,revision=0,sending=false,loadCycle=0;
  const call=async payload=>{
   const session=await fetch('/api/admin',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'session'}),cache:'no-store'});
   if(!session.ok)throw Error('Connectez-vous à l’administration.');
   const r=await fetch(endpoint,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'facture_directe',...payload}),cache:'no-store'});
   const reply=await r.json().catch(()=>({}));if(!r.ok)throw Error(reply.message||'Facturation indisponible.');
   return reply;
  };
  function resetPreview(){prepared=null;preview.hidden=true;agree.checked=false;send.disabled=true;}
  function updateVehicleStages(){
   const paid=data?.vehicleCheckoutPaid||startPaid(data?.invoices);
   const deposit=inspectionInvoice(data,'acompte'),balance=inspectionInvoice(data,'solde');
   for(const option of select.options){
    const value=option.value;
    if(value==='inspection_acompte')option.disabled=!!deposit;
    else if(value==='inspection_solde')option.disabled=deposit?.status!=='paid'||!!balance;
    else if(value==='vehicule_depart')option.disabled=data?.vehicleQuote===true;
    else if(value==='vehicule_solde')option.disabled=!paid;
    else option.disabled=!!data?.conflict;
   }
   if(select.value==='vehicule_solde'&&!paid&&data?.vehicleQuote!==true)select.value='vehicule_depart';
   if(data?.vehicleQuote&&select.value==='vehicule_depart')select.value=paid?'vehicule_solde':select.value;
   changePlan();
  }
  function changePlan(){
   const plan=select.value,isInspection=inspectionPlan(plan),deposit=plan==='inspection_acompte',custom=plan==='custom';
   amountField.hidden=!custom&&!deposit;labelField.hidden=!custom;
   amountField.style.display=custom||deposit?'grid':'none';labelField.style.display=custom?'grid':'none';
   placeField.style.display=deposit?'grid':'none';inspectionPlace.required=deposit;
   amount.required=custom||deposit;label.required=custom;
   inspectionHelp.hidden=!isInspection;
   if(isInspection){
    const start=inspectionInvoice(data,'acompte');
    inspectionHelp.textContent=deposit?'Indiquez le total TTC du devis d’inspection, frais inclus. L’acompte de 70 % est payé avant tout déplacement.':
     (start?'Total convenu : '+money(start.inspectionTotal)+' · '+start.inspectionLocation+' · ':'')+'Le solde de 30 % se facture après remise du rapport même si le client n’achète pas le véhicule.';
   }
   const complement=plan==='vehicule_solde';purchasePrice.required=complement;purchasePriceField.hidden=!complement;
   purchasePriceField.style.display=complement?'grid':'none';vehicleHelp.hidden=!vehicle||isInspection||!plan;
   const rate=data?.vehicleRate===1?1:3;
   vehicleHelp.textContent=complement?'Uniquement après achat : '+rate+' % du prix d’achat final, avec un minimum total de 79 €. Les 79 € déjà réglés sont déduits.':'Uniquement après acceptation du devis par le client : 79 € au démarrage, déduits des honoraires totaux ('+rate+' % du prix final, minimum 79 €).';
   if(vehicle&&!complement&&!startPaid(data?.invoices))vehicleHelp.textContent+=' Le complément sera disponible après le règlement du démarrage.';
   checkText.textContent=isInspection?(deposit?' Je confirme que le client a accepté le devis, le lieu et l’échéancier et les conditions du devis, et que je peux envoyer la facture.':' Je confirme que la mission est terminée, que le rapport a été remis et que je peux envoyer le solde.'):
    vehicle?(complement?' Je confirme que le véhicule a été acheté à ce prix, que le montant a été accepté et que l’envoi est autorisé.':' Je confirme que le client a accepté le devis, que le destinataire est correct et que l’envoi est autorisé.'):' Le client a accepté la prestation et ce montant. Je confirme le destinataire et l’envoi de la facture.';
   resetPreview();
  }
  form.addEventListener('input',resetPreview);select.addEventListener('change',changePlan);changePlan();
  function showRows(){
   results.replaceChildren();
   for(const inv of data.invoices||[]){
    const row=mk('li',(`${inv.stripeNumber?inv.stripeNumber+' · ':''}${inv.label} · ${money(inv.amount)} · ${statuses[inv.status]||inv.status} · ${inv.sentAt?'E-mail demandé à Stripe':'E-mail non confirmé'}`));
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
      send.focus();
     };row.append(document.createTextNode(' '),resume);
    }
    results.append(row);
   }
  }
  async function load(){
   if(!current)return;
   const seq=revision,attempt=++loadCycle,id=current;refresh.disabled=true;
   lookup.textContent='Vérification des factures Stripe…';
   try{
    const reply=await call({operation:'list',id});
    if(seq!==revision||attempt!==loadCycle||!root.isConnected)return;
    data=reply;updateVehicleStages();
    if(!name.value)name.value=reply.name||'';
    lookup.textContent=reply.recipient?'Destinataire du dossier : '+reply.recipient:'Aucun e-mail valide dans le dossier. Complétez la fiche client.';
    restriction.textContent=reply.conflict?.message||(reply.vehicleQuote?(reply.vehicleCheckoutPaid?'Démarrage de 79 € réglé par Stripe. Facturez uniquement le complément éventuel après achat.':'Le démarrage est payable sur le devis envoyé au client. Aucun autre paiement à créer.'): '');
    if(reply.vehicleCheckoutPaid&&Date.parse(reply.startAt)>Date.now())
     restriction.textContent+=' Date de démarrage prévue : '+new Date(reply.startAt).toLocaleDateString('fr-FR',{timeZone:'Europe/Paris'})+'.';
    restriction.hidden=!restriction.textContent;
    if(reply.conflict||reply.vehicleQuote&&!reply.vehicleCheckoutPaid)restriction.textContent+=' L’inspection préachat est indépendante et reste disponible.';
    restriction.hidden=!restriction.textContent;
    billingFields.disabled=!reply.recipient;inspectionShortcut.disabled=!reply.recipient;
    if(billingFields.disabled)resetPreview();
    showRows();
   }catch(error){if(seq===revision&&attempt===loadCycle)lookup.textContent=error.message}
   finally{if(seq===revision&&attempt===loadCycle)refresh.disabled=false;}
  }
  function review(payload,labelText,cents,details){
   prepared=payload;agree.checked=false;send.disabled=true;
   text.textContent='À : '+payload.recipient+'\n'+labelText+' · '+money(cents)+'\n'+details+'\nLe client reçoit une facture Stripe avec un lien de paiement, sans débit automatique.';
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
  agree.onchange=()=>{send.disabled=!agree.checked||sending};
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
   if(!plan||data.conflict)return;
   if(vehicle&&data.vehicleQuote&&plan!=='vehicule_solde')return;
   if(vehicle?!['vehicule_depart','vehicule_solde'].includes(plan):!['france','expert','custom'].includes(plan))return;
   const complement=plan==='vehicule_solde',price=complement?parseAmount(purchasePrice.value):0;
   if(complement&&!price){result.textContent='Renseignez le prix d’achat final du véhicule.';return;}
   const rate=data.vehicleRate===1?1:3;
   const cents=complement?vehicleComplement(price,rate):prices[plan]||parseAmount(amount.value);
   if(complement&&!data.vehicleCheckoutPaid&&!startPaid(data.invoices)){result.textContent='Confirmez d’abord le règlement de la facture de démarrage.';return;}
   if(complement&&!cents){result.textContent='Aucun complément à facturer : '+rate+' % ne dépasse pas les 79 € déjà prévus.';return;}
   if(complement&&cents<50){result.textContent='Complément inférieur à 0,50 € : aucune facture à envoyer.';return;}
   const desc=labels[plan]||label.value.trim();
   if(cents<50||cents>99999999||desc.length<3){result.textContent='Montant ou libellé invalide.';return;}
   review({id:current,recipient:data.recipient,requestId:crypto.randomUUID(),plan,amount:cents,label:desc,...(vehicle?{vehicleRate:rate}:{}),...(complement?{prix_vehicule:purchasePrice.value.trim()}:{}),
    name:name.value,line1:line1.value,postal:postal.value,city:city.value,country:country.value},
    desc,cents,[...(complement?['Prix d’achat : '+money(price),'Taux convenu : '+rate+' % · 79 € déduits']:[]),name.value,line1.value,postal.value+' '+city.value,country.value.toUpperCase()].join('\n'));
   result.textContent='';agree.focus();
  };
  send.onclick=async()=>{
   if(!prepared||!agree.checked||data?.conflict&&!inspectionPlan(prepared.plan)||sending)return;
   const seq=revision;const payload=prepared;sending=true;send.disabled=true;
   result.textContent='Création et envoi en cours…';
   try{
    const out=await call({operation:'send',...payload,confirmed:true,...(payload.plan==='inspection_acompte'?{accord_inspection:true}:payload.plan==='inspection_solde'?{inspection_terminee:true}:payload.plan==='vehicule_depart'?{accord_vehicule:true}:payload.plan==='vehicule_solde'?{achat_vehicule:true}:{})});
    if(seq!==revision)return;
    resetPreview();
    result.textContent=out.invoice?.sentAt?'Facture créée. Stripe a confirmé la demande d’envoi, pas encore la livraison.':out.invoice?.status==='paid'?'Facture déjà réglée.':'Facture enregistrée, envoi non confirmé.';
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
   form.reset();planOptions(vehicle,inspection);updateVehicleStages();name.value='';resetPreview();changePlan();if(inspection)inspectionPlace.value=[row.details.city,row.details.country].filter(Boolean).join(', ').slice(0,120);disclosure.open=!!id;billingFields.disabled=true;inspectionShortcut.disabled=true;restriction.hidden=true;restriction.textContent='';
   results.replaceChildren();result.textContent='';lookup.textContent='Ouvrez l’onglet Paiements ou actualisez les factures.';
  }
  return {element:root,setDossier,load};
 }
 if(typeof window!=='undefined')window.mecaDirectInvoices=build;
 if(typeof module!=='undefined')module.exports={parseAmount,vehicleComplement,startPaid,inspectionAmounts};
})();
