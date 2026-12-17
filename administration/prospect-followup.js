(() => {
 'use strict';
 const keys={state:'_meca_prospect_stage',observed:'_meca_prospect_observed_on',next:'_meca_prospect_followup_on',revision:'_meca_prospect_revision'};
 const stages=new Map([
  ['','Suivi à préciser'],['vente','Attend de vendre son véhicule'],
  ['recherche','Aucune piste adaptée · continuer la recherche'],['reflexion','Le client réfléchit'],
  ['rappel','À rappeler à sa demande'],['sans_reponse','En attente d’une réponse'],
  ['criteres','En attente de précisions'],['budget','Budget ou financement en attente'],
  ['piste','Piste présentée · retour attendu'],['pause','Projet reporté'],['pret','Prêt à lancer la demande'],['autre','Autre situation'],
 ]);
 const isDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'));
 const formatDate=new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium',timeZone:'Europe/Paris'});
 const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const dateText=value=>formatDate.format(new Date(value+'T12:00:00Z'));
 function updateSummary(element,details={}){
  const stage=stages.get(details[keys.state]),observed=details[keys.observed],next=details[keys.next];
  const due=isDate(next)&&next<=today();
  element.dataset.due=String(due);
  element.textContent=[stage||'Suivi à préciser',isDate(observed)?'Info du '+dateText(observed):'',isDate(next)?(due?'À relancer':'Relance')+' · '+dateText(next):''].filter(Boolean).join(' · ');
 }
 function editor(row,call,onSaved){
  const group=document.createElement('div');group.className='meca-prospect-editor';
  const client=row.contact||row.reference||'Prospect';
  group.setAttribute('role','group');group.setAttribute('aria-label','Suivi de '+client);
  const state=document.createElement('select');
  for(const [value,name] of stages)state.add(new Option(name,value));
  const observed=document.createElement('input'),next=document.createElement('input');
  for(const field of [observed,next]){field.type='date';field.min='2000-01-01';field.max='2100-12-31';}
  observed.max=today();
  const field=(title,input,extra)=>{
   const label=document.createElement('label');label.textContent=title;
   if(extra)label.className=extra;
   label.append(input);return label;
  };
  const save=document.createElement('button');save.type='button';save.className='btn dark small';save.textContent='Enregistrer le suivi';
  const status=document.createElement('small');status.setAttribute('role','status');
  group.append(field('Situation',state,'meca-prospect-wide'),field('Date de l’info',observed),field('Relance prévue',next),save,status);
  const apply=d=>{
   state.value=stages.has(d[keys.state])?d[keys.state]:'';
   observed.value=isDate(d[keys.observed])?d[keys.observed]:'';
   next.value=isDate(d[keys.next])?d[keys.next]:'';
  };
  apply(row.details||{});
  const data=()=>[state.value,observed.value,next.value];
  let baseline=data().join('|'),busy=false;
  const refresh=()=>{save.disabled=busy||baseline===data().join('|');};
  refresh();
  for(const input of [state,observed,next])input.addEventListener('input',()=>{
   if(input===state)observed.value=state.value?today():'';
   status.textContent='';status.removeAttribute('data-error');refresh();
  });
  save.addEventListener('click',async()=>{
   if(busy||save.disabled||!observed.reportValidity()||!next.reportValidity())return;
   const [stage,observedDate,followupDate]=data();
   busy=true;for(const input of [state,observed,next])input.disabled=true;refresh();
   status.textContent='Enregistrement…';status.removeAttribute('data-error');
   try{
    const reply=await call({action:'prospect_stage',id:row.id,stage,observedDate:observedDate||null,followupDate:followupDate||null,revision:row.details?.[keys.revision]||null});
    if(reply.ok!==true||!reply.suivi)throw Error(reply.message||'Enregistrement non confirmé.');
    row.details={...(row.details||{}),...reply.suivi};
    apply(row.details);baseline=data().join('|');onSaved?.(row);
    status.textContent='✓ Suivi enregistré';
   }catch(error){status.dataset.error='true';status.textContent=error.message||'Suivi non enregistré.';}
   finally{for(const input of [state,observed,next])input.disabled=false;busy=false;refresh();}
  });
  return group;
 }
 window.mecaProspectFollowup={editor,updateSummary,keys};
})();
