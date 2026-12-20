import {activeTier,commissionRate} from './concierge-catalog.mjs';
import {isPresident} from './prestige-member.mjs';
export const isExternal=c=>c?.details?.market_origin==='external';
export const isOffer=c=>!!c&&['sale','considering'].includes(c.intent);
export const marketVisible=(c,m,profile,uid,now=Date.now())=>{
 if(c?.status!=='published'||m?.status==='suspended')return false;
 if(isOffer(c)&&marketSection(c)!=='selection'&&m?.status!=='approved')return false;
 if(isOffer(c)&&marketSection(c)===null&&!isPresident(m)&&c.owner_id!==uid)return false;
 if(c.owner_id===uid||isPresident(m))return true;
 if(!isOffer(c))return !isExternal(c)&&m?.status==='approved';
 const approved=m?.status==='approved';if(!approved&&!profile?.buyer)return false;
 const delay=approved?(activeTier(m,now)==='classic'?48:0):96;
 return now-Date.parse(c.published_at||c.created_at)>=delay*3600000;
};
export const distributionOf=c=>c?.details?.market_distribution==='exclusive'?'exclusive':'selection';
export const exclusivityVerified=c=>distributionOf(c)==='exclusive'&&Number.isFinite(Date.parse(c?.details?.market_exclusive_verified_at));
export const marketSection=c=>distributionOf(c)==='selection'?'selection':exclusivityVerified(c)?'exclusive':null;
export function distributionDetails(details,mode,{preserve=false}={}){
 const next={...details,market_distribution:mode==='exclusive'?'exclusive':'selection'};
 delete next.market_exclusive_verified_at;
 if(preserve&&mode==='exclusive'&&exclusivityVerified({details}))next.market_exclusive_verified_at=details.market_exclusive_verified_at;
 return next;
}
export const sellerCommission=(c,tier,scope)=>exclusivityVerified(c)?1:commissionRate(tier,scope);
export const offerVisible=(c,m,profile,uid,now)=>isOffer(c)&&marketSection(c)!==null&&marketVisible(c,m,profile,uid,now);
export const contactActions={information:'Demande de renseignements',interest:'Intérêt pour le véhicule',negotiation:'Négociation du prix'};
export function contactReason(b){const kind=Object.hasOwn(contactActions,b?.kind)?b.kind:null;const reason=typeof b?.reason==='string'?b.reason.trim().slice(0,800):'';return (kind?contactActions[kind]+' · ':'')+(reason||'Renseignement demandé via Mécascope');}
export function externalDetails(d){return {...d,market_origin:'external'};}
export const validPrice=v=>Number.isFinite(Number(v))&&Number(v)>0&&Number(v)<=100000000;
export const validCountry=v=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=80;
