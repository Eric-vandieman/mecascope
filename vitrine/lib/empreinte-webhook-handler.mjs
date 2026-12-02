import {confirmHumanHoldOnDurableMedium} from './human-hold-confirmation.mjs';
import {montantAutorisationDevis} from './empreinte-montant.mjs';
// Called ONLY after the outer Stripe signature and livemode verification.
// Stripe remains source of truth; client redirect is never proof of authorization.
export default async function handleEmpreinte(event,res,{key,url,admin}){
 if(!['checkout.session.completed','payment_intent.amount_capturable_updated','payment_intent.canceled','payment_intent.succeeded','payment_intent.payment_failed'].includes(event.type))return false;
 const o=event.data?.object||{};
 if(event.type==='checkout.session.completed'){
  if(o.metadata?.service!=='mecascope_unitaire_empreinte')return false;
  if(o.mode!=='payment'||o.payment_status==='paid'||!/^pi_[A-Za-z0-9]+$/.test(String(o.payment_intent||'')))return res.status(400).json({message:'Session de préautorisation invalide'}),true;
  const dossier=String(o.metadata?.dossier_id||'');
  if(!/^[a-f0-9-]{36}$/i.test(dossier))return res.status(400).json({message:'Dossier invalide'}),true;
  const piId=String(o.payment_intent);
  const sr=await fetch('https://api.stripe.com/v1/payment_intents/'+encodeURIComponent(piId),{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(12000)});
  if(!sr.ok)return res.status(500).json({message:'Stripe indisponible'}),true;
  const pi=await sr.json();
  if(pi.id!==piId||pi.currency!=='eur'||pi.status!=='requires_capture'||pi.capture_method!=='manual'||pi.metadata?.dossier_id!==dossier||pi.metadata?.service!=='mecascope_unitaire_empreinte'||!pi.livemode)return res.status(409).json({message:'Autorisation non confirmée'}),true;
  const headers={apikey:admin,...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{}),'Content-Type':'application/json'};
  const dr=await fetch(url+'/rest/v1/meca_demandes_unitaires?id=eq.'+encodeURIComponent(dossier)+'&select=id,reference,email,devis_email_envoye_le,mode_paiement,empreinte_payment_intent,empreinte_montant_centimes,devis_decision,devis_accepte_le,offre,devis_total_personnalise_centimes,express_option,reservation_option,details,initial_paid_at,solde_paid_at&limit=1',{headers,signal:AbortSignal.timeout(12000)});
  if(!dr.ok)return res.status(500).json({message:'Dossier inaccessible'}),true;
  const d=(await dr.json())[0];
  const amount=montantAutorisationDevis(d);
  if(!d||d.mode_paiement!=='empreinte'||d.devis_decision!=='accepte'||d.initial_paid_at||d.solde_paid_at||amount===null||amount!==pi.amount||d.empreinte_payment_intent&&d.empreinte_payment_intent!==piId)return res.status(409).json({message:'Autorisation non concordante'}),true;
  let captureBefore=null;
  if(d.details?._meca_human_hold_v1===true&&!d.empreinte_payment_intent){
   const chargeId=typeof pi.latest_charge==='string'?pi.latest_charge:pi.latest_charge?.id;
   if(!/^ch_[A-Za-z0-9_]+$/.test(chargeId||''))return res.status(503).json({message:'Validité de l’empreinte à vérifier'}),true;
   const chargeResponse=await fetch('https://api.stripe.com/v1/charges/'+encodeURIComponent(chargeId),{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(10000)});
   const charge=chargeResponse.ok?await chargeResponse.json().catch(()=>({})):{};
   const limit=charge?.payment_method_details?.card?.capture_before;
   if(charge.id!==chargeId||charge.payment_intent!==piId||!Number.isSafeInteger(limit)||limit*1000<=Date.now())
    return res.status(503).json({message:'Validité de l’empreinte non confirmée'}),true;
   captureBefore=new Date(limit*1000).toISOString();
  }
  const patch=await fetch(url+'/rest/v1/meca_demandes_unitaires?id=eq.'+encodeURIComponent(dossier)+'&mode_paiement=eq.empreinte&empreinte_payment_intent=is.null',{method:'PATCH',headers:{...headers,Prefer:'return=representation'},body:JSON.stringify({empreinte_payment_intent:piId,empreinte_montant_centimes:pi.amount,...(captureBefore?{empreinte_capture_avant:captureBefore}:{}),empreinte_statut:'autorisee',empreinte_autorisee_le:new Date().toISOString(),recherche_debut_le:new Date().toISOString(),recherche_fin_max_le:new Date(Date.now()+7*86400000).toISOString(),modifie_le:new Date().toISOString()}),signal:AbortSignal.timeout(12000)});
  if(!patch.ok)return res.status(500).json({message:'Enregistrement indisponible'}),true;
  const rows=await patch.json();
  if(rows.length!==1){
   // A repeated Checkout webhook must never restart the seven-day search window.
   const verify=await fetch(url+'/rest/v1/meca_demandes_unitaires?id=eq.'+encodeURIComponent(dossier)+'&select=empreinte_payment_intent,empreinte_statut&limit=1',{headers,signal:AbortSignal.timeout(12000)});
   const current=verify.ok?(await verify.json())[0]:null;
   if(current?.empreinte_payment_intent!==piId)return res.status(500).json({message:'Enregistrement concurrent'}),true;
  }
  if(d.details?._meca_human_hold_v1===true){
   const notified=await confirmHumanHoldOnDurableMedium(d,amount,{base:url,headers}).catch(()=>false);
   if(!notified)return res.status(503).json({message:'Empreinte enregistrée, confirmation client en attente'}),true;
  }
  return res.status(200).json({received:true,authorized:true}),true;
 }

 if(o.metadata?.service!=='mecascope_unitaire_empreinte')return false;
 const id=String(o.id||''),dossier=String(o.metadata?.dossier_id||'');
 if(!/^pi_[A-Za-z0-9]+$/.test(id)||!/^[a-f0-9-]{36}$/i.test(dossier)){res.status(400).json({message:'Empreinte invalide'});return true}
 const headers={apikey:admin,...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{}),'Content-Type':'application/json'};
 try{
  const sr=await fetch('https://api.stripe.com/v1/payment_intents/'+encodeURIComponent(id),{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(12000)});
  if(!sr.ok)throw Error('Stripe indisponible');
  const pi=await sr.json();
  if(!pi.livemode||pi.id!==id||pi.currency!=='eur'||pi.capture_method!=='manual'||pi.metadata?.dossier_id!==dossier)throw Error('Empreinte non vérifiée');
  const dr=await fetch(url+'/rest/v1/meca_demandes_unitaires?id=eq.'+encodeURIComponent(dossier)+'&empreinte_payment_intent=eq.'+encodeURIComponent(id)+'&select=id,mode_paiement,empreinte_montant_centimes,devis_decision,recherche_debut_le,recherche_fin_max_le&limit=1',{headers,signal:AbortSignal.timeout(12000)});
  if(!dr.ok)throw Error('Dossier inaccessible');
  const d=(await dr.json())[0];
  // Stripe may deliver the PaymentIntent event before checkout.session.completed.
  // Checkout will link and validate the dossier; this early event is safe to ignore.
  if(!d)return res.status(200).json({ignored:true,pendingCheckout:true}),true;
  if(d.mode_paiement!=='empreinte'||d.devis_decision!=='accepte'||d.empreinte_montant_centimes!==pi.amount)throw Error('Dossier non concordant');
  const state=pi.status==='requires_capture'?'autorisee':pi.status==='succeeded'?'capturee':pi.status==='canceled'?'annulee':pi.status==='requires_payment_method'?'en_attente':null;
  if(!state)return res.status(200).json({ignored:true}),true;
  const now=new Date(),started=d.recherche_debut_le||now.toISOString();
  const deadline=d.recherche_fin_max_le||new Date(Date.parse(started)+7*86400000).toISOString();
  // A previously expired commercial deadline must never be restarted by a webhook retry.
  const finalState=Date.parse(deadline)<=Date.now()&&state==='autorisee'?'expiree':state;
  const changes={empreinte_statut:finalState,modifie_le:now.toISOString()};
  if(state==='autorisee'){changes.empreinte_autorisee_le=now.toISOString();changes.recherche_debut_le=started;changes.recherche_fin_max_le=deadline}
  if(state==='capturee')changes.empreinte_capturee_le=now.toISOString();
  if(state==='annulee')changes.empreinte_annulee_le=now.toISOString();
  const patch=await fetch(url+'/rest/v1/meca_demandes_unitaires?id=eq.'+encodeURIComponent(dossier)+'&empreinte_payment_intent=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{...headers,Prefer:'return=minimal'},body:JSON.stringify(changes),signal:AbortSignal.timeout(12000)});
  if(!patch.ok)throw Error('Synchronisation non confirmée');
  res.status(200).json({received:true,state:finalState});return true;
 }catch{res.status(500).json({message:'Synchronisation de l’empreinte non finalisée'});return true}
}
