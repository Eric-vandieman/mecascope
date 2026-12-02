'use strict';
(()=>{
const form=document.querySelector('#demande');
if(!form)return;
const directParams=new URLSearchParams(location.search);
const humanDirect=directParams.get('humain')==='direct';
const humanFormula=directParams.get('formule')==='expert'?'expert':'ciblee';
const phoneInput=form.querySelector('[name="phone"]');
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
form.addEventListener('submit',event=>{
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
 // sessionStorage is scoped to this tab and domain. No personal data in URL or localStorage.
 try{
  sessionStorage.setItem('meca2_home_prefill_v1',JSON.stringify({createdAt:Date.now(),fields:original}));
  sessionStorage.setItem('meca2_home_edit_backup_v1',JSON.stringify({createdAt:Date.now(),fields:original}));
  setStatus(humanDirect?'Demande humaine prête. Ouverture du récapitulatif sans recherche automatique…':'Formulaire prêt. Ouverture de la recherche sécurisée Mécascope 2.0…',true);
  location.assign(humanDirect?'/recherche-automatique.html?origine=accueil&humain=direct&formule='+humanFormula:'/recherche-automatique.html?origine=accueil');
 }catch(e){
  setStatus('Impossible de transférer vos informations depuis cet onglet. Ouvrez la recherche Mécascope 2.0 depuis le lien principal.');
  const link=document.createElement('a');
  link.href=humanDirect?'/recherche-automatique.html?humain=direct&formule='+humanFormula:'/recherche-automatique.html';link.textContent=humanDirect?' Continuer ma demande humaine':' Ouvrir la recherche automatique';
  link.style.color='#ffcb85';status?.append(link);
 }
});
})();
