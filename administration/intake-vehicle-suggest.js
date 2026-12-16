(() => {
 'use strict';
 const normalize=v=>String(v||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const token=v=>String(v||'').split(/[,;]/).pop().trim();
 const cache=new Map();
 let serial=0;
 const alphabet=(a,b)=>a.localeCompare(b,'fr',{numeric:true,sensitivity:'base'});
 const unique=items=>[...new Map(items.filter(x=>x&&typeof x.name==='string'&&x.name&&x.name.length<=180)
  .map(x=>[normalize(x.name),x])).values()];
 async function request(url){
  if(cache.has(url))return cache.get(url);
  const pending=fetch(url,{credentials:'omit',signal:AbortSignal.timeout(6000)})
   .then(async r=>{if(!r.ok)throw Error('Catalogue indisponible');const data=await r.json();return Array.isArray(data.items)?data.items:[]})
   .catch(()=>{cache.delete(url);return []});
  if(cache.size>=100)cache.delete(cache.keys().next().value);
  cache.set(url,pending);return pending;
 }
 window.mecaIntakeVehicleOptions=function(form){
  const f=form.elements;let category=f.category;
  if(!category||category.tagName!=='SELECT'||!form.querySelector('[data-camper]'))return;
  const vehicle=f.kind?.value==='vehicle';
  const legacy=vehicle&&category.value==='scooter';
  if(legacy){category.value='quad';f.lightVehicleType.value='scooter';}
  if(vehicle)for(const opt of category.querySelectorAll('[data-part-only]'))opt.remove();
  const grouped=category.querySelector('option[value="quad"]');
  if(grouped)grouped.textContent=vehicle?'Quad / SSV / Scooter':'Quad / SSV';
  const openButton=form.querySelector('[data-camper-open]');
  const section=form.querySelector('[data-camper]');
  let choices=[];
  if(vehicle){
   const select=category;
   const source=[...select.options].filter(o=>o.value&&!o.disabled&&!o.hidden);
   const radios=document.createElement('div');radios.className='meca-category-choices';
   radios.setAttribute('role','radiogroup');radios.setAttribute('aria-label','Type de véhicule recherché');
   radios.setAttribute('aria-required','true');
   // Remove the native select completely from vehicle forms: it cannot open a popup.
   const value=document.createElement('input');value.type='hidden';value.name='category';value.value=select.value;
   category=value;
   const wrapper=select.closest('label')||select;
   wrapper.replaceWith(radios,value);
   choices=source.map((option,i)=>{
    const label=document.createElement('label'),radio=document.createElement('input'),text=document.createElement('span');
    radio.type='radio';radio.name='vehicleCategoryPicker';radio.value=option.value;radio.required=i===0;
    radio.checked=option.value===value.value;text.textContent=option.textContent;
    label.append(radio,text);radios.append(label);
    radio.addEventListener('change',()=>{
     if(!radio.checked)return;
     value.value=radio.value;
     select.dispatchEvent(new Event('input'));
     value.dispatchEvent(new Event('input',{bubbles:true}));
     value.dispatchEvent(new Event('change',{bubbles:true}));
    });
    return radio;
   });
   if(openButton)openButton.hidden=true;
  }
  const toggle=()=>{
   for(const option of choices)option.checked=option.value===category.value;
   const camper=vehicle&&category.value==='camping',light=vehicle&&category.value==='quad';
   section.hidden=section.disabled=!camper;
   openButton?.setAttribute('aria-expanded',String(camper));
   for(const node of form.querySelectorAll('[data-not-camper]')){
    node.hidden=camper;for(const field of node.querySelectorAll('input,select'))field.disabled=camper;
   }
   const other=form.querySelector('[data-light-vehicle]');other.hidden=!light;f.lightVehicleType.disabled=!light;
   if(vehicle){
    f.make.placeholder=camper?'Ex. Rapido, Hymer, Chausson':'Ex. Renault, Peugeot, Toyota';
    f.model.placeholder=camper?'Ex. 696F, B-Class, Titanium':'Ex. Clio, 208, Yaris';
   }
  };
  if(openButton&&vehicle){
   section.id||='meca-camper-criteria-'+(++serial);
   openButton.setAttribute('aria-controls',section.id);
   openButton.addEventListener('click',()=>{
    if(category.value!=='camping'){
     category.value='camping';
     category.dispatchEvent(new Event('input',{bubbles:true}));
     category.dispatchEvent(new Event('change',{bubbles:true}));
    }else toggle();
    section.querySelector('select')?.focus({preventScroll:true});
    section.scrollIntoView({block:'start'});
   });
  }
  category.addEventListener('change',toggle);toggle();
 };
 window.mecaIntakeExtraValues=function(data){
  return Object.fromEntries([...new Set([...data.keys()].filter(k=>k.startsWith('camper')||k==='lightVehicleType'))].flatMap(k=>{
   const values=data.getAll(k).map(v=>String(v).trim()).filter(Boolean);
   return values.length?[[k,['camperLayouts','camperFeatures'].includes(k)?values:values[0]]]:[];
  }));
 };
 window.mecaIntakeRestoreValue=function(form,key,value){
  if(!Array.isArray(value))return false;
  for(const input of form.querySelectorAll('input[type="checkbox"]'))
   if(input.name===key)input.checked=value.includes(input.value);
  return true;
 };
 window.mecaVehicleSuggest=function(form,{endpoint='/api/vehicle-catalog'}={}){
  const {category,make,model,kind}=form.elements;
  if(!category||!make||!model||make.dataset.suggestApplied)return;
  make.dataset.suggestApplied='true';
  const multiple=kind?.value==='vehicle';
  const fLight=()=>form.elements.lightVehicleType?.value;
  const get=(action,extra={})=>request(endpoint+'?'+new URLSearchParams({action,type:category.value==='quad'&&fLight()==='scooter'?'scooter':category.value||'autre',...extra}));
  const makes=()=>get('makes');
  async function models(q){
   const names=make.value.split(multiple?/[,;]/:/\x00/).map(x=>x.trim()).filter(Boolean).slice(0,12);
   if(!names.length)return get('model-search',{q});
   const known=await makes();
   const sources=names.map(name=>{
    const item=known.find(x=>normalize(x.name)===normalize(name));
    return item?get('models',{make:item.id}).then(found=>found.map(x=>({...x,brand:item.name}))):Promise.resolve([]);
   });
   return (await Promise.all(sources)).flat();
  }
  const controls=[];
  const attach=(input,isMake)=>{
   const wrap=document.createElement('span'),list=document.createElement('ul'),status=document.createElement('span');
   wrap.className='meca-suggest';list.className='meca-suggest-list';status.className='meca-suggest-status';
   list.id='meca-suggest-'+(++serial);list.hidden=true;
   list.setAttribute('role','listbox');list.setAttribute('aria-label',isMake?'Marques proposées':'Modèles proposés');
   status.setAttribute('role','status');
   input.before(wrap);wrap.append(input,list,status);
   input.autocomplete='off';input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');
   const label=input.closest('label')?.querySelector('span[id]');
   if(label)input.setAttribute('aria-labelledby',label.id);
   input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','false');
   let options=[],active=-1,timer,sequence=0;
   const close=()=>{clearTimeout(timer);sequence++;list.hidden=true;options=[];active=-1;
    input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');status.textContent='';};
   controls.push(close);
   const choose=i=>{
    const item=options[i];if(!item)return;
    const prefix=multiple?input.value.slice(0,Math.max(input.value.lastIndexOf(','),input.value.lastIndexOf(';'))+1).trimEnd():'';
    input.value=prefix?prefix+' '+item.name:item.name;
    close();if(document.activeElement!==input)input.focus();
    input.dispatchEvent(new Event('input',{bubbles:true}));
    // Un choix ne rouvre pas sa propre liste ; l’autre champ conserve la saisie.
    close();
   };
   const update=()=>{
    close();
    const query=multiple?token(input.value):input.value.trim(),key=normalize(query);
    if(!key||key.length<2)return;
    const run=sequence;
    timer=setTimeout(async()=>{
     const found=unique(await (isMake?makes():models(query)));
     if(run!==sequence||!input.isConnected||document.activeElement!==input)return;
     // Les noms courts (DS, MG, C3, …) restent sélectionnables à l’identique.
     options=found.filter(x=>key.length<3?normalize(x.name)===key:normalize(x.name).includes(key))
      .sort((a,b)=>Number(normalize(b.name).startsWith(key))-Number(normalize(a.name).startsWith(key))||alphabet(a.name,b.name));
     list.replaceChildren();
     for(const [i,item] of options.entries()){
      const option=document.createElement('li');
      option.id=list.id+'-'+i;option.setAttribute('role','option');option.setAttribute('aria-selected','false');
      option.textContent=item.name;
      if(!isMake&&item.brand){const small=document.createElement('small');small.textContent=item.brand;option.append(small)}
      option.addEventListener('mousedown',e=>e.preventDefault());
      option.addEventListener('click',()=>choose(i));list.append(option);
     }
     list.hidden=!options.length;
     input.setAttribute('aria-expanded',String(options.length>0));
     status.textContent=options.length?options.length+' suggestion(s)':'Aucune suggestion. Vous pouvez saisir votre texte.';
    },110);
   };
   input.addEventListener('input',update);input.addEventListener('focus',update);
   input.addEventListener('blur',e=>{if(!wrap.contains(e.relatedTarget))setTimeout(()=>{if(document.activeElement!==input)close()},160)});
   input.addEventListener('keydown',e=>{
    if(list.hidden)return;
    if(e.key==='Escape'){e.preventDefault();close();return;}
    if(e.key==='Enter'&&active>=0){e.preventDefault();choose(active);return;}
    if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
    e.preventDefault();active=active<0?(e.key==='ArrowDown'?0:options.length-1):
     (active+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;
    Array.from(list.children).forEach((el,i)=>el.setAttribute('aria-selected',String(i===active)));
    const choice=list.children[active];input.setAttribute('aria-activedescendant',choice.id);
    choice.scrollIntoView({block:'nearest'});
   });
  };
  attach(make,true);attach(model,false);
  category.addEventListener('change',()=>controls.forEach(close));
  form.elements.lightVehicleType?.addEventListener('change',()=>controls.forEach(close));
 };
})();
