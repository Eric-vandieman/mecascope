const domain='motuvo.eu';
const normalized=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const engineRequest=/^(?:(?:un |le |recherche (?:de )?)?(?:moteur|motor|engine|bloc moteur|bloc nu|engine block|short block|long block))\b/;
const accessory=/\b(?:support|silentbloc|huile|filtre|joint|pompe|injecteur|culasse|courroie|turbo|faisceau|boitier|calculateur|alternateur|volant|demarreur|leve vitre|essuie glace|ventilateur|hvac|mount|oil|gasket|pump)\b/;
const block=/\b(?:bloc moteur|bloc nu|engine block|short block|motorblock)\b/;
export function shouldSearchMotuvo(criteria){
 const part=normalized(criteria.part);
 return criteria.zone==='monde'&&['automobile','collection'].includes(criteria.vehicleType)
  &&engineRequest.test(part)&&!accessory.test(part);
}
export function isMotuvoDomain(url){return [domain,'www.'+domain].includes(url.hostname.toLowerCase());}
export function motuvoListing(url){
 if(!isMotuvoDomain(url)||url.protocol!=='https:'||url.port||!/^\/(?:[a-z]{2}\/)?engines\/[a-z\d][a-z\d-]*\/?$/i.test(url.pathname))return null;
 const slug=url.pathname.split('/').filter(Boolean).at(-1).toLowerCase();
 return new URL('https://'+domain+'/fr/engines/'+slug);
}
export function matchesMotuvoRequest(criteria,title,excerpt,url){
 const name=normalized(title);
 if(accessory.test(name.replace(/\b(?:sans|without) (?:turbo|alternateur|demarreur)\b/g,'')))return false;
 if(block.test(normalized(criteria.part))!==block.test(name))return false;
 // Compare the supplied reference against bounded tokens, never substrings of other variants.
 const ref=normalized(criteria.ref).replace(/ /g,'');
 if(ref.length<3)return true;
 const words=normalized(title+' '+(url?.pathname?.split('/').filter(Boolean).at(-1)||'')).split(' ');
 const refMatch=words.some((_,i)=>{
  let joined='';
  for(let j=i;j<words.length&&joined.length<ref.length;j++){
   joined+=words[j];
   if(joined===ref)return true;
  }
  return false;
 });
 const declared=String(excerpt||'').match(/(?:part (?:number|no\.?)[\s:]+|numéro de pièce[\s:]+|référence moteur[\s:]+)([a-z\d][a-z\d.-]{2,})/gi)||[];
 const declaredMatch=declared.some(line=>normalized(line.split(/(?:part (?:number|no\.?)[\s:]+|numéro de pièce[\s:]+|référence moteur[\s:]+)/i).at(-1)).replace(/ /g,'')===ref);
 return refMatch||declaredMatch;
}
export function motuvoQuery(criteria){
 const clean=value=>String(value||'').replace(/\b[^\s@]+@[^\s@]+\b/g,' ').replace(/\b[A-HJ-NPR-Z0-9]{17}\b/gi,' ').replace(/(?:\+\d[\d .-]{7,}\d|\b0[1-9](?:[ .-]?\d{2}){4}\b)/g,' ').replace(/[^\p{L}\p{N}. -]+/gu,' ').trim();
 const vehicle=[criteria.ref,criteria.brand,criteria.model,criteria.year,criteria.engine].map(clean).filter(Boolean).join(' ');
 return (vehicle+' '+(block.test(normalized(criteria.part))?'engine block bloc moteur':'car engine moteur')).slice(0,320);
}
