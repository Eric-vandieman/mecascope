// Ce tableau découle de la grille Humain, de la réservation confirmée
// et des crédits Web historiques et actuels acceptés par la base.
const tarifs=[3990,6990], reservations=[0,500], creditsWeb=[0,490,990,1990];
const montants=new Set(tarifs.flatMap(tarif=>reservations.flatMap(option=>creditsWeb.map(credit=>tarif+option-credit))));
export function isHumanPaymentAmount(value){
 return Number.isSafeInteger(value)&&montants.has(value);
}
