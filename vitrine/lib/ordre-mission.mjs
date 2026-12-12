import {createHmac,timingSafeEqual} from 'node:crypto';
import {vehicleCgvVersion,vehicleCgvHash} from './annexe-cgv-vehicule.mjs';
export const missionSubject='Ordre de mission Mécascope';
export const vehicleSubject='Devis Mécascope · Recherche de véhicule';
export const vehicleRateNew=3;
export const vehicleRateLegacy=1;
export const agreedVehicleRate=d=>d?.details?._meca_devis_taux_vehicule===vehicleRateNew?vehicleRateNew:vehicleRateLegacy;
const quoteVehicleTerms=rate=>'79 € TTC au démarrage après acceptation. Si vous achetez un véhicule trouvé dans le cadre de la mission, les honoraires totaux sont de '+rate+' % du prix d’achat final, avec un minimum de 79 €. Les 79 € réglés sont déduits : seul le complément éventuel est facturé après l’achat, sans débit automatique. Exemple : pour un achat à 10 000 €, 79 € au démarrage puis '+(100*rate-79)+' € après l’achat. Si vous n’achetez pas, aucun complément n’est dû. Le prix du véhicule et les frais de tiers ne sont pas inclus.';
const vehicleDecisionLegacy='Vous pouvez accepter, refuser ou négocier ce devis. Aucun débit à l’envoi. Le paiement des 79 € s’effectue sur Stripe après acceptation.';
const vehicleDecisionText='Vous pouvez accepter le devis, le refuser ou poser une question. Poser une question ne change pas votre devis et ne déclenche aucun paiement. Le paiement des 79 € s’effectue sur Stripe après acceptation. Sans demande expresse de votre part, la recherche ne commencera qu’après la fin du délai légal de rétractation de 14 jours. Pour démarrer plus tôt, cochez la case facultative sur la page du devis.';
export const vehicleQuoteTextWithoutNegotiation=text=>String(text||'').replace(vehicleDecisionLegacy,vehicleDecisionText);
export const vehicleQuote=d=>d?.details?._meca_devis_interactif===true&&d?.details?._meca_intake_kind==='vehicle';
export const missionRevision=d=>d?.statut==='refuse'||(d?.statut==='devis_envoye'&&!!d.revision_demandee_le);

