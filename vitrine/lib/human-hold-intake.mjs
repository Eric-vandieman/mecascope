import {createHash,createHmac} from 'node:crypto';
import {validateAutoContact} from './auto-contact.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const validHoldId=value=>typeof value==='string'&&uuid.test(value);
export const holdToken=(secret,id)=>createHmac('sha256',secret).update('meca-unitaire-v1:'+id+':devis_envoye').digest('hex');
export const holdTokenHash=t=>createHash('sha256').update(t).digest('hex');
export function humanDossierId(secret,user,nonce){
 const raw=createHmac('sha256',secret).update('meca-human-hold-dossier-v1:'+user+':'+nonce).digest('hex');
 return raw.slice(0,8)+'-'+raw.slice(8,12)+'-4'+raw.slice(13,16)+'-8'+raw.slice(17,20)+'-'+raw.slice(20,32);
}
export function normalizeHumanHold(b){
 const contact=validateAutoContact({contact:b.contact,email:b.email,phone:b.telephone||b.phone});
 if(contact.error)return contact;
 if(!contact.telephone)return {error:'Le téléphone est obligatoire pour la recherche humaine.'};
 if(!['ciblee','expert'].includes(b.formule)||!['aucune','24h','48h'].includes(b.express)||typeof b.reservation!=='boolean'||typeof b.livraison!=='boolean')
  return {error:'Choisissez une formule et précisez les options.'};
 if(!validHoldId(b.nonce))return {error:'Session de récapitulatif invalide, rechargez la page.'};
 if(b.cguCgv!==true||b.engagement!==true||b.demarrage!==true||b.retractation!==true)
  return {error:'Validez séparément les conditions, le démarrage anticipé et les conséquences sur le droit de rétractation.'};
 const budget=String(b.budget??'').trim().replace(',','.');
 if(budget&&(!/^[0-9]{1,6}(?:[.]\d{1,2})?$/.test(budget)||Number(budget)<=0))
  return {error:'Indiquez un budget maximal valide pour la pièce.'};
 if(!budget&&b.sansPlafond!==true)return {error:'Indiquez votre budget ou confirmez expressément une recherche sans budget maximal.'};
 const montant=Number(b.montantAttendu);
 if(!Number.isSafeInteger(montant)||montant<3000||montant>14490)
  return {error:'Montant de l’empreinte à vérifier.'};
 return {contact:contact.nom,email:contact.email,telephone:contact.telephone,formule:b.formule,
  express:b.express,reservation:b.reservation,livraison:b.livraison,budget,sans_plafond:!budget&&b.sansPlafond===true,
  engagement:true,demarrage:true,retractation:true,montant_attendu:montant};
}
