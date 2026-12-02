import {partRelationship} from './auto-part-terms.mjs';
// Mécascope 2.0: public search is informational until offer identity, price and
// availability have been independently confirmed. Never derive a price from a
// generic search snippet, search rank, or the user's own budget.
const normalize=x=>String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const ref=x=>String(x||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const engine=/\b(moteur|motor|engine|motore|komplettmotor)\b/;
const block=/\b(bloc moteur|bloc nu|engine block|motorblock|blocco motore|short block)\b/;
const nonEngine=/\b(support moteur|moteur hs|huile moteur|oil filter|filtre a huile|volant moteur|pompe a eau|alternateur|injecteur|joint moteur|cache culbuteur|pompe huile|oil pump)\b/;
const vehicle=/\b(voiture complete|vehicule complet|voiture occasion|vehicle for sale|car for sale|moteur hs|epave complete)\b/;
const catalogue=/\b(forum|notice|manuel|tutoriel|fiche technique|entretien|comment changer|wikipedia|mode emploi)\b/;
const synonyms=[
 [/^boite de vitesses?/,/\b(boite de vitesse|boite de vitesses|gearbox|getriebe|transmission)\b/],
 [/^radiateur/,/\b(radiateur|radiator|kuhler)\b/],
 [/^alternateur/,/\b(alternateur|alternator|lichtmaschine)\b/],
 [/^phare/,/\b(phare|headlight|scheinwerfer)\b/],
 [/^culasse/,/\b(culasse|cylinder head|zylinderkopf)\b/],
 [/^pompe a eau/,/\b(pompe a eau|water pump|wasserpumpe)\b/]
];
const partMatches=(part,title)=>{
 if(block.test(part))return block.test(title)&&!nonEngine.test(title);
 if(engine.test(part))return engine.test(title)&&!nonEngine.test(title);
 const s=synonyms.find(([q])=>q.test(part));
 if(s)return s[1].test(title);
 const words=part.split(' ').filter(x=>x.length>=4&&!['pour','avec','sans','complet','piece'].includes(x));
 return words.length>0&&words.some(w=>title.includes(w));
};
export function evaluateAutoOffer(criteria,offer){
 const title=normalize(offer.titre),excerpt=normalize(offer.extrait);
 const text=title+' '+excerpt,brand=normalize(criteria.brand),model=normalize(criteria.model),part=normalize(criteria.part);
 const hasWords=(value,min)=>value.split(' ').filter(w=>w.length>=min).every(w=>text.includes(w));
 const brandOk=brand&&hasWords(brand,3),modelOk=model&&hasWords(model,2);
 const relationship=partRelationship(criteria,offer.titre,offer.extrait);
 const partOk=relationship.match;
 const vehicleForSale=vehicle.test(title)||(engine.test(part)&&/\/auto\/annonce|\/voitures?\//.test(String(offer.url||''))&&!/^(moteur|motor|engine)/.test(title));
 const isCatalogue=catalogue.test(title);
 const years=[...title.matchAll(/\b(?:19|20)\d{2}\b/g)].map(x=>x[0]);
 const yearOk=!criteria.year||!years.length||years.includes(String(criteria.year));
 const wantedRef=ref(criteria.ref);
 const explicitRef=!wantedRef||ref(title).includes(wantedRef);
 const engineWanted=normalize(criteria.engine);
 const engineOk=!engineWanted||engineWanted.split(' ').filter(w=>w.length>=3).every(w=>text.includes(w));
 // No listing can be deemed confirmed without independent OEM/vehicle fitment.
 const plausible=!!(brandOk&&modelOk&&partOk&&yearOk&&!vehicleForSale&&!isCatalogue);
 const notes=[];
 if(!brandOk||!modelOk)notes.push('Marque ou modèle non documentés');
 if(!partOk)notes.push('Type de pièce non démontré');
 if(relationship.componentOnly)notes.push('Composant seul : ne remplace pas un ensemble complet');
 if(vehicleForSale)notes.push('Annonce de véhicule complet / hors demande');
 if(isCatalogue)notes.push('Documentation, pas une offre de vente');
 if(!yearOk)notes.push('Année différente');
 if(!explicitRef)notes.push('Référence OEM non mentionnée');
 if(!engineOk)notes.push('Motorisation non démontrée');
 if(plausible)notes.push('Compatibilité et disponibilité à confirmer');
 return {plausible,variante:plausible&&(relationship.componentOnly||!explicitRef||!engineOk||!criteria.engine||!wantedRef),
  raisons:notes,compatibilite_confirmee:false,stock_confirme:false};
}
export function autoPricingFromConfirmedPiecePrice(price){
 if(!Number.isFinite(price)||price<=0)return null;
 const centimes=price<=200?990:1990;
 return {code:price<=200?'auto_990':'auto_1990',prix_centimes:centimes,prix_eur:centimes/100,seuil_piece_eur:200};
}
export const HUMAN_PRICE_PLANS=Object.freeze({
 recherche_humaine:{prix_centimes:3990,label:'Recherche difficile'},
 investigation_expert:{prix_centimes:6990,label:'Investigation Expert'},
 reservation_partenaire:{prix_centimes:500,label:'Option réservation partenaire'}
});
