(() => {
 'use strict';
 const form=document.getElementById('meca-conseils-form');
 if(!(form instanceof HTMLFormElement))return;
 const choose=form.elements.namedItem('service');
 const notice=document.getElementById('meca-conseils-retour');
 const confirm=document.getElementById('meca-conseils-confirmation');
 const confirmationReference=document.getElementById('meca-conseils-reference');
 const button=form.querySelector('button[type="submit"]');
 const offers=new Set(['verdict','devis','fiabilite']);
 let sending=false,nonce=null;
 function setChoice(value){
  if(offers.has(value))choose.value=value;
  form.querySelectorAll('[data-conseil-verdict]').forEach(x=>x.hidden=value!=='verdict');
  form.querySelectorAll('[data-conseil-devis]').forEach(x=>x.hidden=value!=='devis');
  const moteur=form.elements.namedItem('engine');
  if(moteur)moteur.required=value==='fiabilite';
 }
 function show(message,error=false){
  notice.hidden=false;
  notice.classList.toggle('meca-conseils-erreur',error);
  notice.textContent=message;
  if(error)notice.focus({preventScroll:true});
 }
 for(const link of document.querySelectorAll('[data-conseil-choix]')){
  link.addEventListener('click',()=>setChoice(link.dataset.conseilChoix));
 }
 choose.addEventListener('change',()=>setChoice(choose.value));
 const params=new URLSearchParams(location.search);
 if(offers.has(params.get('prestation')))setChoice(params.get('prestation'));
 else setChoice(choose.value);
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(sending||!form.reportValidity())return;
  if(!offers.has(choose.value))return show('Choisissez une prestation.',true);
  if(!nonce)nonce=crypto.randomUUID();
  const data=Object.fromEntries(new FormData(form).entries());
  data.nonce=nonce;
  for(const [key,value] of Object.entries(data))if(typeof value==='string')data[key]=value.trim();
  sending=true;
  button.disabled=true;
  button.textContent='Envoi de la demande…';
  show('Nous enregistrons votre demande. Aucun paiement ne sera effectué.');
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),25000);
  try{
   const response=await fetch(form.action,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(data),signal:controller.signal});
   const result=await response.json().catch(()=>null);
   if(!response.ok||result?.ok!==true){
    const message=response.status===429?'Vous avez envoyé plusieurs demandes. Réessayez plus tard.'
       :response.status>=400&&response.status<500&&typeof result?.message==='string'?result.message
       :'La réception n’a pas pu être confirmée. Réessayez sans quitter cette page.';
    show(message,true);
    return;
   }
   form.hidden=true;
   confirmationReference.textContent=typeof result.reference==='string'?result.reference:'';
   confirm.hidden=false;
   confirm.focus({preventScroll:true});
   confirm.scrollIntoView({block:'start',behavior:'smooth'});
  }catch{
   show('La demande n’a pas pu être confirmée. Vérifiez votre connexion puis réessayez.',true);
  }finally{
   clearTimeout(timeout);
   sending=false;
   button.disabled=false;
   button.textContent='Envoyer ma demande gratuite';
  }
 });
})();