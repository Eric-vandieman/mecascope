import {listingYearStatus} from './auto-france-proof.mjs';
import {partRelationship} from './auto-part-terms.mjs';
import {sideExplicitlyDocumented,wrongDocumentedSide} from './auto-search-fitment.mjs';
import {readDeliveryEvidence} from './auto-delivery-evidence.mjs';
import {exactListedOem} from './auto-exact-reference.mjs';
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const MAX=425_000;
const allowed=u=>u?.origin==='https://mx-quad.fr'&&!u.username&&!u.password&&/^\/cardans(?:-complets-quad)?\/\d{3,}-[a-z0-9-]+\.html$/i.test(u.pathname);
const clean=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160|#8239);/gi,' ').replace(/\s+/g,' ').trim();
export function readMxQuadProduct(html,url,criteria){
 if(!allowed(url)||typeof html!=='string'||html.length>MAX||
   criteria?.vehicleType!=='quad'||criteria?.zone!=='france'||!/\bcardan\b/.test(norm(criteria.part)))return null;
 const nodes=[];
 for(const m of html.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
  try{const o=JSON.parse(m[1]);if(o?.['@type']==='Product')nodes.push(o)}catch{}
 }
 if(nodes.length!==1)return null;
 const o=nodes[0], offer=o.offers, title=clean(o.name).slice(0,200), description=clean(o.description).slice(0,500);
 let declared;try{declared=new URL(offer.url)}catch{return null}
 if(!allowed(declared)||declared.pathname!==url.pathname||offer?.['@type']!=='Offer'||
   offer.priceCurrency!=='EUR'||norm(offer?.seller?.name)!=='mx quad')return null;
 const body=' '+norm(title)+' ';
 if(![criteria.brand,criteria.model].every(v=>norm(v)&&body.includes(' '+norm(v)+' ')))return null;
 if(wrongDocumentedSide(criteria.part,title)||!sideExplicitlyDocumented(criteria.part,title)||
    !partRelationship(criteria,title,description).match)return null;
 const year=String(criteria.year||'');
 if(!year||listingYearStatus(title+' '+description,year)!=='documentee')return null;
 if(criteria.engine){
  const configuration=' '+norm(title+' '+description)+' ';
  if(!configuration.includes(' '+norm(criteria.engine)+' '))return null;
 }
 if(criteria.ref&&!exactListedOem(criteria,{titre:title,extrait:description}))return null;
 const oos=/(?:^|\/)(?:OutOfStock|SoldOut|Discontinued)$/i.test(String(offer.availability||''));
 if(oos)return {unavailable:true};
 if(!/(?:^|\/)InStock$/i.test(String(offer.availability||'')))return null;
 // Only the seller's product widget, not a header/footer delivery promotion.
 const badge=[...html.matchAll(/<span\b[^>]*class=["'][^"']*\bproduct-payment-text\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi)]
  .map(x=>clean(x[1]).slice(0,220)).join('. ');
 const proof=readDeliveryEvidence(badge+' '+description);
 if(!proof.dispatchFrance||proof.dispatchOutsideFrance)return null;
 const price=Number(offer.price);
 if(!Number.isFinite(price)||price<1||price>10000)return null;
 return {title,price,port:proof,availability:'stock_declare_par_la_page'};
}
// The retailer uses both 2019/24 and 08/15 to display fitment ranges.
// This convention is applied only to these MX Quad product titles.
function mxYear(title,requested){
 const explicit=String(title||'').replace(/\b((?:19|20)\d{2})\/(\d{2})\b/g,(_,start,end)=>start+'-'+start.slice(0,2)+end)
  .replace(/(?:^|\s)(\d{2})\/(\d{2})(?=$|\s|[|)])/g,(_,a,b)=>{
   const expand=x=>(Number(x)>=80?'19':'20')+x;
   return ' '+expand(a)+'-'+expand(b);
  });
 return listingYearStatus(explicit,requested);
}
export function rankMxQuadCandidates(items,criteria){
 return items.flatMap(item=>{try{
  const url=new URL(item.url);
  if(!allowed(url))return [];
  const status=mxYear(item.titre,criteria.year);
  if(status==='contradictoire'||wrongDocumentedSide(criteria.part,item.titre))return [];
  return [{item,url,priorite:Number(status==='documentee')*2+Number(sideExplicitlyDocumented(criteria.part,item.titre))}];
 }catch{return []}}).sort((a,b)=>b.priorite-a.priorite).slice(0,2);
}
export async function inspectMxQuadFrance(items,criteria){
 if(criteria?.vehicleType!=='quad'||criteria?.zone!=='france'||!/\bcardan\b/.test(norm(criteria.part)))return 0;
 const candidates=rankMxQuadCandidates(items,criteria);
 let found=0;
 await Promise.all(candidates.map(async({item,url})=>{
  try{
   const r=await fetch(url.origin+url.pathname,{redirect:'error',headers:{Accept:'text/html'},signal:AbortSignal.timeout(4900)});
   if(!r.ok||!r.body||!r.headers.get('content-type')?.includes('text/html')||Number(r.headers.get('content-length'))>MAX)return;
   const reader=r.body.getReader(), chunks=[];let len=0,truncated=false;
   try{while(true){const {done,value}=await reader.read();if(done)break;len+=value.length;
    if(len>MAX){await reader.cancel();truncated=true;break}chunks.push(value);
   }}finally{reader.releaseLock()}
   if(truncated)return;
   const proof=readMxQuadProduct(Buffer.concat(chunks).toString('utf8'),url,criteria);
   if(!proof)return;
   if(proof.unavailable){item.stock_declare='annonce_indisponible';item.preuves.disponibilite='annonce_indisponible';return;}
   if(item.stock_declare==='annonce_indisponible'||item.preuves.port?.dispatchOutsideFrance)return;
   item.titre=proof.title;item.intitule_piece=proof.title;item.prix_eur=proof.price;
   item.prix_statut='prix_page_fournisseur_a_reconfirmer';
   item.stock_declare='stock_declare_par_page_fournisseur';
   item.preuves.prix_annonce_eur=proof.price;item.preuves.prix_statut=item.prix_statut;
   item.preuves.disponibilite=proof.availability;
   item.preuves.port={...item.preuves.port,...proof.port,amount:proof.port.amount??item.preuves.port?.amount??null,
      dispatchEvidence:{kind:'expedition_annoncee_sur_fiche',document:url.href}};
   item.fiche_stock_compatibilite_fr=true;
   found++;
  }catch{/* No access bypass or fallback against a refused vendor. */}
 }));
 return found;
}
