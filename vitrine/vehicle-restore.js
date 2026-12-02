'use strict';
/* Reprise du formulaire d'accueil après "Modifier mes critères".
   Les critères sont conservés dans le même onglet, jamais dans l'URL. */
(()=>{
 const params=new URLSearchParams(location.search);
 if(params.get('modifier')!=='1')return;
 const form=document.querySelector('#demande');if(!form)return;
 let fields;
 try{
  const cache=JSON.parse(sessionStorage.getItem('meca2_home_edit_backup_v1')||sessionStorage.getItem('meca2_home_prefill_v1')||'null');
  if(!cache?.fields||typeof cache.fields!=='object'||!Number.isFinite(cache.createdAt)||Date.now()-cache.createdAt>2*60*60*1000)return;
  fields=cache.fields;
 }catch{return}
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const chooseField=(name,value)=>{
  if(value===undefined||value===null)return;
  const nodes=[...form.querySelectorAll('[name="'+name+'"]')];
  if(!nodes.length)return;
  if(nodes[0].type==='radio'){
   const radio=nodes.find(x=>x.value===String(value));
   if(radio){radio.checked=true;radio.dispatchEvent(new Event('change',{bubbles:true}))}
  }else if(nodes[0].type==='checkbox')nodes[0].checked=value===true||value==='oui';
  else{
   const editable=nodes.find(x=>!x.disabled&&!x.hidden)||nodes[0];
   if(editable.tagName==='SELECT'&&![...editable.options].some(o=>o.value===String(value)))return;
   editable.value=String(value);
   editable.dispatchEvent(new Event('input',{bubbles:true}));
   editable.dispatchEvent(new Event('change',{bubbles:true}));
  }
 };
 async function waitForOptions(select,timeout=9000){
  const max=Date.now()+timeout;
  while(Date.now()<max){
   if(select&&!select.disabled&&select.options.length>=2)return true;
   await delay(110);
  }
  return false;
 }
 async function restore(){
  // Coordonnées et données indépendantes : restaurées immédiatement.
  for(const name of ['contact','email','phone','trim','vin','registration','ref','gearbox_ref',
   'part','colourType','colourCode','notes','searchZone','fuel','acceptCompatible','marketingConsent'])
    chooseField(name,fields[name]);
  const category=String(fields.vehicleType||'automobile');
  const radio=form.querySelector('input[name="vehicleType"][value="'+category+'"]');
  if(radio){radio.checked=true;radio.dispatchEvent(new Event('change',{bubbles:true}))}
  const brandSelect=form.querySelector('select[name="brand"]');
  const modelSelect=form.querySelector('select[name="model"]');
  const wantBrand=String(fields.brand||'').trim();
  const wantModel=String(fields.model||'').trim();
  if(wantBrand){
   await waitForOptions(brandSelect);
   const normalize=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
   const brandOption=[...brandSelect.options].find(o=>normalize(o.textContent)===normalize(wantBrand));
   if(brandOption){
    brandSelect.value=brandOption.value;
    brandSelect.dispatchEvent(new Event('change',{bubbles:true}));
    await waitForOptions(modelSelect);
    const modelOption=[...modelSelect.options].find(o=>normalize(o.textContent)===normalize(wantModel));
    if(modelOption){
     modelSelect.value=modelOption.value;
     modelSelect.dispatchEvent(new Event('change',{bubbles:true}));
    }else{
     const button=modelSelect.parentElement?.querySelector('.meca-vehicle-other');
     if(button&&wantModel){button.click();const input=form.querySelector('input[name="model"]:not([disabled])');if(input)input.value=wantModel}
    }
   }else{
    const button=brandSelect.parentElement?.querySelector('.meca-vehicle-other');
    if(button)button.click();
    const brandInput=form.querySelector('input[name="brand"]:not([disabled])');
    const modelInput=form.querySelector('input[name="model"]:not([disabled])');
    if(brandInput)brandInput.value=wantBrand;
    if(modelInput)modelInput.value=wantModel;
   }
  }
  chooseField('year',fields.year);
  // Les listes de cylindrées sont filtrées par modèle et année : recharger
  // le moteur avec la motorisation d'origine, ou sa saisie libre si non répertoriée.
  const engine=String(fields.engine||'').trim();
  const select=form.querySelector('#meca-guided-engine');
  if(engine&&select){
   select.dispatchEvent(new Event('change',{bubbles:true}));
   const target=Date.now()+7000;
   while(Date.now()<target){
    const option=[...select.options].find(o=>o.value===engine);
    if(option){select.value=engine;break}
    await delay(170);
   }
   if(select.value!==engine){
    const btn=select.closest('.field')?.querySelector('.meca-guided-other:not([hidden])');
    if(btn)btn.click();
    const manual=form.querySelector('input[name="engine"]:not([disabled])');
    if(manual)manual.value=engine;
   }
  }
  const gearbox=String(fields.gearbox||'').trim();
  if(gearbox){
   const gearboxType=form.querySelector('select[name="gearboxType"]');
   const gearboxGears=form.querySelector('select[name="gearboxGears"]');
   const gearboxCustom=form.querySelector('input[name="gearboxCustom"]');
   if(gearboxType){
    const lower=gearbox.toLowerCase();
    gearboxType.value=/manuell/.test(lower)?'Manuelle':/autom|zf|dsg|edc|tiptronic/.test(lower)?'Automatique':/cvt|variateur/.test(lower)?'CVT':'Autre';
    gearboxType.dispatchEvent(new Event('change',{bubbles:true}));
    const match=lower.match(/(\d{1,2})\s*(?:rapports?|vitesses?)/);
    if(match&&gearboxGears){gearboxGears.value=match[1];gearboxGears.dispatchEvent(new Event('change',{bubbles:true}))}
    if(gearboxType.value==='Autre'&&gearboxCustom){gearboxCustom.value=gearbox;gearboxCustom.dispatchEvent(new Event('input',{bubbles:true}))}
   }
  }
  const status=document.getElementById('meca-request-save-status');
  if(status){status.textContent='Vos critères ont été repris. Modifiez les champs souhaités, puis lancez un nouvel aperçu gratuit. La recherche d’origine reste dans votre historique.';status.dataset.ok='true'}
  form.scrollIntoView({block:'start',behavior:'smooth'});
 }
 restore().catch(()=>{
  const status=document.getElementById('meca-request-save-status');
  if(status)status.textContent='Les informations enregistrées restent disponibles. Vérifiez les champs avant de continuer.';
 });
})();
