import {createHmac,timingSafeEqual} from 'node:crypto';
import {searchTerms} from './auto-france-sources.mjs';
import {exactListedOem} from './auto-exact-reference.mjs';

const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const families=new Set(['automobile','moto','scooter','quad','agricole','collection']);
const fold=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const field=(x,n)=>searchTerms(typeof x==='string'?x.slice(0,2000):'').slice(0,n).trim();
const refCode=x=>x.toUpperCase().replace(/[^A-Z0-9]/g,'');
const MAC=(key,data)=>createHmac('sha256',key).update(data).digest('hex');
export const emailAddress=x=>typeof x==='string'&&x.trim().length<=254&&/^[^\s@<>]+@[a-z0-9][a-z0-9.-]*\.[a-z]{2,63}$/i.test(x.trim())?x.trim().toLowerCase():'';
export const stableHash=(key,kind,value)=>MAC(key,kind+'\0'+value);
export function equal(a,b){
 if(typeof a!=='string'||typeof b!=='string')return false;
 const ba=Buffer.from(a),bb=Buffer.from(b);
 return ba.length===bb.length&&timingSafeEqual(ba,bb);
}
export function criteriaFrom(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const c={};
 for(const [k,max] of Object.entries({vehicleType:20,brand:75,model:90,part:140,year:4,engine:120,fuel:40,trim:150,gearbox:100,gearbox_ref:75,ref:75,colourCode:40}))
  c[k]=field(input[k],max);
 if(!families.has(c.vehicleType)||c.brand.length<2||!c.model||c.part.length<3)return null;
 if(c.year&&(!/^\d{4}$/.test(c.year)||Number(c.year)<1886||Number(c.year)>new Date().getUTCFullYear()))return null;
 // La veille utilise uniquement des références exactes, dans le périmètre explicitement choisi.
 if(!['france','monde'].includes(input.zone)||input.acceptCompatible==='oui')return null;
 const code=refCode(c.ref||c.gearbox_ref);
 if(code.length<5||code.length>24||!/\d/.test(code)||!c.ref&&!/\bbo[iî]te\b/i.test(c.part))return null;
 if(input.vin&&code===refCode(String(input.vin)))return null;
 c.ref=c.ref||c.gearbox_ref;
 c.notes=field(input.description_precise||input.notes,1100);
 return {...c,searchZone:input.zone,acceptCompatible:'non'};
}
export function createLinkToken(secret,action,id){
 if(!['confirmer','arreter','reprendre'].includes(action)||!UUID.test(id))throw Error('Invalid purpose');
 return id+'.'+MAC(secret,'meca:alert:v1:'+action+':'+id);
}
export function verifyLinkToken(secret,action,value){
 if(typeof value!=='string'||value.length!==101)return null;
 const id=value.slice(0,36);
 if(!UUID.test(id)||!['confirmer','arreter','reprendre'].includes(action))return null;
 return equal(value,createLinkToken(secret,action,id))?id:null;
}
export function shipsFromFrance(raw){
 const s=fold(raw);
 const verbs=String.raw`(?:expedi(?:e|ee|es|ees|tion)|envoi|dispatch(?:ed)?|ship(?:ping|ped)|stock|entrepot)`;
 const from=String.raw`(?:depuis|from|en direct(?:ement)? de(?:puis)?|base(?:e)? en|situe(?:e)? en)`;
 const foreign=String.raw`(?:belgique|royaume[- ]uni|allemagne|italie|espagne|lituanie|pologne|pays[- ]bas|chine|outside|votre pays)`;
 // A stock address, vendor address and free delivery TO France are not dispatch evidence.
 const strict=new RegExp(String.raw`\b(?:expedi(?:e|ee|es|ees|tion)|envoi|dispatch(?:ed)?|ship(?:ping|ped))(?:\s+directement)?\s+`+from+String.raw`\s+(?:la\s+)?france\b`,'g');
 if(new RegExp(String.raw`\b`+verbs+String.raw`\s+`+from+String.raw`\s+(?:la\s+|le\s+|l['’]\s*)?`+foreign+String.raw`\b`).test(s))return false;
 return [...s.matchAll(strict)].some(m=>{
  const before=s.slice(Math.max(0,m.index-42),m.index).split(/[.,;:|]/).at(-1);
  const after=s.slice(m.index+m[0].length,m.index+m[0].length+35);
  return !/\b(?:ne|non|pas|jamais|rarement|si|peut etre|not|sometimes)\b/.test(before)&&
   !/^\s+(?:et|ou|or|and)\b/.test(after);
 });
}
export function alertCandidate(report,fields){
 const zone=fields?.searchZone;
 if(!['france','monde'].includes(zone))return undefined;
 const france=zone==='france';
 const c={...fields,zone,formule_voulue:france?'990':'1990',acceptCompatible:'non'};
 return (Array.isArray(report?.pistes)?report.pistes:[]).find(p=>{
  const u=String(p?.url||'');
  return /^https?:\/\/[^/\s]+\//i.test(u)&&(!france||p.pays_annonce==='France'&&shipsFromFrance(p.extrait))
   &&Number(p.pertinence_etoiles)>=4&&p.annee_coherente===true&&!p.composant_seul&&!p.variantes_a_confirmer
   &&exactListedOem(c,p)&&['stock_declare_par_la_page','stock_declare_par_page_fournisseur'].includes(p.stock_declare)
   &&!p.preuves?.erreurs?.length&&!p.preuves_page?.erreurs?.length;
 });
}
