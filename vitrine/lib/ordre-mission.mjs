import {readVehicleOptions,vehicleOptionsOffered,vehicleOptionsDisclosure,vehicleOptionLines} from './vehicle-quote-options.mjs';
import {camperLabels,camperScalarFields,camperListFields} from './camping-criteria.mjs';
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
const vehicleTermsSeparator='\n\nConditions tarifaires du devis\n';
function vehicleMessageDefault(d){
 const c=d.details||{};
 const line=(label,value,n=260)=>clean(value,n)?'• '+label+' : '+clean(value,n):'';
 const required=(v,yes,no)=>v==='oui'?yes:v==='non'?no:'';
 const money=x=>Number(x)>0?Number(x).toLocaleString('fr-FR')+' €':'';
 const zone=c.searchZone==='rayon'&&c.radiusKm&&c.postalCode?c.radiusKm+' km autour du code postal '+c.postalCode:
   ({france:'France',monde:'International',europe:'Europe',international:'International'})[c.searchZone];
 const budget=[money(c.budgetMin),money(c.budget)].filter(Boolean);
 const date=/^\d{4}-\d{2}-\d{2}$/.test(c.deadline||'')?c.deadline.split('-').reverse().join('/'):c.deadline;
 const criteria=[
    line('Type de véhicule',({automobile:'Automobile',moto:'Moto',collection:'Collection',utilitaire:'Utilitaire',camping:'Camping-car',quad:'Quad / SSV'})[c.vehicleType]||c.vehicleType),
    line('Marques souhaitées',c.brand),line('Modèles souhaités',c.model),line('Finition',c.trim),
    line('Zone de recherche',zone),line('Secteur souhaité',c.location),
    line('Budget d’achat',budget.length===2?budget[0]+' à '+budget[1]:budget.length===1?budget[0]+' maximum':''),
    line('Précision Quad / SSV / Scooter',c.lightVehicleType),
    ...(c.vehicleType==='camping'?[...camperScalarFields,...camperListFields].map(k=>line(camperLabels[k],Array.isArray(c[k])?c[k].join(', '):c[k],650)):[]),
    line('Carburant',c.fuel),line('Motorisation',c.engine),line('Boîte de vitesses',c.gearbox),
    line('Année minimale',c.yearMin),line('Kilométrage maximal',c.mileageMax!==''&&c.mileageMax!=null?Number(c.mileageMax).toLocaleString('fr-FR')+' km':''),
    line('Carrosserie',c.bodyStyle),line('Places',c.seats),line('État recherché',c.condition),
    line('Contrôle technique',required(c.inspectionRequired,'En règle exigé','Pas exigé comme filtre de recherche')),
    line('Carte grise',required(c.registrationRequired,'En règle exigée','Pas exigée comme filtre de recherche')),
    line('Historique d’entretien',required(c.serviceHistoryRequired,'Exigé','Non obligatoire')),
    line('Véhicule aménagé',required(c.converted,'Oui','Non')),
    line('Critères impératifs',c.constraints),line('Équipements et options souhaités',c.requiredOptions),
    line('Compromis envisageables',c.tradeoffs),line('Date souhaitée (à confirmer)',date),
    line('Aide au rapatriement',required(c.repatriation,'À chiffrer séparément','Non demandée')),
    line('Autres précisions',c.notes,650)
 ].filter(Boolean);
 return ['Bonjour'+(clean(c._meca_devis_formule_appel,120)||clean(d.contact,120)?' '+(clean(c._meca_devis_formule_appel,120)||clean(d.contact,120)):'')+',',
  'Voici votre devis Mécascope pour la recherche de votre véhicule, dossier '+d.reference+'.',
  'Vos critères de recherche'+(criteria.length?'\n'+criteria.join('\n'):' : selon les informations convenues dans votre dossier.'),
  'Ce que comprend la prestation\n'+[
    '• Recherche et sélection d’annonces selon vos critères et votre budget.',
    '• Contact avec les vendeurs pour vérifier la disponibilité et demander les photos et justificatifs utiles.',
    '• Examen à distance des documents disponibles : carte grise, contrôle technique, historique et justificatifs d’entretien selon le dossier.',
    '• Vérification de la cohérence des informations et présentation des véhicules retenus, avec les points qui restent à confirmer.',
    '• Aide à la négociation du prix du véhicule, avec votre accord, et mise en relation avec le vendeur. Vous restez libre d’acheter ou non.',
    '• Pour un achat à l’étranger, aide à l’organisation du rapatriement si elle est convenue au devis. Les frais de transport, l’inspection sur place et les formalités restent distincts.'
  ].join('\n')].join('\n\n');
}
export function missionDraft(d,input){
 const c=d.details||{};
 const emailOK=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(d.email||'')&&!/@(?:sessions\.mecascope\.fr|invalid\.local)$/i.test(d.email);
 if(!emailOK)throw Error('Renseignez une adresse e-mail valide dans la fiche client.');
 if(c._meca_intake_kind==='vehicle'){
  if(input.custom===true)throw Error('Le tarif de démarrage véhicule est de 79 €.');
  const rate=d.statut==='devis_envoye'&&!missionRevision(d)?agreedVehicleRate(d):vehicleRateNew;
  const fresh=d.statut!=='devis_envoye'||missionRevision(d);
  const cgvVersion=rate===vehicleRateNew&&(fresh||d.details?._meca_devis_cgv_version===vehicleCgvVersion)?vehicleCgvVersion:null;
  const wasStaged=!fresh&&typeof d.proposition_texte==='string';
  const vehicleOptions=wasStaged?readVehicleOptions(d):vehicleOptionsOffered(input.vehicleOptions??c._meca_brouillon_options_vehicule??[]);
  const sep=wasStaged?d.proposition_texte.indexOf(vehicleTermsSeparator):-1;
  let suggested=sep>=0?d.proposition_texte.slice(0,sep):vehicleMessageDefault(d);
  if(input.notes&&!wasStaged)suggested+='\n\nPrécisions convenues : '+clean(input.notes,900);
  let vehicleMessage=input.vehicleMessage===undefined?suggested:
    typeof input.vehicleMessage==='string'?input.vehicleMessage.trim().replace(/\r\n?/g,'\n'):'';
  if(vehicleMessage.length<20||vehicleMessage.length>4500||vehicleMessage.includes(vehicleTermsSeparator))
   throw Error('Rédigez le message du devis véhicule (20 à 4 500 caractères).');
  const terms=[quoteVehicleTerms(rate),
   cgvVersion?'Le complément éventuel est payable à l’achat confirmé, sans attendre la livraison. Avec votre accord, nous pouvons demander au vendeur de confirmer la date et le prix final ; vous pouvez également nous transmettre le justificatif d’achat utile. Une disponibilité, une visite ou un essai ne déclenchent pas le complément.':'',
   vehicleOptions.length?['Options à choisir lors de l’acceptation',...vehicleOptionLines(vehicleOptions).map(v=>'• '+v),vehicleOptionsDisclosure].join('\n'):'',
   vehicleDecisionText].filter(Boolean).join('\n\n');
  // Preserve the exact recorded offer when an older message is already staged.
  const text=wasStaged&&sep<0?d.proposition_texte:vehicleMessage+vehicleTermsSeparator+terms;
  if(text.length>6300)throw Error('Le devis est trop long. Raccourcissez le message.');
  return {amount:7900,plan:'approfondie',label:'Recherche de véhicule',total:'79,00 €',text,vehicle:true,vehicleRate:rate,vehicleOptions,
   vehicleMessage:wasStaged&&sep<0?'':vehicleMessage,vehicleMessageLocked:wasStaged&&sep<0,cgvVersion,cgvHash:cgvVersion?vehicleCgvHash:null,subject:vehicleSubject};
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
