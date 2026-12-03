// Only customer-facing facts explicitly entered by the operator are quoted.
const money=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
const text=(value,n)=>typeof value==='string'?value.trim().slice(0,n):'';
const urlLike=/(?:https?:|www\.|[\p{L}\d-]+\.(?:[\p{L}]{2,63})(?=$|\s|[/\s?&#:,;.)]))/iu;
export function isPrivateOfferText(value,provider){
 return urlLike.test(value)||Boolean(provider?.hostname&&value.toLowerCase().includes(provider.hostname.toLowerCase()));
}
export function normalizeOfferDetails(raw,provider) {
 if(!raw||typeof raw!=='object'||Array.isArray(raw)) throw Error('Renseignements de proposition invalides.');
 const result={};
 const price=text(raw.price,16).replace(/[\s\u00a0\u202f]/g,'').replace(',','.');
 if(price){
  if(!/^\d{1,6}(?:\.\d{1,2})?$/.test(price)||Number(price)<=0)throw Error('Indiquez un prix de pièce valide en euros (ex. 125,50).');
  result.price=Number(price).toFixed(2);
 }
 const shipping=text(raw.deliveryPrice,16).replace(/[\s\u00a0\u202f]/g,'').replace(',','.');
 if(raw.deliveryPrice&&raw.delivery!=='oui')throw Error('Indiquez le tarif de livraison uniquement si la livraison est proposée.');
 if(raw.delivery==='oui'&&shipping){
  if(!/^\d{1,6}(?:\.\d{1,2})?$/.test(shipping)||Number(shipping)<0)throw Error('Indiquez un montant de livraison valide (ex. 15,90).');
  result.deliveryPrice=Number(shipping).toFixed(2);
 }
  const choices={origin:['france','etranger'],delivery:['oui','non'],reference:['exacte','compatible'],year:['exacte','plage'],condition:['neuve','occasion','reconditionnee'],civilite:['madame','monsieur','neutre']};
 for(const [key,allowed] of Object.entries(choices)){
  if(!raw[key])continue;
  if(!allowed.includes(raw[key]))throw Error('Un choix de proposition est invalide.');
  result[key]=raw[key];
 }
 for(const key of ['model','stock'])if(raw[key]===true)result[key]=true;
 if(result.year==='plage'){
  const start=text(raw.yearStart,4),end=text(raw.yearEnd,4);
  if(!/^(?:19|20)\d{2}$/.test(start)||!/^(?:19|20)\d{2}$/.test(end)||Number(start)>Number(end))
   throw Error('Indiquez une période de compatibilité valide (ex. 2003 à 2011).');
  result.yearStart=start;result.yearEnd=end;
 }
 const fullText=text(raw.fullText,5000);
 if(fullText){
  if(isPrivateOfferText(fullText,provider))throw Error('Le texte complet ne doit pas dévoiler le fournisseur, ni contenir de liens avant paiement.');
  if(!/7[,.]90\s*€|7[,.]90\s*euros/i.test(fullText))throw Error('Le texte complet doit annoncer le prix de la prestation : 7,90 €.');
  result.fullText=fullText;
 }
  const message=text(raw.message,900);
 if(message){
  if(isPrivateOfferText(message,provider)) throw Error('Ne mettez aucun lien ni nom de domaine dans le message avant paiement. Utilisez le champ réservé au fournisseur.');
  result.message=message;
 }
 return result;
}
export function proposalFacts(d={}) {
 return [
  d.price&&'Prix annoncé de la pièce : '+money.format(Number(d.price))+' (hors éventuels frais de livraison).',
  d.origin==='france'?'Pays du fournisseur : France.':d.origin==='etranger'?'Pays du fournisseur : hors France.':'',
  d.delivery==='oui'?(d.deliveryPrice!==undefined?'Livraison proposée : '+money.format(Number(d.deliveryPrice))+'.':'Livraison proposée (prix à confirmer auprès du vendeur).'):d.delivery==='non'?'Pas de livraison selon l’annonce.':'',
  d.reference==='exacte'?'Référence OEM / pièce : correspondance exacte.':d.reference==='compatible'?'Référence différente, équivalence vérifiée.':'',
  d.model&&'Modèle du véhicule : correspondance vérifiée.',
  d.year==='exacte'?'Année du véhicule : correspondance vérifiée.':d.year==='plage'?'Compatibilité vérifiée pour les modèles de '+d.yearStart+' à '+d.yearEnd+'.':'',
  d.condition&&'État annoncé : '+({neuve:'pièce neuve',occasion:'pièce d’occasion',reconditionnee:'pièce reconditionnée'}[d.condition])+'.',
  d.stock&&'Disponibilité annoncée lors de notre vérification.'
 ].filter(Boolean);
}
