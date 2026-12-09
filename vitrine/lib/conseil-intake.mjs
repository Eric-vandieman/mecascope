import {createHmac} from 'node:crypto';

const services=Object.freeze({
 verdict:{nom:'Mécascope Verdict',centimes:5900},
 devis:{nom:'Mécascope Devis Clair',centimes:4900},
 fiabilite:{nom:'Mécascope Fiabilité Moteur',centimes:4900}
});
const attempts=new Map();
const clean=(s,max=120)=>typeof s==='string'?s.trim().normalize('NFC').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,max):'';
const bad=(message)=>Object.assign(new Error(message),{publicMessage:message});
const validEmail=s=>s.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s);
const validUrl=(value)=>{
 if(!value)return '';
 try{
  const url=new URL(value);
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.href.length>1500)throw Error();
  return url.href;
 }catch{throw bad('Vérifiez les liens : seuls les liens HTTP ou HTTPS sont acceptés.')}
};
const label=(s)=>String(s||'').replace(/[\x00-\x1f\x7f]/g,' ').trim();
const publicError=(res,status,msg)=>res.status(status).json({ok:false,message:msg});

export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 if(req.method!=='POST')return publicError(res,405,'Méthode non autorisée.');
 try{if(new URL(req.headers.origin).host!==req.headers.host)throw Error()}
 catch{return publicError(res,403,'Origine non autorisée.')}
 if(!/^application\/json(?:;|$)/i.test(String(req.headers['content-type']||'')))return publicError(res,415,'Format non accepté.');
 const b=req.body;
 if(!b||typeof b!=='object'||Array.isArray(b)||JSON.stringify(b).length>9200||b.website)return publicError(res,400,'Demande non valide.');
 const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim().slice(0,80);
 const now=Date.now();
 for(const [key,value] of attempts)if(now-value.since>600000)attempts.delete(key);
 const recent=attempts.get(ip)||{since:now,count:0};
 if(recent.count>=6||attempts.size>5000)return publicError(res,429,'Trop de tentatives. Réessayez dans quelques minutes.');
 recent.count++;attempts.set(ip,recent);
 const form={
  service:clean(b.service,20),firstName:clean(b.firstName,70),lastName:clean(b.lastName,70),
  email:clean(b.email,254).toLowerCase(),phone:clean(b.phone,30),
  brand:clean(b.brand,100),model:clean(b.model,100),year:clean(String(b.year||''),4),
  engine:clean(b.engine,120),listingUrl:clean(b.listingUrl,1500),
  documentUrl:clean(b.documentUrl,1500),details:clean(b.details,2600),
  nonce:clean(b.nonce,36),consent:clean(b.consent,8)
 };
 try{
  if(!services[form.service])throw bad('Choisissez une prestation.');
  if(!form.firstName||!form.lastName||!validEmail(form.email)||!/^\+?[0-9]{9,15}$/.test(form.phone.replace(/[ ().-]/g,'')))throw bad('Indiquez un prénom, un nom, une adresse électronique et un téléphone valides.');
  if(!form.brand||!form.model)throw bad('Indiquez la marque et le modèle du véhicule.');
  if(form.details.length<20)throw bad('Décrivez votre besoin en au moins 20 caractères.');
  if(form.year&&!/^(18|19|20)\d{2}$/.test(form.year))throw bad('Vérifiez l’année du véhicule.');
  if(form.year&&Number(form.year)>new Date().getUTCFullYear()+1)throw bad('Vérifiez l’année du véhicule.');
  if(form.service==='fiabilite'&&!form.engine)throw bad('Indiquez la motorisation à étudier.');
  if(form.consent!=='1'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(form.nonce))throw bad('Confirmez votre accord pour transmettre la demande.');
  form.listingUrl=validUrl(form.listingUrl);
  form.documentUrl=validUrl(form.documentUrl);
 }catch(error){return publicError(res,400,error.publicMessage||'Vérifiez les champs de votre demande.')}
 const base=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!base||!key)return publicError(res,503,'Enregistrement momentanément indisponible. Aucun paiement effectué.');
 const digest=createHmac('sha256',key).update(JSON.stringify(['conseil-mecanique-v1',form.nonce,form.email])).digest('hex');
 const id=digest.slice(0,8)+'-'+digest.slice(8,12)+'-4'+digest.slice(13,16)+'-a'+digest.slice(17,20)+'-'+digest.slice(20,32);
 const reference='CON-'+digest.slice(0,12).toUpperCase();
 const offer=services[form.service];
 const details={
  _meca_intake_kind:'conseil',
  _meca_conseil_offer:form.service,
  _meca_conseil_prix_centimes:offer.centimes,
  _meca_conseil_recu_le:new Date(now).toISOString(),
  part:'Conseils mécaniques — '+offer.nom,
  vehicleType:'automobile',
  brand:form.brand,model:form.model,year:form.year,engine:form.engine,
  notes:form.details,listingUrl:form.listingUrl,documentUrl:form.documentUrl
 };
 const row={id,reference,contact:form.firstName+' '+form.lastName,email:form.email,
  telephone:form.phone.replace(/[ ().-]/g,''),details,urgent:false,statut:'deposee'};
 try{
  const saved=await fetch(base.replace(/\/$/,'')+'/rest/v1/meca_demandes_unitaires?on_conflict=id',{
   method:'POST',
   headers:{apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{}),
    'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates,return=minimal'},
   body:JSON.stringify(row),signal:AbortSignal.timeout(12000)
  });
  if(!saved.ok)throw Error('Persistence status '+saved.status);
 }catch(error){
  console.error('Conseils: enregistrement non confirmé',error.message?.slice(0,90));
  return publicError(res,503,'La réception n’a pas pu être confirmée. Réessayez sans quitter la page.');
 }
 // Notification secondaire : un échec du courriel ne fait pas perdre le dossier enregistré.
 const token=process.env.RESEND_API_KEY,sender=process.env.MECASCOPE_MAIL_FROM;
 if(token&&sender){
  const summary=[
   'Nouvelle demande de conseils mécaniques : '+offer.nom,
   'Référence : '+reference,
   'Client : '+row.contact,
   'Adresse électronique : '+form.email,
   'Téléphone : '+row.telephone,
   'Véhicule : '+[form.brand,form.model,form.year,form.engine].filter(Boolean).join(' · '),
   'Lien annonce : '+(form.listingUrl||'non fourni'),
   'Lien document : '+(form.documentUrl||'non fourni'),
   'Précisions : '+form.details,
   'Prix standard : '+(offer.centimes/100)+' euros',
   'Le dossier a été enregistré dans les demandes de l’administration. Aucun paiement effectué.'
  ].join('\n\n');
  try{
   const sent=await fetch('https://api.resend.com/emails',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({from:sender,to:['contact@xn--mcascope-b1a.fr'],reply_to:form.email,
     subject:'Mécascope · '+label(offer.nom)+' · '+reference,text:summary}),
    signal:AbortSignal.timeout(10000)
   });
   if(!sent.ok)console.error('Conseils: notification e-mail indisponible',sent.status);
  }catch{console.error('Conseils: notification e-mail non confirmée');}
 }
 return res.status(201).json({ok:true,reference,message:'Votre dossier est enregistré. Aucun paiement n’a été effectué.'});
}