const plans={
 ciblee:{centimes:3990,nom:'Recherche humaine ciblée',description:'Un spécialiste recherche la pièce selon vos critères et vérifie les pistes trouvées.'},
 expert:{centimes:6990,nom:'Investigation Expert',description:'Un spécialiste mène une recherche approfondie pour une pièce rare ou une demande complexe et vérifie les pistes trouvées.'}
};
const fr=new Intl.NumberFormat('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});
const clean=(s,n)=>String(s||'').trim().slice(0,n);
export function missionDraft(d,input){
 const c=d.details||{};
 const emailOK=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(d.email||'')&&!/@(?:sessions\.mecascope\.fr|invalid\.local)$/i.test(d.email);
 if(!emailOK)throw Error('Renseignez une adresse e-mail valide dans la fiche client.');
 if(c._meca_intake_kind==='vehicle'){
  if(input.custom===true)throw Error('Le tarif de démarrage véhicule est de 79 €.');
  const rate=d.statut==='devis_envoye'&&!missionRevision(d)?agreedVehicleRate(d):vehicleRateNew;
  const fresh=d.statut!=='devis_envoye'||missionRevision(d);
  const cgvVersion=rate===vehicleRateNew&&(fresh||d.details?._meca_devis_cgv_version===vehicleCgvVersion)?vehicleCgvVersion:null;
  const vehicle=[c.brand,c.model,c.trim,c.engine].map(x=>clean(x,90)).filter(Boolean).join(' · ');
  const preferences=[c.searchZone==='rayon'?c.radiusKm+' km autour de '+c.postalCode:({france:'France',monde:'International',europe:'Europe',international:'International'})[c.searchZone],
   Number(c.budget)>0?'Budget maximal : '+clean(c.budget,12)+' €':'',c.yearMin?'À partir de '+clean(c.yearMin,4):'',
   c.mileageMax?'Kilométrage maximal : '+clean(c.mileageMax,10)+' km':'',c.fuel,c.gearbox,c.seats?c.seats+' places':'',
   c.constraints?'Critères impératifs : '+clean(c.constraints,270):'',c.requiredOptions?'Options : '+clean(c.requiredOptions,270):''].filter(Boolean).join(' · ');
  const text=['Bonjour'+(d.contact?' '+clean(d.contact,120):'')+',',
   'Voici votre devis Mécascope pour le dossier '+d.reference+'.',
   'Véhicule recherché : '+(vehicle||'selon les critères du dossier')+'.',preferences,
   'Mission : recherche d’annonces selon vos critères, vérifications, contact avec les vendeurs, demande de photos ou de justificatifs et aide à la négociation. Si prévu au devis, organisation du rapatriement ; les frais de tiers sont distincts et soumis à votre accord.',
   quoteVehicleTerms(rate),cgvVersion?'Le complément éventuel est payable à l’achat confirmé, sans attendre la livraison. Avec votre accord, nous pouvons demander au vendeur de confirmer la date et le prix final ; vous pouvez également nous transmettre le justificatif d’achat utile. Une disponibilité, une visite ou un essai ne déclenchent pas le complément.':'',input.notes?'Précisions convenues : '+clean(input.notes,900):'',
   (fresh||d.proposition_texte?.includes(vehicleDecisionText)?vehicleDecisionText:vehicleDecisionLegacy)].filter(Boolean).join('\n\n');
  if(text.length>2800)throw Error('Le devis est trop long. Raccourcissez les précisions convenues.');
  return {amount:7900,plan:'approfondie',label:'Recherche de véhicule',total:'79,00 €',text,vehicle:true,vehicleRate:rate,cgvVersion,cgvHash:cgvVersion?vehicleCgvHash:null,subject:vehicleSubject};
 }
 if(!Object.hasOwn(plans,input?.offre))throw Error('Choisissez une formule de recherche humaine.');
 const plan=plans[input.offre],amount=input.custom===true?input.totalCentimes:plan.centimes;
 if(!Number.isSafeInteger(amount)||amount<50||amount>200000)throw Error('Tarif personnalisé : de 0,50 à 2 000 €.');
 if(!c.part||((!c.brand||!c.model)&&!c.ref))throw Error('Renseignez le véhicule et la pièce recherchée avant de préparer la mission.');
 const zone=({france:'France uniquement',monde:'Monde entier',europe:'Europe'})[c.searchZone]||'Zone à confirmer dans le dossier';
 const notes=clean(input.notes,900);
 const total=fr.format(amount/100)+' €';
 const ancienneEmpreinte=d.statut==='devis_envoye'&&d.mode_paiement==='empreinte';
 const text=[
  'Bonjour'+(d.contact?' '+clean(d.contact,120):'')+',',
  'Voici votre ordre de mission Mécascope pour le dossier '+d.reference+'.',
  'Pièce recherchée : '+clean(c.part,140)+'.',
  'Véhicule : '+[c.brand,c.model,c.year,c.engine,c.trim].map(x=>clean(x,90)).filter(Boolean).join(' · ')+'.',
  c.ref?'Référence OEM : '+clean(c.ref,75)+'.':'',
  'Zone de recherche : '+zone+'.',
  'Formule : '+plan.nom+' · '+total+' TTC.',
  plan.description,
  notes?'Précisions convenues : '+notes:'',
  'Ce montant couvre la recherche, pas l’achat de la pièce ni les frais du fournisseur. '+(ancienneEmpreinte?'Les options éventuelles et leur coût sont affichés avant votre accord.':'Aucun supplément n’est compris dans ce paiement.'),
  'Ce document est une proposition, pas une facture. Aucun prélèvement à l’envoi : vous pouvez consulter l’ordre, l’accepter, le refuser ou demander à le négocier via votre espace. '+(ancienneEmpreinte?'Une empreinte bancaire n’est demandée qu’après votre choix.':'Après acceptation, vous pourrez régler les frais de recherche sur Stripe. Si aucune pièce conforme n’est trouvée dans le délai convenu, les frais de recherche sont intégralement remboursés.')
 ].filter(Boolean).join('\n\n');
 if(text.length>2800)throw Error('Le devis est trop long. Raccourcissez les précisions convenues.');
 return {amount,plan:input.offre,label:plan.nom,total,text};
}
const digest=(d,draft,expires,secret)=>createHmac('sha256',secret).update(JSON.stringify(['ordre-mission-preview-v1',d.id,d.email,d.devis_version||1,d.statut,d.revision_demandee_le||null,draft.plan,draft.amount,draft.text,...(draft.cgvHash?[draft.cgvHash]:[]),expires])).digest('hex');
export function missionPreviewToken(d,draft,secret,now=Date.now()){
 const expires=Math.floor(now/1000)+1800;
 return expires+'.'+digest(d,draft,expires,secret);
}
export function missionPreviewConfirmed(d,draft,token,secret,now=Date.now()){
 if(!/^\d{10}\.[0-9a-f]{64}$/.test(token||''))return false;
 const [stamp,signed]=token.split('.'),expires=Number(stamp);
 if(expires<now/1000||expires>now/1000+1800)return false;
 return timingSafeEqual(Buffer.from(signed,'hex'),Buffer.from(digest(d,draft,expires,secret),'hex'));
}
export function missionBlockReason(d){
 if(!d||d.cloture_admin_le||d.supprime_admin_le)return 'Ce dossier est clôturé ou indisponible.';
 if(d.initial_paid_at||d.solde_paid_at||d.initial_session||d.solde_session||d.empreinte_payment_intent||d.devis_decision==='accepte')return 'Un paiement ou un accord est déjà engagé sur ce dossier.';
 if(missionRevision(d)&&(!d.offre||d.mode_paiement==='paiement_direct')&&['en_attente','refuse'].includes(d.devis_decision))return '';
 if(d.statut==='deposee')return d.devis_email_envoye_le?'Un devis a déjà été envoyé sur ce dossier.':'';
 if(d.statut==='devis_envoye'&&d.details?._meca_ordre_mission===true&&!d.devis_email_envoye_le&&d.devis_decision==='en_attente'&&!d.revision_demandee_le)return '';
 return 'Une proposition existe ou le dossier n’est plus ouvert. Consultez Devis avant tout nouvel envoi.';
}
