// Paiements Mécascope 2.0 des recherches humaines.
// Paiement de prestation APRES résultat certifié par l'administration.
// Le supplément Express reste distinct : aucun prélèvement automatique ici.
const uuid=/^[a-f0-9-]{36}$/i;
export default async function handleHumanPayment(event,res,{key,url,admin}){
 const raw=event.data?.object||{};
 const json=async r=>r.json().catch(()=>null);
 const rpc=async(name,args)=>{
  const response=await fetch(url.replace(/\/$/,'')+'/rest/v1/rpc/'+name,{
   method:'POST',headers:{apikey:admin,'Content-Type':'application/json',
    ...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})},
   body:JSON.stringify(args),signal:AbortSignal.timeout(11000)});
  if(!response.ok||await json(response)!==true)throw Error('Synchronisation de commande humaine refusée');
 };
 if(event.type==='charge.refunded'&&raw.payment_intent){
  const intentId=String(raw.payment_intent);
  if(!/^pi_[A-Za-z0-9_]+$/.test(intentId))return false;
  try{
   const r=await fetch('https://api.stripe.com/v1/payment_intents/'+encodeURIComponent(intentId)+'?expand[]=latest_charge',{
    headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(11000)});
   if(!r.ok)throw Error('Stripe momentanément indisponible');
   const intent=await json(r);
   if(intent?.metadata?.service!=='mecascope_human_2')return false;
   if(process.env.MECASCOPE_HUMAN_PAYMENTS_ENABLED!=='true')throw Error('Webhook humain non activé');
   const cmd=String(intent.metadata.commande_id||'');
   if(!uuid.test(cmd)||intent.livemode!==true||intent.currency!=='eur')throw Error('Remboursement non conforme');
   const paid=Number(intent.amount_received),refunded=Number(intent.latest_charge?.amount_refunded||0);
   if(![2000,2500,3000,3500,3990,4490,5000,5500,6000,6500,6990,7490].includes(paid)||refunded<paid){
    res.status(200).json({ignored:true,partial_refund:refunded<paid});return true;
   }
   await rpc('meca_human_marquer_remboursement',{p_commande:cmd,p_intent:intentId,p_montant:paid,p_rembourse:refunded});
   res.status(200).json({received:true,refund:true});return true;
  }catch(e){console.error('human-refund',{message:String(e.message||e).slice(0,120)});res.status(503).json({message:'Remboursement non synchronisé'});return true;}
 }
 if(raw.metadata?.service!=='mecascope_human_2')return false;
 if(process.env.MECASCOPE_HUMAN_PAYMENTS_ENABLED!=='true'){
  res.status(503).json({message:'Traitement des paiements humains non activé'});return true;
 }
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)){
  res.status(200).json({ignored:true});return true;
 }
 if(raw.mode!=='payment'||!/^cs_live_[A-Za-z0-9_]+$/.test(String(raw.id||''))){
  res.status(400).json({message:'Session invalide'});return true;
 }
 if(raw.payment_status==='unpaid'){
  res.status(200).json({received:true,pending:true});return true;
 }
 try{
  const stripeResp=await fetch('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(raw.id),{
   headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(12000)});
  const session=await json(stripeResp),m=session?.metadata||{};
  if(!stripeResp.ok||session?.livemode!==true||session.id!==raw.id
   ||session.mode!=='payment'||session.status!=='complete'||session.payment_status!=='paid'
   ||session.currency!=='eur'||m.service!=='mecascope_human_2'
   ||![2000,2500,3000,3500,3990,4490,5000,5500,6000,6500,6990,7490].includes(session.amount_total)
   ||!uuid.test(m.commande_id)||!uuid.test(m.recherche_humaine_id)||!uuid.test(m.utilisateur)
   ||Number(m.montant_centimes)!==session.amount_total){
    throw Error('Paiement humain incorrect ou incomplet');
  }
  const intent=typeof session.payment_intent==='string'?session.payment_intent:session.payment_intent?.id;
  if(!/^pi_[A-Za-z0-9_]+$/.test(String(intent||'')))throw Error('PaymentIntent absent');
  await rpc('meca_human_confirmer_paiement',{
   p_commande:m.commande_id,p_human:m.recherche_humaine_id,p_utilisateur:m.utilisateur,
   p_session:session.id,p_intent:intent,p_montant:session.amount_total
  });
  res.status(200).json({received:true,human:true});
 }catch(e){
  console.error('human-payment',{message:String(e.message||e).slice(0,140)});
  res.status(503).json({message:'Paiement humain non synchronisé'});
 }
 return true;
}
