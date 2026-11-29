// Parcours opt-in : autorisation Stripe à la suite d'un devis accepté.
// Ne convertit jamais automatiquement un acompte déjà encaissé.
import {createHash} from 'node:crypto';
import {createAuthorization,inspectAuthorization} from '../lib/stripe-manual-capture.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
const origin=req=>{try{return new URL(req.headers.origin).host===req.headers.host}catch{return false}};
const db=()=>({base:process.env.SUPABASE_URL?.replace(/\/$/,''),key:process.env.SUPABASE_SERVICE_ROLE_KEY});
async function query(path,opts={}){const {base,key}=db();if(!base||!key)throw Error('Database unavailable');const r=await fetch(base+'/rest/v1/'+path,{...opts,headers:{apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{}),'Content-Type':'application/json',...opts.headers},signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Database error '+r.status);return r.json()}
const amounts={ciblee:3900,approfondie:7900,expert:14900,web_mondiale:1900};
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({message:'Méthode refusée'});
 if(!origin(req))return res.status(403).json({message:'Origine refusée'});
 try{
  const token=String(req.body?.token||''),action=String(req.body?.action||'');
  if(!/^[a-f0-9]{64}$/i.test(token))return res.status(400).json({message:'Lien invalide'});
  const records=await query('meca_demandes_unitaires?jeton_hash=eq.'+hash(token)+'&select=*&limit=1');
  const d=records?.[0];if(!d)return res.status(404).json({message:'Dossier introuvable'});
  if(d.mode_paiement!=='empreinte'||d.devis_decision!=='accepte'||d.revision_demandee_le||d.devis_refuse_le||d.initial_paid_at||d.solde_paid_at)
   return res.status(409).json({message:'Le devis doit être accepté et sans paiement préalable. Un dossier déjà payé doit faire l’objet d’un nouveau devis.'});
  if(action==='status'){
   if(!d.empreinte_payment_intent)return res.status(200).json({statut:'en_attente'});
   const info=await inspectAuthorization({paymentIntentId:d.empreinte_payment_intent,startedAt:d.recherche_debut_le||new Date().toISOString()});
   return res.status(200).json({statut:info.state,captureBefore:info.captureBefore,deadline:d.recherche_fin_max_le});
  }
  if(action!=='authorize')return res.status(400).json({message:'Action inconnue'});
  if(d.empreinte_payment_intent)return res.status(409).json({message:'Une autorisation existe déjà. Vérifiez son statut avant toute nouvelle demande.'});
  if(d.statut!=='devis_envoye')return res.status(409).json({message:'Devis indisponible'});
  const base=Number.isSafeInteger(d.devis_total_personnalise_centimes)?d.devis_total_personnalise_centimes:amounts[d.offre];
  const extras=d.express_option==='24h'?5000:d.express_option==='48h'?2000:0;
  const amount=base+extras;
  if(!Number.isSafeInteger(amount)||amount<100||amount>200000||d.reservation_option===true&&d.offre==='web_mondiale')
   return res.status(409).json({message:'Montant ou options non valides'});
  const intent=await createAuthorization({dossierId:d.id,amountCents:amount,customerEmail:d.email});
  const rows=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&mode_paiement=eq.empreinte&empreinte_payment_intent=is.null&devis_decision=eq.accepte',{
   method:'PATCH',headers:{Prefer:'return=representation'},
   body:JSON.stringify({empreinte_payment_intent:intent.id,empreinte_statut:'en_attente',empreinte_montant_centimes:amount,modifie_le:new Date().toISOString()})});
  if(rows.length!==1)return res.status(409).json({message:'Autorisation créée mais dossier modifié : contactez le support avant de recommencer'});
  return res.status(200).json({clientSecret:intent.client_secret,paymentIntentId:intent.id,amountCents:amount});
 }catch{return res.status(503).json({message:'Service bancaire indisponible. Aucun paiement confirmé.'})}
}
