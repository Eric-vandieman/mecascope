import {frenchListingOppositeSide} from './auto-france-sources.mjs';
import {attachFranceOrigin,franceProductSource,listingYearStatus} from './auto-france-proof.mjs';
import {collectAutoEvidence} from './auto-evidence.mjs';
import {partRelationship} from './auto-part-terms.mjs';
import {exactListedOem} from './auto-exact-reference.mjs';
import {readDeliveryEvidence} from './auto-delivery-evidence.mjs';
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const sku=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const MAX_BYTES=450_000;
function allowCareco(url){
 return url?.origin==='https://careco.fr'&&url.port===''&&!url.username&&!url.password&&franceProductSource(url)&&/^\/(?:compresseur-air-conditionne|retroviseur-exterieur[a-z-]*|moteur[a-z-]*|alternateur|leve-vitre[a-z-]*|phare[a-z-]*|calculateur[a-z-]*|boite[a-z-]*)\//.test(url.pathname);
}
function decode(s){
 return String(s||'').replace(/&(?:nbsp|#160|#8239);/gi,' ').replace(/&(?:eacute|#233);/gi,'é').replace(/&(?:amp|#38);/gi,'&');
}
export function readCarecoProduct(html,url,criteria){
 if(!allowCareco(url)||typeof html!=='string'||html.length>MAX_BYTES)return null;
 const nodes=[];
 for(const m of html.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
  try{const o=JSON.parse(m[1]);if(o?.['@type']==='Product')nodes.push(o)}catch{}
 }
 if(nodes.length!==1)return null;
 const product=nodes[0], offer=product.offers;
 if(offer?.['@type']!=='Offer'||offer.priceCurrency!=='EUR')return null;
 let declared;try{declared=new URL(offer.url)}catch{return null}
 if(!allowCareco(declared)||declared.pathname!==url.pathname)return null;
 const title=decode(product.name).slice(0,200), description=decode(product.description).slice(0,500);
 const tokens=' '+norm(title)+' ';
 if(![criteria.brand,criteria.model].every(value=>{
  const normalized=norm(value);
  return normalized&&tokens.includes(' '+normalized+' ');
 }))return null;
 if(frenchListingOppositeSide(criteria.part,title)||!partRelationship(criteria,title,description).match||
    listingYearStatus(title,criteria.year)==='contradictoire')return null;
 const available=/(?:^|\/)InStock$/i.test(String(offer.availability||''));
 const out=/(?:^|\/)(?:OutOfStock|SoldOut|Discontinued)$/i.test(String(offer.availability||''));
 if(!available&&!out)return null;
 // The retailer states when dismantling/inspection occurred in France
 // on the specific product. A footer or the domain is not evidence.
 const observed=decode(html.match(/alt=["'](Pièce démontée et contrôlée en France)["']/i)?.[1]||'');
 const contradict=readDeliveryEvidence(title+' '+description);
 const origin=available&&observed?attachFranceOrigin(contradict,url,'En stock. '+observed):contradict;
 const price=Number(offer.price);
 if(!Number.isFinite(price)||price<=0||price>1000000)return null;
 const reference=sku(product.sku);
 // Only a supplier's product record, backed by the textual product description.
 // Never take a suggested OEM from an unrelated card or a formatted internal SKU.
 const documented=reference&&(' '+description.toUpperCase()+' ').match(new RegExp('(?:^|[^A-Z0-9])'+reference+'(?:$|[^A-Z0-9])'));
 const scoped=''+description+(documented?'\nRéférence constructeur : '+reference+'.':'');
 const oem=exactListedOem(criteria,{titre:title,extrait:scoped});
 const refs=collectAutoEvidence({titre:title,extrait:scoped},criteria).references_oem;
 return {title,price,origin,available,out,oem,refs,year:listingYearStatus(title,criteria.year)};
}
async function inspectCareco(url,criteria){
 try{
  // Exactly one vendor and an individually addressable product. Never follow
  // a redirect, use credentials or retry an access refusal.
  const r=await fetch(url.origin+url.pathname,{redirect:'error',headers:{Accept:'text/html'},signal:AbortSignal.timeout(4900)});
  if(!r.ok||!r.body||!r.headers.get('content-type')?.includes('text/html')||Number(r.headers.get('content-length'))>MAX_BYTES)return null;
  const reader=r.body.getReader(), chunks=[];
  let length=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;
    if(length>MAX_BYTES){await reader.cancel();return null}chunks.push(value);
  }}finally{reader.releaseLock()}
  return readCarecoProduct(Buffer.concat(chunks).toString('utf8'),url,criteria);
 }catch{return null}
}
export async function inspectCarecoFrance(offers,criteria){
 if(criteria.zone!=='france'||!criteria.ref||criteria.acceptCompatible==='oui')return 0;
 const ref=sku(criteria.ref);
 if(!/^[A-Z0-9]{5,24}$/.test(ref)||!/[0-9]/.test(ref))return 0;
 const batch=offers.flatMap(offer=>{
  try{const url=new URL(offer.url);if(allowCareco(url))return [{offer,url}]}catch{}
  return [];
 }).sort((a,b)=>Number(norm(b.offer.titre).includes(norm(criteria.model)))-Number(norm(a.offer.titre).includes(norm(criteria.model))));
 let seen=0;
 await Promise.all(batch.slice(0,2).map(async({offer,url})=>{
  const evidence=await inspectCareco(url,criteria);
  if(!evidence)return;
  seen++;
  if(evidence.out){offer.stock_declare='annonce_indisponible';offer.preuves.disponibilite='annonce_indisponible';return;}
  if(offer.stock_declare==='annonce_indisponible'||offer.preuves.port?.dispatchOutsideFrance||!evidence.oem||!evidence.origin.dispatchFrance)return;
  offer.titre=evidence.title;
  offer.intitule_piece=evidence.title;
  offer.prix_eur=evidence.price;
  offer.prix_statut='prix_page_fournisseur_a_reconfirmer';
  offer.stock_declare='stock_declare_par_page_fournisseur';
  offer.preuves.references_oem=evidence.refs;
  offer.preuves.prix_annonce_eur=evidence.price;
  offer.preuves.prix_statut=offer.prix_statut;
  offer.preuves.disponibilite='stock_declare_par_la_page';
  offer.preuves.port={...offer.preuves.port,...evidence.origin,amount:offer.preuves.port?.amount??null};
  offer.oem_fiche_francaise=evidence.oem;
 }));
 return seen;
}
