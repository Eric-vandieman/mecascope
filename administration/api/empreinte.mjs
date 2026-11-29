import {captureAuthorization,cancelAuthorization,inspectAuthorization} from '../lib/stripe-manual-capture.mjs';
const db=()=>({url:process.env.SUPABASE_URL?.replace(/\/$/,''),key:process.env.SUPABASE_SERVICE_ROLE_KEY});
async function query(path,options={}){const {url,key}=db();if(!url||!key)throw Error('Database unavailable');const r=await fetch(url+'/rest/v1/'+path,{...options,headers:{apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{}),'Content-Type':'application/json',...options.headers},signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Database HTTP '+r.status);return r.json()}
async function admin(req){
 const token=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-admin='))?.slice('__Host-admin='.length);
 if(!token)return false;
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)return false;
 const r=await fetch(url+'/rest/v1/rpc/synthese_administration',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(9000)});
 return r.ok;
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'||req.headers.origin!=='https://'+req.headers.host)return res.status(403).json({message:'Accès refusé'});
 if(!(await admin(req)))return res.status(403).json({message:'Session administrateur requise'});
 try{
  const b=req.body||{},action=String(b.action||'');
  if(action==='list'){
   const rows=await query('meca_demandes_unitaires?mode_paiement=eq.empreinte&select=id,reference,contact,offre,statut,devis_decision,empreinte_statut,empreinte_montant_centimes,recherche_fin_max_le,resultat_verifie_le,empreinte_capturee_le&order=cree_le.desc&limit=100');
   return res.status(200).json({dossiers:rows});
  }
  if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return res.status(400).json({message:'Identifiant incorrect'});
  const records=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(b.id)+'&select=*&limit=1'),d=records?.[0];
  if(!d)return res.status(404).json({message:'Dossier introuvable'});
  if(action==='convert'){
   if(d.mode_paiement!=='acompte_solde'||d.initial_paid_at||d.solde_paid_at||d.initial_session||d.solde_session||d.devis_decision==='accepte'||!['deposee','devis_envoye','refuse'].includes(d.statut))return res.status(409).json({message:'Ancien dossier non éligible à la conversion'});
   const rows=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&mode_paiement=eq.acompte_solde&initial_paid_at=is.null&solde_paid_at=is.null&initial_session=is.null&solde_session=is.null',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({mode_paiement:'empreinte',statut:'deposee',devis_decision:'en_attente',devis_accepte_le:null,devis_envoye_le:null,proposition_texte:null,modifie_le:new Date().toISOString()})});
   if(rows?.length!==1)return res.status(409).json({message:'Dossier modifié entre-temps'});
   return res.status(200).json({ok:true,message:'Ancien dossier préparé. Un nouveau devis doit être envoyé puis accepté.'});
  }
  if(d.mode_paiement!=='empreinte'||!d.empreinte_payment_intent)return res.status(409).json({message:'Aucune empreinte active'});
  if(action==='verify'){
   if(d.empreinte_statut!=='autorisee'||d.resultat_verifie_le)return res.status(409).json({message:'Autorisation non validée ou résultat déjà confirmé'});
   if(!['compatibilityVerified','stockVerified','priceVerified','withinApprovedBudget'].every(k=>b[k]===true)||String(b.verificationNote||'').trim().length<15)return res.status(400).json({message:'Justification et quatre validations obligatoires'});
   const rows=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&empreinte_statut=eq.autorisee&resultat_verifie_le=is.null',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({resultat_verifie_le:new Date().toISOString(),resultat_verification_note:String(b.verificationNote).trim().slice(0,3000),modifie_le:new Date().toISOString()})});
   if(rows?.length!==1)return res.status(409).json({message:'Résultat déjà traité'});
   return res.status(200).json({ok:true});
  }
  if(action==='capture'){
   if(d.empreinte_statut!=='autorisee'||d.devis_decision!=='accepte'||!d.resultat_verifie_le||!d.recherche_debut_le)return res.status(409).json({message:'Capture non autorisée'});
   const pi=await captureAuthorization({paymentIntentId:d.empreinte_payment_intent,startedAt:d.recherche_debut_le,verifiedOffer:true,clientAccepted:true,expectedAmountCents:d.empreinte_montant_centimes});
   if(pi.status!=='succeeded')throw Error('Capture non confirmée');
   await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&empreinte_payment_intent=eq.'+encodeURIComponent(pi.id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({empreinte_statut:'capturee',empreinte_capturee_le:new Date().toISOString(),modifie_le:new Date().toISOString()})});
   return res.status(200).json({ok:true,message:'Paiement capturé par Stripe'});
  }
  if(action==='cancel'){
   if(d.empreinte_statut==='capturee')return res.status(409).json({message:'Déjà encaissé'});
   const pi=await cancelAuthorization({paymentIntentId:d.empreinte_payment_intent});
   await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&empreinte_payment_intent=eq.'+encodeURIComponent(pi.id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({empreinte_statut:'annulee',empreinte_annulee_le:new Date().toISOString(),modifie_le:new Date().toISOString()})});
   return res.status(200).json({ok:true});
  }
  if(action==='notify'){
   if(d.empreinte_statut!=='capturee'||!d.empreinte_capturee_le||!d.resultat_verifie_le)return res.status(409).json({message:'Résultat non encaissé : notification interdite'});
   if(d.solde_email_envoye_le)return res.status(200).json({ok:true,already:true});
   const secret=process.env.RESEND_API_KEY;
   if(!secret)return res.status(503).json({message:'Envoi e-mail indisponible'});
   const plain='Bonjour, votre dossier Mécascope '+d.reference+' a abouti et votre paiement est confirmé. Connectez-vous à votre espace Mécascope pour poursuivre. Cordialement, l’équipe Mécascope.';
   const sent=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.MECASCOPE_MAIL_FROM||'Mécascope <contact@xn--mcascope-b1a.fr>',to:[d.email],subject:'Votre recherche Mécascope — '+d.reference,text:plain}),signal:AbortSignal.timeout(12000)});
   if(!sent.ok)throw Error('Envoi non confirmé');
   await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&empreinte_statut=eq.capturee&solde_email_envoye_le=is.null',{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({statut:'reussite',solde_email_envoye_le:new Date().toISOString(),modifie_le:new Date().toISOString()})});
   return res.status(200).json({ok:true,message:'Client informé sans divulgation de fournisseur'});
  }
  if(action==='status'){
   const info=await inspectAuthorization({paymentIntentId:d.empreinte_payment_intent,startedAt:d.recherche_debut_le||new Date().toISOString()});
   return res.status(200).json({statut:info.state,deadline:info.deadline,captureBefore:info.captureBefore});
  }
  return res.status(400).json({message:'Action inconnue'});
 }catch{return res.status(503).json({message:'Opération non confirmée. Vérifiez le dossier et Stripe avant toute nouvelle action.'})}
}
