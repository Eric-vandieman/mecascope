// Source policy for Mécascope's internal search. Search shortcuts are not results.
export const excludedSearchDomains=Object.freeze(['leboncoin.fr','leboncoin.com','lbc.fr']);
const sameDomain=(host,domain)=>host===domain||host.endsWith('.'+domain);
const knownBlocked=host=>excludedSearchDomains.some(domain=>sameDomain(String(host||'').toLowerCase().replace(/\.+$/,''),domain));
const parsed=value=>{try{return new URL(value)}catch{return null}};
export function isExcludedSearchResult(value){
 const url=value instanceof URL?value:parsed(value);
 if(!url)return false;
 if(knownBlocked(url.hostname))return true;
 // Search meta results sometimes use a redirect rather than a direct listing.
 for(const k of ['url','u','target','dest','redirect','destination','q']){
  const v=url.searchParams.get(k);
  if(!v)continue;
  const target=parsed(v)||parsed('https://'+v);
  if(target&&knownBlocked(target.hostname))return true;
 }
 return false;
}
export function isFacebookDomain(value){
 const url=value instanceof URL?value:parsed(value);
 return !!url&&sameDomain(url.hostname.toLowerCase().replace(/\.+$/,''),'facebook.com');
}
export function facebookListingLink(value){
 const url=parsed(value);
 if(!url||url.protocol!=='https:'||url.port||url.username||url.password||!isFacebookDomain(url)||isExcludedSearchResult(url))return null;
 const match=url.pathname.match(/^\/marketplace\/item\/(\d{5,24})\/?$/i);
 if(!match)return null;
 return 'https://www.facebook.com/marketplace/item/'+match[1]+'/';
}
