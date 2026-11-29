// Scheduled cancellation of uncollected card holds. Requires CRON_SECRET in Vercel.
import {cancelAuthorization,inspectAuthorization} from '../lib/stripe-manual-capture.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).end();
 const secret=process.env.CRON_SECRET;
 if(!secret||req.headers.authorization!=='Bearer '+secret)return res.status(401).end();
 const url=process.env.SUPABASE_URL?.replace(/\/$/,''),key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return res.status(503).json({message:'Configuration manquante'});
 const headers={apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{}),'Content-Type':'application/json'};
 const q='meca_demandes_unitaires?mode_paiement=eq.empreinte&empreinte_statut=eq.autorisee&select=id,empreinte_payment_intent,recherche_debut_le,recherche_fin_max_le&limit=100';
 const r=await fetch(url+'/rest/v1/'+q,{headers,signal:AbortSignal.timeout(12000)});
 if(!r.ok)return res.status(503).json({message:'Lecture indisponible'});
 const records=await r.json();let canceled=0,failed=0;
 for(const d of records){
  try{
   if(!d.empreinte_payment_intent)continue;
   const check=await inspectAuthorization({paymentIntentId:d.empreinte_payment_intent,startedAt:d.recherche_debut_le});
   if(check.intent.status==='succeeded')continue;
   const deadline=Date.parse(d.recherche_fin_max_le);
   const stripeExpires=check.captureBefore?check.captureBefore*1000:NaN;
   const expiredCommercial=Number.isFinite(deadline)&&deadline<=Date.now();
   const expiredStripe=Number.isFinite(stripeExpires)&&stripeExpires<=Date.now()+60*60*1000;
   if(!expiredCommercial&&!expiredStripe&&check.intent.status==='requires_capture')continue;
   await cancelAuthorization({paymentIntentId:d.empreinte_payment_intent});
   const patch=await fetch(url+'/rest/v1/meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&empreinte_payment_intent=eq.'+encodeURIComponent(d.empreinte_payment_intent)+'&empreinte_statut=eq.autorisee',{method:'PATCH',headers:{...headers,Prefer:'return=minimal'},body:JSON.stringify({empreinte_statut:'annulee',empreinte_annulee_le:new Date().toISOString(),modifie_le:new Date().toISOString()}),signal:AbortSignal.timeout(12000)});
   if(!patch.ok)throw Error('Patch failed');canceled++;
  }catch{failed++}
 }
 return res.status(failed?503:200).json({checked:records.length,canceled,failed});
}
