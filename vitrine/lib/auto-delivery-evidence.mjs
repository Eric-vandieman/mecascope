// Expose a delivery amount only when the listing ties a fixed price to port.
// This is documentary evidence, never a quote or a guarantee for the buyer's address.
export function readDeliveryEvidence(value){
 const normalized=String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ');
 const prefix='(?:frais (?:de port|de livraison)|livraison|port|expedition)';
 const fixed=new RegExp('(?:^|[^a-z])'+prefix+'\\s*(?::|a|de)?\\s*(\\d{1,4}(?:[,.]\\d{2})?)\\s*(?:€|eur(?:os?)?\\b)(?!\\s*(?:offerts?\\s+d[eè]s|seulement a partir))','gi');
 const free=new RegExp('(?:^|[^a-z])'+prefix+'\\s*(?::|est)?\\s*(?:gratuite?|offerte?)\\b','gi');
 const condition=/^\s*(?:\*|des\b|au[- ]dela|a partir|a compter|pour (?:tout|les commandes|les achats|les membres|les abonnes)|si |selon |sous reserve|via abonnement|avec abonnement|en point relais)/i;
 const amounts=new Set();
 for(const pattern of [fixed,free])for(const hit of normalized.matchAll(pattern)){
  const after=normalized.slice(hit.index+hit[0].length,hit.index+hit[0].length+90);
  const before=normalized.slice(Math.max(0,hit.index-35),hit.index);
  if(condition.test(after)||/(?:promo|offre|hors)\s*$/i.test(before))continue;
  amounts.add(hit[1]?Number(hit[1].replace(',','.')):0);
 }
 const explicitFrom=/\b(?:(?:expedie(?:e|s|es)?|expedition|envoi)\s+(?:directement\s+)?(?:depuis|au depart de)|(?:shipped|ships|shipping|dispatch(?:ed|es)?)\s+from)\s+(?:la\s+|le\s+|les\s+|l['’]\s*)?(france|belgique|belgium|allemagne|germany|italie|italy|espagne|spain|pologne|poland|royaume[- ]uni|pays[- ]bas|netherlands|chine|china|portugal|suede|suisse|lituanie|lithuania|etats[- ]unis|united states|united kingdom|london)\b/gi;
 let france=false,overseas=false;
 for(const hit of normalized.matchAll(explicitFrom)){
  const before=normalized.slice(Math.max(0,hit.index-38),hit.index).split(/[.,;:|]/).at(-1);
  const after=normalized.slice(hit.index+hit[0].length,hit.index+hit[0].length+38);
  if(/\b(?:ne|non|pas|jamais|rarement|si|peut etre|not|never|may|might|if)\b/i.test(before))continue;
  if(hit[1].toLowerCase()!=='france'||/^\s+(?:ou|et|or|and)\b/i.test(after))overseas=true;
  else france=true;
 }
 return {amount:amounts.size===1?[...amounts][0]:null,conflict:amounts.size>1,dispatchFrance:france&&!overseas,dispatchOutsideFrance:overseas};
}
export function mergeDeliveryEvidence(a,b){
 return {amount:a.conflict||b.conflict||(a.amount!==null&&b.amount!==null&&a.amount!==b.amount)?null:b.amount??a.amount,
  conflict:a.conflict||b.conflict||(a.amount!==null&&b.amount!==null&&a.amount!==b.amount),
  dispatchFrance:(a.dispatchFrance||b.dispatchFrance)&&!(a.dispatchOutsideFrance||b.dispatchOutsideFrance),
  dispatchOutsideFrance:a.dispatchOutsideFrance||b.dispatchOutsideFrance};
}
