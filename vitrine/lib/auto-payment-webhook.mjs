// Tarifs directs en cours, plus l'ancien paiement à 19,90 € pour traiter les commandes historiques.
const montantsDirectsConfirmables=new Set([490,990,1990]);
// Activated only after Stripe live webhooks and the business workflow are validated.
// Recheck the session directly at Stripe; never unlock on browser success redirects.
export default async function handleAutoPayment(event,res,{key,url,admin}){
 const raw=event.data?.object||{};
 // Refunds are scoped by the *PaymentIntent* metadata, never other products.
 // The webhook must be subscribed to charge.refunded when production is enabled.
 if(event.type==='charge.refunded'&&raw.payment_intent&&process.env.MECASCOPE_AUTO_PAYMENTS_ENABLED==='true'){
  const intentId=String(raw.payment_intent);
  if(!/^pi_[A-Za-z0-9_]+$/.test(intentId))return false;
  try{
   const r=await fetch('https://api.stripe.com/v1/payment_intents/'+encodeURIComponent(intentId)+'?expand[]=latest_charge',{
    headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(12000)
   });
   if(!r.ok)throw Error('PaymentIntent Stripe indisponible');
   const intent=await r.json();
   if(intent.metadata?.service==='mecascope_auto_panier'){
    const charge=intent.latest_charge;
    const refunded=typeof charge==='object'?Number(charge.amount_refunded||0):0;
    const paid=Number(intent.amount_received||0);
    const basket=String(intent.metadata.panier_id||'');
    if(!/^[a-f0-9-]{36}$/i.test(basket)||intent.livemode!==true||intent.currency!=='eur'
      ||paid<790||refunded<paid){
     res.status(200).json({ignored:true,partial_refund:refunded<paid});return true;
    }
    const saved=await fetch(url.replace(/\/$/,'')+'/rest/v1/rpc/meca_auto_panier_rembourser',{
     method:'POST',headers:{apikey:admin,'Content-Type':'application/json',
      ...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})},
     body:JSON.stringify({p_panier:basket,p_intent:intentId,p_total:paid}),
     signal:AbortSignal.timeout(12000)
    });
    if(!saved.ok||await saved.json().catch(()=>false)!==true)throw Error('Remboursement groupé non synchronisé');
    const follow=await fetch(url.replace(/\/$/,'')+'/rest/v1/rpc/meca_auto_synchroniser_remboursement_reclamation',{
     method:'POST',headers:{apikey:admin,'Content-Type':'application/json',
      ...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})},
     body:JSON.stringify({p_intent:intentId}),signal:AbortSignal.timeout(11000)
    });
    if(!follow.ok||await follow.json().catch(()=>false)!==true)throw Error('Réclamation du panier non synchronisée');
    res.status(200).json({received:true,refund:true,panier:true});return true;
   }
   if(intent.metadata?.service!=='mecascope_auto')return false;
   const charge=intent.latest_charge;
   const refunded=typeof charge==='object'?Number(charge.amount_refunded||0):0;
   const paid=Number(intent.amount_received||0);
   if(intent.livemode!==true||intent.id!==intentId||intent.currency!=='eur'
      ||!montantsDirectsConfirmables.has(paid)||refunded<paid){
    res.status(200).json({ignored:true,partial_refund:refunded<paid});return true;
   }
   const cmd=String(intent.metadata.commande_id||'');
   if(!/^[a-f0-9-]{36}$/i.test(cmd))throw Error('Commande absente');
   const save=await fetch(url.replace(/\/$/,'')+'/rest/v1/rpc/meca_auto_marquer_remboursement',{
    method:'POST',headers:{apikey:admin,'Content-Type':'application/json',...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})},
    body:JSON.stringify({p_commande:cmd,p_intent:intentId,p_montant:paid,p_rembourse:refunded}),
    signal:AbortSignal.timeout(12000)
   });
   if(!save.ok||await save.json().catch(()=>false)!==true)throw Error('Remboursement non synchronisé');
   const follow=await fetch(url.replace(/\/$/,'')+'/rest/v1/rpc/meca_auto_synchroniser_remboursement_reclamation',{
    method:'POST',headers:{apikey:admin,'Content-Type':'application/json',...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})},
    body:JSON.stringify({p_intent:intentId}),signal:AbortSignal.timeout(11000)
   });
   if(!follow.ok||await follow.json().catch(()=>false)!==true)throw Error('Réclamation non synchronisée');

   res.status(200).json({received:true,refund:true});return true;
  }catch(e){console.error('meca-auto-refund',{message:String(e.message||e).slice(0,120)});res.status(503).json({message:'Remboursement en attente de synchronisation'});return true;}
 }
 if(raw.metadata?.service==='mecascope_auto_panier'){
  if(process.env.MECASCOPE_AUTO_PAYMENTS_ENABLED!=='true'){
   res.status(503).json({message:'Paiement groupé non activé'});return true;
  }
  if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)){
   res.status(200).json({ignored:true});return true;
  }
  if(raw.payment_status==='unpaid'){
   res.status(200).json({received:true,pending:true});return true;
  }
  try{
   if(raw.mode!=='payment'||!/^cs_live_[A-Za-z0-9_]+$/.test(String(raw.id||'')))throw Error('Session Stripe invalide');
   const ss=await fetch('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(raw.id),{
    headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(12000)});
   const session=await ss.json().catch(()=>({})),md=session.metadata||{};
   const uuid=/^[a-f0-9-]{36}$/i,amount=Number(md.montant_centimes);
   if(!ss.ok||session.livemode!==true||session.id!==raw.id||session.status!=='complete'
    ||session.payment_status!=='paid'||session.mode!=='payment'||session.currency!=='eur'
    ||md.service!=='mecascope_auto_panier'||!uuid.test(md.panier_id||'')
    ||!uuid.test(md.recherche_id||'')||!uuid.test(md.utilisateur||'')
    ||!uuid.test(md.commande_id||'')||amount<790||amount>3390
    ||(amount-490)%300!==0&&(amount-990)%300!==0
    ||session.amount_total!==amount)throw Error('Paiement panier non conforme');
   const intentId=typeof session.payment_intent==='string'?session.payment_intent:session.payment_intent?.id;
   if(!/^pi_[A-Za-z0-9_]+$/.test(String(intentId||'')))throw Error('PaymentIntent absent');
   const response=await fetch(url.replace(/\/$/,'')+'/rest/v1/rpc/meca_auto_panier_confirmer',{
    method:'POST',headers:{apikey:admin,'Content-Type':'application/json',
     ...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})},
    body:JSON.stringify({p_panier:md.panier_id,p_commande:md.commande_id,
     p_recherche:md.recherche_id,p_utilisateur:md.utilisateur,
     p_session:session.id,p_intent:intentId,p_total:amount}),
    signal:AbortSignal.timeout(12000)});
   if(!response.ok||await response.json().catch(()=>false)!==true)throw Error('Enregistrement panier refusé');
   res.status(200).json({received:true,auto:true,panier:true});
  }catch(e){console.error('meca-auto-panier-webhook',{message:String(e.message||e).slice(0,160)});res.status(503).json({message:'Confirmation du panier indisponible'});}
  return true;
 }
 if(raw.metadata?.service!=='mecascope_auto')return false;
 if(process.env.MECASCOPE_AUTO_PAYMENTS_ENABLED!=='true'){
  // Don't acknowledge a real paid event while activation is pending.
  res.status(503).json({message:'Traitement des ventes 2.0 non activé'});return true;
 }
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)){
  res.status(200).json({ignored:true});return true;
 }
 if(raw.mode!=='payment'||!/^cs_live_[A-Za-z0-9_]+$/.test(String(raw.id||''))){
  res.status(400).json({message:'Session invalide'});return true;
 }
 if(event.type==='checkout.session.completed'&&raw.payment_status==='unpaid'){
  res.status(200).json({received:true,pending:true});return true;
 }
 try{
  const s=await fetch('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(raw.id),{
   headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(12000)
  });
  const session=await s.json().catch(()=>({}));
  const md=session.metadata||{};
  if(!s.ok||session.livemode!==true||session.id!==raw.id||session.status!=='complete'
    ||session.payment_status!=='paid'||session.mode!=='payment'||session.currency!=='eur'
    ||md.service!=='mecascope_auto'
    ||!/^[a-f0-9-]{36}$/i.test(md.recherche_id||'')
    ||!/^[a-f0-9-]{36}$/i.test(md.utilisateur||'')
    ||!/^[a-f0-9-]{36}$/i.test(md.commande_id||'')
    ||!montantsDirectsConfirmables.has(Number(md.montant_centimes))
    ||session.amount_total!==Number(md.montant_centimes)){
     throw Error('Paiement non conforme');
  }
  const intentId=typeof session.payment_intent==='string'?session.payment_intent:session.payment_intent?.id;
  if(!/^pi_[A-Za-z0-9_]+$/.test(String(intentId||'')))throw Error('PaymentIntent absent');
  const r=await fetch(url.replace(/\/$/,'')+'/rest/v1/rpc/meca_auto_enregistrer_intent',{
   method:'POST',headers:{apikey:admin,'Content-Type':'application/json',
    ...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})},
   body:JSON.stringify({p_commande:md.commande_id,p_recherche:md.recherche_id,
    p_utilisateur:md.utilisateur,p_session:session.id,p_intent:intentId,p_montant:session.amount_total}),
   signal:AbortSignal.timeout(12000)
  });
  const confirmed=await r.json().catch(()=>false);
  if(!r.ok||confirmed!==true)throw Error('Enregistrement paiement refusé');
  res.status(200).json({received:true,auto:true});
 }catch(e){
  console.error('meca-auto-webhook',{message:String(e.message||e).slice(0,160)});
  res.status(503).json({message:'Confirmation temporairement indisponible'});
 }
 return true;
}
