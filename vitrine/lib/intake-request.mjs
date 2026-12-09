import {createHmac,randomUUID} from 'node:crypto';

const categories=new Set(['automobile','moto','scooter','quad','agricole','collection','utilitaire','autre']);
const zones=new Set(['france','international']);
const intakeLimit=new Map();
const clean=(value,max=120)=>typeof value==='string'?value.trim().replace(/[\x00-\x1f\x7f]+/g,' ').slice(0,max):'';
const emailPattern=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const clientError=message=>Object.assign(new Error(message),{validation:true});
const money=input=>/^[1-9]\d{0,6}$/.test(String(input??''))?Number(input):null;
const plausibleYear=input=>/^(18|19|20)\d{2}$/.test(String(input??''))&&Number(input)<=new Date().getUTCFullYear()+1;

export function intakeRecord(b,id=randomUUID(),now=new Date()){
 const {kind,zone}=b;
 if(!['part','vehicle'].includes(kind)||!zones.has(zone))throw clientError('Choisissez le type et la zone de recherche : France ou International.');
 const category=clean(b.category),firstName=clean(b.firstName,60),lastName=clean(b.lastName,60);
 const email=clean(b.email,254).toLowerCase(),telephone=clean(b.phone,35).replace(/[\s().-]/g,'');
 if(!firstName||!lastName||!emailPattern.test(email)||/@sessions\.mecascope\.fr$/i.test(email)||!/^\+?[0-9]{9,15}$/.test(telephone))
  throw clientError('Indiquez votre nom, votre prénom, un e-mail et un numéro de téléphone valides.');
 if(!categories.has(category))throw clientError('Précisez la catégorie du véhicule.');
 const details={_meca_intake_kind:kind,_meca_intake_v1:true,firstName,lastName,vehicleType:category,searchZone:zone==='international'?'monde':'france',
  notes:clean(b.details,2600),brand:clean(b.make),model:clean(b.model),year:clean(String(b.year??''),4)};
 if(kind==='part'){
  const part=clean(b.partName,190),vin=clean(b.vin,40).replace(/[ -]/g,'').toUpperCase(),oem=clean(b.oem,100),reference=clean(b.reference,100);
  if(!details.brand||!details.model||!plausibleYear(b.year)||part.length<2||details.notes.length<5)
   throw clientError('Indiquez la marque, le modèle, l’année et le nom de la pièce.');
  if((vin&&!/^[A-HJ-NPR-Z0-9]{4,17}$/.test(vin))||Math.max(vin.length,oem.length,reference.length)<3)
   throw clientError('Indiquez un VIN ou numéro de châssis valide, une référence OEM ou la référence de la pièce.');
  Object.assign(details,{part,vin,ref:oem||reference,oem,partReference:reference,
   gearbox_ref:/(bo[iî]te|transmission)/i.test(part)?reference:'',engine:clean(b.engine,120),gearbox:clean(b.transmission,100),
   _meca_reply_due_at:new Date(now.getTime()+86400000).toISOString()});
 }else{
  const budgetMax=money(b.budgetMax),budgetMin=money(b.budgetMin),yearMin=b.yearMin,mileage=String(b.mileageMax??'');
  if(!budgetMax||(b.budgetMin&&!budgetMin)||(budgetMin&&budgetMin>budgetMax))throw clientError('Indiquez un budget maximal et vérifiez la fourchette de prix.');
  if(details.notes.length<5)throw clientError('Décrivez le véhicule souhaité ou votre usage.');
  if((yearMin&&!plausibleYear(yearMin))||(mileage&&!/^\d{1,7}$/.test(mileage)))throw clientError('Vérifiez l’année et le kilométrage maximum.');
  Object.assign(details,{part:'Véhicule complet',year:plausibleYear(yearMin)?String(yearMin):'',yearMin:yearMin?String(yearMin):'',budget:String(budgetMax),
   budgetMin:budgetMin?String(budgetMin):'',mileageMax:mileage,
   fuel:clean(b.fuel,100),gearbox:clean(b.transmission,100)});
  for(const name of ['location','deadline','bodyStyle','seats','condition','constraints','tradeoffs','repatriation'])details[name]=clean(b[name],180);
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
