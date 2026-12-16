import {createHmac,randomUUID} from 'node:crypto';
import {camperCriteria} from './camping-criteria.mjs';

const categories=new Set(['automobile','moto','scooter','quad','agricole','collection','utilitaire','autre','camping']);
const zones=new Set(['france','international']);
const intakeLimit=new Map();
const clean=(value,max=120)=>typeof value==='string'?value.trim().replace(/[\x00-\x1f\x7f]+/g,' ').slice(0,max):'';
const emailPattern=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const clientError=message=>Object.assign(new Error(message),{validation:true});
const money=input=>/^[1-9]\d{0,6}$/.test(String(input??''))?Number(input):null;
const radiusChoices=new Set(['50','100','200','500']);
const yesNo=new Set(['oui','non']);
const fuels=new Set(['Essence','Diesel','Électrique','Hybride']);
const seatChoices=new Set(['3','5','7','9']);
const shortlist=(v,max)=>[...new Set(clean(v,max).split(/[,;]+/).map(x=>x.trim()).filter(x=>x&&!/^sans pr[ée]f[ée]rence$/i.test(x)))].slice(0,12);
const plausibleYear=input=>/^(18|19|20)\d{2}$/.test(String(input??''))&&Number(input)<=new Date().getUTCFullYear()+1;

// Une référence exploitable peut remplacer l’identification du véhicule.
export function hasSearchablePartReference(...values){
 return values.some(value=>{
  const code=clean(value,100).normalize('NFD').replace(/[^a-zA-Z0-9]/g,'');
  return code.length>=5&&code.length<=24&&/\d/.test(code);
 });
}

export function intakeRecord(b,id=randomUUID(),now=new Date(),{directAdmin=false,prospect=false}={}){
 const {kind,zone}=b;
 if(!['part','vehicle'].includes(kind)||(!zones.has(zone)&&!(kind==='vehicle'&&zone==='radius')))throw clientError('Choisissez une zone de recherche valide.');
 const category=clean(b.category),firstName=clean(b.firstName,60),lastName=clean(b.lastName,60);
 const email=clean(b.email,254).toLowerCase(),telephone=clean(b.phone,35).replace(/[\s().-]/g,'');
 const optionalIdentity=directAdmin&&prospect;
 if((!optionalIdentity&&(!firstName||!lastName||!email||!telephone))||
    (email&&(!emailPattern.test(email)||/@sessions\.mecascope\.fr$/i.test(email)))||
    (telephone&&!/^\+?[0-9]{9,15}$/.test(telephone)))
  throw clientError('Indiquez votre nom, votre prénom, un e-mail et un numéro de téléphone valides.');
 if(!categories.has(category)||(kind==='part'&&category==='camping'))throw clientError('Précisez la catégorie du véhicule.');
 const details={_meca_intake_kind:kind,_meca_intake_v1:true,firstName,lastName,vehicleType:category,searchZone:zone==='international'?'monde':'france',
  notes:clean(b.details,2600),brand:clean(b.make),model:clean(b.model),year:clean(String(b.year??''),4)};
 if(kind==='part'){
  const part=clean(b.partName,190),vin=clean(b.vin,40).replace(/[ -]/g,'').toUpperCase(),oem=clean(b.oem,100),reference=clean(b.reference,100);
  if((!directAdmin||b.year)&&!plausibleYear(b.year)||part.length<2||!directAdmin&&details.notes.length<5)
   throw clientError('Indiquez l’année, le nom de la pièce et quelques précisions.');
  if((!details.brand||!details.model)&&!hasSearchablePartReference(oem,reference))
   throw clientError('Indiquez la marque et le modèle, ou une référence de pièce précise.');
  if((vin&&!/^[A-HJ-NPR-Z0-9]{4,17}$/.test(vin))||!directAdmin&&Math.max(vin.length,oem.length,reference.length)<3)
   throw clientError('Indiquez un VIN ou numéro de châssis valide, une référence OEM ou la référence de la pièce.');
  const ref=(!details.brand||!details.model)?[oem,reference].find(v=>hasSearchablePartReference(v)):oem||reference;
  Object.assign(details,{part,vin,ref,oem,partReference:reference,
   gearbox_ref:/(bo[iî]te|transmission)/i.test(part)?reference:'',engine:clean(b.engine,120),gearbox:clean(b.transmission,100),
   _meca_reply_due_at:new Date(now.getTime()+86400000).toISOString()});
  if(directAdmin)Object.assign(details,{trim:clean(b.partTrim,120),fuel:clean(b.partFuel,40),
   registration:clean(b.registration,22).toUpperCase(),budget:money(b.partBudget)?String(money(b.partBudget)):'',
   colourCode:clean(b.colourCode,120),acceptCompatible:b.acceptCompatible==='oui'?'oui':'non'});
 }else{
  const postalCode=typeof b.postalCode==='string'?b.postalCode.trim():'',radiusKm=String(b.radiusKm??'');
  if(zone==='radius'){
   if(!/^\d{5}$/.test(postalCode)||!radiusChoices.has(radiusKm))throw clientError('Indiquez un code postal français à cinq chiffres et choisissez 50, 100, 200 ou 500 km.');
   Object.assign(details,{searchZone:'rayon',postalCode,radiusKm});
  }
  if(category==='camping')Object.assign(details,camperCriteria(b,clientError));
  if(category==='quad'&&['quad','ssv','scooter'].includes(b.lightVehicleType))details.lightVehicleType=b.lightVehicleType;
  const brands=shortlist(b.make,180),models=shortlist(b.model,220);
  Object.assign(details,{brand:brands.join(', '),model:models.join(', '),brands,models});
  const selections=['inspectionRequired','registrationRequired','serviceHistoryRequired','converted'];
  for(const name of selections){
   const value=clean(b[name],20);
   if(value&&!yesNo.has(value))throw clientError('Vérifiez les critères obligatoires du véhicule.');
   if(value)details[name]=value;
  }
  const seats=category==='camping'?'':String(b.seats??''),fuel=clean(b.fuel,100);
  if(b.criteriaVersion===2&&((fuel&&!fuels.has(fuel))||(seats&&!seatChoices.has(seats))))
   throw clientError('Vérifiez l’énergie et le nombre de places.');
  if(b.criteriaVersion===2&&selections.slice(0,3).some(k=>!yesNo.has(details[k])))
   throw clientError('Précisez si le contrôle technique, la carte grise et l’historique sont obligatoires.');
  const budgetMax=money(b.budgetMax),budgetMin=money(b.budgetMin),yearMin=b.yearMin,mileage=String(b.mileageMax??'');
  if(!budgetMax||(b.budgetMin&&!budgetMin)||(budgetMin&&budgetMin>budgetMax))throw clientError('Indiquez un budget maximal et vérifiez la fourchette de prix.');
  if(!directAdmin&&details.notes.length<5)throw clientError('Décrivez le véhicule souhaité ou votre usage.');
  if((yearMin&&!plausibleYear(yearMin))||(mileage&&!/^\d{1,7}$/.test(mileage)))throw clientError('Vérifiez l’année et le kilométrage maximum.');
  Object.assign(details,{part:'Véhicule complet',year:plausibleYear(yearMin)?String(yearMin):'',yearMin:yearMin?String(yearMin):'',budget:String(budgetMax),
   budgetMin:budgetMin?String(budgetMin):'',mileageMax:mileage,
   fuel,engine:clean(b.vehicleEngine,120),trim:clean(b.vehicleTrim,120),gearbox:clean(b.transmission,100),constraints:clean(b.constraints,300),requiredOptions:clean(b.requiredOptions,300)});
  for(const name of ['location','deadline','bodyStyle','seats','condition','tradeoffs','repatriation'])details[name]=name==='seats'&&category==='camping'?'':clean(b[name],180);
  for(const name of ['brand','model'])if(/^sans pr[ée]f[ée]rence$/i.test(details[name]))details[name]='';
 }
 return {id,reference:'MEC-'+(kind==='part'?'PIE-':'VEH-')+id.replaceAll('-','').slice(0,12).toUpperCase(),
  contact:firstName+' '+lastName,email,telephone,details,urgent:false,statut:'deposee'};
}

