'use strict';
(()=>{
 const host='/api/prix-piece';
 const mk=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n};
 const link=o=>{
  try{const u=new URL(o?.url);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)return null;
   const a=mk('a',o.titre||u.hostname);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a;
  }catch{return null}
 };
 const status={
  evite_resultat_admissible:'Non appelé : une annonce répondait déjà aux critères.',
  evite_delai:'Non appelé : délai restant trop court.',
  quota_ou_indisponible:'Non appelé : plafond journalier atteint ou réservation indisponible.',
  aucune_fiche_confirmee:'Appelé, mais aucune fiche fournisseur n’a pu être validée.',
  aucune_citation:'Appelé, mais aucune fiche produit exploitable n’a été citée.',
  quota_openai:'Crédit API OpenAI insuffisant.',cadence_openai:'Limite temporaire d’appels OpenAI.',
  fiches_lues:'Des fiches ont été relues ; seules les annonces admissibles sont retenues.'
 };
 function render(target,data){
  target.replaceChildren();
  if(!Array.isArray(data?.selection_web))return;
  const selection=data.selection_web, zone=data.zone_recherche==='monde'?'Monde':'France';
  const date=window.mecaInteractionClock?.parse(data.date_recherche)?' · '+window.mecaInteractionClock.format(data.date_recherche):'';
  target.append(mk('h4',(data.recherche_origine_web?'Exécution Web d’origine':'Sélection selon le filtre du site public')+' · '+zone+date));
  target.append(mk('p',selection.length?selection.length+' annonce(s) admissible(s). Stock et compatibilité à confirmer.':'Aucune annonce admissible pour cette exécution.'));
  const ul=mk('ol');
  for(const entry of selection){
   const a=link(entry);if(!a)continue;
   const li=mk('li');li.append(a,' · '+String(entry.etoiles||'—')+'/5');ul.append(li);
  }
  if(ul.children.length)target.append(ul);
  if(data.recherche_openai){
   const r=data.recherche_openai;
   target.append(mk('p','Secours OpenAI : '+(status[r.statut]||'Aucune annonce supplémentaire confirmée.')+(r.statut==='fiches_lues'?' '+(r.liens_admissibles||0)+' lien(s) retenu(s).':'')));
  }
  window.mecaSearchSources?.render(data.facebook,target,{includeManual:true});
 }
 function create(id,type){
  const element=mk('section');element.className='panel meca-slim-dossier-engine';
  const title=mk('h3','Rechercher la pièce du client');
  const label=mk('label','Périmètre  '),scope=mk('select');scope.setAttribute('aria-label','Périmètre de recherche');
  for(const [v,l] of [['','Même zone que le dossier'],['france','France'],['monde','Monde']])scope.add(new Option(l,v));
  label.append(scope);
  const launch=mk('button','Lancer la recherche');launch.type='button';launch.className='btn orange';
  const original=mk('button','Voir le résultat Web d’origine');original.type='button';original.className='btn dark';original.hidden=!['web','passif'].includes(type);
  const message=mk('p');message.setAttribute('role','status');
  const result=mk('div');
  async function run(view=false){
   if(launch.disabled)return;
   launch.disabled=original.disabled=true;message.textContent=view?'Lecture du résultat enregistré…':'Recherche en cours…';
   try{
    const response=await fetch(host,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},cache:'no-store',
     body:JSON.stringify({id,type,action:view?'dossier-engine-original':'dossier-engine-search',refresh:!view,...(!view&&scope.value?{zone:scope.value}:{})})});
    const body=await response.json();
    if(!response.ok||!body.estimation)throw Error(body.message||'Recherche indisponible');
    if(!element.isConnected)return;
    const estimate=body.estimation;render(result,estimate);
    const alternatives=(estimate.sources||[]).filter(s=>!s.admis_web);
    if(alternatives.length){
     const details=mk('details');details.append(mk('summary','Pistes non retenues ('+alternatives.length+')'));
     const list=mk('ul');
     for(const s of alternatives){
      const a=link(s);if(!a)continue;
      const li=mk('li');li.append(a,' · '+[s.pertinence_label,...(s.points_a_verifier||[])].filter(Boolean).join(' · '));list.append(li);
     }
     details.append(list);result.append(details);
    }
    message.textContent='';if(body.web_lie)original.hidden=false;
   }catch(e){if(element.isConnected)message.textContent='Recherche indisponible : '+e.message;}
   finally{launch.disabled=original.disabled=false}
  }
  launch.onclick=()=>run();original.onclick=()=>run(true);
  element.append(title,mk('p','Recherche interne, même si le dossier est clôturé. Aucun e-mail ni paiement.'),label,launch,original,message,result);
  return {element,run,launch};
 }
 window.mecaDossierEngine={create,render};
})();
