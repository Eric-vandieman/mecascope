'use strict';
/* Choix progressifs Mécascope pour toutes les catégories :
   variantes uniquement lorsqu'une fiche année/modèle existe ;
   boîte et rapports guidés, saisie libre possible. */
(()=>{
 const form=document.querySelector('#demande')||document.querySelector('#meca-auto-search');
 if(!form)return;
 const isHome=form.id==='demande';
 const brand=()=>{const sel=form.querySelector('select[name="brand"]:not([hidden])');return sel?sel.selectedOptions[0]?.textContent?.trim()||'':form.querySelector('input[name="brand"]:not([disabled])')?.value?.trim()||''};
 const model=()=>{const sel=form.querySelector('select[name="model"]:not([hidden])');return sel?sel.selectedOptions[0]?.textContent?.trim()||'':form.querySelector('input[name="model"]:not([disabled])')?.value?.trim()||''};
 const type=()=>form.querySelector('[name="vehicleType"]:checked')?.value||form.querySelector('select[name="vehicleType"]')?.value||'automobile';
 const year=()=>form.querySelector('[name="year"]')?.value||'';
 const originalYear=form.querySelector('input[name="year"]');
 if(originalYear){
  const previousYear=String(originalYear.value||'').trim();
  const yearSelect=document.createElement('select');yearSelect.name='year';yearSelect.setAttribute('aria-label','Année du véhicule');
  const currentYear=new Date().getFullYear()+1;
  yearSelect.append(new Option('Année non précisée',''));
  for(let yr=currentYear;yr>=1900;yr--)yearSelect.append(new Option(String(yr),String(yr)));
  if(previousYear&&![...yearSelect.options].some(o=>o.value===previousYear))yearSelect.append(new Option(previousYear,previousYear));
  yearSelect.value=previousYear;
  originalYear.replaceWith(yearSelect);
 }
 const originalEngine=form.querySelector('input[name="engine"]');
 if(!originalEngine)return;
 const engineField=originalEngine.closest('.field')||originalEngine.closest('label');
 if(!engineField)return;
 const initialEngine=originalEngine.value.trim();
 const engineSelect=document.createElement('select');
 engineSelect.name='engine';engineSelect.setAttribute('aria-label','Motorisation ou cylindrée du véhicule');engineSelect.id='meca-guided-engine';
 engineSelect.style.width='100%';
 const engineManual=document.createElement('input');engineManual.name='engine';engineManual.type='text';
 engineManual.maxLength=120;engineManual.autocomplete='off';engineManual.placeholder='Ex. 1.6 dCi 130, 689 cm³, code moteur…';
 engineManual.hidden=true;engineManual.disabled=true;engineManual.style.marginTop='9px';engineManual.style.width='100%';
 const hint=document.createElement('p');hint.className='meca-guided-hint';hint.setAttribute('aria-live','polite');
 const oldLabel=engineField.querySelector('label');
 if(oldLabel&&oldLabel===originalEngine.parentElement){oldLabel.replaceChild(engineSelect,originalEngine);oldLabel.append(engineManual,hint)}
 else{originalEngine.replaceWith(engineSelect);engineField.append(engineManual,hint)}
 function option(value,label){const node=document.createElement('option');node.value=value;node.textContent=label;return node}
 function showManual(value=''){
  engineSelect.value='__manual__';engineSelect.disabled=true;engineSelect.hidden=true;
  engineManual.hidden=false;engineManual.disabled=false;engineManual.value=value;
  manualButton.hidden=true;listButton.hidden=false;
 }
 function showList(){
  engineManual.hidden=true;engineManual.disabled=true;engineSelect.disabled=false;engineSelect.hidden=false;
  manualButton.hidden=false;listButton.hidden=true;
 }
 const manualButton=document.createElement('button');manualButton.type='button';manualButton.className='meca-vehicle-other meca-guided-other';manualButton.textContent='Ma motorisation est absente';
 const listButton=document.createElement('button');listButton.type='button';listButton.className='meca-vehicle-other meca-guided-other';listButton.textContent='Revenir aux motorisations proposées';listButton.hidden=true;
 engineField.append(manualButton,listButton);
 manualButton.onclick=()=>showManual(engineSelect.value&&engineSelect.value!=='__manual__'?engineSelect.value:'');
 listButton.onclick=showList;
 let sequence=0;
 async function refreshEngine(restore=''){
  const n=++sequence,make=brand(),vehicleModel=model(),yr=year(),category=type();
  engineSelect.replaceChildren(option('','Je ne connais pas / non précisé'));
  engineSelect.append(option('__manual__','Ma motorisation est absente — la saisir'));
  if(!make||!vehicleModel||!/^\d{4}$/.test(yr)){
   hint.textContent='Choisissez d’abord la marque, le modèle et l’année pour voir les motorisations documentées. Année facultative pour rechercher.';
   if(restore)showManual(restore);else showList();
   return;
  }
  hint.textContent='Recherche des motorisations documentées pour '+make+' '+vehicleModel+' ('+yr+')…';
  try{
   const qs=new URLSearchParams({action:'engines',type:category,make,model:vehicleModel,year:yr});
   const response=await fetch('/api/vehicle-catalog?'+qs,{credentials:'same-origin',cache:'default'});
   if(!response.ok)throw Error('catalogue');
   const data=await response.json();
   if(n!==sequence)return;
   const items=Array.isArray(data.items)?data.items:[];
   for(const item of items.slice(0,120)){if(item.name)engineSelect.insertBefore(option(String(item.name).slice(0,120),String(item.name).slice(0,120)),engineSelect.lastChild)}
   hint.textContent=items.length?items.length+' motorisation(s) documentée(s) proposées. Liste non exhaustive : vérifiez la version exacte.':'Aucune motorisation fiable disponible pour ce véhicule dans le catalogue. La saisie manuelle reste possible.';
   if(restore){
    const matched=[...engineSelect.options].some(x=>x.value===restore);
    if(matched){showList();engineSelect.value=restore}
    else showManual(restore);
   }else showList();
  }catch{
   if(n!==sequence)return;
   hint.textContent='Catalogue momentanément indisponible : saisissez la motorisation si vous la connaissez.';
   if(restore)showManual(restore);else showList();
  }
 }
 engineSelect.addEventListener('change',()=>{
  if(engineSelect.value==='__manual__')showManual();
  form.dispatchEvent(new CustomEvent('meca:engine-change',{bubbles:true}));
 });
 const originalGearbox=form.querySelector('input[name="gearbox"]');
 let gearboxField=originalGearbox?.closest('.field');
 if(!originalGearbox&&!isHome){
  gearboxField=document.createElement('div');gearboxField.className='meca-auto-guided-transmission';
  const fields=form.querySelector('.meca-auto-fields');
  const fuel=fields?.querySelector('select[name="fuel"]');
  if(fuel?.parentElement)fuel.parentElement.before(gearboxField);
 }
 if(gearboxField){
  let initGearbox=originalGearbox?.value?.trim()||'';
  if(!initGearbox&&!isHome){
   try{
    const carried=JSON.parse(sessionStorage.getItem('meca2_home_prefill_v1')||'null');
    if(carried?.fields?.gearbox)initGearbox=String(carried.fields.gearbox).slice(0,100);
   }catch{}
  }
  if(originalGearbox)originalGearbox.remove();
  const gearboxType=document.createElement('select');gearboxType.name='gearboxType';
  gearboxType.append(option('','Je ne sais pas'),option('Manuelle','Manuelle'),option('Automatique','Automatique'),option('Robotisée','Robotisée / semi-automatique'),option('CVT','Variateur / CVT'),option('Autre','Autre'));
  const gearboxReports=document.createElement('select');gearboxReports.name='gearboxGears';
  for(const entry of [['','Nombre de rapports inconnu'],['1','1 rapport'],['2','2 rapports'],['3','3 rapports'],['4','4 rapports'],['5','5 rapports'],['6','6 rapports'],['7','7 rapports'],['8','8 rapports'],['9','9 rapports'],['10','10 rapports'],['12','12 rapports'],['16','16 rapports'],['18','18 rapports'],['24','24 rapports'],['autre','Autre nombre']])gearboxReports.append(option(entry[0],entry[1]));
  const gearboxCustom=document.createElement('input');gearboxCustom.type='text';gearboxCustom.name='gearboxCustom';gearboxCustom.maxLength=90;gearboxCustom.placeholder='Autre boîte ou nombre de rapports';gearboxCustom.hidden=true;gearboxCustom.disabled=true;
  const reportsWrap=document.createElement('div');reportsWrap.className='meca-guided-box-gears';reportsWrap.append(gearboxReports);
  const title=document.createElement('label');title.textContent='Boîte / transmission (facultatif)';
  const explain=document.createElement('p');explain.className='meca-guided-hint';explain.textContent='Choisissez le type de transmission, puis le nombre de rapports si vous le connaissez.';
  if(originalGearbox){gearboxField.replaceChildren(title,gearboxType,reportsWrap,gearboxCustom,explain)}
  else{gearboxField.append(title,gearboxType,reportsWrap,gearboxCustom,explain)}
  const sync=()=>{
   const selection=gearboxType.value;
   reportsWrap.hidden=!['Manuelle','Automatique','Robotisée'].includes(selection);
   if(reportsWrap.hidden)gearboxReports.value='';
   gearboxCustom.hidden=selection!=='Autre'&&gearboxReports.value!=='autre';
   gearboxCustom.disabled=gearboxCustom.hidden;
  };
  gearboxType.onchange=sync;gearboxReports.onchange=sync;
  const origParts=initGearbox.toLowerCase();
  if(/manuell/.test(origParts))gearboxType.value='Manuelle';
  else if(/autom|zf\s*8|dsg|edc|tiptronic/.test(origParts))gearboxType.value='Automatique';
  else if(/cvt|variateur/.test(origParts))gearboxType.value='CVT';
  const gearsMatch=origParts.match(/(\d{1,2})\s*(?:rapports?|vitesses?)/);
  if(gearsMatch)gearboxReports.value=gearsMatch[1];
  if(initGearbox&&!gearboxType.value){gearboxType.value='Autre';gearboxCustom.value=initGearbox}
  sync();
  form.addEventListener('submit',()=>{
   // Les anciennes recherches reçoivent toujours un champ gearbox lisible.
   const oldHidden=form.querySelector('input[type="hidden"][name="gearbox"]');
   const value=[gearboxType.value,gearboxReports.value&&gearboxReports.value!=='autre'?gearboxReports.value+' rapports':'',gearboxCustom.value].filter(Boolean).join(' · ');
   if(oldHidden)oldHidden.value=value;
  },true);
  // Un champ caché garde le contrat du formulaire historique.
  const transmitted=document.createElement('input');transmitted.type='hidden';transmitted.name='gearbox';gearboxField.append(transmitted);
  const update=()=>{transmitted.value=[gearboxType.value,gearboxReports.value&&gearboxReports.value!=='autre'?gearboxReports.value+' rapports':'',gearboxCustom.value].filter(Boolean).join(' · ')};
  gearboxType.addEventListener('change',update);gearboxReports.addEventListener('change',update);gearboxCustom.addEventListener('input',update);update();
 }
 // Observer les changements de catégorie, marque, modèle et année sur les deux formulaires.
 let schedule=null;
 const trigger=()=>{clearTimeout(schedule);schedule=setTimeout(()=>refreshEngine(),180)};
 for(const selector of ['[name="vehicleType"]','[name="brand"]','[name="model"]','[name="year"]']){
  form.addEventListener('change',event=>{if(event.target?.matches(selector))trigger()});
  form.addEventListener('input',event=>{if(event.target?.matches(selector))trigger()});
 }
 const saved=initialEngine||'';
 refreshEngine(saved);
})();
