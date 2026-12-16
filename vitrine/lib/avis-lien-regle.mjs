import {passiveReviewLink,reviewSecret} from './avis-facture.mjs';

export function passivePaidReviewUrl(p){
 if(p?.statut!=='paye'||p.origine_dossier!=='unitaire'||!/^[a-f0-9-]{36}$/.test(p.dossier_id||''))return null;
 return passiveReviewLink(p.id,p.paiement_confirme_le,reviewSecret());
}

// The landing page can hide an already submitted form without changing the email on retries.
export async function passiveReviewInvitation(p,query){
 const url=passivePaidReviewUrl(p);
 if(!url)return null;
 try{
  const path='meca_avis_facturation?dossier_id=eq.'+encodeURIComponent(p.dossier_id)+'&select=recu_le&limit=1';
  const previous=await query(path);
  return Array.isArray(previous)&&previous.length===0?url:null;
 }catch{return null;}
}
