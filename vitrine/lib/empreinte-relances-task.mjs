// Transactional reminders only; no supplier sources or payment details.
import {processExpressOverdueRefunds} from './express-refund-task.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).end();
 if(!process.env.CRON_SECRET||req.headers.authorization!=='Bearer '+process.env.CRON_SECRET)return res.status(401).end();
 let express={enabled:false,checked:0,refunds_requested:0,errors:0};
 try{express=await processExpressOverdueRefunds()}
 catch(e){express.errors++;console.error('express-overdue-cron',{message:String(e.message||e).slice(0,160)})}
 const url=process.env.SUPABASE_URL?.replace(/\/$/,''),key=process.env.SUPABASE_SERVICE_ROLE_KEY,mail=process.env.RESEND_API_KEY;
 if(!url||!key||!mail)return res.status(503).json({message:'Configuration des relances indisponible',express});
 const headers={apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{}),'Content-Type':'application/json'};
 const q='meca_demandes_unitaires?mode_paiement=eq.empreinte&empreinte_relance_le=is.null&devis_decision=eq.accepte&empreinte_statut=eq.autorisee&select=id,reference,email,recherche_fin_max_le&limit=100';
 const r=await fetch(url+'/rest/v1/'+q,{headers,signal:AbortSignal.timeout(12000)});
 if(!r.ok)return res.status(503).json({message:'Dossiers indisponibles'});
 const records=await r.json();let sent=0,errors=0;
 for(const d of records){
  const remaining=Date.parse(d.recherche_fin_max_le)-Date.now();
  if(!Number.isFinite(remaining)||remaining<0||remaining>48*3600000)continue;
  try{
   const plain='Bonjour, votre recherche Mécascope '+d.reference+' approche de son échéance. Vous pouvez consulter votre espace client. Si aucune offre conforme n’est validée dans le délai prévu, aucune somme ne sera prélevée. Cordialement, l’équipe Mécascope.';
   const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+mail,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.MECASCOPE_MAIL_FROM||'Mécascope <contact@xn--mcascope-b1a.fr>',to:[d.email],subject:'Suivi de votre recherche Mécascope — '+d.reference,text:plain}),signal:AbortSignal.timeout(12000)});
   if(!response.ok)throw Error('Mail failed');
   const patch=await fetch(url+'/rest/v1/meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&empreinte_relance_le=is.null',{method:'PATCH',headers:{...headers,Prefer:'return=minimal'},body:JSON.stringify({empreinte_relance_le:new Date().toISOString()}),signal:AbortSignal.timeout(12000)});
   if(!patch.ok)throw Error('Tracking failed');sent++;
  }catch{errors++}
 }
 return res.status(errors||express.errors?503:200).json({checked:records.length,sent,errors,express});
}
