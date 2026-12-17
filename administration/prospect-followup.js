(() => {
 'use strict';
 const clientWaitStages=new Set(['vente','reflexion','sans_reponse','criteres','budget','piste','pause']);
 const waitingStages=new Set([...clientWaitStages,'rappel']);
 function workStatus(stage){
  if(clientWaitStages.has(stage))return {key:'client',label:'En attente retour client'};
  if(stage==='recherche')return {key:'search',label:'Recherche à poursuivre'};
  if(stage==='rappel')return {key:'callback',label:'À rappeler'};
  return null;
 }
 function updateWorkBadge(element,details={}){
  const status=workStatus(details?.[keys.state]);
  element.hidden=!status;
  element.dataset.workStatus=status?.key||'';
  element.textContent=status?.label||'';
 }
 const keys={state:'_meca_prospect_stage',observed:'_meca_prospect_observed_on',next:'_meca_prospect_followup_on',revision:'_meca_prospect_revision',interest:'_meca_prospect_interest'};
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
 const normalize=text=>String(text??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 function suggestInterest(d={}){
  const kind=d._meca_intake_kind;
  if(kind==='vehicle'){
   const budget=Number(String(d.budget??'').replace(/[\s\u202f\u00a0€]/g,'').replace(',','.'));
   const vehicle=normalize([d.vehicleType,d.brand,d.model].join(' '));
   const premium=/\b(?:prestige|collection|ferrari|lamborghini|aston martin|mclaren|rolls.royce|bentley|porsche 911)\b/.test(vehicle);
   if(budget>=30000||premium)return {score:5,why:premium?'Véhicule de prestige ou de collection':'Budget véhicule de 30 000 € ou plus'};
   if(budget>=15000)return {score:4,why:'Budget véhicule de 15 000 à moins de 30 000 €'};
   if(budget>=7500)return {score:3,why:'Budget véhicule de 7 500 à moins de 15 000 €'};
   if(budget>0)return {score:2,why:'Budget véhicule inférieur à 7 500 €'};
   return {score:3,why:'Recherche de véhicule · budget non renseigné'};
  }
  if(kind==='inspection')return {score:4,why:'Inspection de pré-achat'};
  if(kind==='part'||(!kind&&d.part)){
   const part=normalize(d.part);
   if(!part)return {score:null,why:'Pièce à préciser'};
   if(/\b(?:rare|introuvable|de collection)\b/.test(part))return {score:4,why:'Pièce signalée comme rare'};
   const major=/^(?:(?:un|une|le|la|du)\s+)?(?:moteur|boite(?: de vitesses)?|pont|culasse|boite de transfert|differentiel)\b/.test(part)
    &&!/(?:essuie.glace|leve.vitre|ventilat|centralisation|toit ouvrant|demarreur|verrou|siege|lave.glace)/.test(part);
   if(major)return {score:3,why:'Pièce mécanique majeure'};
   return {score:1,why:'Pièce courante, sauf indication contraire'};
  }
  return {score:null,why:'Type de recherche à préciser'};
 }
 const stars=n=>'★'.repeat(n)+'☆'.repeat(5-n);
 const manualScore=d=>Number.isInteger(d[keys.interest])&&d[keys.interest]>=1&&d[keys.interest]<=5?d[keys.interest]:null;
 function interestLine(node,d){
  const auto=suggestInterest(d),manual=manualScore(d),n=manual??auto.score;
  const title=document.createElement('span');title.textContent='Intérêt Mécascope : ';
  const number=document.createElement('strong');number.textContent=n===null?'À évaluer':n+'/5';
  const graphic=document.createElement('span');graphic.className='meca-prospect-stars';graphic.setAttribute('aria-hidden','true');
  graphic.textContent=n===null?'':stars(n);
  node.title=manual!==null?'Note ajustée manuellement':auto.why;
  node.replaceChildren(title,number,graphic);
 }
 function updateSummary(element,details={}){
  const stage=stages.get(details[keys.state]),observed=details[keys.observed],next=details[keys.next];
  const current=today(),planned=isDate(next),due=planned&&next<=current;
  element.dataset.due=String(due);
  const desc=document.createElement('span');
  desc.textContent=[stage||'Suivi à préciser',isDate(observed)?'Info du '+dateText(observed):''].filter(Boolean).join(' · ');
  const reminder=document.createElement('span');reminder.className='meca-prospect-reminder';
  if(planned){
   reminder.dataset.tone=next<current?'late':next===current?'today':'planned';
   const label=next<current?'Relance en retard':next===current?'À relancer aujourd’hui':'Relance prévue';
   reminder.textContent=label+' · '+dateText(next);
  }else if(waitingStages.has(details[keys.state])){
   reminder.dataset.tone='missing';reminder.textContent='Relance à planifier';
  }
  const rating=document.createElement('span');rating.className='meca-prospect-rating';
  interestLine(rating,details);
  element.replaceChildren(desc,rating);
  if(reminder.textContent)element.append(reminder);
 }
 function editor(row,call,onSaved){
  const group=document.createElement('div');group.className='meca-prospect-editor';
  const client=row.contact||row.reference||'Prospect';
  group.setAttribute('role','group');group.setAttribute('aria-label','Suivi de '+client);
  const state=document.createElement('select');
  for(const [value,name] of stages)state.add(new Option(name,value));
  const observed=document.createElement('input'),next=document.createElement('input'),interest=document.createElement('select');
  const auto=suggestInterest(row.details);
  interest.add(new Option('Automatique · '+(auto.score===null?'à évaluer':auto.score+'/5'),''));
  for(let n=1;n<=5;n++)interest.add(new Option(stars(n)+' · '+n+'/5',String(n)));
  for(const field of [observed,next]){field.type='date';field.min='2000-01-01';field.max='2100-12-31';}
  observed.max=today();
  const field=(title,input,extra)=>{
   const label=document.createElement('label');label.textContent=title;
   if(extra)label.className=extra;
   label.append(input);return label;
  };
  const save=document.createElement('button');save.type='button';save.className='btn dark small';save.textContent='Enregistrer le suivi';
  const status=document.createElement('small');status.setAttribute('role','status');
  const explanation=document.createElement('small');explanation.className='meca-prospect-rating-help';
  group.append(field('Situation',state,'meca-prospect-wide'),field('Date de l’info',observed),field('Relance prévue',next),field('Intérêt Mécascope',interest,'meca-prospect-wide'),explanation,save,status);
  const ratingHelp=()=>{explanation.textContent=interest.value?'Note manuelle · '+interest.value+'/5':'Estimation interne : '+auto.why+'.';};
  const apply=d=>{
   state.value=stages.has(d[keys.state])?d[keys.state]:'';
   observed.value=isDate(d[keys.observed])?d[keys.observed]:'';
   next.value=isDate(d[keys.next])?d[keys.next]:'';
   interest.value=String(manualScore(d)??'');ratingHelp();
  };
  apply(row.details||{});
  const data=()=>[state.value,observed.value,next.value,interest.value];
  let baseline=data().join('|'),busy=false;
  const refresh=()=>{save.disabled=busy||baseline===data().join('|');};
  refresh();
  for(const input of [state,observed,next,interest])input.addEventListener('input',()=>{
   if(input===state)observed.value=state.value?today():'';
   if(input===interest)ratingHelp();
   status.textContent='';status.removeAttribute('data-error');refresh();
  });
  save.addEventListener('click',async()=>{
   if(busy||save.disabled||!observed.reportValidity()||!next.reportValidity())return;
   const [stage,observedDate,followupDate,rating]=data();
   busy=true;for(const input of [state,observed,next,interest])input.disabled=true;refresh();
   status.textContent='Enregistrement…';status.removeAttribute('data-error');
   try{
    const reply=await call({action:'prospect_stage',id:row.id,stage,observedDate:observedDate||null,followupDate:followupDate||null,interest:rating?Number(rating):null,revision:row.details?.[keys.revision]||null});
    if(reply.ok!==true||!reply.suivi)throw Error(reply.message||'Enregistrement non confirmé.');
    row.details={...(row.details||{}),...reply.suivi};
    apply(row.details);baseline=data().join('|');onSaved?.(row);
    status.textContent='✓ Suivi enregistré';
   }catch(error){status.dataset.error='true';status.textContent=error.message||'Suivi non enregistré.';}
   finally{for(const input of [state,observed,next,interest])input.disabled=false;busy=false;refresh();}
  });
  return group;
 }
 window.mecaProspectFollowup={editor,updateSummary,suggestInterest,updateWorkBadge,workStatus,keys};
})();
