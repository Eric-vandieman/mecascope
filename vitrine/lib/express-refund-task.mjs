// Remboursement Express : une offre confirmée APRES échéance ne sauve pas le supplément.
// Sécurité : service_role et cron secret, URL HTTPS Stripe, vérification Stripe directe,
// montant exact, métadonnées du paiement, idempotency key fixe pour éviter un double remboursement.
// Lancement automatique désactivé tant que MECASCOPE_EXPRESS_AUTO_REFUNDS_ENABLED != true.
export async function processExpressOverdueRefunds(){
 const state={
  enabled:process.env.MECASCOPE_EXPRESS_AUTO_REFUNDS_ENABLED==='true'
   &&process.env.MECASCOPE_EXPRESS_PAYMENTS_ENABLED==='true'
   &&process.env.MECASCOPE_ENABLE_LIVE_BILLING==='true',
  checked:0,refunds_requested:0,errors:0
 };
 if(!state.enabled)return state;
 const stripeKey=process.env.STRIPE_SECRET_KEY;
 const url=process.env.SUPABASE_URL?.replace(/\/$/,'');
 const admin=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!/^sk_live_/.test(stripeKey||'')||!url||!admin)throw Error('Configuration Express de production incomplète');
 const headers={apikey:admin,'Content-Type':'application/json',
  ...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})};
 async function rpc(name,args){
  const r=await fetch(url+'/rest/v1/rpc/'+name,{
   method:'POST',headers,body:JSON.stringify(args),signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error('Supabase Express indisponible : '+name+' / '+r.status);
  return r.json();
 }
 const jobs=await rpc('meca_express_lister_remboursements_echus',{p_limite:20});
 if(!Array.isArray(jobs))throw Error('Liste Express incorrecte');
 state.checked=jobs.length;
 for(const job of jobs){
  try{
   const cmd=String(job.commande_id||'');
   const intentId=String(job.payment_intent_id||'');
   const amount=Number(job.montant_centimes);
   if(!/^[a-f0-9-]{36}$/i.test(cmd)||!/^pi_[A-Za-z0-9_]+$/.test(intentId)
      ||![2000,5000].includes(amount)||Date.parse(job.echeance_le)>Date.now())
    throw Error('Commande Express ou échéance non valide');
   const lookup=await fetch('https://api.stripe.com/v1/payment_intents/'+encodeURIComponent(intentId),{
    headers:{Authorization:'Bearer '+stripeKey},signal:AbortSignal.timeout(12000)});
   const intent=await lookup.json().catch(()=>({}));
   if(!lookup.ok||intent.id!==intentId||intent.livemode!==true
     ||intent.currency!=='eur'||intent.status!=='succeeded'
     ||Number(intent.amount_received)!==amount
     ||intent.metadata?.service!=='mecascope_express_2'
     ||intent.metadata?.commande_id!==cmd)throw Error('Paiement Stripe Express non conforme');
   const existingRefund=String(job.refund_id||'');
   if(existingRefund){
    if(!/^re_[A-Za-z0-9_]+$/.test(existingRefund))throw Error('Identifiant de remboursement précédent incorrect');
    const r=await fetch('https://api.stripe.com/v1/refunds/'+encodeURIComponent(existingRefund),{
     headers:{Authorization:'Bearer '+stripeKey},signal:AbortSignal.timeout(12000)});
    const refund=await r.json().catch(()=>({}));
    if(!r.ok||refund.id!==existingRefund||refund.payment_intent!==intentId
     ||Number(refund.amount)!==amount)throw Error('Remboursement précédent impossible à réconcilier');
    if(refund.status==='succeeded'){
     const confirmed=await rpc('meca_express_marquer_remboursement',{
      p_commande:cmd,p_intent:intentId,p_montant:amount,p_rembourse:amount
     });
     if(confirmed!==true)throw Error('Statut de remboursement non confirmé');
     state.refunds_requested++;
    }else if(refund.status==='failed'){
     throw Error('Remboursement précédent échoué, résolution manuelle requise');
    }
    continue;
   }
   const body=new URLSearchParams({
    payment_intent:intentId,amount:String(amount),reason:'requested_by_customer',
    'metadata[service]':'mecascope_express_2',
    'metadata[commande_id]':cmd,
    'metadata[motif]':'delai_express_depasse'
   });
   const r=await fetch('https://api.stripe.com/v1/refunds',{
    method:'POST',headers:{Authorization:'Bearer '+stripeKey,
     'Content-Type':'application/x-www-form-urlencoded',
     'Idempotency-Key':'meca-express-delay-refund-'+cmd},
    body,signal:AbortSignal.timeout(15000)});
   const refund=await r.json().catch(()=>({}));
   if(!r.ok||!/^re_[A-Za-z0-9_]+$/.test(String(refund.id||''))
     ||refund.payment_intent!==intentId||Number(refund.amount)!==amount
     ||refund.status==='failed')throw Error('Remboursement Stripe Express refusé');
   const saved=await rpc('meca_express_marquer_remboursement_en_cours',{
    p_commande:cmd,p_intent:intentId,p_montant:amount,p_refund:refund.id
   });
   if(saved!==true)throw Error('Remboursement Stripe non synchronisé');
   if(refund.status==='succeeded'){
    const confirmed=await rpc('meca_express_marquer_remboursement',{
     p_commande:cmd,p_intent:intentId,p_montant:amount,p_rembourse:amount
    });
    if(confirmed!==true)throw Error('Remboursement réussi mais statut interne non confirmé');
   }
   state.refunds_requested++;
  }catch(e){
   state.errors++;
   console.error('express-overdue-refund',{error:String(e.message||e).slice(0,170)});
  }
 }
 return state;
}
