import {isOwner,isParticular,isProfessional} from '../lib/owner-session.mjs';
import handleInspection from '../lib/inspection-intake.mjs';
import handleConseil from '../lib/conseil-intake.mjs';
import intakeRequest from '../lib/intake-request.mjs';
import {randomUUID} from 'node:crypto';
import {normalizeMobile} from '../lib/ovh-sms.mjs';

const limited=(v,n=140)=>typeof v==='string'?v.trim().slice(0,n):'';
const validEmail=s=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)&&s.length<=254;
const names=['vehicleType','brand','model','year','engine','trim','vin','registration','fuel','gearbox','ref','part','budget','colourType','colourCode','notes','searchZone'];
const descriptions={vehicleType:'Catégorie',brand:'Marque',model:'Modèle',year:'Année',engine:'Motorisation / cylindrée',trim:'Version / finition',vin:'VIN / numéro de châssis',registration:'Immatriculation (donnée fournie par le client)',fuel:'Énergie',gearbox:'Transmission',ref:'Référence OEM',part:'Pièce recherchée',budget:'Budget maximal',colourType:'Couleur',colourCode:'Code peinture / teinte',notes:'Précisions',searchZone:'Zone de recherche acceptée'};
const allowTypes=new Set(['automobile','moto','scooter','quad','agricole','collection']);
// Limiteur de précaution par instance : compléter par une règle WAF distribuée avant une campagne massive.
const attempts=new Map();
function checkOrigin(req){
 try{return req.headers.origin&&new URL(req.headers.origin).host===req.headers.host}catch{return false}
}
export default async function handler(req,res){
 if(req.query?.action==='inspection-intake')return handleInspection(req,res);
 if(req.query?.action==='conseil-intake')return handleConseil(req,res);
 if(req.query?.action==='intake')return intakeRequest(req,res);
 res.setHeader('Cache-Control','private, no-store');
 if(req.method!=='POST')return res.status(405).json({message:'Méthode non autorisée'});
 if(!checkOrigin(req))return res.status(403).json({message:'Origine non autorisée'});
 if(!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({message:'Format non pris en charge'});
 const b=req.body||{};
 if(b.website)return res.status(400).json({message:'Demande refusée'});
 const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim().slice(0,80);
 const now=Date.now(),entry=attempts.get(ip)||{start:now,count:0};
 if(now-entry.start>60000){entry.start=now;entry.count=0}
 entry.count++;attempts.set(ip,entry);
 if(attempts.size>3000)for(const [key,value] of attempts){if(now-value.start>60000)attempts.delete(key)}
 if(entry.count>4)return res.status(429).json({message:'Trop de demandes successives. Réessayez dans une minute.'});
 const email=limited(b.email,254).toLowerCase(),contact=limited(b.contact,120);
 const phone=limited(b.phone,22);
 const portable=normalizeMobile(phone);
 if(!portable)return res.status(400).json({message:'Un numéro de téléphone portable valide est obligatoire pour déposer une demande (06/07 ou +33 pour la France).'});
 const urgent=b.urgent===true;
 if(!validEmail(email)||contact.length<2||!allowTypes.has(b.vehicleType)||!limited(b.brand)||!limited(b.model)||!limited(b.part)||!/^((19|20)\d{2})$/.test(String(b.year||'')))
  return res.status(400).json({message:'Complétez votre nom, e-mail, type de véhicule, marque, modèle, année et pièce recherchée.'});
 if(b.vin && !/^[A-HJ-NPR-Z0-9]{4,17}$/i.test(limited(b.vin,30)))return res.status(400).json({message:'Le VIN indiqué semble incorrect. Corrigez-le ou laissez ce champ vide.'});
 const registration=limited(b.registration,22).toUpperCase().replace(/\s/g,'');
 if(registration&&!/^[A-Z0-9-]{2,18}$/.test(registration))return res.status(400).json({message:'La plaque d’immatriculation est invalide. Corrigez-la ou laissez le champ vide.'});
 const searchZone=String(b.searchZone||'');
 if(!['france','europe','monde'].includes(searchZone))return res.status(400).json({message:'Choisissez la zone de recherche acceptée : France, Europe ou monde entier.'});
 const photos=Array.isArray(b.photos)?b.photos:[];
 if(photos.length>5)return res.status(413).json({message:'Cinq photos maximum.'});
 const allowed=new Set(['image/jpeg','image/png','image/webp']);
 let total=0;
 const attachments=[];
 for(let i=0;i<photos.length;i++){
  const photo=photos[i];
  if(!photo || !allowed.has(photo.type) || typeof photo.data!=='string' || photo.data.length>1350000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(photo.data))
   return res.status(400).json({message:'Photo non valide. Utilisez JPG, PNG ou WebP (950 Ko maximum par photo).'});
  total+=photo.data.length;
  if(total>3200000)return res.status(413).json({message:'Photos trop volumineuses (2,3 Mo cumulés maximum).'});
  attachments.push({filename:'piece-'+(i+1)+'.'+({ 'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[photo.type]),content:photo.data});
 }
 const key=process.env.RESEND_API_KEY,from=process.env.MECASCOPE_MAIL_FROM;
 if(!key||!from)return res.status(503).json({message:'L’envoi sécurisé est momentanément indisponible. Aucun dossier n’a été transmis.'});
 const reference='MECA-'+new Date().toISOString().slice(0,10).replaceAll('-','')+'-'+randomUUID().slice(0,8).toUpperCase();
 // Une demande doit exister en base avant l'envoi du courriel :
 // le suivi du devis et du paiement ne doit jamais dépendre d'une simple boîte e-mail.
 const admin=process.env.SUPABASE_SERVICE_ROLE_KEY,dbUrl=process.env.SUPABASE_URL;
 if(!admin||!dbUrl)return res.status(503).json({message:'Enregistrement du dossier indisponible. Aucun paiement engagé.',sent:false});
 let particulierId=null;
 const sessionToken=String(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('__Host-mecascope-particulier='))?.slice('__Host-mecascope-particulier='.length);
 if(sessionToken&&process.env.SUPABASE_PUBLISHABLE_KEY){
  try{
   const userResponse=await fetch(dbUrl+'/auth/v1/user',{headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+decodeURIComponent(sessionToken)},signal:AbortSignal.timeout(8000)});
   if(userResponse.ok){
    const user=await userResponse.json();
    if(user.id&&user.email_confirmed_at&&isParticular(user)&&String(user.email||'').toLowerCase()===email)particulierId=user.id;
   }
  }catch{}
 }
 const details=Object.fromEntries(names.map(name=>[name,limited(b[name],800)]));
 const saved=await fetch(dbUrl+'/rest/v1/meca_demandes_unitaires',{
  method:'POST',headers:{apikey:admin,...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{}),
   'Content-Type':'application/json',Prefer:'return=representation'},
  body:JSON.stringify({reference,contact,email,telephone:portable,details,urgent,statut:'deposee',particulier_id:particulierId}),
  signal:AbortSignal.timeout(12000)
 }).catch(()=>null);
 if(!saved?.ok)return res.status(503).json({message:'Le dossier n’a pas pu être enregistré. Réessayez.',sent:false});

 const lines=names.map(name=>descriptions[name]+' : '+limited(b[name],800)).join('\n');
 const body=(urgent?'🚨 URGENT — à examiner en priorité (option Express non souscrite)':'Nouvelle demande Mécascope')+' — '+reference+'\n\n'+lines+'\n\nClient : '+contact+'\nE-mail : '+email+'\nTéléphone : '+phone+'\nPhotos : '+attachments.length;
 try{
  const response=await fetch('https://api.resend.com/emails',{
   method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
   body:JSON.stringify({from,to:['contact@xn--mcascope-b1a.fr'],reply_to:email,subject:(urgent?'🚨 URGENT · Nouvelle demande Mécascope ':'Mécascope · Nouvelle demande ')+reference,text:body,attachments}),
   signal:AbortSignal.timeout(14000)
  });
  if(!response.ok)return res.status(200).json({sent:true,emailSent:false,reference,message:'Votre demande est enregistrée, mais la notification à Mécascope n’a pas pu être envoyée. Conservez votre référence.'});
  const confirmation=await response.json().catch(()=>({}));
  if(!confirmation.id)return res.status(200).json({sent:true,emailSent:false,reference,message:'Dossier enregistré, notification non confirmée.'});
  return res.status(200).json({sent:true,emailSent:true,reference,message:'Votre demande a été transmise à Mécascope. Conservez votre référence.'});
 }catch{return res.status(200).json({sent:true,emailSent:false,reference,message:'Dossier enregistré, mais notification momentanément indisponible. Conservez votre référence.'})}
}
