import {readDeliveryEvidence} from './auto-delivery-evidence.mjs';
// Documentary evidence extraction from seller/search excerpts. A snippet is not
// authoritative proof of OEM fitment or live inventory. Keep provenance + limits.
const norm=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const space=v=>String(v||'').replace(/\s+/g,' ').trim();
const stockYes=/\b(en stock|disponible immediatement|stock disponible|in stock|auf lager|disponibilita immediata|pronta consegna)\b/i;
const stockNo=/\b(rupture de stock|indisponible|out of stock|sold out|epuise|nicht lieferbar|non disponibile)\b/i;
const shipping=/\b(livraison|frais de port|shipping|delivery|transport|expedition)\b/i;
const badPriceContext=/\b(a partir de|d[eè]s |jusqu.a|economisez|reduction|remise|mensuel|par mois|financement|loyer|acompte|deposit|estimation|prix moyen|neuf des)\b/i;
const extractPrice=(line)=>{
 const pattern=/(?:^|[^\d])((?:\d{1,3}(?:[ \u00a0\u202f.,]\d{3})+|\d{1,6})(?:[,.]\d{2})?)\s*(€|eur\b|euros?\b)/gi;
 const found=[];
 for(const m of line.matchAll(pattern)){
  const amount=m[1].replace(/[\u00a0\u202f ]/g,'').trim();
  let normalized=amount;
  if(/^\d{1,3}(?:[.,]\d{3})+(?:[,.]\d{2})?$/.test(normalized)){
   const last=normalized.search(/[,.]\d{2}$/);
   const whole=last>=0?normalized.slice(0,last):normalized;
   normalized=whole.replace(/[.,]/g,'')+(last>=0?'.'+normalized.slice(last+1):'');
  }else if(/^\d+,\d{2}$/.test(normalized))normalized=normalized.replace(',','.');
  if(!/^\d+(?:\.\d{2})?$/.test(normalized))continue;
  const price=Number(normalized);
  if(!Number.isFinite(price)||price<1||price>1000000)continue;
  const before=line.slice(Math.max(0,m.index-75),m.index).toLowerCase();
  if(shipping.test(before)||badPriceContext.test(before))continue;
  found.push({price,trace:space(line.slice(Math.max(0,m.index-38),m.index+m[0].length+25)).slice(0,120)});
 }
 return found;
};
const labeledOem=/\b(?:OEM|O\.E\.M\.|OE|O\/E|[Rr][eé]f(?:[eé]rence)?(?:\s+(?:constructeur|origine|OEM|OE))?|original part number|[Nn]um(?:[eé]ro)?ro?\s+(?:de\s+)?pi[eè]ce|codice\s+OEM|[Pp]art(?:\s+[Nn]umber|\s+[Nn]o\.?))\s*[:#°n.\- ]{0,7}([A-Z0-9][A-Z0-9 .\/_-]{3,30})/gi;
const stopwords=/^(?:POUR|COMPATIBLE|MOTEUR|MARQUE|PIECE|DISPONIBLE|OFFICIEL|ORIGINAL|REFERENCE|CONSTRUCTEUR|IDENTIQUE|SUR|AUSSI|ET|DU|LE|LA)$/;
function candidatesFromText(raw,source){
 const refs=[];
 const text=space(raw);
 for(const m of text.matchAll(labeledOem)){
  // Trim at normal sentence or separator boundaries and avoid taking vehicle names.
  let s=String(m[1]).split(/\s+(?:pour|compatible|sur|avec|prix|stock|en stock|livraison|ref|oem|original|moteur|année|annee)\b/i)[0].trim();
  s=s.split(/[,;|()]/)[0].trim().replace(/[./\-_ ]+$/g,'');
  const code=norm(s);
  if(code.length<5||code.length>24||!/\d/.test(code)||stopwords.test(code))continue;
  if(/^(?:19|20)\d{2}$/.test(code)||/^\d{17}$/.test(code))continue;
  if(s.split(' ').length>4)continue;
  if(!/^[A-Z0-9 .\/_-]+$/i.test(s))continue;
  refs.push({reference:s.slice(0,35),categorie:'OEM mentionné (non vérifié)',source,preuve:space(m[0]).slice(0,130)});
 }
 return refs;
}
export function collectAutoEvidence(offer,criteria){
 const title=space(offer.titre),excerpt=space(offer.extrait);
 const text=title+' — '+excerpt;
 const pieces=[{text:title,where:'titre'},...excerpt.split(/[.;\n]/).filter(x=>x.length>3).slice(0,12).map(x=>({text:x,where:'extrait'}))];
 // A snippet with multiple prices does not establish which amount belongs to this part.
 const priceCandidates=[];
 for(const part of pieces)for(const p of extractPrice(part.text))priceCandidates.push({...p,where:part.where});
 const prices=[...new Set(priceCandidates.map(p=>p.price))];
 const price=prices.length===1?prices[0]:null;
 const priceEvidence=price!==null?priceCandidates.find(p=>p.price===price):null;
 const stockText=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const negative=stockNo.test(stockText),positive=!negative&&stockYes.test(stockText);
 const refs=candidatesFromText(text,'annonce');
 const target=norm(criteria?.ref);
 const matchRef=!!target&&refs.some(r=>norm(r.reference)===target);
 const hasDifferent=!!target&&refs.length>0&&!matchRef;
 const contradictions=[];
 if(prices.length>1)contradictions.push('Plusieurs prix dans le texte : aucun prix attribué automatiquement');
 if(negative)contradictions.push('Annonce signalée comme indisponible');
 if(hasDifferent)contradictions.push('Le texte cite une référence différente de la référence client');
 return {
  reference_client_vue:matchRef,
  references_oem:refs.slice(0,6),
  prix_annonce_eur:price,
  port:readDeliveryEvidence(text),
  prix_preuve:priceEvidence?{extrait:priceEvidence.trace,emplacement:priceEvidence.where}:null,
  prix_statut:price===null?'non_verifiable_depuis_extrait':'prix_affiche_a_reconfirmer',
  disponibilite:negative?'annonce_indisponible':positive?'stock_declare_par_la_page':'inconnue',
  stock_confirme:false,
  compatibilite_confirmee:false,
  erreurs:contradictions,
  source_verification:'extrait_recherche'
 };
}
export function summarizeAutoEvidence(offers,criteria){
 const refs=new Map();
 let prices=0,declared=0,unknown=0,out=0,conflicts=0;
 for(const o of offers){
  const ev=o.preuves||collectAutoEvidence(o,criteria);
  if(ev.prix_annonce_eur!==null)prices++;
  if(ev.disponibilite==='stock_declare_par_la_page')declared++;
  else if(ev.disponibilite==='annonce_indisponible')out++;
  else unknown++;
  conflicts+=(ev.erreurs||[]).length;
  for(const candidate of ev.references_oem||[]){
   const key=norm(candidate.reference),current=refs.get(key)||{reference:candidate.reference,nb_sources:0,sources:[]};
   if(!current.sources.includes(o.domaine||o.url)){current.sources.push(o.domaine||o.url);current.nb_sources++;}
   refs.set(key,current);
  }
 }
 return {
  pistes_analysees:offers.length,prix_releves_a_confirmer:prices,
  stock_declare:declared,stock_inconnu:unknown,annonces_indisponibles:out,
  references_oem_citees:[...refs.values()].sort((a,b)=>b.nb_sources-a.nb_sources).slice(0,15),
  risques_detectes:conflicts,
  aucun_stock_confirme:true,
  avertissement:'Les prix et disponibilités lus dans les extraits peuvent être périmés. La compatibilité et le stock ne sont pas confirmés sans une vérification complémentaire.'
 };
}
