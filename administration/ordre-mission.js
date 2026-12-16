'use strict';
(()=>{
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 function price(value){
  const n=String(value||'').trim().replace(',','.');
  return /^\d{1,4}(?:\.\d{1,2})?$/.test(n)?Math.round(Number(n)*100):null;
 }
 function create(call,onSent){
  const mk=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el};
  const root=mk('details');root.className='panel';root.style.cssText='padding:14px 18px;margin:12px 0;border:1px solid #b27b43;border-radius:12px';
  const heading=mk('summary','Préparer un ordre de mission Mécascope');heading.style.cssText='font-size:1.04rem;font-weight:800;cursor:pointer';
  const form=mk('form'),controls=mk('div');controls.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px';
  const label=(title,x)=>{const l=mk('label',title);l.style.cssText='display:grid;gap:6px;margin:8px 0;';l.append(x);return l};
  const select=mk('select');select.append(new Option('Recherche humaine ciblée · 39,90 €','ciblee'),new Option('Investigation Expert · 69,90 €','expert'));
  const check=mk('input');check.type='checkbox';
  const amount=mk('input');amount.type='text';amount.inputMode='decimal';amount.placeholder='Ex. 54,90';amount.maxLength=7;
  const amountWrap=label('Montant exceptionnel TTC (€)',amount);amountWrap.hidden=true;amountWrap.style.display='none';
  const planWrap=label('Formule proposée',select),customWrap=label('Montant libre',check);
  const vehicleTerms=mk('p','79 € TTC au démarrage. Pour un nouveau devis, après achat : 3 % du prix final avec un minimum de 79 €, moins les 79 € réglés. Aucun complément sans achat.');
  vehicleTerms.hidden=true;
  controls.append(planWrap,customWrap,amountWrap,vehicleTerms);
  const optionPanel=mk('fieldset'),optionList=mk('div');
  optionPanel.hidden=true;optionPanel.style.cssText='padding:12px;margin:12px 0;border:1px solid #916849;border-radius:8px';
  optionPanel.append(mk('legend','Options à proposer au client (TTC)'),mk('p','Coche celles qui s’appliquent au dossier. Le client choisira ses options sur le devis, sans supplément au démarrage.'),optionList);
  let optionsLocked=false;
  function showOptions(catalog,offered){
   optionList.replaceChildren();
   optionsLocked=false;
   for(const item of catalog){
    const line=mk('label'), box=mk('input');box.type='checkbox';box.name='meca-vehicle-addon';box.value=item.id;
    box.checked=offered.some(o=>o.id===item.id);
    line.style.cssText='display:flex;align-items:flex-start;gap:8px;padding:5px 0;';box.style.cssText='width:auto;flex-shrink:0';
    line.append(box,mk('span',item.label+' · '+(item.cents/100).toLocaleString('fr-FR',{minimumFractionDigits:2})+' € TTC'));optionList.append(line);
   }
  }
  const notes=mk('textarea');notes.rows=3;notes.maxLength=900;notes.placeholder='Uniquement les précisions convenues avec le client (facultatif)';
  const editable=mk('textarea');editable.rows=19;editable.maxLength=4500;editable.spellcheck=true;
  editable.style.cssText='width:100%;box-sizing:border-box;resize:vertical;min-height:250px;line-height:1.55';
  editable.placeholder='Le message sera prérempli à partir des critères du dossier.';
  const editWrap=label('Message du devis véhicule (modifiable)',editable);editWrap.hidden=true;editWrap.style.display='none';
  const editHelp=mk('p','Le tarif et les modalités de règlement sont ajoutés en bas du devis. Modifiez le texte si nécessaire, puis prévisualisez l’e-mail complet.');
  editHelp.hidden=true;
  const notesWrap=label('Précisions à inclure dans l’e-mail',notes);
  const prepare=mk('button','Prévisualiser l’e-mail');prepare.className='btn dark';prepare.type='submit';
  const status=mk('p');status.setAttribute('role','status');
  const review=mk('div');review.hidden=true;
  const envelope=mk('p'),attachmentList=mk('p'),frame=mk('iframe');frame.title='Aperçu de l’ordre de mission Mécascope';frame.setAttribute('sandbox','');frame.style.cssText='display:block;width:100%;height:520px;border:0;border-radius:9px;background:#fff';
  const send=mk('button','Envoyer l’ordre de mission');send.className='btn orange';send.type='button';send.style.marginTop='9px';
  review.append(envelope,attachmentList,frame,send);form.append(mk('p','Préparation sans envoi, sans facture et sans paiement. Le client reçoit un lien pour consulter l’ordre et prendre sa décision.'),controls,optionPanel,notesWrap,editWrap,editHelp,prepare,status,review);
  root.append(heading,form);root.hidden=true;
  let current='',identityKey='',seq=0,draft=null,vehicle=false,loaded='',loading='',locked=false;
  async function loadVehicleMessage(){
   if(!vehicle||!current||loaded===current||loading===current)return;
   const id=current;loading=id;editable.disabled=true;prepare.disabled=true;
   status.textContent='Préparation du texte à partir du dossier…';
   try{
    const out=await call({action:'preview_mission',id,offre:'approfondie',custom:false});
    if(current!==id||!vehicle)return;
    if(typeof out.vehicleMessage!=='string')throw Error('Le texte du devis est indisponible.');
    showOptions(out.vehicleOptionsCatalog||[],out.vehicleOptions||[]);
    optionsLocked=out.vehicleOptionsLocked===true;
    optionPanel.disabled=optionsLocked;
    editable.value=out.vehicleMessage;loaded=id;locked=out.vehicleMessageLocked===true;
    editHelp.textContent=locked?'Un envoi a déjà été préparé. L’aperçu conserve exactement le texte enregistré.':
      'Le tarif et les modalités de règlement sont ajoutés en bas du devis. Modifiez le texte si nécessaire, puis prévisualisez l’e-mail complet.';
    status.textContent='';
   }catch(e){if(current===id)status.textContent=e.message;}
   finally{if(loading===id)loading='';if(current===id){editable.disabled=locked;prepare.disabled=false;}}
  }
  root.addEventListener('toggle',()=>{if(root.open)void loadVehicleMessage();});
  function reset(){
   seq++;draft=null;review.hidden=true;frame.removeAttribute('srcdoc');send.disabled=true;prepare.disabled=false;status.textContent='';
   amountWrap.style.display=check.checked?'grid':'none';amountWrap.hidden=!check.checked;amount.required=check.checked;
  }
  form.addEventListener('input',reset);
  form.onsubmit=async e=>{
   e.preventDefault();if(!current)return;
   if(vehicle&&loaded!==current){await loadVehicleMessage();if(loaded!==current)return;}
   reset();
   const custom=!vehicle&&check.checked;
   const payload={id:current,offre:vehicle?'approfondie':select.value,custom,totalCentimes:custom?price(amount.value):null,notes:vehicle?'':notes.value,...(vehicle&&!locked?{vehicleMessage:editable.value}:{}),...(vehicle&&!optionsLocked?{vehicleOptions:[...optionList.querySelectorAll('input:checked')].map(x=>x.value)}:{})};
   if(payload.custom&&(payload.totalCentimes===null||payload.totalCentimes<50||payload.totalCentimes>200000)){status.textContent='Indiquez un montant entre 0,50 et 2 000 €.';return;}
   const rev=seq;
   prepare.disabled=true;status.textContent='Préparation de l’aperçu…';
   try{
    const out=await call({action:'preview_mission',...payload});
    if(rev!==seq)return;
    if(!out.html||!out.previewToken)throw Error('Aperçu non confirmé.');
    draft={payload,previewToken:out.previewToken,to:out.to};
    envelope.textContent='À : '+out.to+' · Objet : '+out.subject;
    attachmentList.replaceChildren();
    for(const a of Array.isArray(out.attachments)?out.attachments:[]){
     if(!/^\/documents\/CGV-Mecascope-\d{4}-\d{2}-\d{2}(?:-v[1-9]\d*)?\.pdf$/.test(a.url))continue;
     const l=mk('a','Pièce jointe automatique : '+a.filename);
     l.href='https://xn--mcascope-b1a.fr'+a.url;l.target='_blank';l.rel='noopener noreferrer';
     attachmentList.append(l);
    }
    attachmentList.hidden=!attachmentList.childNodes.length;
    frame.srcdoc=out.html;review.hidden=false;send.disabled=false;status.textContent='Aucun message envoyé. Les liens personnels sont ajoutés lors de l’envoi.';
   }catch(e){if(rev===seq)status.textContent=e.message;}
   finally{if(rev===seq)prepare.disabled=false;}
  };
  send.onclick=async()=>{
   if(!draft||send.disabled||!confirm('Envoyer ce devis à '+draft.to+' ? Aucun paiement ne sera déclenché.'))return;
   const rev=seq,{payload,previewToken}=draft;
   send.disabled=true;form.querySelectorAll('input,select,textarea,button').forEach(x=>x.disabled=true);
   status.textContent='Transmission à Resend…';
   try{
    const r=await call({action:'send_mission',...payload,previewToken,confirmed:true});
    if(rev!==seq)return;
    reset();status.textContent=r.message;void onSent?.();
   }catch(e){if(rev===seq)status.textContent=e.message;}
   finally{if(current===payload.id){form.querySelectorAll('input,select,textarea,button').forEach(x=>x.disabled=false);editable.disabled=locked;send.disabled=!draft;}}
  };
  function setDossier(d){
   const id=uuid.test(d?.id||'')?d.id:'',changed=current!==id;
   const signature=id?JSON.stringify([d.contact,d.email,d.details?.firstName,d.details?.lastName,d.details?._meca_devis_formule_appel]):'';
   const identityChanged=!changed&&identityKey!==signature;
   identityKey=signature;
   if(identityChanged){reset();loaded='';loading='';locked=false;optionsLocked=false;optionList.replaceChildren();if(root.open)void loadVehicleMessage();}
   if(changed){form.reset();reset();current=id;loaded='';loading='';locked=false;optionsLocked=false;optionList.replaceChildren();optionPanel.disabled=false;root.open=false;form.querySelectorAll('input,select,textarea,button').forEach(x=>x.disabled=false);}
   vehicle=d?.details?._meca_intake_kind==='vehicle';
   heading.textContent=vehicle?'Préparer un devis de recherche de véhicule':'Préparer un ordre de mission Mécascope';
   send.textContent=vehicle?'Envoyer le devis véhicule':'Envoyer l’ordre de mission';
   planWrap.style.display=customWrap.style.display=vehicle?'none':'grid';vehicleTerms.hidden=!vehicle;optionPanel.hidden=!vehicle;
   notesWrap.hidden=vehicle;notesWrap.style.display=vehicle?'none':'grid';
  editWrap.hidden=!vehicle;editWrap.style.display=vehicle?'grid':'none';editHelp.hidden=!vehicle;
  if(vehicle){check.checked=false;amount.required=false;amountWrap.style.display='none';amountWrap.hidden=true;}
   const newRequest=d?.statut==='deposee'&&!d.devis_email_envoye_le;
   const revise=(d?.statut==='refuse'||d?.statut==='devis_envoye'&&d?.revision_demandee_le)&&(!d.offre||d.mode_paiement==='paiement_direct'||d.details?._meca_devis_interactif===true);
   const retry=d?.statut==='devis_envoye'&&d?.details?._meca_ordre_mission===true&&!d.devis_email_envoye_le;
   root.hidden=!id||!d?.email||d.cloture_admin_le||d.initial_paid_at||d.devis_decision==='accepte'||d.type_dossier==='professionnel'||d.details?._meca_human_hold_v1===true||!(newRequest||retry||revise);
  }
  function open(){if(root.hidden)return;root.open=true;root.scrollIntoView?.({block:'start'});
  if(vehicle)void loadVehicleMessage().then(()=>{if(!editable.disabled)editable.focus();});
  else select.focus();
 }
  return {element:root,setDossier,open};
 }
 if(typeof window!=='undefined')window.mecaOrdreMission=create;
 if(typeof module!=='undefined')module.exports={price};
})();
