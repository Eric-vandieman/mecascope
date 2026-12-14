const key='_meca_devis_reponse_telephone';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const validPhoneAmount=value=>Number.isSafeInteger(value)&&value>=50&&value<=99999999;
const version=d=>Number(d?.devis_version||1);
export function telephoneDecision(d){
 const value=d?.details?.[key];
 return value?.version===version(d)&&value?.decision===d.devis_decision&&['accepte','refuse'].includes(value.decision)?value:null;
}
export function telephoneBlock(d){
 if(!d||d.supprime_admin_le||d.cloture_admin_le||d.garage_id||d.type_dossier==='professionnel'||!['part',undefined,null].includes(d.details?._meca_intake_kind)||d.details?._meca_human_hold_v1===true||
    !['ciblee','approfondie','expert'].includes(d.offre)||d.statut!=='devis_envoye'||!d.devis_envoye_le||d.devis_decision!=='en_attente'||d.revision_demandee_le||d.devis_accepte_le||d.devis_refuse_le)
  return 'Ce devis de recherche de pièce n’est plus en attente ou suit un autre parcours.';
 if(d.initial_paid_at||d.solde_paid_at||d.initial_session||d.solde_session||d.empreinte_payment_intent||d.empreinte_statut)
  return 'Un paiement ou une empreinte est déjà associé au devis. Vérifiez le dossier avant de poursuivre.';
 return null;
}
export async function registerTelephoneDecision(body,query,adminId,{
 now=()=>new Date().toISOString()
}={}){
 const fail=(status,message)=>({status,message});
 const {id,decision,quoteVersion,montant,confirmed}=body;
 if(!uuid.test(String(id||''))||!['accepte','refuse'].includes(decision)||confirmed!==true||!Number.isSafeInteger(quoteVersion)||
    (decision==='accepte'&&!validPhoneAmount(montant)))return fail(400,'Vérifiez la décision et, en cas d’accord, le montant réellement convenu.');
 const path='meca_demandes_unitaires?id=eq.'+id;
 const d=(await query(path+'&select=*&limit=1'))?.[0];
 if(!d)return fail(404,'Dossier introuvable.');
 if(version(d)!==quoteVersion)return fail(409,'Le devis a changé. Actualisez le dossier.');
 const previous=telephoneDecision(d);
 if(previous?.decision===decision&&previous.montant_centimes===(decision==='accepte'?montant:null))
  return {status:200,decision:previous.decision,at:previous.enregistre_le,montant:previous.montant_centimes};
 const error=telephoneBlock(d);if(error)return fail(409,error);
 const invoices=await query('meca_factures_directes?dossier_id=eq.'+id+'&inspection_etape=is.null&statut=neq.void&select=id&limit=1');
 if(invoices?.length)return fail(409,'Une facture existe déjà pour ce dossier. Vérifiez-la avant de poursuivre.');
 const at=now();
 const value={version:quoteVersion,decision,montant_centimes:decision==='accepte'?montant:null,enregistre_le:at,admin_id:adminId};
 const row=(await query(path+'&statut=eq.devis_envoye&devis_version=eq.'+quoteVersion+'&devis_decision=eq.en_attente&devis_accepte_le=is.null&devis_refuse_le=is.null&revision_demandee_le=is.null&initial_paid_at=is.null&solde_paid_at=is.null&initial_session=is.null&solde_session=is.null&empreinte_payment_intent=is.null&empreinte_statut=is.null&cloture_admin_le=is.null&supprime_admin_le=is.null&modifie_le='+
  (d.modifie_le?'eq.'+encodeURIComponent(d.modifie_le):'is.null'),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({
   details:{...d.details,[key]:value},devis_decision:decision,...(decision==='refuse'?{statut:'refuse'}:{}),modifie_le:at
  })}))?.[0];
 if(!row)return fail(409,'Le devis a changé. Actualisez le dossier avant de réessayer.');
 return {status:200,decision,at,montant:value.montant_centimes};
}
