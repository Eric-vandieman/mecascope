// Source commune au Checkout et à la confirmation Stripe du devis à empreinte.
const baseTarifs=Object.freeze({ciblee:3900,approfondie:7900,expert:14900,web_mondiale:1900});
export const DEVIS_RESERVATION_CENTIMES=500;
export const ANCIENNE_RESERVATION_CENTIMES=1000;
export const CLE_RESERVATION_DEVIS='_meca_reservation_devis_centimes';
export const GESTION_LIVRAISON_CENTIMES=2000;
const tarifsHumainsV2=Object.freeze({ciblee:3990,expert:6990});
export function estEmpreinteHumaineV2(dossier){
 return dossier?.mode_paiement==='empreinte'&&dossier.details?._meca_human_hold_v1===true;
}
// Le prix est fixé lors de l’acceptation, et non au lancement de Stripe.
// Un devis déjà accepté sans nouveau prix conserve les 10 € convenus.
export function tarifReservationDevis(dossier){
 if(dossier?.mode_paiement!=='empreinte')return ANCIENNE_RESERVATION_CENTIMES;
 if(dossier.devis_decision!=='accepte')return DEVIS_RESERVATION_CENTIMES;
 return dossier.details?.[CLE_RESERVATION_DEVIS]===DEVIS_RESERVATION_CENTIMES
  ?DEVIS_RESERVATION_CENTIMES:ANCIENNE_RESERVATION_CENTIMES;
}
const tarifExpress=Object.freeze({'24h':5000,'48h':2000});
function supplementExpress(dossier){return Object.hasOwn(tarifExpress,dossier?.express_option)?tarifExpress[dossier.express_option]:0;}
// Sans preuve enregistrée, aucun supplément. La borne calendaire est conservatrice :
// un horaire ouvré particulier non documenté ne doit pas augmenter le débit.
export function expressDevisDansDelai(dossier){
 const express=dossier?.express_option;
 const heures=express==='24h'?24:express==='48h'?48:0;
 const debut=Date.parse(dossier?.recherche_debut_le), verification=Date.parse(dossier?.resultat_verifie_le);
 return heures>0&&Number.isFinite(debut)&&Number.isFinite(verification)
    &&verification>=debut&&verification-debut<=heures*3600000;
}
export function decompteEmpreinteHumaineV2(dossier){
 if(!estEmpreinteHumaineV2(dossier)||!Object.hasOwn(tarifsHumainsV2,dossier.offre))return null;
 const base=tarifsHumainsV2[dossier.offre], details=dossier.details;
 const credit=details._meca_web_credit_centimes;
 if(dossier.devis_total_personnalise_centimes!==base||![0,490,990].includes(credit)
    ||details[CLE_RESERVATION_DEVIS]!==DEVIS_RESERVATION_CENTIMES
    ||(dossier.express_option!=null&&!['24h','48h'].includes(dossier.express_option)))return null;
 const express=supplementExpress(dossier);
 const reservation=dossier.reservation_option===true?DEVIS_RESERVATION_CENTIMES:0;
 const livraison=details._meca_livraison_souhaitee===true?GESTION_LIVRAISON_CENTIMES:0;
 const autorise=base-credit+express+reservation+livraison;
 const expressDu=dossier.express_validee===true&&expressDevisDansDelai(dossier)?express:0;
 const reservationDue=dossier.reservation_validee===true?reservation:0;
 const livraisonDue=details._meca_livraison_confirmee===true?livraison:0;
 const debiter=base-credit+expressDu+reservationDue+livraisonDue;
 return {base,credit,express,reservation,livraison,autorise,expressDu,reservationDue,livraisonDue,debiter};
}
export function consentementEmpreinteHumaineV2(dossier){
 const decompte=decompteEmpreinteHumaineV2(dossier), details=dossier?.details;
 return !!decompte&&dossier.devis_decision==='accepte'&&Number.isFinite(Date.parse(dossier.devis_accepte_le))
  &&typeof details._meca_human_session==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(details._meca_human_session)
  &&details._meca_consentement_version==='humain-empreinte-20261202'
  &&details._meca_demarrage_anticipe===true&&details._meca_retractation_explicite===true
  &&details._meca_human_hold_max_centimes===decompte.autorise;
}
export function resultatHumainNotifie(dossier){
 const verification=Date.parse(dossier?.resultat_verifie_le), notification=Date.parse(dossier?.resultat_validation_envoyee_le);
 return Number.isFinite(verification)&&Number.isFinite(notification)&&notification>=verification;
}
export function montantAutorisationDevis(dossier){
 if(estEmpreinteHumaineV2(dossier))return consentementEmpreinteHumaineV2(dossier)?decompteEmpreinteHumaineV2(dossier).autorise:null;
 if(!dossier||!Object.hasOwn(baseTarifs,dossier.offre))return null;
 const {devis_total_personnalise_centimes:personnalise}=dossier;
 const total=Number.isSafeInteger(personnalise)&&personnalise>0?personnalise:baseTarifs[dossier.offre];
 if(dossier.offre==='web_mondiale'&&dossier.reservation_option===true)return null;
 const expressCents=supplementExpress(dossier);
 const montant=total+expressCents+(dossier.reservation_option===true?tarifReservationDevis(dossier):0);
 return Number.isSafeInteger(montant)&&montant>=100&&montant<=200000?montant:null;
}

// Ne pas encaisser une réservation non confirmée et garder le montant accepté.
export function montantCaptureDevis(dossier){
 const autorise=montantAutorisationDevis(dossier);
 if(autorise===null||dossier.empreinte_montant_centimes!==autorise)return null;
 if(estEmpreinteHumaineV2(dossier)){
  if(dossier.details?._meca_resultat_scope_confirme!==true)return null;
  return decompteEmpreinteHumaineV2(dossier).debiter;
 }
 const reservationNonDue=dossier.reservation_option===true&&dossier.reservation_validee!==true?tarifReservationDevis(dossier):0;
 const expressNonDu=(dossier.express_validee===true&&expressDevisDansDelai(dossier))?0:supplementExpress(dossier);
 return autorise-reservationNonDue-expressNonDu;
}
