// Evidence-only reference suggestions. An advertisement does not prove OEM fitment.
// Do not generate or infer a unique vehicle VIN from brand/model/year.
const normalize=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const parts=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const SOURCE_CAP=80;
function evidenceUrl(s){
 try{const u=new URL(String(s.url||''));if(!['https:','http:'].includes(u.protocol)||!u.hostname.includes('.')||u.username||u.password)return null;return u.href}catch{return null}
}
function distinctOffers(estimation){
 const list=[
  ...(Array.isArray(estimation?.sources)?estimation.sources:[]),
  ...(Array.isArray(estimation?.historique_annonces)?estimation.historique_annonces:[]),
  ...(Array.isArray(estimation?.tavily_resultats)?estimation.tavily_resultats:[]),
  ...(Array.isArray(estimation?.serpapi_resultats)?estimation.serpapi_resultats:[]),
  ...(Array.isArray(estimation?.offres_archive)?estimation.offres_archive:[])
 ];
 const byUrl=new Map();
 for(const s of list){
  const u=evidenceUrl(s);if(!u)continue;
  const key=u.split('?')[0].replace(/\/$/,'').toLowerCase();
  const previous=byUrl.get(key);
  if(!previous||(!previous.reference_vue&&s.reference_vue)||(!previous.titre&&s.titre))byUrl.set(key,{...s,url:u});
 }
 return [...byUrl.values()].slice(0,SOURCE_CAP);
}
function plausibleCode(raw){
 const s=normalize(raw);
 if(s.length<5||s.length>22||/^\d{17}$/.test(s)||/^(19|20)\d{2}$/.test(s))return false;
 // Purely numeric product IDs in web listings are ambiguous. Keep as an
 // unconfirmed reference only when explicitly visible in the product title.
 if(/^\d+$/.test(s)&&s.length<7)return false;
 return /^[A-Z0-9]+$/.test(s)&&/\d/.test(s);
}
function kindFor(raw,title){
 const s=normalize(raw);
 // Fiat/Alfa engine identifier formats e.g. 940A3.000, 940A3000.
 if(/^\d{3}[A-Z]\d{3,5}$/.test(s)||/\b(?:code moteur|codice motore|engine code|motorcode|moteur type|motortyp)\b/i.test(title))return 'Code moteur possible';
 return 'Référence pièce / OEM potentiel';
}
function candidateFromOffer(offer){
 const title=String(offer.titre||''),extract=String(offer.extrait||'');
 const candidates=[];
 const raw=String(offer.reference_vue||'').trim();
 const full=normalize(title+' '+extract);
 if(plausibleCode(raw)&&full.includes(normalize(raw)))candidates.push(raw);
 // Engine codes can appear in the title even when reference_vue was omitted.
 for(const m of title.toUpperCase().matchAll(/\b\d{3}[A-Z][ .-]?\d{3,5}\b/g))candidates.push(m[0]);
 return [...new Map(candidates.map(x=>[normalize(x),x])).values()].slice(0,6);
}
export function identifyPieceReferences(piece,estimation){
 const vin=String(piece.vin||piece.numero_vin||'').trim().toUpperCase();
 const suppliedRef=String(piece.reference_constructeur||'').trim();
 const hasValidVin=/^[A-HJ-NPR-Z0-9]{17}$/.test(vin);
 const offers=distinctOffers(estimation);
 const makeResult=(candidates,reason,completeness='a_confirmer')=>({
  statut:candidates.length?'references_candidates':'informations_insuffisantes',
  verification:completeness,vin_client:hasValidVin?vin:null,
  vin_manquant:!hasValidVin,vin_reconstructible:false,
  reference_client:suppliedRef||null,
  avertissement:'Les codes trouvés dans des annonces sont des pistes, pas des preuves de compatibilité. Ne jamais inventer un VIN ou assimiler des motorisations différentes.',
  question_client:reason,
  candidats:candidates
 });
 if(suppliedRef){
  return makeResult([], 'Référence communiquée : '+suppliedRef+'. Vérifier la concordance avec le VIN et la motorisation du véhicule.', 'reference_client_presente');
 }
 const brand=parts(piece.marque),model=parts(piece.modele);
 const year=String(piece.annee||'').trim();
 const motor=parts(piece.motorisation);
 const fuel=parts(piece.energie);
 const result=new Map();
 for(const s of offers){
  const title=parts(s.titre),excerpt=parts(s.extrait),text=title+' '+excerpt;
  const modelOk=brand.split(' ').filter(x=>x.length>2).every(w=>text.includes(w))
    &&model.split(' ').filter(x=>x.length>2).every(w=>text.includes(w));
  if(!modelOk)continue;
  const titleYear=[...title.matchAll(/\b(?:19|20)\d{2}\b/g)].map(x=>x[0]);
  if(year&&titleYear.length&&!titleYear.includes(year))continue;
  if(motor&&motor.split(' ').filter(x=>x.length>2).some(w=>!text.includes(w)))continue;
  if(fuel&&/\b(diesel|essence|petrol|gasoline|electrique|hybride)\b/.test(text)&&!text.includes(fuel))continue;
  if(s.annonce_vehicle_complet||/moteur hs|voiture complete|vehicule complet|vehicle for sale|car for sale/.test(title))continue;
  for(const raw of candidateFromOffer(s)){
   const key=normalize(raw);
   if(!plausibleCode(raw))continue;
   const item=result.get(key)||{reference:raw,type:kindFor(raw,s.titre),nb_sources:0,sources:[],statut:'À vérifier'};
   if(!item.sources.some(x=>x.url===s.url)){
    item.sources.push({titre:String(s.titre||'').slice(0,160),url:s.url});
    item.nb_sources++;
   }
   result.set(key,item);
  }
 }
 const candidates=[...result.values()].sort((a,b)=>b.nb_sources-a.nb_sources||a.reference.localeCompare(b.reference)).slice(0,16);
 const descriptions=candidates.slice(0,8).map(c=>c.reference+' ('+c.type.toLowerCase()+')').join(', ');
 const reason=candidates.length
 ?'Bonjour, pour identifier la pièce exacte de votre '+[piece.marque,piece.modele,piece.annee].filter(Boolean).join(' ')+', pouvez-vous confirmer la motorisation précise (cylindrée, puissance, carburant), le code moteur ou nous communiquer le VIN de 17 caractères ? Les références suivantes apparaissent dans nos recherches et peuvent correspondre à des variantes différentes : '+descriptions+'. Nous ne pouvons pas encore confirmer laquelle équipe votre véhicule.'
 :'Bonjour, afin de confirmer la compatibilité de la pièce pour votre '+[piece.marque,piece.modele,piece.annee].filter(Boolean).join(' ')+', pouvez-vous nous transmettre le VIN de 17 caractères ou la référence constructeur, et préciser la motorisation (cylindrée, puissance, carburant) ?';
 return makeResult(candidates,reason,candidates.length===1?'une_piste_non_verifiee':candidates.length>1?'plusieurs_variantes':'aucune_reference_documentee');
}
