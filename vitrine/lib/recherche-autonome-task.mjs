import {measureAuto,ownerCookie} from './auto-measurement.mjs';
import {openAIAvailable,searchOpenAIWeb} from './auto-openai-web.mjs';
import {inspectMxQuadFrance} from './auto-mxquad-product.mjs';
import {diversifyEqualRatings,merchantGroup} from './auto-supplier-diversity.mjs';
import {alternativePartQuery,gearboxEvidence,sideExplicitlyDocumented,wrongDocumentedSide} from './auto-search-fitment.mjs';
import {inspectCarecoFrance} from './auto-careco-product.mjs';
import {attachFranceOrigin,franceProductSource,listingYearStatus} from './auto-france-proof.mjs';
import {mergeDeliveryEvidence} from './auto-delivery-evidence.mjs';
import {holdToken,holdTokenHash,humanDossierId,normalizeHumanHold,validHoldId} from './human-hold-intake.mjs';
import { autoCheckoutKey, checkoutUrl, classifyAutoCheckout, classifyConditionalCheckout } from './auto-checkout-resume.mjs';
import { validateCheckoutContact } from './auto-contact.mjs';
import {isHumanPaymentAmount} from './human-payment-amounts.mjs';
import { exactListedOem, requiresExactOem } from './auto-exact-reference.mjs';
'use strict';
import {createHash} from 'node:crypto';
import {evaluateAutoOffer,autoPricingFromConfirmedPiecePrice,HUMAN_PRICE_PLANS} from './auto-eligibility.mjs';
import {collectAutoEvidence,summarizeAutoEvidence} from './auto-evidence.mjs';
import {scoreAutoResult} from './auto-ranking.mjs';
import {isRecambiofacilDomain,recambiofacilCatalogue} from './auto-recambiofacil.mjs';
import {isMotuvoDomain,matchesMotuvoRequest,motuvoListing,motuvoQuery,shouldSearchMotuvo} from './auto-motuvo.mjs';
import {partIntent,partRelationship,listingPartDesignation,listingCountry} from './auto-part-terms.mjs';
import {isFranceQuery,franceTargetedRequest,frenchResultSource,frenchSearchIndexOnly,frenchSupplierName,searchTerms,searchReference,frenchListingOppositeSide} from './auto-france-sources.mjs';
export const config={maxDuration:60};
const validUUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const text=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const normalize=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const reply=(res,status,message)=>res.status(status).json({message});
const parse=async r=>r.json().catch(()=>null);
const originOk=req=>{try{return new URL(req.headers.origin).host===req.headers.host}catch{return false}};
const findToken=header=>{
 const x=String(header||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('__Host-mecascope-particulier='));
 if(!x)return '';
 try{return decodeURIComponent(x.slice('__Host-mecascope-particulier='.length))}catch{return ''}
};
const secureURL=value=>{
 try{const u=new URL(String(value||''));if(!['http:','https:'].includes(u.protocol)||!u.hostname.includes('.')||u.username||u.password||/\.pdf$/i.test(u.pathname))return null;
  u.hash='';return u;
 }catch{return null}
};
const partOk=(query,title)=>{
 if(/\b(bloc moteur|bloc nu|engine block)\b/.test(query))return /\b(bloc moteur|bloc nu|engine block|motorblock)\b/.test(title);
 if(/\b(moteur|motor|engine|motore)\b/.test(query))return /\b(moteur|motor|engine|motore|komplettmotor)\b/.test(title)&&!/\b(huile|oil filter|support moteur|volant moteur|moteur hs)\b/.test(title);
 const synonyms=[[/boite de vitesses?/,/boite|transmission|gearbox|getriebe/],[/culasse/,/culasse|cylinder head|zylinderkopf/],[/phare/,/phare|headlight|scheinwerfer/],[/alternateur/,/alternateur|alternator|lichtmaschine/],[/radiateur/,/radiateur|radiator|kuhler/],[/pompe a eau/,/pompe a eau|water pump|wasserpumpe/]];
 const synonym=synonyms.find(([rx])=>rx.test(query));
 if(synonym)return synonym[1].test(title);
 return query.split(' ').filter(x=>x.length>=4&&!['pour','avec','sans','complet','piece'].includes(x)).some(x=>title.includes(x));
};
export async function searchTavily(criteria){
 if(!process.env.TAVILY_API_KEY)return {pistes:[],statut:'non_configure'};
 // Ne transmettre ni VIN ni nom/contact ni immatriculation aux moteurs publics.
 const french=isFranceQuery(criteria);
 const frFamily={automobile:'auto',moto:'moto',scooter:'scooter',quad:'quad SSV',agricole:'tracteur agricole',collection:'voiture ancienne'}[criteria.vehicleType]||'pièce détachée';
 const geo=french?'pièce détachée '+frFamily+' en vente France':'vehicle spare part for sale Europe worldwide';
 const intent=partIntent(criteria.part);
 const vehicle=[criteria.brand,criteria.model,criteria.year,criteria.engine].map(searchTerms).filter(Boolean).join(' ');
 // Plusieurs recherches avec des désignations alternatives, au lieu de répéter
 // textuellement la description client pour toutes les annonces.
 const reference=searchReference(criteria);
 const technical=reference?'"'+reference+'"':'';
 const queries=[];
 const add=(partTerm,place=geo)=>{const q=[technical,vehicle,searchTerms(partTerm),place].filter(Boolean).join(' ').slice(0,320);if(!queries.includes(q))queries.push(q)};
 if(intent.kind==='diesel-low-pressure'){
  add(intent.variants[0]+' '+intent.variants[1]);
  add(intent.variants[2]+' '+intent.variants[3]);
  add(intent.variants[4]+' '+intent.variants[5]);
 }else{
  add(criteria.part);
  const localAlias=alternativePartQuery(criteria.part,french?'fr':'en');
  const extraAlias=!french?alternativePartQuery(criteria.part,'de'):'';
  if(localAlias)add(localAlias);
  if(extraAlias)add(extraAlias,'Ersatzteil kaufen Deutschland Europa');
  const simplified=normalize(searchTerms(criteria.part)).replace(/\b(?:complet|complete|ensemble|kit|avec|pour|origine|basse|haute)\b/g,' ').replace(/\s+/g,' ').trim();
  if(simplified&&simplified!==normalize(searchTerms(criteria.part)))add(simplified);
 }
 if(reference&&queries.length){
  // Exact identifier query is intentionally shorter: sellers may omit the
  // requested year or use a different wording. Qualification still validates
  // the part, model, reference and requested country independently.
  const short=[technical,searchTerms(criteria.brand),searchTerms(criteria.model),french?'pièce détachée occasion France':'OEM replacement part'].filter(Boolean).join(' ').slice(0,320);
  if(!queries.includes(short))queries.splice(Math.min(2,queries.length),0,short);
 }
 const motuvo=shouldSearchMotuvo(criteria);
 const requests=queries.slice(0,3).map(query=>({query,kind:'generic'}));
 const targetedFrance=franceTargetedRequest(criteria);
 if(targetedFrance)requests.push(targetedFrance); // At most one extra search, in parallel.
 if(motuvo)requests.push({query:motuvoQuery(criteria),kind:'motuvo',domains:['motuvo.eu']});
 const searches=await Promise.allSettled(requests.map(async ({query,kind,domains})=>{
  const response=await fetch('https://api.tavily.com/search',{method:'POST',
   headers:{Authorization:'Bearer '+process.env.TAVILY_API_KEY,'Content-Type':'application/json'},
   body:JSON.stringify({query,search_depth:'basic',auto_parameters:false,topic:'general',
    ...(french?{country:'france'}:{}),
    ...(domains?{include_domains:domains}:{}),max_results:kind==='motuvo'?8:kind==='france'?18:15,include_answer:false,
    include_raw_content:false,include_images:false}),
   signal:AbortSignal.timeout(kind==='generic'?17500:10500)});
  if(!response.ok)throw Error('Recherche Tavily '+response.status);
  const data=await parse(response);
  if(!Array.isArray(data?.results))throw Error('Réponse Tavily invalide');
  return {results:data.results,kind,domains};
 }));
 const successful=searches.filter(x=>x.status==='fulfilled');
 if(!successful.length)throw Error('Les recherches de pièces sont momentanément indisponibles');
 // Dedicated results first; keep their stronger provenance when URLs duplicate.
 const pistes=normalizeSearchBatches(criteria,successful.sort((a,b)=>Number(b.value.kind!=='generic')-Number(a.value.kind!=='generic')));
 if(!pistes.length&&!successful.some(batch=>batch.value.kind==='generic'))throw Error('Les recherches de pièces sont momentanément indisponibles');
 return {pistes,statut:'ok',requêtes:requests.length,
  recherche_france_ciblée:!!targetedFrance,fournisseurs_fr_interroges:targetedFrance?.domains.length||0};
}
const listingKey=u=>u.hostname.toLowerCase().replace(/^www\./,'')+u.pathname.replace(/\/$/,'');
function normalizeSearchBatches(criteria,batches,existing=[]){
 const byLink=new Map(),make=normalize(criteria.brand),model=normalize(criteria.model);
 const seen=new Set(existing.map(o=>secureURL(o.url)).filter(Boolean).map(listingKey));
 const french=isFranceQuery(criteria),motuvo=shouldSearchMotuvo(criteria);
 for(const batch of batches){
  for(const entry of batch.value.results){
   let x=entry;
   let u=secureURL(x.url);if(!u||isRecambiofacilDomain(u))continue;
   if(wrongDocumentedSide(criteria.part,x.title))continue;
   const isMotuvo=isMotuvoDomain(u);
   if(batch.value.kind==='motuvo'&&!isMotuvo)continue;
   if(batch.value.kind==='france'&&!batch.value.domains.includes(u.hostname.toLowerCase().replace(/^www\./,'')))continue;
   if(isMotuvo){
    if(!motuvo)continue;
    u=motuvoListing(u);
    if(!u||!matchesMotuvoRequest(criteria,x.title,x.content,u))continue;
    x={...x,title:String(x.title||'').replace(/\s*[|–—-]?\s*\bMotuvo(?:\.eu)?\b\s*$/i,'').trim()};
   }
   const observedCountry=listingCountry(u.href,x.title,x.content);
   let fromFrance=null;
   if(french){
    const host=u.hostname.toLowerCase(),path=u.pathname.toLowerCase();
    if(/\.(?:de|it|es|be|nl|uk|co\.uk|us|ca|ch|at|pl|pt|cz|jp|cn|au)$/.test(host))continue;
    if(/\/(?:de-de|en-us|en-gb|it-it|es-es|nl-nl)\//.test(path))continue;
    fromFrance=frenchResultSource(u,x.title,x.content,observedCountry);
    if(!fromFrance||frenchListingOppositeSide(criteria.part,x.title))continue;
   }
   const title=normalize(x.title),snippet=normalize(x.content),combined=title+' '+snippet;
   const brandMatch=make.split(' ').filter(z=>z.length>=2).every(z=>(' '+combined+' ').includes(' '+z+' '));
   const modelMatch=model.split(' ').filter(Boolean).every(z=>(' '+combined+' ').includes(' '+z+' '))||model.length>=3&&(' '+combined+' ').includes(' '+model.replace(/ /g,'')+' ');
   const relationship=partRelationship(criteria,x.title,x.content);
   const partMatch=relationship.match;
   const isVehicle=/moteur hs|voiture complete|vehicule complet|voiture occasion|vehicle for sale|car for sale/.test(title)
    ||/\b(?:auto|vehicules?|voitures?)\b/.test(title)&&!partMatch;
   const yearMatch=listingYearStatus(x.title,criteria.year)!=='contradictoire';
   if(!brandMatch||!modelMatch||!partMatch||isVehicle)continue;
   const key=listingKey(u);
   if(seen.has(key)||byLink.has(key))continue;
   const evaluated=evaluateAutoOffer(criteria,{titre:x.title,extrait:x.content,url:u.href});
   if(!evaluated.plausible)continue;
   const preuves=collectAutoEvidence({titre:x.title,extrait:x.content},criteria);
   const country=isMotuvo?{pays:'Lituanie',origine:'Fournisseur basé en Lituanie, lieu de la pièce à confirmer'}:(fromFrance||observedCountry);
   byLink.set(key,{titre:text(x.title,180),intitule_piece:listingPartDesignation(x.title,criteria),
    pays_annonce:country.pays,pays_source:country.origine,composant_seul:relationship.componentOnly,
    equivalence_documentaire:relationship.reason,url:u.href,extrait:text(x.content,350),
    domaine:u.hostname.replace(/^www\./,''),annee_coherente:yearMatch,correspondance:'a_verifier',
    variantes_a_confirmer:evaluated.variante||preuves.erreurs.length>0,risques:[...evaluated.raisons,...preuves.erreurs],
    preuves,prix_eur:preuves.prix_annonce_eur,prix_statut:preuves.prix_statut,
    stock_declare:preuves.disponibilite,stock_confirme:false,oem_verifie:false,source:batch.value.kind==='openai'?'Fiche fournisseur découverte via OpenAI':isMotuvo?'Motuvo':fromFrance?.source?'Tavily / '+fromFrance.source:'Tavily',
    ...(fromFrance?{fiche_fr_identifiee:fromFrance.fiche}:{} )});
  }
 }
 return [...byLink.values()];
}
// Optional separate OEM documentary search, only when the buyer supplied no
// reference and neither the listing nor extracted source pages mentions any.
// One extra basic Tavily search max per non-cached query; no VIN reconstruction.
async function searchOemDocumentation(criteria,offers){
 if(criteria.ref||!process.env.TAVILY_API_KEY)return {statut:'non_necessaire',references:[],recherches:0};
 const sources=offers.flatMap(o=>[
  ...(o.preuves?.references_oem||[]),
  ...(o.preuves_page?.references_oem||[])
 ]);
 if(sources.length)return {statut:'references_deja_citees',references:[],recherches:0};
 const q=['référence OEM constructeur catalogue pièce',criteria.brand,criteria.model,
  criteria.year,criteria.engine,criteria.part,'reference origine numéro pièce'].map(searchTerms).filter(Boolean).join(' ').slice(0,320);
 try{
  const response=await fetch('https://api.tavily.com/search',{
   method:'POST',headers:{Authorization:'Bearer '+process.env.TAVILY_API_KEY,'Content-Type':'application/json'},
   body:JSON.stringify({query:q,search_depth:'basic',topic:'general',max_results:8,
    include_answer:false,include_raw_content:false,include_images:false}),
   signal:AbortSignal.timeout(10000)
  });
  const result=await parse(response);
  if(!response.ok||!Array.isArray(result?.results))return {statut:'indisponible',references:[],recherches:1};
  const refs=new Map();
  for(const entry of result.results){
   const url=secureURL(entry.url);
   if(!url||isFranceQuery(criteria)&&frenchSearchIndexOnly(url)&&!frenchSupplierName(url))continue;
   const page=normalize(String(entry.title||'')+' '+String(entry.content||''));
   const vehicleOk=[criteria.brand,criteria.model].every(v=>normalize(v).split(' ').filter(x=>x.length>=2).every(w=>page.includes(w)));
   const partWords=normalize(criteria.part).split(' ').filter(w=>w.length>=4);
   const partOk=partWords.length&&partWords.some(w=>page.includes(w));
   if(!vehicleOk||!partOk)continue;
   const evidence=collectAutoEvidence({titre:entry.title,extrait:entry.content},criteria);
   for(const candidate of evidence.references_oem){
    const ref=String(candidate.reference||'').trim();
    const key=ref.toUpperCase().replace(/[^A-Z0-9]/g,'');
    if(!key||refs.has(key+'|'+url.hostname))continue;
    refs.set(key+'|'+url.hostname,{reference:ref,type:'Référence documentaire non certifiée',
     titre_source:text(entry.title,140),url:url.href,preuve:candidate.preuve,source:'Tavily catalogue',
     compatibilite_certifiee:false});
   }
  }
  return {statut:'recherche_terminee',references:[...refs.values()].slice(0,18),recherches:1};
 }catch{return {statut:'indisponible',references:[],recherches:1}}
}
// Read at most three original supplier pages using the existing Tavily key.
// Direct page text is stronger evidence than a search snippet, but not a live
// inventory confirmation or a manufacturer-approved fitment decision.
async function enrichSupplierEvidence(offers,criteria){
 const france=isFranceQuery(criteria);
 const targets=offers.filter(o=>o.annee_coherente&&o.preuves?.disponibilite!=='annonce_indisponible'
  &&!frenchSearchIndexOnly(secureURL(o.url))&&(!france||o.fiche_fr_identifiee||
    franceProductSource(secureURL(o.url)))).sort((a,b)=>france?
   Number(!!franceProductSource(secureURL(b.url)))-Number(!!franceProductSource(secureURL(a.url)))+
   Number(!!b.preuves?.reference_client_vue)-Number(!!a.preuves?.reference_client_vue):0).slice(0,france?5:3);
 if(!targets.length||!process.env.TAVILY_API_KEY)return {pistes:offers,extractions:0,statut:'aucune_offre'};
 try{
  const response=await fetch('https://api.tavily.com/extract',{
   method:'POST',headers:{Authorization:'Bearer '+process.env.TAVILY_API_KEY,'Content-Type':'application/json'},
   body:JSON.stringify({urls:targets.map(x=>x.url),extract_depth:'basic',include_images:false,format:'text'}),
   signal:AbortSignal.timeout(12000)
  });
  const result=await parse(response);
  if(!response.ok||!Array.isArray(result?.results))return {pistes:offers,extractions:0,statut:'extraction_indisponible'};
  let extracts=0;
  const byUrl=new Map(result.results.map(x=>[secureURL(x.url)?.href,x]));
  for(const item of targets){
   const raw=String(byUrl.get(item.url)?.raw_content||'').slice(0,50000);
   if(raw.length<150)continue;
   const cleaned=raw.replace(/\s+/g,' ');
   // Require the same model and brand in source content; some domains redirect
   // sold listings to category/home pages that no longer describe the offer.
   const body=normalize(cleaned);
   const ok=[criteria.brand,criteria.model].every(v=>normalize(v).split(' ').filter(x=>x.length>=2).every(w=>body.includes(w)));
   if(!ok)continue;
   // Only the top of the vendor page, not its unrelated footer/recommendations.
   // The heading is usually after large navigation menus. Only use a product
   // section found by its own title, not a random footer or related offer.
   const heading=cleaned.toLowerCase().indexOf(String(item.titre).toLowerCase());
   if(france&&heading<0)continue;
   const excerpt=france?cleaned.slice(heading,heading+2200):cleaned.slice(0,3800);
   const pageEvidence=collectAutoEvidence({titre:item.titre,extrait:excerpt},criteria);
   item.preuves_page={
    extrait_consulte:true,verification_le:new Date().toISOString(),
    prix_annonce_eur:pageEvidence.prix_annonce_eur,
    prix_statut:pageEvidence.prix_statut,
    disponibilite_declaree:pageEvidence.disponibilite,
    references_oem:pageEvidence.references_oem.slice(0,6),
    erreurs:pageEvidence.erreurs,
    confirmation_stock_reel:false,
    confirmation_oem_constructeur:false
   };
   item.preuves.port=mergeDeliveryEvidence(item.preuves.port,pageEvidence.port);
   if(france&&heading>=0)item.preuves.port=attachFranceOrigin(item.preuves.port,secureURL(item.url),excerpt);

   // Keep provenance and conflicting observations for the reviewer.
   if(item.preuves.prix_annonce_eur===null&&pageEvidence.prix_annonce_eur!==null){
     item.prix_eur=pageEvidence.prix_annonce_eur;
     item.prix_statut='prix_page_fournisseur_a_reconfirmer';
   }else if(item.preuves.prix_annonce_eur!==null&&pageEvidence.prix_annonce_eur!==null
     &&item.preuves.prix_annonce_eur!==pageEvidence.prix_annonce_eur){
     item.prix_eur=null;
     item.prix_statut='prix_contradictoires';
     item.risques.push('Prix différent entre extrait de recherche et page fournisseur');
   }
   if(pageEvidence.disponibilite==='annonce_indisponible'){
     item.stock_declare='annonce_indisponible';
     item.risques.push('Page fournisseur : produit indisponible');
   }else if(pageEvidence.disponibilite==='stock_declare_par_la_page'){
     item.stock_declare='stock_declare_par_page_fournisseur';
   }
   // Documentary signals do not authorize billing or confirm physical inventory.
   extracts++;
  }
  return {pistes:offers,extractions:extracts,statut:extracts?'pages_consultees':'aucune_page_exploitable'};
 }catch{return {pistes:offers,extractions:0,statut:'extraction_indisponible'}}
}

function rateCandidates(criteria,pistes){
 const strictOem=requiresExactOem(criteria);
 for(const candidate of pistes){
  if(isFranceQuery(criteria))candidate.preuves.port=attachFranceOrigin(candidate.preuves.port,secureURL(candidate.url),candidate.titre+' '+candidate.extrait);
  if(strictOem)candidate.oem_exact_annonce=candidate.oem_fiche_francaise||exactListedOem(criteria,candidate);
  const rating=scoreAutoResult(criteria,candidate);
  candidate.pertinence_etoiles=rating.etoiles;
  candidate.pertinence_label=rating.raison;
  candidate.points_a_verifier=rating.points_a_verifier||[];
  const codeBox=gearboxEvidence(criteria,candidate.titre,candidate.extrait);
  if(codeBox==='non_demontre'){
   candidate.pertinence_etoiles=Math.min(candidate.pertinence_etoiles,2);
   candidate.pertinence_label='Code de boîte non confirmé dans l’annonce';
   candidate.points_a_verifier.unshift('Le code de boîte demandé doit figurer dans l’annonce');
  }else if(codeBox==='code_exact'&&candidate.annee_coherente&&candidate.stock_declare!=='annonce_indisponible'&&
    !criteria.engine&&candidate.pertinence_etoiles>=3&&sideExplicitlyDocumented(criteria.part,candidate.titre)&&
    !candidate.risques.some(v=>/différent|contradictoire|indisponible/i.test(v))){
   candidate.pertinence_etoiles=Math.max(candidate.pertinence_etoiles,4);
   candidate.pertinence_label='Code de boîte exact et véhicule documenté';
  }
  if(isFranceQuery(criteria)&&candidate.fiche_stock_compatibilite_fr===true&&candidate.annee_coherente&&
    candidate.pertinence_etoiles===3&&candidate.preuves?.port?.dispatchFrance===true&&
    candidate.stock_declare==='stock_declare_par_page_fournisseur'&&candidate.composant_seul!==true&&
    (!strictOem||candidate.oem_exact_annonce)&&
    !candidate.risques.some(v=>/différent|contradictoire|indisponible/i.test(v))){
   candidate.pertinence_etoiles=4;
   candidate.pertinence_label='Modèle, période, côté et disponibilité indiqués sur la fiche';
  }
  // A French seller or delivery TO France does not prove dispatch FROM France.
  if(isFranceQuery(criteria)&&!candidate.preuves?.port?.dispatchFrance){
   candidate.pertinence_etoiles=Math.min(candidate.pertinence_etoiles,3);
   candidate.pertinence_label='Lieu d’expédition non confirmé en France';
   candidate.points_a_verifier.unshift('Départ de France non établi : piste non facturable en formule France');
  }
 }
}
const pertinent=(criteria,offer,strict=requiresExactOem(criteria))=>offer.annee_coherente&&offer.stock_declare!=='annonce_indisponible'&&
 (!isFranceQuery(criteria)||offer.preuves?.port?.dispatchFrance)&&(!strict||offer.oem_exact_annonce)&&
 gearboxEvidence(criteria,offer.titre,offer.extrait)!=='non_demontre';
const minRating=criteria=>isFranceQuery(criteria)?4:3;
const selectable=(criteria,offer,strict)=>pertinent(criteria,offer,strict)&&Number(offer.pertinence_etoiles)>=minRating(criteria);
// Unique moteur Mécascope 2.0 : partagé entre recherches publiques et vérifications admin.
export async function computeAutoReport(criteria,{context,deadline=Date.now()+41000}={}){
 const result=await searchTavily(criteria);
 if(result.statut!=='ok')throw Error('Connecteur Tavily non configuré');
 // Les vérifications sont indépendantes : leur parallélisation évite un timeout Vercel
 // avant la sauvegarde de la recherche.
 const [pageReview,oemDocument]=await Promise.all([
  enrichSupplierEvidence(result.pistes,criteria),
  searchOemDocumentation(criteria,result.pistes)
 ]);
 const [productRecords,mxRecords]=await Promise.all([
  inspectCarecoFrance(result.pistes,criteria),inspectMxQuadFrance(result.pistes,criteria)
 ]);
 const strictOem=requiresExactOem(criteria);
 rateCandidates(criteria,result.pistes);
 let openai=null;
 if(openAIAvailable(context)){
  if(result.pistes.some(p=>selectable(criteria,p,strictOem))){
   openai={statut:'evite_resultat_admissible',appels:0,fiches:0};
  }else if(deadline-Date.now()<7500){
   openai={statut:'evite_delai',appels:0,fiches:0};
  }else{
   const supplement=await searchOpenAIWeb(criteria,context,{deadline});
   openai={statut:supplement.statut,appels:supplement.requetes,fiches:supplement.results.length};
   if(supplement.results.length){
    const checked=normalizeSearchBatches(criteria,[{value:{kind:'openai',results:supplement.results}}],result.pistes);
    rateCandidates(criteria,checked);
    result.pistes.push(...checked);
   }
  }
 }
 result.pistes.sort((a,b)=>(b.pertinence_etoiles||0)-(a.pertinence_etoiles||0)||
   Number(!!b.oem_exact_annonce)-Number(!!a.oem_exact_annonce)||
   Number(b.stock_declare?.startsWith('stock_declare'))-Number(a.stock_declare?.startsWith('stock_declare')));

 result.pistes=diversifyEqualRatings(result.pistes);
 const relevant=result.pistes.filter(x=>pertinent(criteria,x,strictOem));
 const preuveBilan=summarizeAutoEvidence(result.pistes,criteria);
 preuveBilan.pages_fournisseurs_consultees=pageReview.extractions;
 preuveBilan.fiches_structurees_careco=productRecords;
 preuveBilan.fiches_structurees_mxquad=mxRecords;
 preuveBilan.extraction_fournisseurs_statut=pageReview.statut;
 preuveBilan.recherche_documentaire_oem=oemDocument.statut;
 preuveBilan.catalogues_interroges=oemDocument.recherches;
 preuveBilan.referents_documentaires=oemDocument.references;
 const hasVariantRisk=result.pistes.some(x=>x.variantes_a_confirmer)||!criteria.ref||!criteria.engine||preuveBilan.references_oem_citees.length>1||new Set(oemDocument.references.map(x=>x.reference)).size>1;
 const matches=relevant.length;
 const inFrance=isFranceQuery(criteria);
 const unlockable=relevant.filter(p=>Number(p.pertinence_etoiles)>=minRating(criteria)).slice(0,inFrance?3:10);
 const domainsUnlockable=new Set(unlockable.map(merchantGroup).filter(Boolean)).size;
 const report={pistes:result.pistes,nombre_cibles:matches,preuves_automatiques:preuveBilan,verification_automatique:'documentaire_uniquement',
  appels_api:{tavily_recherche:result.requêtes,tavily_extraction:pageReview.statut==='aucune_offre'?0:1,tavily_oem:oemDocument.recherches||0,
   tavily_france_ciblee:result.recherche_france_ciblée?1:0,...(openai?{openai_web:openai.appels}:{})},
  ...(openai?{recherche_openai:{revision:'openai-secours-v1',statut:openai.statut,fiches_verifiees:openai.fiches,
   pistes_ajoutees:result.pistes.filter(p=>p.source==='Fiche fournisseur découverte via OpenAI').length,
   liens_admissibles:unlockable.filter(p=>p.source==='Fiche fournisseur découverte via OpenAI').length}}:{}),
  // Ce marqueur active le garde-fou SQL OEM à l'aperçu et au paiement.
  moteur_revision:'auto2-oem-exact-v1',
  ...(isFranceQuery(criteria)?{couverture_france_revision:'fournisseurs-fr-v1',expedition_france_revision:'port-fr-v4',correspondance_revision:'affinage-v4'}:{}),
  variantes_a_confirmer:hasVariantRisk,
  prix_min_eur:null,prix_max_eur:null,formule_automatique:autoPricingFromConfirmedPiecePrice(null),
  offres_humaines:{recherche_difficile_eur:HUMAN_PRICE_PLANS.recherche_humaine.prix_centimes/100,investigation_expert_eur:HUMAN_PRICE_PLANS.investigation_expert.prix_centimes/100},
  paiement_disponible:false,
  sources:[{nom:'Tavily',nombre:result.pistes.length,sites_distincts_retenus:domainsUnlockable}],
  message:matches
   ?(strictOem?'La référence est mentionnée dans les annonces retenues. Stock, prix et montage restent à confirmer auprès du vendeur.':hasVariantRisk?'Des pistes existent et des références possibles ont été relevées. La motorisation/OEM doit être confirmée avant une proposition.':'Des prix ou disponibilités peuvent apparaître dans les annonces. Compatibilité, prix et stock restent à confirmer avant paiement.')
   :strictOem?'Aucune annonce admissible ne mentionne clairement la référence OEM exacte. Aucun paiement demandé.':
    isFranceQuery(criteria)&&result.pistes.length?'Des pistes existent, mais aucune ne réunit les preuves requises de compatibilité et de départ de France. Aucun paiement demandé. Si vous avez la référence OEM ou le code moteur, modifiez les critères pour relancer.':'Aucune offre suffisamment pertinente détectée. Aucun paiement demandé.'};
 return report;
}
export default async function handler(req,res){
 const deadline=Date.now()+41000;
 res.setHeader('Cache-Control','private,no-store');
 if(req.method!=='POST')return reply(res,405,'Méthode non autorisée');
 const adminEngine=req.body?.action==='admin-engine-search';
 if(!adminEngine&&!originOk(req))return reply(res,403,'Origine non autorisée');
 const base=String(process.env.SUPABASE_URL||'').replace(/\/$/,''),
   pub=process.env.SUPABASE_PUBLISHABLE_KEY,admin=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!base||!pub||!admin)return reply(res,503,'Service de recherche non configuré');

 // Appel serveur-à-serveur depuis l'administration, autorisé uniquement si
 // le JWT administrateur peut lire le dossier via la RPC sécurisée.
 if(adminEngine){
  const bearer=String(req.headers.authorization||'').match(/^Bearer (.+)$/i)?.[1]||'';
  const dossier=String(req.body?.id||'');
  if(!bearer||!validUUID.test(dossier))return reply(res,401,'Accès administrateur requis');
  try{
   const r=await fetch(base+'/rest/v1/rpc/meca_admin_contexte_piece',{
    method:'POST',headers:{apikey:pub,Authorization:'Bearer '+bearer,'Content-Type':'application/json'},
    body:JSON.stringify({p_type:'particulier',p_dossier:dossier}),signal:AbortSignal.timeout(10000)
   });
   const context=await parse(r);
   if(!r.ok||!context?.details||typeof context.details!=='object')return reply(res,403,'Dossier non autorisé');
   const d=context.details;
   const franceOnly=[d.searchZone,d.zone,d.formule_voulue].some(v=>['france','990'].includes(v));
   const criteria={
    vehicleType:text(d.vehicleType||'automobile',20),brand:text(d.brand,75),model:text(d.model,90),
    year:text(d.year,4),part:text(d.part,140),engine:text(d.engine,120),
    gearbox:text(d.gearbox,100),gearbox_ref:text(d.gearbox_ref,100),fuel:text(d.fuel,40),
    ref:text(d.ref,75),vin:text(d.vin||d.VIN||d.vehicleVin,17),zone:franceOnly?'france':'monde',
    trim:text(d.trim,120),colourType:text(d.colourType,40),colourCode:text(d.colourCode,40),
    description_precise:text(d.description_precise||d.notes,1800),
    formule_voulue:franceOnly?'990':'1990',acceptCompatible:d.acceptCompatible==='oui'?'oui':'non'
   };
   if(!criteria.brand||!criteria.model||!criteria.part)return reply(res,400,'Marque, modèle et pièce nécessaires');
   const report=await computeAutoReport(criteria,{context:'admin',deadline});
   return res.status(200).json({moteur:'mecascope-auto2',revision:report.moteur_revision,
    criteres:criteria,resultats:report});
  }catch(e){return reply(res,503,'Moteur commun indisponible : '+String(e.message||'erreur').slice(0,120))}
 }
 const access=findToken(req.headers.cookie);
 if(!access)return reply(res,401,'Connectez-vous à votre compte particulier pour rechercher une pièce.');
 const headers={apikey:pub,Authorization:'Bearer '+access,'Content-Type':'application/json'};
 const userResponse=await fetch(base+'/auth/v1/user',{headers:{apikey:pub,Authorization:'Bearer '+access},signal:AbortSignal.timeout(8000)}).catch(()=>null);
 if(!userResponse?.ok)return reply(res,401,'Session expirée : reconnectez-vous');
 const user=await parse(userResponse);
 const guestSession=user?.is_anonymous===true||user?.app_metadata?.meca_auto_guest===true;
 if(!user?.id||(!guestSession&&(!user.email_confirmed_at||user.user_metadata?.profil!=='particulier')))return reply(res,403,'Session de recherche non valide');
 const rpc=async(name,args)=>{
  const response=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
  const body=await parse(response);
  if(!response.ok)throw Object.assign(Error(body?.message||'Recherche indisponible'),{status:response.status});
  return body;
 };
 const serviceHeaders={apikey:admin,'Content-Type':'application/json',...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})};
 // Les comptes techniques ont une adresse interne qui ne doit pas recevoir
 // le reçu. Réutiliser la vraie adresse de suivi enregistrée, sinon Stripe la demande.
 const humanCheckoutEmail=async()=>{
  let email=user.email;
  if(guestSession){
   const lookup=await fetch(base+'/rest/v1/meca_auto_visiteurs?utilisateur=eq.'+encodeURIComponent(user.id)+'&select=email&limit=1',
    {headers:serviceHeaders,signal:AbortSignal.timeout(8000)}).catch(()=>null);
   const rows=lookup?.ok?await parse(lookup):null;
   email=Array.isArray(rows)?rows[0]?.email:null;
  }
  email=text(email,254);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!/@sessions\.mecascope\.fr$/i.test(email)?email:'';
 };
 const conditionalCheckoutState=async(prepared,kind,humanId)=>{
  const previous=await fetch('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(prepared.stripe_session_id),{
   headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY},signal:AbortSignal.timeout(10000)
  }).catch(()=>null);
  const state=classifyConditionalCheckout(previous?.ok?await parse(previous):null,prepared,kind,humanId,user.id);
  if(state.state!=='expired')return state;
  const reset=await fetch(base+'/rest/v1/rpc/meca_human_reinitialiser_session_expiree',{
   method:'POST',headers:serviceHeaders,body:JSON.stringify({p_service:kind,p_commande:prepared.commande_id,
    p_utilisateur:user.id,p_session:prepared.stripe_session_id}),signal:AbortSignal.timeout(10000)
  }).catch(()=>null);
  return reset?.ok&&await parse(reset)===true?{state:'renew'}:{state:'invalid'};
 };
 const publicPreview=async (p,criteria)=>{
  let pistes=[];
  try{const data=await rpc('meca_auto_apercu_pistes',{p_id:p.id});pistes=Array.isArray(data)?data:[];}catch{}
  const eligible=Array.isArray(p?.annonces_eligibles)?p.annonces_eligibles.map((x,i)=>({
    id:x.id,titre:'Annonce retenue n°'+(i+1),
    etoiles:x.etoiles,correspondance:x.correspondance,
    points_a_verifier:x.points_a_verifier,stock_verifie_le:x.stock_verifie_le
   })):[];
   return {...p,annonces_eligibles:eligible,pistes_masquees:pistes,catalogue_externe:p?.statut==='terminee'?recambiofacilCatalogue(criteria||{ref:p?.reference_stricte,vehicleType:p?.type_vehicule,zone:Number(p?.prix_prestation_eur)===9.9?'monde':'france'}):null,paiement_disponible:!!(p?.paiement_documentaire&&p?.selection_complete&&process.env.MECASCOPE_AUTO_PAYMENTS_ENABLED==='true'&&process.env.MECASCOPE_ENABLE_LIVE_BILLING==='true')};
 };
 const vehicleTypes=['automobile','moto','scooter','quad','agricole','collection'];
 const currentYear=new Date().getUTCFullYear();
 const validateCriteria=(c,{zoneRequired=true}={})=>{
  if(!vehicleTypes.includes(c.vehicleType))return 'Sélectionnez une catégorie de véhicule valide.';
  if(!c.brand||c.brand.length<2)return 'Renseignez la marque du véhicule (au moins 2 caractères).';
  if(!c.model)return 'Renseignez le modèle du véhicule.';
  if(!c.part||c.part.length<3)return 'Décrivez la pièce recherchée (au moins 3 caractères).';
  const minimumYear=c.vehicleType==='collection'?1886:1900;
  if(c.year&&(!/^\d{4}$/.test(c.year)||Number(c.year)<minimumYear||Number(c.year)>currentYear))
   return 'Année incorrecte : indiquez une année entre '+minimumYear+' et '+currentYear+', ou laissez ce champ vide.';
  if(c.vin&&!/^[A-HJ-NPR-Z0-9]{17}$/.test(c.vin.toUpperCase()))
   return 'Le VIN doit comporter exactement 17 caractères valides (sans I, O ni Q).';
  if(zoneRequired&&!['france','europe','monde'].includes(c.zone))
   return 'La zone de recherche est déterminée par votre formule : France ou Monde.';
  return '';
 };
 const operation=text(req.body?.action||'search',40);
 if(operation==='hold-session')return res.json({ok:true});
 if(operation==='human-hold-preview'){
  const web=text(req.body?.id,40);
  if(!validHoldId(web))return reply(res,400,'Recherche non reconnue');
  try{return res.json(await rpc('meca_human_empreinte_apercu',{p_recherche:web}));}
  catch(e){return reply(res,e.status===403?403:503,'Impossible de vérifier la déduction web. Réessayez avant de valider.');}
 }
 if(operation==='human-hold'){
  if(process.env.MECASCOPE_HUMAN_PAYMENTS_ENABLED!=='true'||process.env.MECASCOPE_ENABLE_LIVE_BILLING!=='true'
    ||!process.env.STRIPE_WEBHOOK_SECRET||!/^sk_live_/.test(process.env.STRIPE_SECRET_KEY||''))
   return reply(res,503,'Empreinte bancaire momentanément indisponible : la recherche humaine ne démarre pas.');
  const input=req.body||{};
  const form=normalizeHumanHold(input);
  if(form.error)return reply(res,400,form.error);
  const web=input.id||null;
  if(web!==null&&!validHoldId(web))return reply(res,400,'Recherche web non reconnue.');
  if(web===null){
   const lengths={vehicleType:20,brand:75,model:90,year:4,engine:120,trim:150,vin:17,registration:35,gearbox:100,
    fuel:40,gearbox_ref:100,ref:75,part:140,colourCode:40,colourType:40};
   const criteria=Object.fromEntries(Object.entries(lengths).map(([field,max])=>[field,text(input[field],max)]));
   criteria.vehicleType=criteria.vehicleType||'automobile';
   criteria.vin=criteria.vin.replace(/\s+/g,'').toUpperCase();
   criteria.description_precise=text(input.description_precise||input.notes,1800);
   criteria.notes=criteria.description_precise;
   criteria.acceptCompatible=input.acceptCompatible==='oui'?'oui':'non';
   criteria.photoCount=0;
   const invalid=validateCriteria(criteria,{zoneRequired:false});
   if(invalid)return reply(res,400,invalid);
   form.criteres=criteria;
  }
  const secret=process.env.STRIPE_WEBHOOK_SECRET;
  const id=humanDossierId(secret,user.id,input.nonce);
  const token=holdToken(secret,id);
  try{
   const r=await fetch(base+'/rest/v1/rpc/meca_human_empreinte_deposer',{method:'POST',headers:serviceHeaders,
    body:JSON.stringify({p_user:user.id,p_id:id,p_token_hash:holdTokenHash(token),p_input:form,p_web:web}),signal:AbortSignal.timeout(10000)});
   const saved=await parse(r);
   if(!r.ok||!validHoldId(saved?.id)){
    const msg=r.status===400?text(saved?.message,220):'Impossible de préparer le dossier avec empreinte.';
    return reply(res,r.status===400?400:r.status===403?403:503,msg||'Paramètres du dossier à vérifier.');
   }
   return res.json({id:saved.id,reference:saved.reference,reprise:saved.reprise===true,
    mission:'/mission.html?t='+holdToken(secret,saved.id)+'&nouvelle=empreinte'});
  }catch{return reply(res,503,'Impossible de préparer l’empreinte. Aucun débit effectué.');}
 }
 // No new human order may be started in the former no-hold checkout flow.
 if(['human-direct','human-select'].includes(operation))
  return reply(res,409,'Les nouvelles recherches humaines demandent une empreinte avant leur démarrage. Actualisez la page.');
 // Les visiteurs avec session authentifiée peuvent déposer les recherches humaines et réclamations.
 if(operation==='claim-submit'){
  const id=text(req.body?.id,40),type=text(req.body?.type_demande,35),
    reason=text(req.body?.explication,3000),details=text(req.body?.details,3000),
    oem=text(req.body?.oem_complementaire,75),vin=text(req.body?.vin_complementaire,17).toUpperCase();
  if(!validUUID.test(id)||!['remboursement_commercial','credit_humain','droit_consommateur'].includes(type)
     ||reason.length<(type==='droit_consommateur'?8:35)||(vin&&!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin))){
   return reply(res,400,'Renseignez le motif, le dossier et la référence éventuelle.');
  }
  try{
   return res.json({demande:await rpc('meca_auto_soumettre_reclamation',{
    p_recherche:id,p_type:type,p_explication:reason,p_details:details,
    p_reference_sup:oem,p_vin_sup:vin
   })});
  }catch(e){return reply(res,e.status===403?403:409,String(e.message||'Demande impossible').slice(0,350))}
 }
 if(operation==='claim-status'){
  const id=text(req.body?.id,40);
  if(!validUUID.test(id))return reply(res,400,'Dossier invalide');
  try{return res.json({demandes:await rpc('meca_auto_mes_reclamations',{p_recherche:id})})}
  catch(e){return reply(res,e.status===403?403:503,'Impossible de retrouver les demandes')}
 }
 if(operation==='auto-select-links'){
  const id=text(req.body?.id,40),ids=req.body?.ids;
  if(!validUUID.test(id)||!Array.isArray(ids)||ids.length<1||ids.length>3||!ids.every(x=>typeof x==='string'&&validUUID.test(x)))
    return reply(res,400,'Choisissez jusqu’à 3 annonces vérifiées.');
  try{
   const selection=await rpc('meca_auto_choisir_liens',{p_recherche:id,p_ids:ids});
   return res.json({selection});
  }catch(e){return reply(res,e.status===403?403:409,String(e.message||'Sélection indisponible').slice(0,170))}
 }
 // Panier web : recherches complémentaires sur le même véhicule, +3 € seulement si un lien admissible existe.
 if(['cart-add','cart-remove','cart-status'].includes(operation)){
  const parent=text(req.body?.parent,40),extra=text(req.body?.extra,40);
  if(!validUUID.test(parent))return reply(res,400,'Recherche principale invalide.');
  if(operation!=='cart-status'&&!validUUID.test(extra))return reply(res,400,'Recherche complémentaire invalide.');
  try{
   const method=operation==='cart-add'?'meca_auto_panier_ajouter':operation==='cart-remove'?'meca_auto_panier_supprimer':'meca_auto_panier_etat';
   const args=operation==='cart-status'?{p_parent:parent}:{p_parent:parent,p_complement:extra};
   return res.json({panier:await rpc(method,args)});
  }catch(e){return reply(res,e.status===403?403:409,String(e.message||'Panier momentanément indisponible').slice(0,200))}
 }
 if(operation==='human-delivery-option'){
  const id=text(req.body?.id,40);
  if(!validUUID.test(id)||typeof req.body?.souhaite!=='boolean')return reply(res,400,'Choix de livraison invalide');
  try{
   const saved=await rpc('meca_auto_souhait_livraison',{p_recherche:id,p_souhaite:req.body.souhaite});
   if(saved!==true)return reply(res,409,'Le dossier humain doit être créé avant de pouvoir enregistrer cette option');
   return res.json({enregistre:true,devis_separe:true,paiement_automatique:false});
  }catch(e){return reply(res,e.status===403?403:503,'Impossible d’enregistrer le choix de gestion de livraison')}
 }
 if(operation==='human-express-status'){
  const id=text(req.body?.id,40);
  if(!validUUID.test(id))return reply(res,400,'Dossier invalide');
  try{const express=await rpc('meca_express_statut_client',{p_recherche:id});return res.json({express:express?
   {...express,paiement_disponible:express.paiement_possible&&process.env.MECASCOPE_EXPRESS_PAYMENTS_ENABLED==='true'&&process.env.MECASCOPE_ENABLE_LIVE_BILLING==='true'}:null})}
  catch(e){return reply(res,e.status===403?403:503,'Impossible de consulter votre option Express')}
 }
 if(operation==='human-express-checkout'){
  if(process.env.MECASCOPE_EXPRESS_PAYMENTS_ENABLED!=='true'
    ||process.env.MECASCOPE_ENABLE_LIVE_BILLING!=='true'
    ||!/^sk_live_/.test(process.env.STRIPE_SECRET_KEY||'')){
    return reply(res,503,'Le paiement Express sécurisé est en préparation. Aucun débit possible actuellement.');
  }
  const id=text(req.body?.id,40);
  if(!validUUID.test(id))return reply(res,400,'Dossier invalide');
  const current=await rpc('meca_auto_statut_recherche_humaine',{p_recherche:id});
  if(!current?.id||!['24h','48h'].includes(current.express_option)
    ||current.statut==='piece_trouvee')return reply(res,409,'Option Express non éligible sur ce dossier');
  const headers={apikey:admin,'Content-Type':'application/json',...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})};
  const serverRpc=async(name,args)=>{
   const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers,
    body:JSON.stringify(args),signal:AbortSignal.timeout(11000)});
   const value=await parse(r);
   if(!r.ok)throw Error('Paiement Express indisponible');
   return value;
  };
  let prepared;
  try{prepared=await serverRpc('meca_express_preparer_commande',{p_human:current.id,p_user:user.id})}
  catch{return reply(res,409,'L’option Express doit être revalidée par Mécascope')}
  if(prepared.deja_paye)return res.json({deja_paye:true,id});
  if(![2000,5000].includes(prepared.montant_centimes))return reply(res,409,'Montant Express incorrect');
  if(prepared.stripe_session_id){
   const state=await conditionalCheckoutState(prepared,'mecascope_express_2',current.id);
   if(state.state==='open')return res.json({checkout_url:state.url,reprise:true});
   if(state.state==='pending')return reply(res,409,'Paiement reçu ou en cours de vérification. Aucun nouveau paiement lancé.');
   if(state.state!=='renew')return reply(res,409,'La session précédente n’a pas pu être vérifiée. Aucun nouveau paiement lancé.');
   const renewRevision=Number(prepared.checkout_revision||0)+1;
   try{prepared=await serverRpc('meca_express_preparer_commande',{p_human:current.id,p_user:user.id});}
   catch{return reply(res,409,'Le dossier doit être revalidé avant la reprise du paiement.');}
   if(prepared?.deja_paye)return res.json({deja_paye:true,id});
   if(prepared?.stripe_session_id||prepared?.checkout_revision!==renewRevision)
    return reply(res,409,'La session a changé. Réessayez pour reprendre le paiement.');
  }
  const checkoutEmail=await humanCheckoutEmail();
  const form=new URLSearchParams({
   mode:'payment','allowed_payment_method_types[0]':'card',
   'line_items[0][price_data][currency]':'eur',
   'line_items[0][price_data][unit_amount]':String(prepared.montant_centimes),
   'line_items[0][price_data][product_data][name]':'Mécascope 2.0 — Supplément Express '+current.express_option,
   'line_items[0][quantity]':'1',
   'metadata[service]':'mecascope_express_2',
   'metadata[commande_id]':prepared.commande_id,
   'metadata[recherche_humaine_id]':current.id,
   'metadata[utilisateur]':user.id,
   'metadata[montant_centimes]':String(prepared.montant_centimes),
   'payment_intent_data[metadata][service]':'mecascope_express_2',
   'payment_intent_data[metadata][commande_id]':prepared.commande_id,
   ...(checkoutEmail?{customer_email:checkoutEmail}:{}),
   'success_url':'https://'+req.headers.host+'/recherche-automatique.html?paiement=express-retour&id='+encodeURIComponent(id),
   'cancel_url':'https://'+req.headers.host+'/recherche-automatique.html?paiement=express-annule&id='+encodeURIComponent(id)
  });
  const sr=await fetch('https://api.stripe.com/v1/checkout/sessions',{
   method:'POST',headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY,
    'Content-Type':'application/x-www-form-urlencoded',
    'Idempotency-Key':'meca-express-3-'+prepared.commande_id+'-'+(prepared.checkout_revision||0)},
   body:form,signal:AbortSignal.timeout(18000)
  }).catch(()=>null);
  const session=sr?await parse(sr):null;
  if(!sr?.ok||!/^cs_live_/.test(session?.id||'')||!checkoutUrl(session?.url)){
   return reply(res,503,'Paiement Express momentanément indisponible');
  }
  let attached;
  try{attached=await serverRpc('meca_express_attacher_session',{
   p_commande:prepared.commande_id,p_user:user.id,p_session:session.id})}
  catch{return reply(res,503,'Session Express non sécurisée')}
  if(attached!==true)return reply(res,503,'Session Express non sécurisée');
  return res.json({checkout_url:session.url});
 }
 if(operation==='human-unlock'){
  const id=text(req.body?.id,40);
  if(!validUUID.test(id))return reply(res,400,'Recherche non reconnue');
  try{return res.json({resultats:await rpc('meca_human_offre_debloquee',{p_recherche:id})})}
  catch(e){return reply(res,e.status===403?403:503,'Impossible de consulter l’offre')}
 }
 if(operation==='human-checkout'){
  if(process.env.MECASCOPE_HUMAN_PAYMENTS_ENABLED!=='true'
   ||process.env.MECASCOPE_ENABLE_LIVE_BILLING!=='true'
   ||!/^sk_live_/.test(process.env.STRIPE_SECRET_KEY||'')){
   return reply(res,503,'Le paiement conditionnel est en préparation. Aucun débit possible actuellement.');
  }
  const id=text(req.body?.id,40);
  if(!validUUID.test(id))return reply(res,400,'Recherche non reconnue');
  let human;
  try{human=await rpc('meca_auto_statut_recherche_humaine',{p_recherche:id})}
  catch{return reply(res,403,'Recherche humaine non accessible')}
  if(!human?.id||!human.resultat_valide||human.statut!=='piece_trouvee')return reply(res,409,'Aucune pièce conforme et disponible confirmée pour votre recherche humaine');
  if(human.paiement_confirme===true)return res.json({deja_paye:true,id});
  const adminHeaders={apikey:admin,'Content-Type':'application/json',...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})};
  const serverRpc=async(name,args)=>{
   const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:adminHeaders,
    body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
   const body=await parse(r);
   if(!r.ok)throw Error('Enregistrement bancaire indisponible');
   return body;
  };
  let prepared;
  try{prepared=await serverRpc('meca_human_preparer_commande',{p_human:human.id,p_utilisateur:user.id})}
  catch{return reply(res,409,'Le résultat doit être vérifié à nouveau avant toute demande de paiement')}
  if(prepared.deja_paye)return res.json({deja_paye:true,id});
  let price=Number(prepared.montant_centimes);
  if(!isHumanPaymentAmount(price))return reply(res,409,'Montant de prestation incorrect');
  if(prepared.stripe_session_id){
   const state=await conditionalCheckoutState(prepared,'mecascope_human_2',human.id);
   if(state.state==='open')return res.json({checkout_url:state.url,reprise:true});
   if(state.state==='pending')return reply(res,409,'Paiement reçu ou en cours de vérification. Aucun nouveau paiement lancé.');
   if(state.state!=='renew')return reply(res,409,'La session précédente n’a pas pu être vérifiée. Aucun nouveau paiement lancé.');
   const renewRevision=Number(prepared.checkout_revision||0)+1;
   try{prepared=await serverRpc('meca_human_preparer_commande',{p_human:human.id,p_utilisateur:user.id});}
   catch{return reply(res,409,'Le dossier doit être revalidé avant la reprise du paiement.');}
   if(prepared?.deja_paye)return res.json({deja_paye:true,id});
   if(prepared?.stripe_session_id||prepared?.checkout_revision!==renewRevision)
    return reply(res,409,'La session a changé. Réessayez pour reprendre le paiement.');
  }
  price=Number(prepared.montant_centimes);
  if(!isHumanPaymentAmount(price))return reply(res,409,'Montant de prestation incorrect');
  const checkoutEmail=await humanCheckoutEmail();
  const form=new URLSearchParams({
    mode:'payment','allowed_payment_method_types[0]':'card',
    'line_items[0][price_data][currency]':'eur',
    'line_items[0][price_data][unit_amount]':String(price),
    'line_items[0][price_data][product_data][name]':'Mécascope 2.0 — recherche humaine réussie',
    'line_items[0][quantity]':'1',
    'metadata[service]':'mecascope_human_2',
    'metadata[commande_id]':prepared.commande_id,
    'metadata[recherche_humaine_id]':human.id,
    'metadata[utilisateur]':user.id,
    'metadata[montant_centimes]':String(price),
    'payment_intent_data[metadata][service]':'mecascope_human_2',
    'payment_intent_data[metadata][commande_id]':prepared.commande_id,
    'payment_intent_data[metadata][montant_centimes]':String(price),
    ...(checkoutEmail?{customer_email:checkoutEmail}:{}),
    'success_url':'https://'+req.headers.host+'/recherche-automatique.html?paiement=humain-retour&id='+encodeURIComponent(id),
    'cancel_url':'https://'+req.headers.host+'/recherche-automatique.html?paiement=humain-annule&id='+encodeURIComponent(id)
  });
  const stripeResp=await fetch('https://api.stripe.com/v1/checkout/sessions',{
   method:'POST',headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY,
    'Content-Type':'application/x-www-form-urlencoded',
    'Idempotency-Key':'meca-human-3-'+prepared.commande_id+'-'+(prepared.checkout_revision||0)+'-'+price},
   body:form,signal:AbortSignal.timeout(18000)
  }).catch(()=>null);
  const session=stripeResp?await parse(stripeResp):null;
  if(!stripeResp?.ok||!/^cs_live_/.test(session?.id||'')||!checkoutUrl(session?.url)){
   return reply(res,503,'Paiement momentanément indisponible. Aucun résultat débloqué.');
  }
  let attached;
  try{attached=await serverRpc('meca_human_attacher_session',{
   p_commande:prepared.commande_id,p_utilisateur:user.id,p_session:session.id})}
  catch{return reply(res,503,'Session Stripe non sécurisée. Aucun accès débloqué.')}
  if(attached!==true)return reply(res,503,'Session Stripe non sécurisée.');
  return res.json({checkout_url:session.url});
 }
 if(operation==='human-status'){
  const id=text(req.body?.id,40);
  if(!validUUID.test(id))return reply(res,400,'Recherche non reconnue');
  try{const choix=await rpc('meca_auto_statut_recherche_humaine',{p_recherche:id});return res.json({choix:choix?{...choix,paiement_disponible:choix.resultat_valide&&choix.paiement_exigible&&process.env.MECASCOPE_HUMAN_PAYMENTS_ENABLED==='true'&&process.env.MECASCOPE_ENABLE_LIVE_BILLING==='true'}:null})}
  catch(e){return reply(res,e.status===403?403:503,'Impossible de consulter votre formule')}
 }
 if(operation==='history'){
  try{return res.json({recherches:await rpc('meca_auto_mes_recherches',{p_limite:20})})}
  catch(e){return reply(res,e.status===403?403:503,'Historique momentanément indisponible')}
 }
 if(operation==='unlock'){
  const id=text(req.body?.id,40);
  if(!validUUID.test(id))return reply(res,400,'Recherche non reconnue');
  try{return res.json({resultats:await rpc('meca_auto_resultats_debloques',{p_recherche:id})})}
  catch(e){return reply(res,e.status===403?403:503,'Impossible de vérifier le déblocage')}
 }
 if(['checkout','checkout-resume'].includes(operation)){
  if(process.env.MECASCOPE_AUTO_PAYMENTS_ENABLED!=='true'
    ||process.env.MECASCOPE_ENABLE_LIVE_BILLING!=='true'
    ||!/^sk_live_/.test(process.env.STRIPE_SECRET_KEY||'')){
    return reply(res,503,'Le paiement automatique est en préparation. Aucun débit possible actuellement.');
  }
  const id=text(req.body?.id,40);
  if(!validUUID.test(id))return reply(res,400,'Recherche non reconnue');
  let pending;
  try{pending=await rpc('meca_auto_session_paiement_attente',{p_recherche:id});}
  catch{return reply(res,503,'Impossible de vérifier si un paiement a déjà été ouvert. Aucun nouveau paiement lancé.')}
  if(pending?.deja_paye===true)return res.json({deja_paye:true,id});
  if(pending?.session_id){
   if(!/^cs_live_[A-Za-z0-9_]+$/.test(pending.session_id))return reply(res,409,'Session de paiement non reconnue.');
   const prior=await fetch('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(pending.session_id),{
    headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY},signal:AbortSignal.timeout(10000)
   }).catch(()=>null);
   const existing=classifyAutoCheckout(prior?.ok?await parse(prior):null,pending,id,user.id);
   if(existing.state==='open')return res.json({checkout_url:existing.url,reprise:true,total_centimes:pending.montant_centimes});
   if(existing.state==='pending')return res.json({confirmation_en_attente:true});
   if(existing.state!=='expired')return reply(res,409,'Le paiement précédent n’a pas pu être vérifié. Aucun nouveau paiement lancé.');
   const reset=await fetch(base+'/rest/v1/rpc/meca_auto_reinitialiser_session_expiree',{
    method:'POST',headers:serviceHeaders,body:JSON.stringify({p_commande:pending.commande_id,p_session:pending.session_id}),signal:AbortSignal.timeout(10000)
   }).catch(()=>null);
   if(!reset?.ok||await parse(reset)!==true)return reply(res,409,'La session de paiement vient de changer. Réessayez.');
  }
  if(operation==='checkout-resume')return res.json({coordonnees_requises:true});
  const coordonnees=req.body?.coordonnees||{};
  if(coordonnees.acceptLegal!==true)return reply(res,400,'Veuillez accepter les CGU et CGV avant le paiement.');
  const contact=validateCheckoutContact(coordonnees);
  if(contact.error)return reply(res,400,contact.error);
  if(coordonnees.marketingConsent===true&&contact.email){
   // Consentement à la publicité indépendant des conditions générales et du paiement.
   const consent=await fetch(base+'/rest/v1/meca_auto_consentements_marketing?on_conflict=email',{
    method:'POST',headers:{...serviceHeaders,Prefer:'resolution=merge-duplicates,return=minimal'},
    body:JSON.stringify({email:contact.email,consentement_email_sms:true,
     preuve_consentement_texte:'J’accepte de recevoir par e-mail les actualités et promotions Mécascope (facultatif ; désinscription possible).',
     origine:'paiement_recherche_web_2026_12',consentement_le:new Date().toISOString(),modifie_le:new Date().toISOString()}),
    signal:AbortSignal.timeout(9000)
   }).catch(()=>null);
   if(!consent?.ok)return reply(res,503,'Impossible d’enregistrer votre accord marketing. Aucun paiement lancé.');
  }
  const attachWithContact=(session,commande,panier=null)=>rpc('meca_auto_attacher_contact_session',{
   p_recherche:id,p_commande:commande,p_panier:panier,p_session:session,p_contact:contact
  }).catch(()=>false);
  // Server-side authorization: only the verified owner's finished search can be charged.
  let prepared;
  try{
   const r=await fetch(base+'/rest/v1/rpc/meca_auto_preparer_commande',{method:'POST',
    headers,
    body:JSON.stringify({p_recherche:id,p_utilisateur:user.id}),signal:AbortSignal.timeout(10000)});
   const response=await parse(r);
   if(!r.ok||!response||(!response.deja_paye&&!response.commande_id))throw Error(String(response?.message||'Aucune annonce documentaire disponible pour cette formule'));
   prepared=response;
  }catch(e){return reply(res,409,String(e.message||'La recherche ne dispose pas de liens à débloquer.').slice(0,160))}
  if(prepared.deja_paye)return res.json({deja_paye:true,id});
  if(prepared.stripe_session_id)return reply(res,409,'Un paiement a déjà été ouvert dans un autre onglet. Réessayez pour le reprendre.');
  const revision=prepared.checkout_revision;
  if(!Number.isSafeInteger(revision)||revision<0)return reply(res,503,'Configuration du paiement indisponible.');
  if(![490,990].includes(prepared.montant_centimes))return reply(res,409,'Montant non conforme');
  let cart=null;
  try{
   cart=await rpc('meca_auto_panier_etat',{p_parent:id});
  }catch(e){return reply(res,e.status===403?403:409,'Impossible de vérifier le panier complémentaire. Aucun paiement lancé.')}
  if(Number(cart?.nombre_complements||0)>0){
   let basket;
   try{basket=await rpc('meca_auto_panier_preparer',{p_parent:id,p_user:user.id});}
   catch(e){return reply(res,e.status===403?403:409,String(e.message||'Panier non prêt').slice(0,180))}
   const expected=prepared.montant_centimes+300*Number(basket.complements||0);
   if(expected!==basket.total_centimes||basket.base_centimes!==prepared.montant_centimes
    ||Number(basket.complements)<1||Number(basket.complements)>8)
    return reply(res,409,'Total du panier incohérent. Aucun paiement lancé.');
   const data=new URLSearchParams({
    mode:'payment','allowed_payment_method_types[0]':'card',
    'line_items[0][price_data][currency]':'eur',
    'line_items[0][price_data][unit_amount]':String(prepared.montant_centimes),
    'line_items[0][price_data][product_data][name]':'Mécascope 2.0 — recherche web principale',
    'line_items[0][quantity]':'1',
    'line_items[1][price_data][currency]':'eur',
    'line_items[1][price_data][unit_amount]':'300',
    'line_items[1][price_data][product_data][name]':'Mécascope 2.0 — pièces supplémentaires avec résultats',
    'line_items[1][quantity]':String(basket.complements),
    'metadata[service]':'mecascope_auto_panier',
    'metadata[panier_id]':basket.panier_id,
    'metadata[recherche_id]':id,'metadata[utilisateur]':user.id,
    'metadata[commande_id]':prepared.commande_id,
    'metadata[montant_centimes]':String(basket.total_centimes),
    'payment_intent_data[metadata][service]':'mecascope_auto_panier',
    'payment_intent_data[metadata][panier_id]':basket.panier_id,
    'payment_intent_data[metadata][commande_id]':prepared.commande_id,
    'payment_intent_data[metadata][montant_centimes]':String(basket.total_centimes),
    ...(contact.email?{customer_email:contact.email}:{}),
    success_url:'https://'+req.headers.host+'/recherche-automatique.html?paiement=retour&id='+encodeURIComponent(id),
    cancel_url:'https://'+req.headers.host+'/recherche-automatique.html?paiement=annule&id='+encodeURIComponent(id)
   });
   const paid=await fetch('https://api.stripe.com/v1/checkout/sessions',{
    method:'POST',headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY,
     'Content-Type':'application/x-www-form-urlencoded',
     'Idempotency-Key':autoCheckoutKey(prepared.commande_id,revision,basket.total_centimes,basket.panier_id)},
    body:data,signal:AbortSignal.timeout(18000)
   }).catch(()=>null);
   const session=paid?await parse(paid):null;
   if(!paid?.ok||!session?.id||!/^cs_live_/.test(session.id)||!checkoutUrl(session.url))
    return reply(res,503,'Paiement groupé momentanément indisponible. Aucun débit effectué.');
   const attached=await attachWithContact(session.id,prepared.commande_id,basket.panier_id);
   if(attached!==true)return reply(res,503,'Panier non confirmé en base : aucun accès débloqué.');
   return res.json({checkout_url:session.url,panier:true,total_centimes:basket.total_centimes});
  }
  const body=new URLSearchParams({
    mode:'payment','allowed_payment_method_types[0]':'card',
    'line_items[0][price_data][currency]':'eur',
    'line_items[0][price_data][unit_amount]':String(prepared.montant_centimes),
    'line_items[0][price_data][product_data][name]':'Mécascope 2.0 — accès aux liens d’annonces documentaires',
    'line_items[0][quantity]':'1',
    'metadata[service]':'mecascope_auto',
    'metadata[recherche_id]':id,
    'metadata[utilisateur]':user.id,
    'metadata[commande_id]':prepared.commande_id,
    'metadata[montant_centimes]':String(prepared.montant_centimes),
    'payment_intent_data[metadata][service]':'mecascope_auto',
    'payment_intent_data[metadata][recherche_id]':id,
    'payment_intent_data[metadata][commande_id]':prepared.commande_id,
    'payment_intent_data[metadata][montant_centimes]':String(prepared.montant_centimes),
    ...(contact.email?{customer_email:contact.email}:{}),
    success_url:'https://'+req.headers.host+'/recherche-automatique.html?paiement=retour&id='+encodeURIComponent(id),
    cancel_url:'https://'+req.headers.host+'/recherche-automatique.html?paiement=annule&id='+encodeURIComponent(id)
  });
  const sessionResp=await fetch('https://api.stripe.com/v1/checkout/sessions',{
   method:'POST',headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY,'Content-Type':'application/x-www-form-urlencoded',
     'Idempotency-Key':autoCheckoutKey(prepared.commande_id,revision,prepared.montant_centimes)},
   body,signal:AbortSignal.timeout(18000)
  }).catch(()=>null);
  const session=sessionResp?await parse(sessionResp):null;
  if(!sessionResp?.ok||!session?.id||!/^cs_live_/.test(session.id)||!checkoutUrl(session.url))return reply(res,503,'Paiement momentanément indisponible. Aucun résultat débloqué.');
  const attached=await attachWithContact(session.id,prepared.commande_id);
  if(attached!==true)return reply(res,503,'Impossible de sécuriser la session de paiement. Aucun accès débloqué.');
  return res.json({checkout_url:session.url});
 }
 if(['edit-criteria','human-contact-prefill'].includes(operation)){
  const id=text(req.body?.id,40);
  if(!validUUID.test(id))return reply(res,400,'Recherche non reconnue');
  const contact=operation==='human-contact-prefill';
  try{
   const value=await rpc('meca_auto_reprendre_dossier',{p_id:id,p_usage:contact?'contact':'criteres'});
   res.setHeader('Cache-Control','private, no-store');
   return res.json(contact?{coordonnees:value}:{criteres:value});
  }catch(e){return reply(res,e.status===403?403:503,'Impossible de reprendre ce dossier pour le moment.');}
 }
 if(operation==='status'){
  const id=text(req.body?.id,40);
  if(!validUUID.test(id))return reply(res,400,'Recherche non reconnue');
  try{return res.json({apercu:await publicPreview(await rpc('meca_auto_recherche_apercu',{p_id:id}))})}catch(e){return reply(res,e.status===403?403:503,String(e.message).slice(0,160))}
 }
 if(operation!=='search')return reply(res,400,'Action inconnue');
 const input=req.body||{};
 // Archiver les saisies techniques initiales ; contacts séparés dans la fiche visiteur.
 const rawForm=input.saisie_formulaire&&typeof input.saisie_formulaire==='object'&&!Array.isArray(input.saisie_formulaire)
  ?input.saisie_formulaire:{};
 const originalForm={};
 const formLengths={vehicleType:20,brand:75,model:90,year:4,engine:120,trim:150,vin:17,
  registration:35,fuel:40,gearbox:100,gearbox_ref:100,ref:75,part:140,
  colourType:40,colourCode:40,notes:1800,acceptCompatible:10};
 for(const [key,max] of Object.entries(formLengths))originalForm[key]=text(rawForm[key]??input[key],max);
 originalForm.photoCount=Math.max(0,Math.min(5,Number(rawForm.photoCount)||0));
 const criteria={
  vehicleType:text(input.vehicleType||'automobile',20),
  brand:text(input.brand,75),model:text(input.model,90),year:text(input.year,4),
  part:text(input.part,140),engine:text(input.engine,120),gearbox:text(input.gearbox,100),fuel:text(input.fuel,40),
  ref:text(input.ref,75),gearbox_ref:text(input.gearbox_ref,100),vin:text(input.vin,17).toUpperCase(),description_precise:text(input.description_precise,1800),zone:text(input.zone||'france',10),acceptCompatible:input.acceptCompatible==='oui'?'oui':'non'
 };
 criteria.saisie_formulaire=originalForm;
 criteria.saisie_formulaire_source='formulaire_client_avant_recherche';
 const error=validateCriteria(criteria);
 if(error){await measureAuto(req,'criteres_refuses');return reply(res,400,error);}
 // La formule est choisie avant le lancement ; les vérifications serveur restent obligatoires.
 criteria.formule_voulue=input.formule_voulue==='1990'?'1990':'990';
 criteria.zone=criteria.formule_voulue==='990'?'france':'monde'; // Enforced server-side, not controlled by caller.
 criteria.moteur_version=shouldSearchMotuvo(criteria)?'motuvo-20261202':'alias-piece-pays-20261202';
 if(recambiofacilCatalogue(criteria))criteria.moteur_version+='-catalogue-externe-v1';
 criteria.moteur_version+='-reference-exacte-v1';
 criteria.moteur_version+='-port-v1-annees-gazole-affinage-v4-sources-v5-quad-annees';
 if(isFranceQuery(criteria))criteria.moteur_version+='-fournisseurs-fr-preuves-v3';
 if(openAIAvailable('public'))criteria.moteur_version+='-openai-secours-v1';

 const fingerprint=createHash('sha256').update(JSON.stringify(criteria)).digest('hex');
 let reserved;
 try{reserved=await rpc(ownerCookie(req.headers.cookie)?'meca_auto_recherche_reserver_interne':'meca_auto_recherche_reserver',{p_criteres:criteria,p_empreinte:fingerprint})}
 catch(e){await measureAuto(req,'reservation_echec');return reply(res,e.status===400?400:e.status===403?403:503,String(e.message).slice(0,160))}
 if(reserved.nouvelle===true)await measureAuto(req,'nouvelle');
 else await measureAuto(req,'reutilisee');
 if(reserved.cache||reserved.statut==='terminee'){
  const preview=await rpc('meca_auto_recherche_apercu',{p_id:reserved.id});
  return res.json({apercu:await publicPreview(preview,criteria),cache:true});
 }
 // Search results are produced server-side for the verified session owner.
 // Only the service role can attest documentary matching evidence.
 const save=async(statut,resultats)=>{
  const response=await fetch(base+'/rest/v1/rpc/meca_auto_recherche_finaliser',{
   method:'POST',headers:{...serviceHeaders,Prefer:'return=representation'},
   body:JSON.stringify({p_id:reserved.id,p_utilisateur:user.id,p_statut:statut,p_resultats:resultats}),
   signal:AbortSignal.timeout(9000)
  });
  const result=await parse(response);
  if(!response.ok||result!==true){
   console.error('meca-auto-persistence',{httpStatus:response.status,rpcResult:result===true?'true':result===false?'false':result===null?'null':'unexpected',errorCode:String(result?.code||'').slice(0,40),errorMessage:String(result?.message||'').slice(0,140),state:statut});
   throw Error('Enregistrement de la recherche non confirmé (serveur '+response.status+'). Aucun paiement effectué.');
  }
 };
 try{
  const report=await computeAutoReport(criteria,{context:'public',deadline});
  await save('terminee',report);
  return res.json({apercu:await publicPreview(await rpc('meca_auto_recherche_apercu',{p_id:reserved.id}),criteria),cache:false});
 }catch(e){
  await save('erreur',{pistes:[],nombre_cibles:0,variantes_a_confirmer:true,message:'Recherche momentanément indisponible, aucune facturation effectuée.'}).catch(()=>{});
  return reply(res,503,String(e.message||'Recherche indisponible').slice(0,150));
 }
}
