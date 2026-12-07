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
  controls.append(label('Formule choisie par le client',select),label('Personnaliser le prix',check),amountWrap);
  const notes=mk('textarea');notes.rows=3;notes.maxLength=900;notes.placeholder='Uniquement les précisions convenues avec le client (facultatif)';
  const prepare=mk('button','Prévisualiser l’e-mail');prepare.className='btn dark';prepare.type='submit';
  const status=mk('p');status.setAttribute('role','status');
  const review=mk('div');review.hidden=true;
  const envelope=mk('p'),frame=mk('iframe');frame.title='Aperçu de l’ordre de mission Mécascope';frame.setAttribute('sandbox','');frame.style.cssText='display:block;width:100%;height:520px;border:0;border-radius:9px;background:#fff';
  const send=mk('button','Envoyer l’ordre de mission');send.className='btn orange';send.type='button';send.style.marginTop='9px';
  review.append(envelope,frame,send);form.append(mk('p','Préparation sans envoi, sans facture et sans paiement. Le client reçoit un lien pour consulter l’ordre et prendre sa décision.'),controls,label('Précisions à inclure dans l’e-mail',notes),prepare,status,review);
  root.append(heading,form);root.hidden=true;
  let current='',seq=0,draft=null;
  function reset(){
   seq++;draft=null;review.hidden=true;frame.removeAttribute('srcdoc');send.disabled=true;prepare.disabled=false;status.textContent='';
   amountWrap.style.display=check.checked?'grid':'none';amountWrap.hidden=!check.checked;amount.required=check.checked;
  }
  form.addEventListener('input',reset);
  form.onsubmit=async e=>{
   e.preventDefault();if(!current)return;
   reset();
   const payload={id:current,offre:select.value,custom:check.checked,totalCentimes:check.checked?price(amount.value):null,notes:notes.value};
   if(payload.custom&&(payload.totalCentimes===null||payload.totalCentimes<1900||payload.totalCentimes>200000)){status.textContent='Indiquez un montant entre 19 et 2 000 €.';return;}
   const rev=seq;
   prepare.disabled=true;status.textContent='Préparation de l’aperçu…';
   try{
    const out=await call({action:'preview_mission',...payload});
    if(rev!==seq)return;
    if(!out.html||!out.previewToken)throw Error('Aperçu non confirmé.');
    draft={payload,previewToken:out.previewToken,to:out.to};
    envelope.textContent='À : '+out.to+' · Objet : '+out.subject;
    frame.srcdoc=out.html;review.hidden=false;send.disabled=false;status.textContent='Aucun message envoyé. Les liens personnels sont ajoutés lors de l’envoi.';
   }catch(e){if(rev===seq)status.textContent=e.message;}
   finally{if(rev===seq)prepare.disabled=false;}
  };
  send.onclick=async()=>{
   if(!draft||send.disabled||!confirm('Envoyer cet ordre de mission à '+draft.to+' ? Aucun paiement ne sera déclenché.'))return;
   const rev=seq,{payload,previewToken}=draft;
   send.disabled=true;form.querySelectorAll('input,select,textarea,button').forEach(x=>x.disabled=true);
   status.textContent='Transmission à Resend…';
   try{
    const r=await call({action:'send_mission',...payload,previewToken,confirmed:true});
    if(rev!==seq)return;
    reset();status.textContent=r.message;void onSent?.();
   }catch(e){if(rev===seq)status.textContent=e.message;}
   finally{if(current===payload.id){form.querySelectorAll('input,select,textarea,button').forEach(x=>x.disabled=false);send.disabled=!draft;}}
  };
  function setDossier(d){
   const id=uuid.test(d?.id||'')?d.id:'',changed=current!==id;
   if(changed){form.reset();reset();current=id;root.open=false;form.querySelectorAll('input,select,textarea,button').forEach(x=>x.disabled=false);}
   const newRequest=d?.statut==='deposee'&&!d.devis_email_envoye_le;
   const retry=d?.statut==='devis_envoye'&&d?.details?._meca_ordre_mission===true&&!d.devis_email_envoye_le;
   root.hidden=!id||!d?.email||d.cloture_admin_le||d.initial_paid_at||d.devis_decision==='accepte'||d.type_dossier==='professionnel'||d.details?._meca_human_hold_v1===true||!(newRequest||retry);
  }
  function open(){if(root.hidden)return;root.open=true;root.scrollIntoView?.({block:'start'});select.focus();}
  return {element:root,setDossier,open};
 }
 if(typeof window!=='undefined')window.mecaOrdreMission=create;
 if(typeof module!=='undefined')module.exports={price};
})();
