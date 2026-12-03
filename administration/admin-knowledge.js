'use strict';
window.mecaPieceHistory=function(main,select,dossiers){
 if(!main||!select||main.querySelector('#meca-piece-history-panel'))return;
 const make=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el};
 const panel=make('section');panel.id='meca-piece-history-panel';panel.className='panel';panel.style.cssText='border:1px solid #a87841;padding:10px 14px;margin:12px 0';
 const toggle=make('button','📖 Historique de la pièce recherchée');toggle.type='button';toggle.className='btn dark small';
 toggle.setAttribute('aria-controls','meca-piece-history-body');toggle.setAttribute('aria-expanded','false');
 const body=make('div');body.id='meca-piece-history-body';body.hidden=true;body.style.paddingTop='12px';
 const intro=make('p','Comprendre la pièce, ses caractéristiques, ses origines et ses alternatives. Fiche de préparation interne générée par intelligence artificielle.');intro.className='muted';
 const status=make('p');status.id='meca-piece-history-state';status.setAttribute('role','status');
 const content=make('div');content.id='meca-piece-history-content';
 const refresh=make('button','↻ Régénérer la fiche IA');refresh.type='button';refresh.className='btn orange';refresh.hidden=true;
 const disclaimer=make('p','Les compatibilités, références et cotes doivent être vérifiées sur catalogue constructeur avant toute confirmation au client.');disclaimer.className='note';
 body.append(intro,status,content,refresh,disclaimer);panel.append(toggle,body);
 const anchor=select.closest('.panel');if(!anchor)return;anchor.after(panel);
 let key='',loaded=false,pending=null;
 const titles={piece_identifiee:'Identification de la pièce',niveau_identification:'Fiabilité de l’identification',resume_simple:'En deux mots',fonctionnement:'À quoi sert cette pièce ?',emplacement:'Où se trouve-t-elle ?',symptomes:'Symptômes de défaillance',histoire_type_piece:'Histoire et évolution de ce type de pièce',historique_reference_precise:'Historique de la référence précise',marques_fabricants_possibles:'Marques et fabricants',references_oem:'Références constructeur (OEM)',alternatives_compatibles_a_verifier:'Alternatives et équivalents potentiels — à vérifier',caracteristiques_techniques:'Caractéristiques techniques',mesures_indispensables:'Cotes et mesures à contrôler',vehicules_potentiels_a_verifier:'Véhicules potentiellement concernés',criteres_incompatibilite:'Critères d’incompatibilité',questions_a_poser_au_client:'Questions à poser au client',reponses_telephoniques:'Comment répondre au téléphone',sources_a_verifier:'Catalogues et sources à consulter',points_inconnus:'Informations manquantes',avertissement:'Précautions'};
 const call=async(action,id,type,force,signal)=>{const r=await fetch('/api/historique',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,type,force}),cache:'no-store',signal});const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.message||'Service indisponible');return data};
 const show=historique=>{content.replaceChildren();const o=historique?.contenu||{};for(const [k,title] of Object.entries(titles)){const value=o[k];if(value===undefined||value===null||value==='')continue;const section=document.createElement('section');section.style.cssText='padding:12px 0;border-top:1px solid #41454b';const h=document.createElement('h3');h.textContent=title;h.style.cssText='font-size:16px;margin:0 0 8px;color:#f3d4a0';section.append(h);if(Array.isArray(value)){const list=document.createElement('ul');for(const v of value){const li=document.createElement('li');li.textContent=typeof v==='string'?v:JSON.stringify(v);li.style.marginBottom='6px';list.append(li)}section.append(list)}else{const p=document.createElement('p');p.textContent=typeof value==='string'?value:JSON.stringify(value);p.style.cssText='white-space:pre-wrap;line-height:1.6;margin:0';section.append(p)}content.append(section)}};
 const determine=()=>{const row=dossiers.find(x=>x.id===select.value);const source=new URLSearchParams(location.hash.split('?')[1]||'').get('source');return row?{id:row.id,type:row.type_dossier||row.source||(source==='professionnel'?'professionnel':'particulier')} : null};
 const setExpanded=value=>{body.hidden=!value;toggle.setAttribute('aria-expanded',String(value));};
 const reset=()=>{
  const record=determine(),next=record?record.type+':'+record.id:'';
  panel.hidden=!record;
  if(next===key)return;
  key=next;loaded=false;
  pending?.abort();pending=null;setExpanded(false);
  status.textContent='';content.replaceChildren();refresh.hidden=true;refresh.disabled=false;
 };
 const run=async(phase)=>{
  const record=determine();if(!record||body.hidden||pending)return;
  const controller=new AbortController();pending=controller;
  const active=()=>pending===controller&&!body.hidden&&panel.isConnected;
  refresh.disabled=true;
  const generate=async(force)=>{
   status.textContent='L’IA prépare l’historique technique…';
   const r=await call('generate',record.id,record.type,force,controller.signal);
   if(active()){show(r.historique);loaded=true;status.textContent='Fiche IA prête — compatibilités à vérifier avant toute proposition.';}
  };
  try{
   if(phase==='generate'){await generate(true);return;}
   status.textContent='Recherche de la fiche existante…';
   const r=await call('read',record.id,record.type,false,controller.signal);
   if(!active())return;
   if(r.historique){
    show(r.historique);loaded=true;
    status.textContent=r.obsolete?'La demande a changé : actualisation de la fiche…':'Historique chargé — informations techniques à confirmer.';
    if(r.obsolete)await generate(false);
   }else await generate(false);
  }catch(e){if(active())status.textContent=e.message;}
  finally{
   if(pending===controller){pending=null;refresh.disabled=false;if(!body.hidden)refresh.hidden=false;}
  }
 };
 toggle.onclick=()=>{
  reset();
  if(panel.hidden)return;
  if(!body.hidden){
   setExpanded(false);
   if(pending){pending.abort();pending=null;loaded=false;refresh.disabled=false;}
   return;
  }
  setExpanded(true);
  if(!loaded)void run('read');
 };
 refresh.onclick=()=>run('generate');
 select.addEventListener('change',reset);
 reset();
};
