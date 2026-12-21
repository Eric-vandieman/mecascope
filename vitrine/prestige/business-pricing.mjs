// All amounts in euro cents. Rates are marginal across member tranches.
export const partnerPricing=Object.freeze({
 Annuaire:{floor:4900,rates:[0,0,0]},
 Essentiel:{floor:7900,rates:[20,12,6]},
 Prestige:{floor:19900,rates:[60,35,18]},
 Signature:{floor:34900,rates:[110,65,35]}
});
export function partnerPrice(name,members){
 if(!Object.hasOwn(partnerPricing,name)||!Number.isSafeInteger(members)||members<0)throw new Error('Données tarifaires invalides.');
 const {floor,rates}=partnerPricing[name];
 const count=[Math.min(members,500),Math.min(Math.max(members-500,0),1500),Math.max(members-2000,0)];
 return Math.max(floor,4900+count.reduce((sum,n,i)=>sum+n*rates[i],0));
}
export function partnerQuote(members){return {members,prices:Object.fromEntries(Object.keys(partnerPricing).map(name=>[name,partnerPrice(name,members)]))}}
export const formatPartnerPrice=cents=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',minimumFractionDigits:cents%100===0?0:2,maximumFractionDigits:2}).format(cents/100);
