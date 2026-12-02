// Activated only after Stripe live webhooks and the business workflow are validated.
// Recheck the session directly at Stripe; never unlock on browser success redirects.
export default async function handleAutoPayment(event,res,{key,url,admin}){
 const raw=event.data?.object||{};
 if(raw.metadata?.service!=='mecascope_auto')return false;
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
    ||![990,1990].includes(Number(md.montant_centimes))
    ||session.amount_total!==Number(md.montant_centimes)){
     throw Error('Paiement non conforme');
  }
  const r=await fetch(url.replace(/\/$/,'')+'/rest/v1/rpc/meca_auto_valider_paiement',{
   method:'POST',headers:{apikey:admin,'Content-Type':'application/json',
    ...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})},
   body:JSON.stringify({p_commande:md.commande_id,p_recherche:md.recherche_id,
    p_utilisateur:md.utilisateur,p_session:session.id,p_montant:session.amount_total}),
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
