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
export function memberLabel(m){return isPresident(m)?'Président MS Prestige':m?.status==='pending'?'Candidature en attente':tiers[activeTier(m)]||tiers.classic;}
export function avatarTier(m){const tier=activeTier(m);return isPresident(m)?'president':tier.startsWith('vip')?'vip':tier.startsWith('gold')?'gold':tier.startsWith('black')?'black':'classic';}
export function publicMember(m,options={}){
 const signature=options?.signature===true&&m.status==='approved'&&!isPresident(m);
 const pseudo=isPresident(m)?'Eric':validAlias(m.pseudo,m.full_name,m)?m.pseudo:'Membre '+String(m.user_id).slice(0,6).toUpperCase();
 return {id:m.user_id,pseudo:m.name_visibility==='real'&&m.status==='approved'&&!isPresident(m)&&m.full_name?m.full_name:pseudo,roleLabel:signature?'Membre Signature':memberLabel(m),president:isPresident(m),avatarTier:signature?'signature':avatarTier(m),avatarKey:m.avatar_key||null,founder:m.admission_review?.founding_member===true};
}
export const memberColumns='user_id,status,pseudo,full_name,privilege_tier,privilege_until,avatar_key,name_visibility';
// Browser JPEG encoders can add ICC/EXIF markers. Strip all application and
// comment segments, verify the frame and scans, and store only image data.
export function sanitizeAvatar(bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length<12||bytes.length>512000||bytes[0]!==255||bytes[1]!==216)return null;
 const chunks=[bytes.subarray(0,2)];let pos=2,frame=false,scan=false;
 const frames=new Set([0xc0,0xc1,0xc2]);
 while(pos<bytes.length){
  const start=pos;if(bytes[pos++]!==255)return null;while(pos<bytes.length&&bytes[pos]===255)pos++;if(pos>=bytes.length)return null;const mark=bytes[pos++];
  if(mark===0xd9)return frame&&scan&&pos===bytes.length?Buffer.concat([...chunks,bytes.subarray(start,pos)]):null;
  if(mark===0x00||mark===0xd8||mark===0x01||(mark>=0xd0&&mark<=0xd7)||pos+2>bytes.length)return null;
  const len=bytes.readUInt16BE(pos),end=pos+len;if(len<2||end>bytes.length)return null;
  const meta=(mark>=0xe0&&mark<=0xef)||mark===0xfe;
  if(frames.has(mark)){if(frame||len<11)return null;const h=bytes.readUInt16BE(pos+3),w=bytes.readUInt16BE(pos+5);if(!w||!h||w>1024||h>1024||bytes[pos+2]!==8)return null;frame=true;}
  if(!meta)chunks.push(bytes.subarray(start,end));pos=end;
  if(mark===0xda){if(!frame||len<6)return null;scan=true;const dataStart=pos;while(pos<bytes.length){if(bytes[pos]!==255){pos++;continue;}const offset=pos;while(pos<bytes.length&&bytes[pos]===255)pos++;if(pos>=bytes.length)return null;const next=bytes[pos];if(next===0||next>=0xd0&&next<=0xd7){pos++;continue;}pos=offset;break;}if(pos===bytes.length||pos===dataStart)return null;chunks.push(bytes.subarray(dataStart,pos));}
 }
 return null;
}
export function validAvatar(bytes){return !!sanitizeAvatar(bytes);}
