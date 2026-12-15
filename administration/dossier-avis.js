'use strict';
(()=>{
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 const mk=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el};
 const button=(text,primary=false)=>{const b=mk('button',text);b.type='button';b.className='btn '+(primary?'orange':'dark')+' small';return b};
 const date=value=>value&&!Number.isNaN(Date.parse(value))?new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeStyle:'short',timeZone:'Europe/Paris'}).format(new Date(value)):'';
 async function api(endpoint,body){
  const res=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',
   headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw Error(data.message||'Cette action n’a pas pu être confirmée.');
  return data;
 }
 window.mecaDossierReview=()=>{
  const root=mk('section');root.className='panel meca-dossier-review';root.hidden=true;
  root.style.cssText='max-width:100%;margin:16px 0;padding:19px;border:1px solid #7493a6;border-radius:13px;background:#1e3040;color:#eaf3fb;overflow-wrap:anywhere';
  const heading=mk('h3','Avis client');heading.style.marginTop='0';root.setAttribute('aria-label','Avis client');
  const status=mk('p');status.setAttribute('role','status');
  const reply=mk('div'),publication=mk('div'),links=mk('p');
  const refresh=button('Actualiser l’avis');
  const previewForm=mk('a','Voir le formulaire de satisfaction');previewForm.className='btn dark small';
  previewForm.href='https://xn--mcascope-b1a.fr/avis-client.html?apercu=1';previewForm.target='_blank';previewForm.rel='noopener noreferrer';
  links.style.cssText='display:flex;flex-wrap:wrap;gap:8px';links.append(refresh,previewForm);
  root.append(heading,status,reply,publication,links);
  let current='',seq=0,busy=false;
  async function publishInfo(id,operation){
   return api('/api/reporting',{action:'review_publication',id,operation});
  }
  function displayPublication(state,id,key){
   if(current!==id||seq!==key)return;
   publication.replaceChildren();
   const note=mk('p');
   const controls=mk('div');controls.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
   publication.append(note,controls);
   if(state.published){
    note.textContent='Cet avis est publié sur le site.';
    const remove=button('Retirer du site');
    controls.append(remove);
    remove.onclick=async()=>{
     if(!window.confirm('Retirer cet avis du site ? La réponse restera dans le dossier.')||remove.disabled)return;
     remove.disabled=true;
     try{displayPublication(await publishInfo(id,'unpublish'),id,key);}
     catch(error){if(seq===key)note.textContent=error.message;}finally{remove.disabled=false;}
    };
    return;
   }
   if(!state.authorized||state.blocked||!state.preview){
    note.textContent=state.blocked?'Publication bloquée : cet avis contient peut-être des informations privées.':'Avis privé : le client n’a pas autorisé sa publication.';
    const disabled=button('Ajouter l’avis au site');disabled.disabled=true;controls.append(disabled);
    return;
   }
   note.textContent='Publication autorisée. Rien n’est publié sans ta confirmation.';
   const add=button('Ajouter l’avis au site',true);
   controls.append(add);
   add.onclick=()=>{
    if(seq!==key)return;
    const entry=state.preview;
    controls.replaceChildren();
    const card=mk('div');card.style.cssText='width:100%;padding:14px;border:1px solid #9db5c4;border-radius:9px';
    card.append(mk('h4','Aperçu de l’avis sur le site'));
    const page={piece:'Recherche de pièces',vehicule:'Recherche de véhicules',inspection:'Inspection de pré-achat',part:'Recherche de pièces',vehicle:'Recherche de véhicules'}[entry.category];
    if(page)card.append(mk('p','Page : '+page));
    const context=[entry.piece,entry.vehicle].filter(Boolean).join(' · ');
    if(context)card.append(mk('p',context));
    if(Number.isInteger(entry.quality)||Number.isInteger(entry.relation)){
     const publicScores=[Number.isInteger(entry.quality)?'Prestation : '+entry.quality+'/5':'',Number.isInteger(entry.relation)?'Échanges : '+entry.relation+'/5':''].filter(Boolean).join(' · ');
     card.append(mk('p',publicScores));
    }
    const recommendation={oui:'Oui','peut-etre':'Peut-être',non:'Non'}[entry.recommendation];
    if(recommendation)card.append(mk('p','Recommanderait Mécascope : '+recommendation));
    if(entry.quality==null&&entry.relation==null&&entry.recommendation==null)card.append(mk('small','Les notes et la recommandation restent privées pour cet avis.'));

    const comment=mk('blockquote',entry.comment);comment.style.whiteSpace='pre-wrap';
    const by=mk('p',[entry.name,entry.city].filter(Boolean).join(' · '));
    card.append(comment,by);controls.append(card);
    const cancel=button('Annuler'),confirm=button('Confirmer la publication',true);
    controls.append(confirm,cancel);confirm.focus();
    cancel.onclick=()=>displayPublication(state,id,key);
    confirm.onclick=async()=>{
     if(confirm.disabled||seq!==key)return;
     confirm.disabled=true;cancel.disabled=true;
     try{displayPublication(await publishInfo(id,'publish'),id,key);}
     catch(error){if(seq===key)note.textContent=error.message;}finally{confirm.disabled=false;cancel.disabled=false;}
    };
   };
  }
  async function load(){
   if(!current||busy)return;
   busy=true;refresh.disabled=true;
   const id=current,key=++seq;
   status.textContent='Chargement de l’avis…';reply.replaceChildren();publication.replaceChildren();
   try{
    const {review}=await api('/api/empreinte',{action:'facture_directe',operation:'avis',id});
    if(seq!==key)return;
    if(!review){status.textContent='Aucun avis reçu pour ce dossier.';return;}
    status.textContent='Avis reçu'+(date(review.recu_le)?' le '+date(review.recu_le):'')+'.';
    const dl=mk('dl');dl.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,165px),1fr));gap:10px';
    const recommendation={oui:'Oui','peut-etre':'Peut-être',non:'Non'};
    for(const [label,value] of [['Prestation',review.qualite+'/5'],['Échanges',review.relation+'/5'],['Recommanderait Mécascope',recommendation[review.recommander]||'Non renseigné'],['Idée de service',review.souhaite||'Non renseignée']]){
     const item=mk('div'),term=mk('dt',label);term.style.fontWeight='700';
     const desc=mk('dd',value);desc.style.margin='3px 0 0';
     item.append(term,desc);dl.append(item);
    }
    const comment=mk('p',review.commentaire||'Pas de commentaire.');comment.style.whiteSpace='pre-wrap';
    reply.append(dl,mk('h4','Commentaire du client'),comment);
    if(!review.accord_publication){displayPublication({authorized:false},id,key);return;}
    try{displayPublication(await publishInfo(id,'preview'),id,key);}
    catch{if(seq===key)publication.textContent='Statut de publication indisponible. Actualise l’avis pour réessayer.';}
   }catch(error){if(seq===key)status.textContent='Avis indisponible : '+error.message;}
   finally{if(seq===key){busy=false;refresh.disabled=false;}}
  }
  refresh.onclick=()=>void load();
  function setDossier(row){
   const id=uuid.test(row?.id||'')&&row.type_dossier!=='professionnel'&&row.statut!=='prospect'?row.id:'';
   if(id===current)return;
   seq++;current=id;busy=false;refresh.disabled=false;root.hidden=!id;
   reply.replaceChildren();publication.replaceChildren();status.textContent=id?'Avis à charger.':'';
  }
  return {element:root,setDossier,load};
 };
})();