export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 if(req.method!=='POST')return res.status(405).json({message:'Méthode non autorisée.'});
 try{if(new URL(req.headers.origin).host!==req.headers.host)throw Error()}catch{return res.status(403).json({message:'Origine non autorisée.'})}
 if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return res.status(415).json({message:'Format non pris en charge.'});
 const b=req.body;
 if(!b||typeof b!=='object'||Array.isArray(b)||JSON.stringify(b).length>14000||b.website)return res.status(400).json({message:'Demande invalide.'});
 const now=Date.now(),ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim().slice(0,80);
 for(const [k,v] of intakeLimit)if(now-v.start>600000)intakeLimit.delete(k);
 const attempt=intakeLimit.get(ip)||{start:now,count:0};
 if(attempt.count>=6||intakeLimit.size>=5000)return res.status(429).json({message:'Réessayez dans quelques minutes.'});
 attempt.count++;intakeLimit.set(ip,attempt);
 let row;
 try{row=intakeRecord(b)}catch(error){if(error.validation)return res.status(400).json({message:error.message});throw error}
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY,base=process.env.SUPABASE_URL;
 if(!key||!base)return res.status(503).json({message:'Le formulaire est momentanément indisponible. Réessayez sans effectuer de paiement.'});
 if(typeof b.nonce==='string'&&/^[a-f0-9-]{36}$/i.test(b.nonce)){
  const { _meca_reply_due_at, ...criteria }=row.details;
  const digest=createHmac('sha256',key).update(JSON.stringify(['intake-v1',b.nonce,row.email,row.telephone,criteria])).digest('hex');
  const id=digest.slice(0,8)+'-'+digest.slice(8,12)+'-4'+digest.slice(13,16)+'-a'+digest.slice(17,20)+'-'+digest.slice(20,32);
  row=intakeRecord(b,id);
 }
 try{
  const saved=await fetch(base.replace(/\/$/,'')+'/rest/v1/meca_demandes_unitaires?on_conflict=id',{
   method:'POST',headers:{apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{}),'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates,return=minimal'},
   body:JSON.stringify(row),signal:AbortSignal.timeout(10000)
  });
  if(!saved.ok)throw Error('Intake persistence '+saved.status);
 }catch{return res.status(503).json({message:'La réception n’a pas pu être confirmée. Réessayez dans quelques instants.'})}
 return res.status(201).json({sent:true,reference:row.reference,message:row.details._meca_intake_kind==='part'?
  'Votre demande est enregistrée. Mécascope vous répond sous 24 h. Aucun paiement n’a été effectué.':
  'Votre demande est enregistrée. Mécascope vous recontactera pour préciser votre projet. Aucun paiement n’a été effectué.'});
}
