import {isExcludedSearchResult,isFacebookDomain} from './admin-search-sources.mjs';
import {safeCitation} from './auto-openai-web.mjs';

const fold=v=>String(v||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const norm=v=>fold(v).replace(/[^a-z0-9]+/g,' ').trim();
const has=(text,value)=>Boolean(norm(value)&&(' '+norm(text)+' ').includes(' '+norm(value)+' '));
const modelText=v=>norm(v).replace(/\b(ii|iii|iv|vi|vii|viii|ix)\b/g,m=>String(({ii:2,iii:3,iv:4,vi:6,vii:7,viii:8,ix:9})[m]));
function modelMatches(text,value){
 const expected=modelText(value),source=modelText(text);
 if(!has(source,expected))return false;
 const incompatibleSuffix={c3:'aircross|picasso',c4:'cactus|picasso|spacetourer',golf:'plus|sportsvan',polo:'cross',yaris:'cross',mini:'countryman|clubman'};
 const suffix=incompatibleSuffix[expected];
 return !suffix||!new RegExp('\\b'+expected+' (?:'+suffix+')\\b','i').test(source);
}
const repeatable=(v,limit)=>[...new Set(v)].slice(0,limit);
const clip=(v,n)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]+/g,' ').trim().slice(0,n):'';
const href=value=>{const url=safeCitation(value);if(!url||isExcludedSearchResult(url)||isFacebookDomain(url))return null;for(const k of [...url.searchParams.keys()])if(/^utm_|^(?:gclid|fbclid|ref|tracking)$/i.test(k))url.searchParams.delete(k);return url.href;};
const marketplaces=[
 [/(?:^|\.)lacentrale\.fr$/,'La Centrale',/^\/auto-occasion-annonce-[\w-]+\.html$/i],
 [/(?:^|\.)autoscout24\.[a-z.]+$/,'AutoScout24',/^\/(?:offres|angebote|offerte|offers|aanbod)\/.+$/i],
 [/(?:^|\.)mobile\.de$/,'mobile.de',/^\/(?:[a-z]{2}\/)?(?:Auto-inserat|Fahrzeuge|auto-inserat|voiture|car)\/.+\/\d+\.html$/i],
 [/(?:^|\.)paruvendu\.fr$/,'ParuVendu',/^\/a\/(?:voiture-occasion|moto-scooter|utilitaire-occasion)\/.+\d+.*\.html$/i],
 [/(?:^|\.)occasion\.largus\.fr$/,'L’Argus',/^\/auto\/.+(?:\.html|\/\d+)$/i],
 [/(?:^|\.)lesanciennes\.com$/,'LesAnciennes',/^\/annonce\/.+$/i],
 [/(?:^|\.)leparking\.fr$/,'Le Parking',/^\/voiture-occasion-detail\/.+$/i],
 [/(?:^|\.)ebay\.[a-z.]+$/,'eBay',/^\/itm\/(?:[^/]+\/)?\d+/i]
];
function identity(piste){
 const link=href(piste.url);if(!link)return null;
 const u=new URL(link),host=u.hostname.toLowerCase(),path=u.pathname;
 if(/\/(?:listings?|search|recherche|catalogue|categorie|category|forum|blog|guide|conseils?|articles?|comparatif|comparateur|inventaire|stock|toutes-les-annonces|resultats|reviews)(?:[/.\-]|$)/i.test(path)||
    /\b(?:comparatif|guide d’achat|fiche technique|toutes nos annonces|tous nos véhicules|pi[eè]ces d[ée]tach[ée]es|pour pi[eè]ces|épave|miniature|véhicule vendu|annonce supprimée)\b/i.test(piste.titre))return null;
 const market=marketplaces.find(([domain])=>domain.test(host));
 if(market&&!market[2].test(path))return null;
 const marked=/\/(?:annonces?|vehicules?|vehicles?|cars?|occasion|used|detail|angebote)\/(?:[\w.%~-]+\/)*[\w.%~-]{5,}(?:\.html)?\/?$/i.test(path)||/[-/]\d{5,}(?:\.html)?\/?$/.test(path);
 if(!market&&!marked)return null;
 return {url:link,site:market?market[1]:host.replace(/^www\./,'')};
}
const num=raw=>Number(String(raw||'').replace(/[\s\u00a0\u202f.']/g,'').replace(',','.'));
const numberPattern=String.raw`(\d{1,3}(?:[ .\u00a0\u202f']\d{3})+(?:,\d{2})?|\d{2,7}(?:,\d{2})?)`;
function priceIn(text){
 const prices=[];
 for(const m of text.matchAll(new RegExp(numberPattern+String.raw`\s*(?:€|EUR\b)`,'gi'))){
  const before=fold(text.slice(Math.max(0,m.index-23),m.index)),after=fold(text.slice(m.index+m[0].length,m.index+m[0].length+27));
  if(/(?:loyer|mensualite|acompte|apport|a partir de|au lieu de|reserve|enchere|frais|\bdes\b)\s*[:= ]*$/.test(before)||
     /^\s*(?:\/\s*(?:mois|mensuel)|par mois|mensuels?|h\.?t\.?\b|hors taxes|d.apport)/.test(after))continue;
  const n=num(m[1]);if(n>=250&&n<=10000000)prices.push(n);
 }
 const unique=repeatable(prices,2);
 return unique.length===1?unique[0]:null;
}
function numbers(text,pattern){return repeatable([...text.matchAll(pattern)].map(m=>Number(m[1])).filter(Number.isFinite),2)}
function sellerPostcode(text){
 // A postcode in the listing's location, not any 5-digit amount or mileage.
 const match=text.match(/(?:localisation|ville|lieu|adresse du vendeur|visible [àa]|disponible [àa]|situ[ée] [àa])\s*[:=\-]?\s*(?:(?:[\p{L}’' -]{2,36})\s*\()?([0-9]{5})(?![0-9]|\s*(?:km|€|EUR))\)?/iu);
 return match?.[1]||(/\b(?:Paris|Lyon|Marseille|Le Mans|Nantes|Bordeaux|Toulouse|Lille|Rennes|Nice|Rouen|Strasbourg|Montpellier|Angers)\s*\((\d{5})\)/iu.exec(text)||[])[1]||'';
}
function extract(p,extra=''){
 const sample=[p.titre,p.extrait,extra].filter(Boolean).join('\n');
 const flat=sample.replace(/[\r\n]+/g,' ').replace(/[*#|]/g,' ');
 const normalized=fold(flat);
 const yearNamed=numbers(flat,/\b(?:ann[ée]e(?: du v[ée]hicule)?|mill[ée]sime|mise en circulation|year)\s*[:=\-]?\s*(?:\d{1,2}[\s/.-]){0,2}((?:19|20)\d{2})\b/gi);
 const titleYears=numbers(p.titre,/\b((?:19|20)\d{2})\b(?!\s*(?:km|€|EUR))/gi);
 const year=yearNamed.length===1?yearNamed[0]:!yearNamed.length&&titleYears.length===1?titleYears[0]:null;
 const kms=repeatable([...flat.matchAll(new RegExp(numberPattern+String.raw`\s*(?:km|kilom[ée]tres?)\b(?!\s*\/\s*h)`,'gi'))].map(m=>num(m[1])).filter(n=>n<=2500000),2);
 const explicit=normalized.match(/\b(?:carburant|energie|motorisation|fuel(?: type)?)\s*[:=\-]?\s*(hybride(?: rechargeable)?|plug.in hybrid|hybrid|diesel|essence|petrol|gasoline|electrique|electric)\b/);
 const root=explicit?explicit[1]:fold(p.titre);
 const fuel=/\b(?:hybrid|hybride|phev|e-tech full hybrid)\b/.test(root)?'Hybride':/\b(?:electrique|electric|bev)\b/.test(root)?'Électrique':
  /\b(?:diesel|hdi|tdi|dci|bluehdi|tdci)\b/.test(root)?'Diesel':/\b(?:essence|petrol|gasoline|puretech|tce)\b/.test(root)?'Essence':null;
 const box=normalized.match(/\b(?:boite(?: de vitesses)?|transmission|gearbox)\s*[:=\-]?\s*(?:de type )?(auto(?:matique|matic)?|manuel(?:le)?|manual)\b/)?.[1]||
  fold(p.titre).match(/\b(automatique|automatic|manuelle|manual)\b/)?.[1]||'';
 const seats=numbers(flat,/\b([2-9])\s*(?:places|si[eè]ges|seats)\b/gi);
 const sold=/\b(?:vehicule vendu|annonce (?:expiree|supprimee|desactivee)|ce vehicule n.est plus disponible|already sold|verkocht)\b/.test(normalized);
 const postal=sellerPostcode(flat);
 return {sample,flat,normalized,year:year||null,km:kms.length===1?kms[0]:null,price:priceIn(flat),fuel,
  transmission:box.startsWith('auto')?'Automatique':box?'Manuelle':null,seats:seats.length===1?seats[0]:null,sold,postal};
}
const countryIn=x=>x.normalized.match(/\b(?:pays|country|localisation|lieu|vehicule situe en)\s*[:=\-]?\s*(france|allemagne|belgique|suisse|luxembourg|espagne|italie|pays-bas|autriche|royaume-uni|portugal)\b/)?.[1]||'';
const mentioned=(x,value)=>/\b(?:sans|pas de|aucun|aucune|non|absence de)\s+(?:[a-z]+\s+){0,1}$/.test(fold(x).split(fold(value))[0]||'')?false:has(x,value);
function matchesSpecification(text,value,key){
 const expected=norm(value),actual=norm(text);
 if(expected.length<2||!has(actual,expected))return false;
 // « GT Line » n’est pas une preuve d’une finition « GT ».
 if(key==='trim'&&['gt','rs','st','s','r','m'].includes(expected)&&
    (has(actual,expected+' line')||has(actual,expected+' sport line')))return false;
 return true;
}
function score(c,p,x,geo){
 const matched=[],unknown=[],wrong=[];
 const check=(active,ok,name)=>{if(!active)return;if(ok===true)matched.push(name);else if(ok===false)wrong.push(name);else unknown.push(name);};
 const brands=c.brands||[],models=c.models||[],identityText=p.titre+' '+new URL(p.url).pathname.replace(/[-_/]+/g,' ');
 // Matching marque/modèle in listing identity, not in related listings and footer.
 check(brands.length,brands.some(b=>has(identityText,b))?true:null,'Marque');
 check(models.length,models.some(m=>modelMatches(identityText,m))?true:null,'Modèle');
 check(c.budget,x.price==null?null:x.price<=Number(c.budget)&&(!c.budgetMin||x.price>=Number(c.budgetMin)),'Budget');
 check(c.yearMin,x.year==null?null:x.year>=Number(c.yearMin),'Année');
 check(c.mileageMax,x.km==null?null:x.km<=Number(c.mileageMax),'Kilométrage');
 check(c.trim,matchesSpecification(p.titre,c.trim,'trim')||
  matchesSpecification(x.normalized.match(/\b(?:finition|version|trim)\s*[:=]\s*([^|;]{1,70})/)?.[1],c.trim,'trim')?true:null,'Finition');
 check(c.engine,matchesSpecification(p.titre,c.engine,'engine')||
  matchesSpecification(x.normalized.match(/\b(?:motorisation|moteur|engine)\s*[:=]\s*([^|;]{1,70})/)?.[1],c.engine,'engine')?true:null,'Motorisation');
 check(c.fuel,x.fuel==null?null:norm(x.fuel)===norm(c.fuel),'Énergie');
 check(c.seats,x.seats==null?null:x.seats===Number(c.seats),'Places');
 if(c.gearbox){
  const asked=/auto/i.test(c.gearbox)?'Automatique':/manuel/i.test(c.gearbox)?'Manuelle':null;
  check(true,asked?(x.transmission==null?null:asked===x.transmission):mentioned(x.flat,c.gearbox)?true:null,'Transmission');
 }
 const recentlyConverted=/\b(?:fourgon|van|camion|vehicule|utilitaire)\s+amenage\b/.test(x.normalized);
 const explicitlyBare=/\b(?:non amenage|sans amenagement|fourgon nu)\b/.test(x.normalized);
 check(c.converted,recentlyConverted&&!explicitlyBare?c.converted==='oui':explicitlyBare?c.converted==='non':null,'Aménagement');
 check(c.inspectionRequired==='oui',/\b(?:ct|controle technique)\s*(?:toujours )?(?:ok|valide et favorable|favorable|sans contre.visite)\b/.test(x.normalized)?true:
   /\b(?:ct|controle technique)\s*(?:non valide|defavorable|a faire|expire)\b/.test(x.normalized)?false:null,'Contrôle technique favorable');
 check(c.registrationRequired==='oui',/\bcarte grise\s+(?:en regle|a jour)\b/.test(x.normalized)?true:
   /\b(?:sans carte grise|carte grise absente|carte grise non disponible)\b/.test(x.normalized)?false:null,'Carte grise');
 check(c.serviceHistoryRequired==='oui',/\b(?:historique d.entretien|carnet d.entretien)\s+(?:complet|disponible|a jour|fourni)\b/.test(x.normalized)?true:
   /\b(?:sans historique|sans carnet d.entretien)\b/.test(x.normalized)?false:null,'Historique d’entretien');
 for(const [key,name] of [['requiredOptions','Option obligatoire'],['constraints','Autre critère obligatoire'],['bodyStyle','Carrosserie'],['condition','État souhaité'],['location','Ville ou région souhaitée']]){
  if(c[key])check(true,c[key].split(/[,;]+/).every(t=>mentioned(x.flat,t.trim()))?true:null,name);
 }

 if(c.vehicleType==='camping'){
  // Seats and beds are deliberately distinct; a bare "4 places" proves neither.
  const beds=numbers(x.flat,/\b(1[0-2]|[1-9])\s*(?:couchages?|places?\s+couchages?)\b/gi);
  const roadSeats=numbers(x.flat,/\b([1-9])\s*places?\s*(?:assises?\s*)?(?:carte\s+grise|route|ceintur[ée]es?|avec\s+ceintures?)\b/gi);
  const dimension=(label)=>{
   const matches=repeatable([...x.normalized.matchAll(new RegExp('\\b'+label+'\\s*[:=]?\\s*(\\d{1,2}(?:[.,]\\d{1,2})?)\\s*m\\b','g'))].map(m=>Number(m[1].replace(',','.'))),2);
   return matches.length===1?matches[0]:null;
  };
  const max=(label,criteria,name)=>{
   const value=dimension(label);
   check(criteria,value===null?null:value<=Number(criteria),name);
  };
  check(c.camperBeds,beds.length===1?beds[0]>=Number(c.camperBeds):null,'Couchages');
  check(c.camperTravelSeats,roadSeats.length===1?roadSeats[0]>=Number(c.camperTravelSeats):null,'Places avec ceinture');
  max('longueur',c.camperLengthMax,'Longueur');
  max('hauteur',c.camperHeightMax,'Hauteur');
  for(const [key,name] of [['camperType','Type de camping-car'],['camperBase','Porteur']])
   if(c[key])check(true,mentioned(x.flat,c[key])?true:null,name);
  for(const label of [...(c.camperLayouts||[]),...(c.camperFeatures||[])])
   check(true,mentioned(x.flat,label)?true:null,label);
  const payload=numbers(x.normalized,/\bcharge utile\s*[:=]?\s*(\d{2,4})\s*kg\b/g);
  check(c.camperPayloadMin,payload.length===1?payload[0]>=Number(c.camperPayloadMin):null,'Charge utile');
  const weight=x.normalized.match(/\bptac\s*[:=]?\s*(\d{1,4}(?:[.,]\d{1,3})?)\s*(t|kg)\b/);
  const kg=weight?Number(weight[1].replace(',','.'))*(weight[2]==='t'?1000:1):null;
  check(c.camperWeight,kg===null?null:c.camperWeight==='3,5 t maximum'?kg<=3500:kg>3500,'PTAC');
 }
 if(c.lightVehicleType){
  const pattern={scooter:/\bscooter\b/,ssv:/\bssv\b/,quad:/\bquad\b/}[c.lightVehicleType];
  check(true,pattern?.test(x.normalized)?true:null,'Type Quad / SSV / Scooter');
 }
 const country=countryIn(x)||(geo?.location?'france':'');
 if(c.searchZone==='rayon')check(true,country&&country!=='france'?false:geo?.range??null,'Rayon');
 else if(c.searchZone==='france')check(true,country?country==='france':null,'France');
 if(x.sold||wrong.length)return {rejected:'hors_criteres'};
 if(models.length&&!matched.includes('Modèle')||brands.length&&!models.length&&!matched.includes('Marque'))return {rejected:'identification'};
 const path=new URL(p.url).pathname;
 const category=path.match(/^\/ad\/(voitures|motos|utilitaires|caravaning|materiel_agricole|quad)\//i)?.[1];
 const knownCategories={voitures:['automobile','collection'],motos:['moto','scooter','collection','quad'],utilitaires:['utilitaire','collection','camping'],
  caravaning:['automobile','utilitaire','collection','camping'],materiel_agricole:['agricole'],quad:['quad']};
 if(category&&c.vehicleType!=='autre'&&!knownCategories[category]?.includes(c.vehicleType))return {rejected:'categorie'};
 if(!category&&!x.price&&!x.year&&x.km==null&&!matched.includes('Modèle'))return {rejected:'annonce_non_documentee'};
 const primary=['Marque','Modèle','Budget','Année','Kilométrage','Énergie','Finition','Motorisation','Places','Transmission','Rayon','France','Couchages','Places avec ceinture','Type de camping-car','Porteur','Longueur','Hauteur','Charge utile','PTAC','Type Quad / SSV / Scooter',...(c.camperLayouts||[])];
 const majorUnknown=unknown.some(x=>primary.includes(x));
 const requiredUnknown=unknown.some(x=>['Autre critère obligatoire','Option obligatoire','Carte grise','Contrôle technique favorable','Historique d’entretien','Aménagement'].includes(x));
 // No top rating just because an ad exists. Missing requested facts remain visible.
 const stars=!unknown.length&&matched.length>=2?5:!majorUnknown&&!requiredUnknown&&matched.length>=2?4:
  matched.length>=2?3:matched.length?2:1;
 return {row:{...p,prix_eur:x.price,annee_annonce:x.year,kilometrage:x.km,energie_annonce:x.fuel,boite_annonce:x.transmission,places_annonce:x.seats,
  lieu_annonce:geo?.location||x.postal||null,distance_km:geo?.distance??null,
  pays_annonce:country?country[0].toUpperCase()+country.slice(1):null,
  pertinence_etoiles:stars,pertinence_label:stars===5?'Tous les critères évalués sont indiqués':stars===4?'Critères principaux indiqués':'Informations à confirmer',
  criteres_confirmes:matched,points_a_verifier:unknown}};
}

function targetText(value){
 const raw=typeof value==='string'?value.slice(0,8500):'';
 // Keep only the primary listing; suggestions / dealer stock are not evidence.
 return raw.split(/(?:^|\n)\s*#{1,4}\s*(?:[àa] voir aussi|annonces similaires|autres v[ée]hicules|vous aimerez|vous pourriez|similar vehicles|related cars|nos autres offres|[ée]galement disponible)/i)[0].slice(0,4000);
}
const radians=n=>n*Math.PI/180;
const distance=(a,b)=>{const d1=radians(b[1]-a[1]),d2=radians(b[0]-a[0]);const x=Math.sin(d1/2)**2+Math.cos(radians(a[1]))*Math.cos(radians(b[1]))*Math.sin(d2/2)**2;return 6371*2*Math.asin(Math.sqrt(Math.min(1,x)));};
async function communes(cp,fetcher,timeout){
 try{
  const r=await fetcher('https://geo.api.gouv.fr/communes?'+new URLSearchParams({codePostal:cp,fields:'nom,centre'}),{redirect:'error',signal:AbortSignal.timeout(timeout)});
  if(!r.ok)return [];
  const d=await r.json();return (Array.isArray(d)?d:[]).slice(0,35)
   .filter(x=>Array.isArray(x.centre?.coordinates)&&x.centre.coordinates.length===2&&x.centre.coordinates.every(Number.isFinite));
 }catch{return []}
}
export async function qualifyVehicleListings(c,list,{env=process.env,fetcher=fetch,deadline=Date.now()+8500}={}){
 const byUrl=new Map();
 let discarded=0;
 for(const p of list.slice(0,35)){
  const identityResult=identity(p);
  if(!identityResult){discarded++;continue;}
  const {url,site}=identityResult;
  if(!byUrl.has(url))byUrl.set(url,{...p,url,site});
 }
 const candidates=[...byUrl.values()].slice(0,24),extractions=new Map(),initial=Date.now();
 // One bounded extraction request. A rejected or unreadable page cannot manufacture evidence.
 const urls=candidates.filter(p=>!p.extrait||!priceIn(p.extrait)||c.searchZone!=='monde'&&!sellerPostcode(p.extrait)).slice(0,8).map(p=>p.url);
 const extractMs=Math.min(4300,deadline-initial-2100);
 if(urls.length&&env.TAVILY_API_KEY&&extractMs>=500)try{
  const r=await fetcher('https://api.tavily.com/extract',{method:'POST',redirect:'error',
   headers:{Authorization:'Bearer '+env.TAVILY_API_KEY,'Content-Type':'application/json'},
   body:JSON.stringify({urls,extract_depth:'basic',format:'markdown',include_images:false}),signal:AbortSignal.timeout(extractMs)});
  if(r.ok){
   const data=await r.json();
   for(const item of Array.isArray(data.results)?data.results:[]){
    const u=href(item.url);
    if(u&&urls.includes(u)){
     const snippet=targetText(item.raw_content),candidate=byUrl.get(u);
     // A page must show the expected listing title or at least one requested identity.
     if(has(snippet,candidate?.titre)||[...(c.brands||[]),...(c.models||[])].some(x=>has(snippet,x)))
      extractions.set(u,snippet);
    }
   }
  }
 }catch{}
 const prepared=candidates.map(p=>({p,x:extract(p,extractions.get(p.url))}));
 const refs=new Map();
 const locateMs=Math.min(2100,deadline-Date.now()-100);
 if(locateMs>=400&&c.searchZone!=='monde'){
  const postal=repeatable([...(c.searchZone==='rayon'?[c.postalCode]:[]),...prepared.map(d=>d.x.postal).filter(Boolean)],9);
  await Promise.all(postal.map(async cp=>refs.set(cp,await communes(cp,fetcher,locateMs))));
 }
 const origin=refs.get(c.postalCode)||[];
 const pistes=[];
 for(const {p,x} of prepared){
  const cities=refs.get(x.postal)||[];
  const km=origin.flatMap(a=>cities.map(b=>distance(a.centre.coordinates,b.centre.coordinates)));
  const radius=Number(c.radiusKm);
  // A postal code may cover several communes. Do not force a match near a boundary.
  const geo={location:cities.length?cities.map(i=>clip(i.nom,48)).slice(0,2).join(' / ')+' ('+x.postal+')':null,
   range:km.length?(Math.max(...km)<=radius?true:Math.min(...km)>radius?false:null):null,
   distance:km.length&&Math.max(...km)-Math.min(...km)<10?Math.round((Math.min(...km)+Math.max(...km))/2):null};
  const item=score(c,p,x,geo);
  if(item.row)pistes.push(item.row);else discarded++;
 }
 return {pistes:pistes.sort((a,b)=>b.pertinence_etoiles-a.pertinence_etoiles||b.criteres_confirmes.length-a.criteres_confirmes.length),ecartees:discarded};
}
