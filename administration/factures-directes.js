(()=>{
 'use strict';
 const endpoint='/api/empreinte';
 const eur=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
 const money=c=>eur.format(c/100);
 const statuses={preparation:'Préparation interrompue',open:'En attente de règlement',paid:'Réglée',void:'Annulée',uncollectible:'Irrécouvrable'};
 const labels={france:'Recherche humaine France',expert:'Investigation Expert'};
 const prices={france:3990,expert:6990};
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 const mk=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
 const btn=text=>{const b=mk('button',text);b.type='button';b.className='btn dark small';return b};
 const parseAmount=value=>{
  const parsed=/^(\d{1,6})(?:[,\.](\d{1,2}))?$/.exec(String(value).trim());
  return parsed?Number(parsed[1])*100+Number((parsed[2]||'').padEnd(2,'0')):0;
 };
 function build(){
  const root=mk('section');root.className='panel';root.hidden=true;
  const title=mk('h3','Facture directe');const note=mk('p','Paiement ponctuel par le client sur Stripe, sans empreinte. N’utilisez pas ce mode pour facturer une prestation déjà réglée ou déjà couverte par une empreinte.');
  const lookup=mk('p');lookup.setAttribute('role','status');
  const restriction=mk('p');restriction.setAttribute('role','note');restriction.hidden=true;
  const results=mk('ul');const refresh=btn('Actualiser les factures');
  const disclosure=mk('details');const summary=mk('summary','Préparer une facture avec lien de paiement');const form=mk('form');
  const billingFields=mk('fieldset');billingFields.style.cssText='display:contents';form.append(billingFields);
  form.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:10px;margin:12px 0';
  const field=(label,control)=>{const l=mk('label',label);l.style.cssText='display:grid;gap:4px';l.append(control);billingFields.append(l);return l};
  const input=(key,label,max,required=true)=>{const i=mk('input');i.name=key;i.maxLength=max;i.required=required;field(label,i);return i};
  const select=mk('select');select.name='plan';
  for(const [key,label] of [['france','Recherche humaine France · 39,90 €'],['expert','Investigation Expert · 69,90 €'],['custom','Montant libre']]){
   const o=mk('option',label);o.value=key;select.append(o);
  }
  select.value='france';field('Prestation',select);
  const amount=mk('input');amount.name='amount';amount.inputMode='decimal';amount.placeholder='Ex. 54,90';amount.maxLength=9;
  const amountField=field('Montant total en euros',amount);
  const label=mk('input');label.name='label';label.maxLength=160;
  const labelField=field('Libellé à facturer',label);
  const name=input('name','Nom ou raison sociale de facturation',120);
  const line1=input('line1','Adresse de facturation',180);
  const postal=input('postal','Code postal',20);
  const city=input('city','Ville',100);
  const country=input('country','Code pays (FR, BE, etc.)',2);country.value='FR';country.pattern='[A-Za-z]{2}';
  const previewButton=mk('button','Vérifier la facture');previewButton.type='submit';previewButton.className='btn dark';
  const preview=mk('div');preview.hidden=true;preview.style.cssText='padding:14px;border:1px solid #e8a05a;border-radius:10px;overflow-wrap:anywhere';
  const text=mk('p');text.style.whiteSpace='pre-line';
  const agree=mk('input');agree.type='checkbox';
  const check=mk('label');check.append(agree,document.createTextNode(' Le client a accepté la prestation et ce montant. Je confirme le destinataire et l’envoi de la facture.'));
  const send=btn('Créer la facture Stripe et envoyer l’e-mail');send.className='btn orange';send.disabled=true;
  const result=mk('p');result.setAttribute('role','status');
  billingFields.append(previewButton);preview.append(text,check,mk('p'),send);
  disclosure.append(summary,form,preview,result);root.append(title,note,lookup,restriction,results,refresh,disclosure);
  let current=null,data=null,prepared=null,revision=0,sending=false,loadCycle=0;
  const call=async payload=>{
   const session=await fetch('/api/admin',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'session'}),cache:'no-store'});
   if(!session.ok)throw Error('Connectez-vous à l’administration.');
   const r=await fetch(endpoint,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'facture_directe',...payload}),cache:'no-store'});
   const reply=await r.json().catch(()=>({}));if(!r.ok)throw Error(reply.message||'Facturation indisponible.');
   return reply;
  };
  function resetPreview(){prepared=null;preview.hidden=true;agree.checked=false;send.disabled=true;}
  function changePlan(){
   const custom=select.value==='custom';amountField.hidden=!custom;labelField.hidden=!custom;
   amountField.style.display=custom?'grid':'none';labelField.style.display=custom?'grid':'none';
   amount.required=custom;label.required=custom;resetPreview();
  }
  form.addEventListener('input',resetPreview);select.addEventListener('change',changePlan);changePlan();
  function showRows(){
   results.replaceChildren();
   for(const inv of data.invoices||[]){
    const row=mk('li',(`${inv.stripeNumber?inv.stripeNumber+' · ':''}${inv.label} · ${money(inv.amount)} · ${statuses[inv.status]||inv.status} · ${inv.sentAt?'E-mail demandé à Stripe':'E-mail non confirmé'}`));
    for(const [label,url] of [['Ouvrir le lien de paiement',inv.hostedUrl],['Facture PDF',inv.pdfUrl]])if(url){
     const a=mk('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';row.append(document.createTextNode(' · '),a);
    }
    if(!data.conflict&&['preparation','open'].includes(inv.status)&&!inv.sentAt&&inv.requestId){
     const resume=btn('Reprendre cet envoi');resume.onclick=()=>{
      disclosure.open=true;review({id:current,recipient:inv.email,requestId:inv.requestId},inv.label,inv.amount,'Coordonnées de facturation déjà validées.');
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
    data=reply;
    if(!name.value)name.value=reply.name||'';
    lookup.textContent=reply.recipient?'Destinataire du dossier : '+reply.recipient:'Aucun e-mail valide dans le dossier. Complétez la fiche client.';
    restriction.textContent=reply.conflict?.message||'';restriction.hidden=!reply.conflict;
    billingFields.disabled=!reply.recipient||!!reply.conflict;
    if(billingFields.disabled)resetPreview();
    showRows();
   }catch(error){if(seq===revision&&attempt===loadCycle)lookup.textContent=error.message}
   finally{if(seq===revision&&attempt===loadCycle)refresh.disabled=false;}
  }
  function review(payload,labelText,cents,details){
   prepared=payload;agree.checked=false;send.disabled=true;
   text.textContent='À : '+payload.recipient+'\n'+labelText+' · '+money(cents)+'\n'+details+'\nLe client reçoit une facture Stripe avec un lien de paiement, sans débit automatique.';
   preview.hidden=false;
  }
  refresh.onclick=load;
  agree.onchange=()=>{send.disabled=!agree.checked||sending};
  form.onsubmit=event=>{
   event.preventDefault();if(!current||!data?.recipient||data.conflict||sending)return;
   const plan=select.value;
   const cents=prices[plan]||parseAmount(amount.value);
   const desc=labels[plan]||label.value.trim();
   if(cents<50||cents>99999999||desc.length<3){result.textContent='Montant ou libellé invalide.';return;}
   review({id:current,recipient:data.recipient,requestId:crypto.randomUUID(),plan,amount:cents,label:desc,
    name:name.value,line1:line1.value,postal:postal.value,city:city.value,country:country.value},
    desc,cents,[name.value,line1.value,postal.value+' '+city.value,country.value.toUpperCase()].join('\n'));
   result.textContent='';agree.focus();
  };
  send.onclick=async()=>{
   if(!prepared||!agree.checked||data?.conflict||sending)return;
   const seq=revision;const payload=prepared;sending=true;send.disabled=true;
   result.textContent='Création et envoi en cours…';
   try{
    const out=await call({operation:'send',...payload,confirmed:true});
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
   current=id;data=null;revision++;sending=false;root.hidden=!id;
   form.reset();name.value='';resetPreview();changePlan();disclosure.open=!!id;billingFields.disabled=true;restriction.hidden=true;restriction.textContent='';
   results.replaceChildren();result.textContent='';lookup.textContent='Ouvrez l’onglet Paiements ou actualisez les factures.';
  }
  return {element:root,setDossier,load};
 }
 window.mecaDirectInvoices=build;
})();
