'use strict';
(()=>{
const form=document.querySelector('#demande');
if(!form)return;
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
 const phoneValue=String(form.querySelector('[name="phone"]')?.value||'').replace(/[\s().-]/g,'');
 if(!(/^(0[67]\d{8}|(?:\+33|0033)[67]\d{8}|\+(?!33)[1-9]\d{7,14})$/.test(phoneValue))){
  setStatus('Le numéro de téléphone portable est obligatoire. Pour la France, indiquez un 06 ou 07 valide.');
  form.querySelector('[name="phone"]')?.focus();return;
 }
 updateIdentification();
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
  setStatus('Formulaire prêt. Ouverture de la recherche sécurisée Mécascope 2.0…',true);
  location.assign('/recherche-automatique.html?origine=accueil');
 }catch(e){
  setStatus('Impossible de transférer vos informations depuis cet onglet. Ouvrez la recherche Mécascope 2.0 depuis le lien principal.');
  const link=document.createElement('a');
  link.href='/recherche-automatique.html';link.textContent=' Ouvrir la recherche automatique';
  link.style.color='#ffcb85';status?.append(link);
 }
});
})();
