// Mécascope - événements Resend signés (Svix) pour devis et courriers de questions clients.
// Les statuts sont idempotents : aucune ouverture humaine n'est inférée d'une livraison.
import {createHmac,timingSafeEqual} from 'node:crypto';
export const config={api:{bodyParser:false},maxDuration:15};
const reEmail=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail=(res,status,message)=>res.status(status).json({message});
function authentic(raw,headers,secret){
 const id=String(headers['svix-id']||'');
 const timestamp=String(headers['svix-timestamp']||'');
 const signatures=String(headers['svix-signature']||'');
 const when=Number(timestamp);
 if(!id||!Number.isFinite(when)||Math.abs(Date.now()/1000-when)>300||!signatures)return false;
 if(!secret?.startsWith('whsec_'))return false;
 let key;
 try{key=Buffer.from(secret.slice(6),'base64')}catch{return false}
 if(key.length<20)return false;
 const digest=createHmac('sha256',key).update(id+'.'+timestamp+'.'+raw).digest();
 return signatures.split(/\s+/).some(part=>{
  const [version,signature]=part.split(',');
  if(version!=='v1'||!signature)return false;
  try{const received=Buffer.from(signature,'base64');return received.length===digest.length&&timingSafeEqual(received,digest)}
  catch{return false}
 });
}
async function readBody(req){
 let total=0,parts=[];
 for await(const chunk of req){
  total+=chunk.length;if(total>65536)throw Error('Payload trop volumineux');
  parts.push(chunk);
 }
 return Buffer.concat(parts).toString('utf8');
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return fail(res,405,'Méthode non autorisée');
 const secret=process.env.RESEND_WEBHOOK_SIGNING_SECRET;
 if(!secret)return fail(res,503,'Webhook non configuré');
 let raw;
 try{raw=await readBody(req)}catch{return fail(res,413,'Corps invalide')}
 if(!authentic(raw,req.headers,secret))return fail(res,401,'Signature Resend invalide');
 let event;try{event=JSON.parse(raw)}catch{return fail(res,400,'Événement invalide')}
 const type=String(event?.type||'');
 if(!['email.delivered','email.opened','email.clicked'].includes(type))return res.status(200).json({ok:true,ignored:true});
 const mailId=String(event?.data?.email_id||'');
 if(!reEmail.test(mailId))return fail(res,400,'Identifiant e-mail invalide');
 const base=String(process.env.SUPABASE_URL||'').replace(/\/$/,'');
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!base||!key)return fail(res,503,'Base indisponible');
 const headers={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'return=representation'};
 const from=String(event?.data?.from||'').trim();
 const when=Date.parse(event?.created_at||'');
 // Persist only the event, timestamp and opaque ID, never the recipient, links or tracking payload.
 if(/@(?:[a-z0-9-]+\.)*(?:xn--mcascope-b1a\.fr|mecascope\.fr)>?$/i.test(from)&&Number.isFinite(when)){
  const journal=await fetch(base+'/rest/v1/rpc/meca_resend_evenement',{method:'POST',headers,body:JSON.stringify({p_id:mailId,p_type:type,p_date:new Date(when).toISOString()}),signal:AbortSignal.timeout(4500)});
  if(!journal.ok)return fail(res,503,'Événement de suivi non enregistré');
 }
 const escaped=encodeURIComponent(mailId);
 const lookup=await fetch(base+'/rest/v1/meca_demandes_unitaires?devis_email_resend_id=eq.'+escaped+'&select=id,devis_email_delivre_confirme,devis_email_delivre_le,devis_email_ouverture_detectee_le&limit=1',{headers,signal:AbortSignal.timeout(8000)});
 if(!lookup.ok)return fail(res,503,'Recherche du dossier indisponible');
 const matches=await lookup.json();
 if(!matches?.length){
  // Les courriers de qualification ont leur propre identifiant Resend, distinct de celui des devis.
  const questionLookup=await fetch(base+'/rest/v1/meca_demandes_unitaires?questions_resend_id=eq.'+escaped+'&select=id,questions_email_delivre_le,questions_email_ouverture_detectee_le&limit=1',{headers,signal:AbortSignal.timeout(8000)});
  if(!questionLookup.ok)return fail(res,503,'Recherche du courrier de questions indisponible');
  const questionMatches=await questionLookup.json();
  if(!questionMatches?.length)return res.status(200).json({ok:true,ignored:true});
  const question=questionMatches[0];
  let eventDate=new Date().toISOString();
  const rawTime=String(event.created_at||'');
  if(rawTime&&!Number.isNaN(Date.parse(rawTime))&&Math.abs(Date.now()-Date.parse(rawTime))<31*86400000)eventDate=new Date(rawTime).toISOString();
  const patch={};
  if(!question.questions_email_delivre_le)patch.questions_email_delivre_le=eventDate;
  if((type==='email.opened'||type==='email.clicked')&&!question.questions_email_ouverture_detectee_le)patch.questions_email_ouverture_detectee_le=eventDate;
  if(!Object.keys(patch).length)return res.status(200).json({ok:true,unchanged:true});
  const saved=await fetch(base+'/rest/v1/meca_demandes_unitaires?id=eq.'+encodeURIComponent(question.id)+'&questions_resend_id=eq.'+escaped,{method:'PATCH',headers,body:JSON.stringify(patch),signal:AbortSignal.timeout(8000)});
  if(!saved.ok)return fail(res,503,'Suivi du courrier de questions non enregistré');
  return res.status(200).json({ok:true,updated:true,category:'questions'});
 }
 const row=matches[0];
 const patch={};
 // The historical columns feed reminders as well; never substitute a click for a receipt or an open.
 const hasDate=Number.isFinite(when);
 if(type==='email.delivered'&&hasDate){
  const detected=new Date(when).toISOString();
  if(!row.devis_email_delivre_confirme){
   patch.devis_email_delivre_confirme=true;
   patch.devis_email_delivre_verifie_le=new Date().toISOString();
  }
  if(!row.devis_email_delivre_le||Date.parse(row.devis_email_delivre_le)>when)patch.devis_email_delivre_le=detected;
 }
 if(type==='email.opened'&&hasDate&&(!row.devis_email_ouverture_detectee_le||Date.parse(row.devis_email_ouverture_detectee_le)>when)){
  patch.devis_email_ouverture_detectee_le=new Date(when).toISOString();
 }
 if(!Object.keys(patch).length)return res.status(200).json({ok:true,unchanged:true});
 const write=await fetch(base+'/rest/v1/meca_demandes_unitaires?id=eq.'+encodeURIComponent(row.id)+'&devis_email_resend_id=eq.'+escaped,{method:'PATCH',headers,body:JSON.stringify(patch),signal:AbortSignal.timeout(8000)});
 if(!write.ok)return fail(res,503,'Mise à jour du statut indisponible');
 return res.status(200).json({ok:true,updated:true});
}
