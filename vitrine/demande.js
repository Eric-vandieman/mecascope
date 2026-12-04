'use strict';
(()=>{
const form=document.querySelector('#demande');
if(!form)return;
const directParams=new URLSearchParams(location.search);
let humanDirect=directParams.get('humain')==='direct';
let humanFormula=directParams.get('formule')==='expert'?'expert':'ciblee';
const homeContact=form.querySelector('.meca-home-contact-card');
const phoneInput=form.querySelector('[name="phone"]');
const yearInput=form.querySelector('[name="year"]');
if(yearInput){
 yearInput.max=String(new Date().getFullYear());
 const setMin=()=>{yearInput.min=new FormData(form).get('vehicleType')==='collection'?'1886':'1900'};
 form.addEventListener('change',setMin);setMin();
}
const submitButton=document.getElementById('meca-home-v2-submit');
const worldButton=document.getElementById('meca-home-web-monde');
const status=document.getElementById('meca-request-save-status');
const humanChoice=document.getElementById('meca-home-human-choice');
const humanPrices=document.getElementById('meca-home-human-prices');
const formBottom=form.querySelector('.meca-home-bottom-note');
const refund=form.querySelector('.meca-home-refund-warning');
const equivalence=form.querySelector('.meca-compatible-details');
const refundSection=document.querySelector('.meca-home-v2-refund');
const vinLabel=form.querySelector('[name="vin"]')?.closest('.field')?.querySelector('label');
const submitLabel=submitButton?.querySelector('span');
const homeTitle=document.querySelector('#demande legend, #demande .form-title, #demande h2');
const originalDisplay={
 bottom:formBottom?.textContent||'',
 refund:refund?.innerHTML||'',vin:vinLabel?.textContent||'',title:homeTitle?.textContent||''
};
const humanNote=document.createElement('p');
humanNote.setAttribute('role','note');
humanNote.style.cssText='padding:12px 14px;border:1px solid #d5a064;border-radius:10px;color:#ffe0b9;background:#30251f;margin:10px 0';
humanNote.hidden=true;form.prepend(humanNote);
function phoneValid(){
 const n=String(phoneInput?.value||'').trim();
 const digits=n.replace(/\D/g,'');
 return /^\+?[0-9 ().-]{9,22}$/.test(n)&&digits.length>=9&&digits.length<=15;
}
function setStatus(text,ok=false){if(status){status.textContent=text;status.dataset.ok=ok?'true':'false'}}
function syncMode(){
 if(humanPrices)humanPrices.hidden=!humanDirect;
 if(humanChoice){
  humanChoice.dataset.selected=humanDirect?'true':'false';
  const label=humanChoice.querySelector('span');
  if(label)label.textContent=humanDirect?'Voir les options et l’empreinte bancaire':'Préférer une recherche humaine';
 }
 if(submitLabel)submitLabel.textContent=humanDirect?'Revenir à la recherche web':'Aperçu gratuit France';
 if(worldButton)worldButton.hidden=humanDirect;
 if(formBottom)formBottom.textContent=humanDirect
  ?'La prestation humaine est due uniquement si la pièce est trouvée selon la formule choisie ; en cas de recherche infructueuse dans le délai imparti, aucun montant de cette prestation n’est dû.'
  :originalDisplay.bottom;
 if(refund)refund.innerHTML=humanDirect
  ?'<strong>Conditions de la recherche humaine</strong><p>Si la pièce recherchée n’est pas trouvée dans le délai imparti de votre formule, aucun paiement de la prestation de recherche humaine n’est dû. Tout montant déjà encaissé au titre de cette prestation est remboursé en cas de recherche infructueuse dans ce délai. Les droits légaux du consommateur restent applicables.</p>'
  :originalDisplay.refund;
 if(equivalence)equivalence.hidden=humanDirect;
 if(refundSection)refundSection.hidden=humanDirect;
 if(vinLabel)vinLabel.textContent=humanDirect?'VIN du véhicule (facultatif)':originalDisplay.vin;
 if(homeTitle)homeTitle.textContent=humanDirect?'Demande de recherche humaine '+(humanFormula==='expert'?'Investigation Expert':'ciblée'):originalDisplay.title;
 humanNote.hidden=!humanDirect;
 humanNote.textContent='Recherche humaine '+(humanFormula==='expert'?'Investigation Expert · 69,90 €':'ciblée · 39,90 €')+
  ' : utilisez le formulaire habituel. Le téléphone devient obligatoire. La recherche démarre après confirmation de l’empreinte bancaire, sans débit immédiat.';
 if(homeContact){
  homeContact.hidden=!humanDirect;
  homeContact.disabled=!humanDirect;
  for(const name of ['contact','email'])homeContact.querySelector('[name="'+name+'"]').required=humanDirect;
 }
 if(phoneInput){
  phoneInput.required=humanDirect;phoneInput.minLength=humanDirect?9:0;
  phoneInput.setAttribute('aria-required',humanDirect?'true':'false');
  phoneInput.setAttribute('placeholder',humanDirect?'Obligatoire · Ex. 06 12 34 56 78':'Facultatif · Ex. 06 12 34 56 78');
  phoneInput.setCustomValidity('');
  const label=phoneInput.closest('.field')?.querySelector('label');
  if(label)label.textContent=humanDirect?'Téléphone obligatoire pour la recherche humaine *':'Téléphone (facultatif)';
 }
}
humanChoice?.addEventListener('click',()=>{
 if(!humanDirect){
  humanDirect=true;
  humanFormula=form.querySelector('input[name="homeHumanPlan"]:checked')?.value==='expert'?'expert':'ciblee';
  syncMode();
  setStatus('Choisissez votre formule, puis renseignez votre téléphone avant de confirmer votre demande humaine.');
  phoneInput?.scrollIntoView({behavior:'smooth',block:'center'});
  phoneInput?.focus({preventScroll:true});
  return;
 }
 humanFormula=form.querySelector('input[name="homeHumanPlan"]:checked')?.value==='expert'?'expert':'ciblee';
 syncMode();
 form.requestSubmit(submitButton);
});
form.querySelectorAll('input[name="homeHumanPlan"]').forEach(radio=>{
 radio.addEventListener('change',()=>{humanFormula=radio.value;syncMode()});
 if(humanDirect)radio.checked=radio.value===humanFormula;
});
submitButton?.addEventListener('click',event=>{
 if(humanDirect){event.preventDefault();humanDirect=false;syncMode();setStatus('');}
});
// La validation native doit pouvoir rendre visible un champ invalide dans un détail replié.
form.addEventListener('invalid',event=>{
 for(let d=event.target.closest('details');d;d=d.parentElement.closest('details'))d.open=true;
},true);
phoneInput?.addEventListener('input',()=>{
 phoneInput.setCustomValidity('');
});
syncMode();
form.addEventListener('meca:advisor-selection',event=>{
 const plan=event.detail?.plan;
 if(!['web-france','web-monde','humaine-france','expert'].includes(plan))return;
 event.preventDefault();
 humanDirect=plan==='humaine-france'||plan==='expert';
 if(humanDirect){
  humanFormula=plan==='expert'?'expert':'ciblee';
  for(const radio of form.querySelectorAll('input[name="homeHumanPlan"]'))radio.checked=radio.value===humanFormula;
 }
 syncMode();
 setStatus(humanDirect?'La formule humaine a été présélectionnée. Vérifiez vos critères et continuez quand vous êtes prêt.':'Formule Web '+(plan==='web-monde'?'Monde':'France')+' conseillée. Renseignez la pièce pour voir votre aperçu gratuit.');
});
const files=document.getElementById('meca-file-upload'),count=document.getElementById('meca-photo-count'),preview=document.getElementById('meca-photo-preview');
const allowed=new Set(['image/jpeg','image/png','image/webp']);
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
 if(phoneInput){
  const hasPhone=humanDirect&&String(phoneInput.value||'').trim().length>0;
  phoneInput.setCustomValidity((humanDirect||hasPhone)&&!phoneValid()?'Indiquez un numéro de téléphone valide.':'');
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
  try{
   sessionStorage.setItem('meca2_home_prefill_v1',JSON.stringify({createdAt:Date.now(),fields:original}));
   sessionStorage.setItem('meca2_home_edit_backup_v1',JSON.stringify({createdAt:Date.now(),fields:original}));
   setStatus('Ouverture du choix des options et de l’empreinte…',true);
   location.assign('/recherche-automatique.html?humain=direct&origine=accueil&formule='+encodeURIComponent(humanFormula));
  }catch{setStatus('Impossible de reprendre le formulaire. Autorisez le stockage de cet onglet puis réessayez.')}
  return;
 }
 // Les deux boutons lancent l’aperçu gratuit, pas le paiement.
 const autoPlan=event.submitter===worldButton?'1990':'990';
 original.searchZone=autoPlan==='1990'?'monde':'france';
 try{
  sessionStorage.setItem('meca2_home_prefill_v1',JSON.stringify({createdAt:Date.now(),fields:original,autoPlan}));
  sessionStorage.setItem('meca2_home_edit_backup_v1',JSON.stringify({createdAt:Date.now(),fields:original}));
  setStatus('Lancement de l’aperçu gratuit. Aucun paiement demandé…',true);
  location.assign('/recherche-automatique.html?origine=accueil');
 }catch(e){
  setStatus('Impossible de transférer vos informations depuis cet onglet. Ouvrez la recherche Mécascope 2.0 depuis le lien principal.');
  const link=document.createElement('a');link.href='/recherche-automatique.html';
  link.textContent=' Ouvrir la recherche automatique';link.style.color='#ffcb85';status?.append(link);
 }
});
})();
