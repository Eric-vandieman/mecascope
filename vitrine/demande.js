'use strict';
(()=>{
const form=document.querySelector('#demande');
if(!form)return;
const directParams=new URLSearchParams(location.search);
const humanDirect=directParams.get('humain')==='direct';
const humanFormula=directParams.get('formule')==='expert'?'expert':'ciblee';
const phoneInput=form.querySelector('[name="phone"]');
const submitButton=document.getElementById('meca-home-v2-submit');
let sendingHuman=false;
if(humanDirect){
 const submitLabel=submitButton?.querySelector('span');
 if(submitLabel)submitLabel.textContent='Faire ma demande humaine avec Mécascope';
 const summary=form.querySelector('.meca-home-send-note .meca-home-v2-note');
 if(summary)summary.textContent='Votre demande est envoyée directement à Mécascope pour une recherche humaine. Aucun moteur automatique et aucun paiement au dépôt du dossier.';
 const bottom=form.querySelector('.meca-home-bottom-note');
 if(bottom)bottom.textContent='Après validation, votre demande humaine est enregistrée auprès de Mécascope. Le traitement dépend de la formule choisie ; vous ne payez la prestation que si la pièce est trouvée conformément aux conditions annoncées.';
 const refund=form.querySelector('.meca-home-refund-warning');
 if(refund){
  refund.innerHTML='<strong>Conditions de la recherche humaine</strong><p>Si la pièce recherchée n’est pas trouvée dans le délai imparti de votre formule, aucun paiement de la prestation de recherche humaine n’est dû. Tout montant déjà encaissé au titre de cette prestation est remboursé en cas de recherche infructueuse dans ce délai. Les droits légaux du consommateur restent applicables.</p>';
 }
 const equivalence=form.querySelector('.meca-compatible-details');
 if(equivalence)equivalence.hidden=true;
 const vinLabel=form.querySelector('[name="vin"]')?.closest('.field')?.querySelector('label');
 if(vinLabel)vinLabel.textContent='VIN du véhicule (facultatif)';
 const refundSection=document.querySelector('.meca-home-v2-refund');
 if(refundSection)refundSection.hidden=true;
}
if(humanDirect&&phoneInput){
 phoneInput.required=true;
 phoneInput.minLength=9;
 phoneInput.setAttribute('aria-required','true');
 phoneInput.setAttribute('title','Téléphone obligatoire pour toute recherche humaine');
 phoneInput.setAttribute('placeholder','Obligatoire · Ex. 06 12 34 56 78');
 const label=phoneInput.closest('.field')?.querySelector('label');
 if(label)label.textContent='Téléphone obligatoire pour la recherche humaine *';
 const digits=()=>String(phoneInput.value||'').replace(/\D/g,'');
 const validate=()=>{
  const number=String(phoneInput.value||'').trim();
  phoneInput.setCustomValidity(!/^[+0-9 ()-]{9,22}$/.test(number)||digits().length<9||digits().length>15
   ?'Renseignez un numéro de téléphone valide pour la recherche humaine.':'');
 };
 phoneInput.addEventListener('input',validate);
 phoneInput.addEventListener('blur',validate);
 const title=document.querySelector('#demande legend, #demande .form-title, #demande h2');
 if(title)title.textContent='Demande de recherche humaine '+(humanFormula==='expert'?'Investigation Expert':'ciblée');
 const note=document.createElement('p');
 note.setAttribute('role','note');
 note.style.cssText='padding:12px 14px;border:1px solid #d5a064;border-radius:10px;color:#ffe0b9;background:#30251f;margin:10px 0';
 note.textContent='Recherche humaine '+(humanFormula==='expert'?'Investigation Expert · 69,90 €':'ciblée · 39,90 €')+
  ' : utilisez le formulaire habituel. Seul le numéro de téléphone devient obligatoire. Aucune recherche automatique ne sera effectuée.';
 form.prepend(note);
}
const status=document.getElementById('meca-request-save-status');
const files=document.getElementById('meca-file-upload'),count=document.getElementById('meca-photo-count'),preview=document.getElementById('meca-photo-preview');
const allowed=new Set(['image/jpeg','image/png','image/webp']);
function setStatus(text,ok=false){if(status){status.textContent=text;status.dataset.ok=ok?'true':'false'}}
function checkFiles(){
 const selected=[...(files?.files||[])];
 const total=selected.reduce((sum,f)=>sum+f.size,0);
 const valid=selected.length<=5&&total<=50000000&&selected.every(f=>allowed.has(f.type)&&f.size<=20000000);
 if(files)files.setCustomValidity(valid?'':'Jusqu’à 5 photos JPG, PNG ou WebP. Les images sont optimisées automatiquement avant l’envoi.');
 if(count)count.textContent=selected.length+' / 5 photos'+(valid?'':' · Fichiers trop volumineux ou format non accepté');
 if(preview){
  preview.replaceChildren();
  const p=document.createElement('p');p.className='muted small';
  p.textContent=selected.length?selected.map(f=>f.name).join(' · '):'Aucune photo sélectionnée';
  preview.append(p);
 }
 return valid;
}
files?.addEventListener('change',checkFiles);
// Les références sont alternatives : un seul identifiant fiable suffit.
const ids=['ref','vin','gearbox_ref'].map(name=>form.querySelector('[name="'+name+'"]'));
const desc=form.querySelector('[name="notes"]');
function updateIdentification(){
 const any=ids.some(field=>String(field?.value||'').trim().length>0);
 ids.forEach(field=>{const box=field?.closest('[data-meca-identifier]');box?.classList.toggle('meca-id-optional',any);});
 // Les identifiants et la description sont facultatifs pour lancer la recherche.
 if(desc){desc.required=false;desc.minLength=0;desc.setCustomValidity('');desc.setAttribute('aria-required','false');}
}
ids.forEach(field=>field?.addEventListener('input',updateIdentification));
desc?.addEventListener('input',updateIdentification);
updateIdentification();

function readPhoto(file){return new Promise((resolve,reject)=>{
 const url=URL.createObjectURL(file),image=new Image();
 image.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Photo illisible : choisissez une image JPG, PNG ou WebP.'))};
 image.onload=()=>{
  URL.revokeObjectURL(url);
  try{
   const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
   canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
   const ctx=canvas.getContext('2d');
   if(!ctx)throw Error('Impossible de préparer les photos.');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(image,0,0,canvas.width,canvas.height);
   let quality=.8;
   let data=canvas.toDataURL('image/jpeg',quality).split(',')[1];
   while(data.length>580000&&quality>.36){
    quality=Math.max(.35,quality-.1);
    data=canvas.toDataURL('image/jpeg',quality).split(',')[1];
   }
   if(data.length>900000)throw Error('Cette image est trop détaillée. Choisissez une photo moins volumineuse.');
   resolve({type:'image/jpeg',data});
  }catch(error){reject(error)}
 };
 image.src=url;
})}
// Formulaire de l'accueil : passerelle explicite vers la recherche AUTOMATIQUE 2.0.
// Aucun appel à l'ancienne API de dépôt humain et aucun prélèvement ici.
form.addEventListener('submit',async event=>{
 event.preventDefault();
 updateIdentification();
 if(humanDirect&&phoneInput){
  const v=String(phoneInput.value||'').trim(),n=v.replace(/\D/g,'');
  phoneInput.setCustomValidity(/^[+0-9 ()-]{9,22}$/.test(v)&&n.length>=9&&n.length<=15?'':'Téléphone obligatoire et valide pour une recherche humaine.');
 }
 if(!form.reportValidity()||!checkFiles()){form.reportValidity();return;}
 const data=new FormData(form);
 const brandSelect=form.querySelector('select[name="brand"]');
 if(brandSelect&&!brandSelect.hidden&&brandSelect.value)
  data.set('brand',brandSelect.selectedOptions[0]?.textContent||'');
 const keys=['vehicleType','brand','model','year','engine','trim','vin','registration',
  'fuel','gearbox','gearbox_ref','ref','part','colourType','colourCode','notes','searchZone',
  'contact','email','phone','acceptCompatible','marketingConsent'];
 const original=Object.fromEntries(keys.map(k=>[k,String(data.get(k)||'').trim()]));
 original.vin=original.vin.replace(/\s+/g,'').toUpperCase();
 original.marketingConsent=original.marketingConsent==='oui';
 original.photoCount=(files?.files||[]).length;
 if(humanDirect){
  if(sendingHuman)return;
  sendingHuman=true;
  if(submitButton)submitButton.disabled=true;
  setStatus('Enregistrement de votre demande humaine auprès de Mécascope…');
  try{
   const response=await fetch('/api/particulier-auth?action=invite-auto',{
    method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({contact:original.contact,email:original.email,phone:original.phone,
     marketingConsent:original.marketingConsent})
   });
   const visitor=await response.json().catch(()=>({}));
   if(!response.ok||!visitor.coordonnees_enregistrees)throw Error(visitor.message||'Impossible de préparer votre dossier.');
   const payload={...original,action:'human-direct',formule:humanFormula,telephone:original.phone,
    description_precise:[original.notes,original.trim?'Finition : '+original.trim:'',
     original.colourCode?'Couleur : '+original.colourCode:''].filter(Boolean).join(' · ').slice(0,1800),
    acceptConditions:true,express:'aucune',reservation:false};
   const saved=await fetch('/api/particulier-auth?action=recherche-auto',{
    method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
   });
   const result=await saved.json().catch(()=>({}));
   if(!saved.ok||!result.id||!result.choix?.id)throw Error(result.message||'Le dossier n’a pas pu être enregistré.');
   setStatus('Votre demande humaine '+(humanFormula==='expert'?'Investigation Expert':'ciblée')+
    ' a bien été enregistrée et transmise à Mécascope. Aucun paiement effectué. Référence du dossier : '+result.id+'.',true);
   form.querySelectorAll('input,select,textarea,button').forEach(el=>{if(el!==submitButton)el.disabled=true});
   if(submitButton){submitButton.disabled=true;const label=submitButton.querySelector('span');if(label)label.textContent='Demande humaine envoyée à Mécascope';}
  }catch(e){
   setStatus('Enregistrement non confirmé : '+e.message+'. Vérifiez vos informations et réessayez.');
   if(submitButton)submitButton.disabled=false;
  }finally{sendingHuman=false}
  return;
 }
 // La recherche web conserve exactement son parcours existant.
 try{
  sessionStorage.setItem('meca2_home_prefill_v1',JSON.stringify({createdAt:Date.now(),fields:original}));
  sessionStorage.setItem('meca2_home_edit_backup_v1',JSON.stringify({createdAt:Date.now(),fields:original}));
  setStatus('Formulaire prêt. Ouverture de la recherche sécurisée Mécascope 2.0…',true);
  location.assign('/recherche-automatique.html?origine=accueil');
 }catch(e){
  setStatus('Impossible de transférer vos informations depuis cet onglet. Ouvrez la recherche Mécascope 2.0 depuis le lien principal.');
  const link=document.createElement('a');link.href='/recherche-automatique.html';
  link.textContent=' Ouvrir la recherche automatique';link.style.color='#ffcb85';status?.append(link);
 }
});
})();
