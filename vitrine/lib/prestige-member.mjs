import {activeTier,tiers} from './concierge-catalog.mjs';
const PRESIDENT_ID='09eef6c5-c9c9-4dad-93ba-11b9185cb1a7';
export const isPresident=m=>m?.user_id===PRESIDENT_ID&&m.status==='approved';
const normalized=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const compact=s=>normalized(s).replace(/ /g,'');
export function validAlias(pseudo,fullName,member){
 if(!pseudo||!normalized(pseudo))return false;
 if(isPresident(member))return normalized(pseudo)==='eric';
 const alias=normalized(pseudo),name=normalized(fullName),words=name.split(' ').filter(x=>x.length>1);
 if(/\b(?:president|fondateur|createur|administration|admin|mecascope|moderateur)\b/.test(alias))return false;
 if(name&&(compact(alias)===compact(name)||words.some(w=>alias.split(' ').includes(w))))return false;
 return true;
}
export function memberLabel(m){return isPresident(m)?'Président Mécascope Prestige':tiers[activeTier(m)]||tiers.classic;}
export function publicMember(m){
 const pseudo=isPresident(m)?'Eric':validAlias(m.pseudo,m.full_name,m)?m.pseudo:'Membre '+String(m.user_id).slice(0,6).toUpperCase();
 return {id:m.user_id,pseudo,roleLabel:memberLabel(m),president:isPresident(m),avatarKey:m.avatar_key||null};
}
export const memberColumns='user_id,status,pseudo,full_name,privilege_tier,privilege_until,avatar_key';
// Canvas JPEGs contain no EXIF/ICC/comments; reject other formats and metadata.
export function validAvatar(bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length<12||bytes.length>512000||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)return false;
 let pos=2;while(pos+3<bytes.length){if(bytes[pos++]!==255)return false;while(bytes[pos]===255)pos++;const marker=bytes[pos++];if(marker===0xda)return true;if(marker===0xd9||marker===0x00||marker===0xfe||(marker>=0xe1&&marker<=0xef))return false;let size=bytes.readUInt16BE(pos);if(size<2||pos+size>bytes.length)return false;pos+=size;}return false;
}
