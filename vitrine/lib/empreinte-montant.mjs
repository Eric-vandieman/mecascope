// Source commune au Checkout et à la confirmation Stripe du devis à empreinte.
const baseTarifs=Object.freeze({ciblee:3900,approfondie:7900,expert:14900,web_mondiale:1900});
export const DEVIS_RESERVATION_CENTIMES=500;
export const ANCIENNE_RESERVATION_CENTIMES=1000;
export const CLE_RESERVATION_DEVIS='_meca_reservation_devis_centimes';
// Le prix est fixé lors de l’acceptation, et non au lancement de Stripe.
// Un devis déjà accepté sans nouveau prix conserve les 10 € convenus.
export function tarifReservationDevis(dossier){
 if(dossier?.mode_paiement!=='empreinte')return ANCIENNE_RESERVATION_CENTIMES;
 if(dossier.devis_decision!=='accepte')return DEVIS_RESERVATION_CENTIMES;
 return dossier.details?.[CLE_RESERVATION_DEVIS]===DEVIS_RESERVATION_CENTIMES
  ?DEVIS_RESERVATION_CENTIMES:ANCIENNE_RESERVATION_CENTIMES;
}
export function montantAutorisationDevis(dossier){
 if(!dossier||!Object.hasOwn(baseTarifs,dossier.offre))return null;
 const {devis_total_personnalise_centimes:personnalise,express_option:express}=dossier;
 const total=Number.isSafeInteger(personnalise)&&personnalise>0?personnalise:baseTarifs[dossier.offre];
 if(dossier.offre==='web_mondiale'&&dossier.reservation_option===true)return null;
 const expressCents=express==='24h'?5000:express==='48h'?2000:0;
 const montant=total+expressCents+(dossier.reservation_option===true?tarifReservationDevis(dossier):0);
 return Number.isSafeInteger(montant)&&montant>=100&&montant<=200000?montant:null;
}

// Ne pas encaisser une réservation non confirmée et garder le montant accepté.
export function montantCaptureDevis(dossier){
 const autorise=montantAutorisationDevis(dossier);
 if(autorise===null||dossier.empreinte_montant_centimes!==autorise)return null;
 return autorise-(dossier.reservation_option===true&&dossier.reservation_validee!==true?tarifReservationDevis(dossier):0);
}
