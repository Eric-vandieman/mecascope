export function merchantGroup(offer){
 const domain=String(offer?.domaine||'').trim().toLowerCase().replace(/^www\./,'');
 if(domain==='careconord-pieces-occasion.fr')return 'careco.fr';
 if(domain.endsWith('.francecasse.fr'))return 'francecasse.fr';
 if(domain.endsWith('.mehariclub.com'))return 'mehariclub.com';
 return domain;
}
export function diversifyEqualRatings(sorted){
 const tiers=new Map();
 for(const entry of sorted){
  const stars=Number(entry.pertinence_etoiles)||0;
  if(!tiers.has(stars))tiers.set(stars,new Map());
  const byDomain=tiers.get(stars), domain=merchantGroup(entry)||'_none';
  if(!byDomain.has(domain))byDomain.set(domain,[]);
  byDomain.get(domain).push(entry);
 }
 const out=[];
 for(const [,domains] of [...tiers].sort(([a],[b])=>b-a)){
  let i=0,more;
  do{
   more=false;
   for(const offers of domains.values())if(i<offers.length){out.push(offers[i]);more=true;}
   i++;
  }while(more);
 }
 return out;
}
