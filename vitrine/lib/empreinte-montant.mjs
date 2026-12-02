// Source commune au Checkout et à la confirmation Stripe du devis à empreinte.
const baseTarifs=Object.freeze({ciblee:3900,approfondie:7900,expert:14900,web_mondiale:1900});
export const DEVIS_RESERVATION_CENTIMES=1000;
export function montantAutorisationDevis(dossier){
 if(!dossier||!Object.hasOwn(baseTarifs,dossier.offre))return null;
 const {devis_total_personnalise_centimes:personnalise,express_option:express}=dossier;
 const total=Number.isSafeInteger(personnalise)&&personnalise>0?personnalise:baseTarifs[dossier.offre];
 if(dossier.offre==='web_mondiale'&&dossier.reservation_option===true)return null;
 const expressCents=express==='24h'?5000:express==='48h'?2000:0;
 const montant=total+expressCents+(dossier.reservation_option===true?DEVIS_RESERVATION_CENTIMES:0);
 return Number.isSafeInteger(montant)&&montant>=100&&montant<=200000?montant:null;
}
