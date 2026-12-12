import {vehicleQuote} from './ordre-mission.mjs';

export const retraitApplicable=d=>vehicleQuote(d)&&d.mode_paiement==='paiement_direct'&&d.devis_decision==='accepte'&&!!d.devis_accepte_le&&!d.supprime_admin_le;
export const retraitDate=d=>d.details?._meca_vehicule_retractation_le||null;
const when=stamp=>new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeStyle:'long',timeZone:'Europe/Paris'}).format(new Date(stamp));
const safe=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=v=>typeof v==='string'?v.trim():'';

export async function confirmerRetrait(d,b,tokenHash,{query,email,expire=async()=>{}}){
 if(!retraitApplicable(d)||b.confirmation!==true)return {status:409,message:'La déclaration doit être confirmée et liée à un devis véhicule accepté.'};
 const nom=clean(b.nom),prenom=clean(b.prenom),dest=clean(b.email).toLowerCase();
 if(!nom||!prenom||nom.length>120||prenom.length>120||/[\u0000-\u001f\u007f]/.test(nom+prenom)||dest!==clean(d.email).toLowerCase())
  return {status:400,message:'Indiquez votre nom, votre prénom et l’adresse e-mail utilisée pour recevoir le devis.'};
 const a=await query('rpc/meca_service_retractation_vehicule',{method:'POST',body:JSON.stringify({p_hash:tokenHash,p_nom:nom,p_prenom:prenom,p_email:dest})});
 if(!a?.dossier_id)return {status:409,message:'Déclaration non enregistrée. Rouvrez votre devis ou contactez Mécascope.'};
 const texte='Accusé de réception de votre rétractation\n\n'+a.prenom+' '+a.nom+'\nDéclaration envoyée le '+when(a.recue_le)+' (heure de Paris).\n\n'+a.declaration+'\n\nCet accusé confirme la réception de votre déclaration. Il ne confirme pas de remboursement.';
 let emailAccepte=!!a.accuse_resend_id;
 const tasks=[];
 if(!emailAccepte)tasks.push((async()=>{
  try{
   const id=await email(a.email,'Mécascope : accusé de réception de votre rétractation '+a.reference,'<p>'+safe(texte).replaceAll('\n','<br>')+'</p>',{plain:texte,idempotencyKey:'retractation-vehicule-'+a.dossier_id+'-v'+a.devis_version});
   emailAccepte=true;
   await query('meca_retractations_vehicule?dossier_id=eq.'+encodeURIComponent(a.dossier_id)+'&accuse_resend_id=is.null',
    {method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({accuse_resend_id:id})});
  }catch{console.error('Accusé de rétractation véhicule non rapproché');}
 })());
 if(a.initial_session&&!a.initial_paid_at)tasks.push(expire(a).catch(()=>console.error('Session Stripe à vérifier après rétractation véhicule')));
 await Promise.all(tasks);
 return {status:200,ok:true,recueLe:a.recue_le,texte,emailAccepte};
}
