import {frenchDedicatedFitment,listingYearStatus} from './auto-france-proof.mjs';
// Documentary fitment ranking. Never claim an OEM match is manufacturer certified.
// Ratings measure evidence in the listing, not guaranteed compatibility or stock.
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const ref=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const words=(s,n)=>norm(s).split(' ').filter(x=>x.length>=n);
const all=(ws,t)=>ws.length>0&&ws.every(w=>t.includes(w));
export function scoreAutoResult(criteria,offer){
 const title=norm(offer.titre),body=norm(offer.extrait);
 const text=title+' '+body;
 const reasons=[];
 const brand=all(words(criteria.brand,2),text),model=all(words(criteria.model,2),text);
 // Must already be a plausible *part* listing. Rating is not an eligibility override.
 if(!brand||!model||offer.annee_coherente===false||
    offer.stock_declare==='annonce_indisponible'||!title){
  return {etoiles:1,raison:'Correspondance documentaire insuffisante',classe:'hors_cible'};
 }
 const requested=ref(criteria.ref);
 const listed=[...(offer.preuves?.references_oem||[]),...(offer.preuves_page?.references_oem||[])].map(x=>ref(x.reference));
 const oemExact=!!requested&&(listed.includes(requested)||ref(title).includes(requested));
 const oemConflict=!!requested&&listed.length>0&&!oemExact;
 if(offer.composant_seul===true)reasons.push('Composant vendu seul : un circuit complet n’est pas confirmé');
 const engine=words(criteria.engine,3);
 const engineDocumented=!!engine.length&&all(engine,text);
 const year=String(criteria.year||'');
 const yearDocumented=listingYearStatus(offer.titre,year)==='documentee';
 if(oemConflict)reasons.push('Référence OEM différente de la référence demandée');
 if(!engineDocumented)reasons.push('Motorisation exacte non démontrée');
 if(year&&!yearDocumented)reasons.push('Année exacte absente du titre');
 if(offer.variantes_a_confirmer)reasons.push('Variantes possibles');
 if((offer.risques||[]).some(x=>/différent|contradictoire|indisponible/i.test(x)))reasons.push('Indices contradictoires');
 let stars=3;
 if(oemExact&&engineDocumented&&(!year||yearDocumented)&&!reasons.some(x=>/contradictoire|différente/.test(x)))stars=5;
 else if(((oemExact&&(!engine.length||engineDocumented))||(engineDocumented&&yearDocumented))&&!oemConflict)stars=4;
 if(!oemConflict&&offer.composant_seul!==true&&/\b(?:circuit|durite|tuyau|conduite|kit|assembly|fuel line|fuel supply)\b/i.test(String(offer.intitule_piece||''))
   &&(engineDocumented||yearDocumented)&&stars===3)stars=4;
 // A bounded exact reference on an individually identified French product,
 // with its vehicle and no published contradiction, is strong documentary
 // evidence even when its seller does not repeat the engine. Never 5 stars
 // for this reason alone, and never an inventory/fitment certification.
 if(stars===3&&criteria.zone==='france'&&offer.fiche_fr_identifiee===true&&offer.oem_exact_annonce?.reference===requested
   &&!!requested&&!oemConflict&&!reasons.some(x=>/contradictoire|différente/.test(x))&&offer.composant_seul!==true)stars=4;
 if(stars===3&&criteria.zone==='france'&&!reasons.some(x=>/contradictoire|différente/.test(x))&&
   frenchDedicatedFitment(criteria,offer,yearDocumented))stars=4;
 if(oemConflict||offer.composant_seul===true)stars=3;
 if(offer.stock_confirme!==true)reasons.push('Stock à confirmer auprès du vendeur');
 return {etoiles:stars,raison:stars===5?'Référence et configuration documentées':stars===4?'Correspondance forte selon les documents':'Correspondance proche, contrôle nécessaire',classe:stars>=4?'pertinente':'proche',points_a_verifier:reasons.slice(0,6),compatibilite_certifiee:false};
}
export function autoPlanRules(amountCents){
 if(amountCents===490)return {maximum:3,minStars:4,selectionClient:false};
 if(amountCents===990)return {maximum:10,minStars:3,selectionClient:false};
 return null;
}
