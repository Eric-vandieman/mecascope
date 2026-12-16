import {renderPassivePaidMail,passiveClaimProof} from './passif-paid-email.mjs';
import {passivePaidReviewUrl} from './avis-lien-regle.mjs';
import { isIP } from 'node:net';

// URL visible only after a Stripe payment; require a normal public HTTPS hostname.
export function safePassiveProviderUrl(value) {
 if(typeof value!=='string'||value.length>2048||!/^https:\/\//i.test(value)||/[\x00-\x20\x7f\\]/.test(value))return null;
 try{
  const u=new URL(value),host=u.hostname.toLowerCase();
  if(u.protocol!=='https:'||u.port||u.username||u.password||isIP(host.replace(/^\[|\]$/g,''))||host.endsWith('.')||
   !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z](?:[a-z0-9-]*[a-z0-9])?$/.test(host)||
   /\.(?:localhost|local|internal|lan|home|corp|test|invalid|example|onion|arpa)$/.test(host))return null;
  return u;
 }catch{return null;}
}

export default async function handlePassivePayment(event,res,{key,url,admin}){
 const raw=event.data?.object;
 if(raw?.metadata?.service!=='mecascope_passif_790')return false;
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)){
  res.status(200).json({ignored:true});return true;
 }
 try{
  const sessionId=String(raw.id||'');
  if(!/^cs_live_[A-Za-z0-9_]+$/.test(sessionId))throw Error('Session non valide');
  const response=await fetch('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(sessionId),{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(12000)});
  const session=await response.json().catch(()=>null);
  if(!response.ok||session?.livemode!==true||session?.id!==sessionId||session?.mode!=='payment'||session?.status!=='complete'
   ||session?.currency!=='eur'||session?.amount_total!==790||session?.metadata?.service!=='mecascope_passif_790'
   ||session?.metadata?.passif_id!==raw.metadata.passif_id)throw Error('Paiement non confirmé à 7,90 €');
  const id=String(session.metadata.passif_id||'');
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))throw Error('Identifiant invalide');
  if(session.payment_status==='unpaid'&&event.type==='checkout.session.completed'){
   res.status(200).json({received:true,passif:true,pending:true});return true;
  }
  if(session.payment_status!=='paid')throw Error('Paiement non confirmé à 7,90 €');
  const headers={apikey:admin,...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{}),'Content-Type':'application/json'};
  const ref=url.replace(/\/$/,'')+'/rest/v1/meca_clients_passifs?id=eq.'+encodeURIComponent(id)+'&stripe_session_id=eq.'+encodeURIComponent(sessionId);
  const fields='id,dossier_id,origine_dossier,statut,paiement_confirme_le,lien_envoye_le,lien_resend_id,prenom,nom,civilite,email,titre_piece,fournisseur_url,fournisseur_note,preuve_verifiee_le';
  const query=async(path,body)=>{
   const response=await fetch(ref+path,{headers:{...headers,...(body?{Prefer:'return=representation'}:{})},
    ...(body?{method:'PATCH',body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
   const rows=await response.json().catch(()=>null);
   if(!response.ok||!Array.isArray(rows))throw Error('Rapprochement du paiement indisponible');
   return rows[0]||null;
  };
  const lookup=()=>query('&select='+fields+'&limit=1');
  let paid=await lookup();
  const provider=safePassiveProviderUrl(paid?.fournisseur_url);
  if(!paid?.preuve_verifiee_le||!provider)throw Error('Lien fournisseur non vérifié ou inutilisable');
  if(!paid.paiement_confirme_le){
   const now=new Date().toISOString();
   paid=await query('&paiement_confirme_le=is.null&statut=eq.offre_envoyee&preuve_verifiee_le=not.is.null&fournisseur_url=eq.'+encodeURIComponent(paid.fournisseur_url)+'&select='+fields,
    {statut:'paye',paiement_confirme_le:now,modifie_le:now})||await lookup();
  }
  if(paid?.statut!=='paye'||!paid.paiement_confirme_le||!paid.preuve_verifiee_le||safePassiveProviderUrl(paid.fournisseur_url)?.href!==provider.href)
   throw Error('Paiement non rapproché du bon dossier');
  if(!paid.lien_envoye_le){
   if(!process.env.RESEND_API_KEY||!process.env.MECASCOPE_MAIL_FROM||!paid.email)throw Error('E-mail Mécascope non configuré');
   const proof=passiveClaimProof(id,sessionId,process.env.STRIPE_WEBHOOK_SECRET);
   if(!proof)throw Error('Lien de réclamation sécurisé indisponible');
   const claimUrl='https://xn--mcascope-b1a.fr/passif-paiement.html?dossier='+encodeURIComponent(id)+'&preuve='+proof;
   const reviewUrl=passivePaidReviewUrl({...paid,id});
   const html=renderPassivePaidMail(paid,{claimUrl,reviewUrl});
   const msg=await fetch('https://api.resend.com/emails',{method:'POST',
    headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'meca-passif-link-'+sessionId},
    body:JSON.stringify({from:process.env.MECASCOPE_MAIL_FROM,to:[paid.email],subject:'Mécascope — votre lien fournisseur après paiement confirmé',html}),signal:AbortSignal.timeout(10000)});
   const delivered=await msg.json().catch(()=>null);
   if(!msg.ok||typeof delivered?.id!=='string'||!delivered.id.trim())throw Error('E-mail post-paiement non confirmé');
   const now=new Date().toISOString();
   const sent=await query('&statut=eq.paye&paiement_confirme_le=not.is.null&lien_envoye_le=is.null&select=lien_envoye_le,lien_resend_id',
    {lien_envoye_le:now,lien_resend_id:delivered.id,modifie_le:now})||await lookup();
   if(!sent?.lien_envoye_le)throw Error('Enregistrement de l’e-mail post-paiement à réessayer');
  }
  res.status(200).json({received:true,passif:true});return true;
 }catch(error){console.error('webhook passif',String(error.message||error));res.status(503).json({message:'Paiement passif à synchroniser'});return true;}
}
