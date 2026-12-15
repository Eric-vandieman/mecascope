'use strict';
(()=>{
 const params=new URLSearchParams(location.hash.slice(1));
 const preview=new URLSearchParams(location.search).get('apercu')==='1';
 const token=params.get('t')||'';
 const paidView=!preview&&new URLSearchParams(location.search).get('paiement')==='1';
 const invitation=document.querySelector('#invitation');
 if(paidView)invitation.hidden=true;
 const form=document.querySelector('#avis'),banner=document.querySelector('#etat'),message=document.querySelector('#form-message'),send=document.querySelector('#envoyer');
 const profile=document.querySelector('#public-meta'),box=form.elements.namedItem('consent');
 for(const group of document.querySelectorAll('[data-rating]')){
  for(let n=1;n<=5;n++){
   const label=document.createElement('label'),input=document.createElement('input'),icon=document.createElement('span');
   input.type='radio';input.name=group.dataset.rating;input.value=String(n);input.required=true;
   input.setAttribute('aria-label',n+' '+(n===1?'étoile':'étoiles'));
   icon.setAttribute('aria-hidden','true');icon.textContent='★';label.className='star';label.append(input,icon);group.append(label);
  }
  group.addEventListener('change',e=>{for(const input of group.querySelectorAll('input'))input.parentElement.classList.toggle('filled',Number(input.value)<=Number(e.target.value));});
 }
 function toggle(){profile.hidden=!box.checked;}
 box.addEventListener('change',toggle);toggle();
 async function request(extra){
  const r=await fetch('/api/unitaire',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'facture-avis',token,...extra})});
  const reply=await r.json().catch(()=>({}));if(!r.ok)throw Error(reply.message||'Le formulaire est momentanément indisponible.');return reply;
 }
 const submitted=()=>{form.hidden=true;if(paidView)invitation.hidden=true;banner.textContent='Merci pour votre retour. Votre avis a bien été transmis à Mécascope.';banner.focus();};
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(preview){message.textContent='Ceci est un aperçu. Votre saisie n’a pas été envoyée.';return;}
  if(send.disabled)return;
  const data=new FormData(form);
  if(box.checked&&!String(data.get('comment')||'').trim()){
   message.textContent='Ajoutez un commentaire si vous souhaitez en autoriser la publication.';form.elements.namedItem('comment').focus();return;
  }
  send.disabled=true;message.textContent='Envoi…';
  try{
   await request({operation:'submit',quality:Number(data.get('quality')),relationship:Number(data.get('relationship')),recommend:data.get('recommend'),
    wish:data.get('wish'),comment:data.get('comment'),consent:box.checked,...(box.checked&&box.dataset.publicationScope?{publicationScope:box.dataset.publicationScope}:{}),first:box.checked?data.get('first'):'',initial:box.checked?data.get('initial'):'',city:box.checked?data.get('city'):''});
   submitted();
  }catch(error){message.textContent=error.message;}finally{send.disabled=false;}
 });
 if(preview){
  document.querySelector('#preview').hidden=false;banner.textContent='';form.hidden=false;send.textContent='Tester le formulaire';
 }else if(!token)banner.textContent='Pour donner votre avis, utilisez votre lien personnel reçu par e-mail.';
 else{
  request({operation:paidView?'paid-info':'info'}).then(reply=>{
   if(paidView){
    if(reply.paid!==true)throw Error('Paiement non confirmé.');
    document.querySelector('#reglement').hidden=false;
    document.title='Paiement confirmé · Mécascope';
    const item=reply.summary;
    if(Number.isSafeInteger(item?.amount)){
     const prix=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(item.amount/100);
     const paymentDate=new Date(item.date);
     const date=Number.isNaN(paymentDate.getTime())?'':new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeStyle:'short',timeZone:'Europe/Paris'}).format(paymentDate);
     document.querySelector('#reglement-reference').textContent=[item.reference,prix,date].filter(Boolean).join(' · ');
    }
    if(!reply.reviewAllowed){banner.textContent='';return;}
   }
   if(reply.accepted)submitted();else{invitation.hidden=false;banner.textContent='';form.hidden=false;}
  }).catch(error=>{banner.textContent=error.message;});
 }
})();
