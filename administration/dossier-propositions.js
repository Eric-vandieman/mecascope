'use strict';
(()=>{
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 const euro=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
 const titles={ciblee:'Recherche ciblée',approfondie:'Recherche approfondie',expert:'Investigation Expert',web_mondiale:'Recherche Web mondiale'};
 const directStates={paid:'Réglée',void:'Annulée',voided:'Annulée',uncollectible:'Irrécouvrable'};
 function summary(p){
  const inv=p.type==='facture',passive=p.type==='passif';
  const type=inv?'Facture directe':passive?'Proposition de recherche passive':p.libelle==='Ordre de mission Mécascope'?'Ordre de mission Mécascope':'Devis de recherche';
  const detail=inv?p.libelle:passive?'':(Object.hasOwn(titles,p.formule)?titles[p.formule]:'')+(Number.isInteger(p.version)?' · version '+p.version:'');
  return {
   type,detail,amount:Number.isSafeInteger(p.montant_centimes)&&p.montant_centimes>=0?euro.format(p.montant_centimes/100):'Montant non retrouvé',
   status:inv&&Object.hasOwn(directStates,p.statut)?directStates[p.statut]:passive&&p.statut==='paye'?'Paiement confirmé':'',
   target:inv?'payments':'quote'
  };
 }
 async function request(payload){
  const r=await fetch('/api/reporting',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(!r.ok)throw Error('Chargement momentanément indisponible.');
  return await r.json();
 }
 function create(workspace,call=request){
  const root=document.createElement('section'),title=document.createElement('h3'),list=document.createElement('div'),status=document.createElement('p'),reload=document.createElement('button');
  root.className='panel meca-propositions-financieres';
  root.style.cssText='padding:14px 16px;margin:10px 0;border:1px solid #6f8ba0;border-radius:12px;background:#1a3043;color:#f6fafc';
  title.textContent='Propositions effectuées au client';title.style.margin='0 0 7px';
  status.setAttribute('role','status');status.className='muted';
  list.style.cssText='display:grid;gap:7px';reload.className='btn dark small';reload.type='button';reload.textContent='Actualiser';
  reload.style.marginTop='8px';root.append(title,status,list,reload);
  let id='',type='unitaire',sequence=0;
  function paint(data){
   list.replaceChildren();
   for(const p of data){
    const row=document.createElement('div'),left=document.createElement('div'),label=document.createElement('strong'),metadata=document.createElement('div'),details=document.createElement('button'),v=summary(p);
    row.style.cssText='display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px 12px;padding:8px 0;border-top:1px solid #6f8ba0;overflow-wrap:anywhere';
    label.textContent=v.type+' · '+v.amount;
    metadata.append(window.mecaInteractionClock.time(p.envoye_le,'Envoyé le '));
    if(v.detail||v.status){const extra=document.createElement('span');extra.textContent=' · '+[v.detail.replace(/^ · /,''),v.status].filter(Boolean).join(' · ');metadata.append(extra);}
    left.append(label,metadata);
    details.type='button';details.className='btn dark small';details.textContent=v.target==='payments'?'Voir dans Paiements':'Voir dans Devis';
    details.onclick=()=>workspace.select(v.target,{focus:true});row.append(left,details);list.append(row);
   }
   status.textContent=data.length?'Aperçu des envois confirmés.':'Aucune proposition financière envoyée n’a été retrouvée dans ce dossier.';
  }
  async function load(){
   const key=id,rev=++sequence;if(!key)return;
   reload.disabled=true;status.textContent='Chargement des propositions…';
   try{
    const reply=await call({action:'propositions_dossier',id:key,type});
    if(rev===sequence&&Array.isArray(reply.propositions))paint(reply.propositions);
    else if(rev===sequence)throw Error();
   }catch{if(rev===sequence)status.textContent='Impossible de vérifier l’historique pour le moment.';}
   finally{if(rev===sequence)reload.disabled=false;}
  }
  function show(){
   root.hidden=!id||workspace.active()!=='research';
   if(!root.hidden)void load();
  }
  workspace.onChange(show);
  reload.onclick=load;
  function setDossier(row,kind){
   const next=uuid.test(row?.id||'')?row.id:'',nextType=kind||(row?.type_dossier==='professionnel'?'pro':'unitaire');
   if(next!==id||type!==nextType){list.replaceChildren();sequence++;status.textContent='';id=next;type=nextType;show();}
   else root.hidden=!id||workspace.active()!=='research';
  }
  root.hidden=true;
  return {element:root,setDossier,load};
 }
 if(typeof window!=='undefined')window.mecaDossierPropositions=create;
 if(typeof module!=='undefined')module.exports={summary,create};
})();
