'use strict';
(()=>{
 const base='/formulaire-champs.html?v=20261216-camping-stable';
 const catalog='https://xn--mcascope-b1a.fr/api/vehicle-catalog';
 const uid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 const get=(tag,text,klass)=>{
  const el=document.createElement(tag);if(text)el.textContent=text;if(klass)el.className=klass;return el;
 };
 const formData=form=>{const data=new FormData(form);return {...Object.fromEntries(data),...window.mecaIntakeExtraValues?.(data)};};
 function mount(container,{client=null,conversion=null}={}){
  const converting=uid.test(conversion?.id||''),knownKind=converting&&['part','vehicle'].includes(conversion.kind);
  const root=get('section','','mc-detail meca-client-create');
  const title=get('h3',converting?(knownKind?'Compléter les coordonnées pour convertir':'Créer la demande dans ce dossier'):client?'Nouvelle demande pour '+client.name:'Nouvelle fiche client');
  const contact=get('form','','meca-form-search');
  const info=get('p','La fiche est interne. Aucun compte, e-mail ou paiement n’est créé à cette étape.','intake-small');
  const grid=get('div','','intake-fields'),step1=get('fieldset');step1.append(get('legend','1. Identité et coordonnées'),grid);
  const fields={};
  const field=(key,label,type,value,required,max)=>{
   const wrap=get('label',label),input=get('input');
   input.type=type;input.name=key;input.required=required;input.maxLength=max;input.value=value||'';
   fields[key]=input;wrap.append(input);grid.append(wrap);return wrap;
  };
  const names=String(client?.name||'').trim().split(/\s+/);
  const first=client?.firstName||((names.length>1&&!client?.isAccountPro)?names.shift():'');
  field('firstName','Prénom *','text',first,true,60).querySelector('input').autocomplete='given-name';
  field('lastName','Nom *','text',client?.lastName||names.join(' '),true,60).querySelector('input').autocomplete='family-name';
  field('email','Adresse e-mail *','email',client?.email,true,254).querySelector('input').autocomplete='email';
  if(client?.email&&!converting)fields.email.readOnly=true;
  field('phone','Téléphone *','tel',client?.phone,true,30).querySelector('input').autocomplete='tel';
  const typeLabel=get('label','Type de client *'),clientType=get('select');clientType.name='clientType';clientType.required=true;
  clientType.append(new Option('Sélectionnez un type',''),new Option('Particulier','particulier'),new Option('Professionnel','professionnel'));
  clientType.value=client?.clientType||'';typeLabel.append(clientType);grid.append(typeLabel);
  const company=field('company','Entreprise ou garage (facultatif)','text',client?.company,false,120);
  const siret=field('siret','SIRET (facultatif, non vérifié)','text',client?.siret,false,24);
  fields.siret.inputMode='numeric';
  const showPro=()=>{
   const pro=clientType.value==='professionnel'; company.hidden=siret.hidden=!pro;fields.company.disabled=fields.siret.disabled=!pro;
  };
  clientType.addEventListener('change',showPro);showPro();
  const prospect=get('input');prospect.type='checkbox';prospect.name='prospect';
  const prospectLabel=get('label'),prospectText=get('span','Cette fiche concerne un prospect');
  prospectLabel.style.cssText='display:flex;align-items:center;gap:8px;font-weight:700;margin:12px 0';
  prospect.style.cssText='width:20px;height:20px;flex:none;accent-color:#f6d565';
  prospectLabel.append(prospect,prospectText);
  const prospectFields=get('fieldset');prospectFields.hidden=true;prospectFields.disabled=true;
  const prospectGrid=get('div','','intake-fields'),source=get('select'),date=get('input'),note=get('input');
  source.name='prospectSource';date.name='followupDate';date.type='date';date.min='2000-01-01';date.max='2100-12-31';
  note.name='prospectNote';note.maxLength=500;note.placeholder='Ex. attend la réponse de son garagiste';
  for(const [key,name] of [['leboncoin','Le Bon Coin'],['telephone','Téléphone'],['email','E-mail'],['autre','Autre']])source.append(new Option(name,key));
  for(const [label,control] of [['Origine du contact',source],['Date de relance (facultative)',date],['Note de suivi interne (facultative)',note]]){
   const wrap=get('label',label);wrap.append(control);prospectGrid.append(wrap);
  }
  prospectFields.append(get('legend','Suivi du prospect'),prospectGrid,get('p','Suivi interne dans Demandes. Aucun e-mail, appel, rappel automatique ni paiement.','intake-small'));
  const next=()=>get('button','','mc-button');
  const only=next();only.type='button';only.textContent='Enregistrer la fiche seule';
  const choose=get('fieldset'),buttons=get('div','','meca-form-actions'),body=get('div');
  choose.append(get('legend','2. Choisir la prestation'),buttons);
  const piece=next(),vehicle=next();
  for(const [button,text] of [[piece,'Rechercher une pièce'],[vehicle,'Rechercher un véhicule']]){
   button.type='button';button.textContent=text;button.setAttribute('aria-pressed','false');buttons.append(button);
  }
  const status=get('p');status.setAttribute('role','status');
  contact.onsubmit=e=>e.preventDefault();
  if(!converting)contact.append(prospectLabel);
  contact.append(info,step1);
  if(!converting)contact.append(prospectFields);
  contact.append(only);
  const showProspect=()=>{
   const optional=prospect.checked;
   prospectFields.hidden=prospectFields.disabled=!optional;
   for(const [input,legend] of [[fields.firstName,optional?'Prénom ou pseudo':'Prénom'],[fields.lastName,'Nom'],[fields.email,'Adresse e-mail'],[fields.phone,'Téléphone'],[clientType,'Type de client']]){
    input.required=!optional;
    input.parentElement.firstChild.textContent=legend+(optional?'':' *');
   }
   info.textContent=optional?'Renseigne seulement ce que tu sais. Un pseudo suffit, et tu peux même laisser les coordonnées vides. Aucun message n’est envoyé.':'La fiche est interne. Aucun compte, e-mail ou paiement n’est créé à cette étape.';
   if(converting)info.textContent=knownKind?'Les critères enregistrés restent inchangés. Complète seulement les coordonnées requises.':'Complète les coordonnées, puis choisis Pièce ou Véhicule. La demande restera dans ce dossier.';
   only.hidden=converting?!knownKind:!!client&&!prospect.checked;
   only.textContent=converting?'Confirmer la conversion':prospect.checked?'Enregistrer le prospect sans critères':'Enregistrer la fiche seule';
   if(currentForm)currentForm.querySelector('button[type="submit"]').textContent=prospect.checked?'Enregistrer le prospect avec ces critères':kind==='part'?'Créer le dossier de recherche de pièce':'Créer le dossier de recherche de véhicule';
  };
  prospect.addEventListener('change',showProspect);
  if(!knownKind)contact.append(choose);
  root.append(title,contact,body,status);
  container.append(root);
  let busy=false,version=0,kind='',currentForm,fieldsPromise;
  const drafts={};showProspect();
  const nonce=crypto.randomUUID();
  const report=t=>{status.textContent=t;};
  async function save(form){
   if(busy||!contact.reportValidity()||form&&!form.reportValidity())return;
   const data={...formData(contact),...(form?formData(form):{kind:'contact'}),nonce,prospect:prospect.checked};
   if(form&&data.kind==='part')data.transmission=data.partTransmission;
   const disabled=[...root.querySelectorAll('button')].filter(x=>!x.disabled);
   disabled.forEach(x=>{x.disabled=true});busy=true;report('Enregistrement…');
   try{
    const r=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},
     body:JSON.stringify({action:'save_client_intake',input:data,...(converting?{prospectId:conversion.id}:{})}),signal:AbortSignal.timeout(22000)});
    const result=await r.json().catch(()=>({}));
    if(!r.ok||result.ok!==true)throw Error(result.message||'Enregistrement non confirmé.');
    if(converting&&result.id===conversion.id){
     report('Prospect converti.');await conversion.onConverted?.(result);
    }else if((form||data.prospect)&&!converting&&uid.test(result.id||'')){
     report((data.prospect?'Prospect ':'Dossier ')+result.reference+' créé. Ouverture de la fiche…');
     sessionStorage.setItem('meca-dossier-selected',result.id);
     location.hash='#/admin/demandes?dossier='+encodeURIComponent(result.id);
    }else if(!converting&&!form&&result.email){
     report('Fiche enregistrée.');
     sessionStorage.setItem('meca-client-open-after-create',result.email);
     location.reload();
    }else throw Error('Enregistrement non confirmé.');
   }catch(e){report(e.message||'Enregistrement indisponible.');}
   finally{disabled.forEach(x=>{x.disabled=false});busy=false;}
  }
  only.onclick=()=>void save(null);

  async function open(wanted){
   if(busy||!contact.reportValidity())return;
   if(currentForm&&kind===wanted){currentForm.querySelector('select')?.focus();return;}
   if(currentForm)drafts[kind]=formData(currentForm);
   const v=++version;
   kind=wanted;currentForm=null;
   piece.setAttribute('aria-pressed',String(kind==='part'));vehicle.setAttribute('aria-pressed',String(kind==='vehicle'));
   body.replaceChildren();report('Chargement du formulaire…');
   try{
    fieldsPromise||=fetch(base,{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('Formulaire indisponible.');return r.text();}).catch(error=>{fieldsPromise=null;throw error;});
    const markup=await fieldsPromise;
    if(v!==version||!root.isConnected)return;
    const form=get('form','','meca-form-search');
    form.innerHTML=markup;
    const prefix='fiche-'+nonce+'-';
    const ids=new Map();
    for(const node of form.querySelectorAll('[id]')){ids.set(node.id,node);node.id=prefix+node.id;}
    for(const node of form.querySelectorAll('[aria-describedby]')){
     node.setAttribute('aria-describedby',node.getAttribute('aria-describedby').split(/\s+/).map(id=>ids.get(id)?.id||id).join(' '));
    }
    const f=form.elements,part=kind==='part';f.kind.value=kind;
    for(const node of form.querySelectorAll('[data-mode]')){
     const show=node.dataset.mode===kind;node.hidden=!show;
     if(node.tagName==='FIELDSET')node.disabled=!show;
     else node.querySelectorAll('input,select,textarea').forEach(el=>{el.disabled=!show;});
    }
    const label=(id,value)=>{const a=ids.get(id);if(a)a.textContent=value;};
    label('intake-make-label',part?'Marque':'Marque(s) souhaitée(s)');
    label('intake-model-label',part?'Modèle':'Modèle(s) souhaité(s)');
    label('intake-details-label',part?'Précisions sur la pièce':'Précisions sur le véhicule souhaité');
    if(!part)label('intake-details-hint','Ex. usage quotidien, impératifs ou compromis possibles.');
    if(part){
     const extra=get('details');extra.append(get('summary','Ajouter finition, budget, montage ou immatriculation'));
     const g=get('div','','intake-fields');
     for(const [key,name,lim,type] of [['partTrim','Finition',120,'text'],['partFuel','Carburant',40,'text'],['partBudget','Budget maximal (€)',7,'number'],
      ['registration','Immatriculation',22,'text'],['colourCode','Code couleur',120,'text']]){
      const el=get('input');el.name=key;el.type=type;el.maxLength=lim;if(type==='number'){el.min='1';el.max='9999999';}
      const l=get('label',name);l.append(el);g.append(l);
     }
     const l=get('label','Accepter les pièces compatibles ?'),a=get('select');a.name='acceptCompatible';a.append(new Option('Non, pièce exacte','non'),new Option('Oui, équivalences documentées','oui'));l.append(a);g.append(l);
     extra.append(g);form.append(extra);
    }
    for(const o of f.category.querySelectorAll('[data-vehicle-only]'))o.hidden=o.disabled=part;
    f.zone.querySelector('[value=radius]').hidden=f.zone.querySelector('[value=radius]').disabled=part;
    for(const [key,value] of Object.entries(drafts[kind]||{}))if(f[key]&&!window.mecaIntakeRestoreValue?.(form,key,value))f[key].value=value;
    const toggleRadius=()=>{
     const visible=!part&&f.zone.value==='radius';
     ids.get('intake-radius').hidden=!visible;
     for(const k of ['postalCode','radiusKm']){f[k].disabled=!visible;f[k].required=visible;}
    };
    f.zone.addEventListener('change',toggleRadius);toggleRadius();
    window.mecaIntakeVehicleOptions?.(form);
    window.mecaVehicleSuggest?.(form,{endpoint:catalog});
    const submit=next();submit.type='submit';submit.textContent=prospect.checked?'Enregistrer le prospect avec ces critères':part?'Créer le dossier de recherche de pièce':'Créer le dossier de recherche de véhicule';
    form.append(submit);form.onsubmit=e=>{e.preventDefault();void save(form);};
    currentForm=form;body.append(get('h3',part?'3. Critères de la pièce':'3. Critères du véhicule'),form);
    f.zone.focus();report('');
   }catch(e){if(version===v)report(e.message);}
  }
  piece.onclick=()=>void open('part');vehicle.onclick=()=>void open('vehicle');
  return {element:root,focus:()=>{const focus=converting?[fields.firstName,fields.lastName,fields.email,fields.phone,clientType].find(field=>!field.validity.valid):null;(focus||fields.firstName).focus();}};
 }
 window.mecaClientCreation=mount;
})();
