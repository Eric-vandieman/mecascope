// Conservative, explainable listing relevance. Stars mean documentary evidence,
// never confirmed mechanical fitment or availability.
const norm=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const compact=v=>norm(v).replace(/\s/g,'');
const engine=/\b(moteur|motor|engine|motore|motori|komplettmotor|silnik)\b/;
const block=/\b(bloc moteur|bloc nu|engine block|motorblock|blocco motore|short block)\b/;
const vehicle=/\b(moteur hs|engine failure|voiture complete|vehicule complet|vehicle for sale|car for sale|voiture occasion|auto occasion|salvage car)\b/;
const wrongEnginePart=/\b(huile|oil filter|lubrifiant|reparation|manuel|fiche technique|entretien|alternateur|volant moteur|support moteur|pompe a eau|injecteur|culasse seule|turbo seul|cache culbuteur)\b/;
const yearPattern=/\b(?:19|20)\d{2}\b/g;
function identifiableRef(raw,title){
 const r=String(raw||'').trim();
 if(!r||r.length<4||r.length>48)return null;
 // A seller's offer ID, listing number or internal URL slug is not an OEM.
 if(/^[0-9]{7,9}$/.test(r)&&!compact(title).includes(compact(r)))return null;
 return r;
}
function partMatch(title,request){
 if(engine.test(request))return engine.test(title);
 if(block.test(request))return block.test(title);
 const tokens=request.split(' ').filter(x=>x.length>3&&!['avec','pour','sans','complet','piece'].includes(x));
 return tokens.length>0&&tokens.some(x=>title.includes(x));
}
export function classifyPieceOffer(offer,piece){
 const title=norm(offer.titre),kind=norm(offer.type_piece);
 const requested=norm(piece.piece),brand=norm(piece.marque),model=norm(piece.modele);
 const isEngine=engine.test(requested),isBlock=block.test(requested);
 const pagePath=(()=>{try{return new URL(offer.url).pathname.toLowerCase()}catch{return ''}})();
 // Trust the offer title and listing path over AI-generated type_piece labels.
 const vehicleForSale=vehicle.test(title)||(
   isEngine && /\/auto\/annonce|\/voitures?(?:\/|$)|\/occasion\/auto|\/vehicle(?:\/|$)/.test(pagePath) &&
   !/^(?:moteur|motor|engine|motore)\b/.test(title)
 )||(isEngine && !engine.test(title)&&/\b(garantie \d+ mois|distinctive|km)\b/.test(title));
 const partOk=partMatch(title,requested)&&(!isBlock||block.test(title));
 const kindOk=isEngine?!wrongEnginePart.test(title):true;
 const brandOk=brand.split(' ').filter(x=>x.length>2).every(x=>title.includes(x));
 const modelOk=model.split(' ').filter(x=>x.length>2).every(x=>title.includes(x));
 const years=[...title.matchAll(yearPattern)].map(x=>x[0]);
 const year=String(piece.annee||'').trim();
 const yearExplicit=!!year&&years.includes(year);
 const yearMismatch=!!year&&years.length>0&&!yearExplicit;
 const wantedRef=compact(piece.reference_constructeur);
 const offerRef=identifiableRef(offer.reference_vue,offer.titre);
 const refMatches=!!wantedRef&&(compact(offerRef)===wantedRef||compact(title).includes(wantedRef));
 const refMismatch=!!wantedRef&&!refMatches;
 let stars=1,reason='Annonce hors demande ou preuve de pièce insuffisante';
 let nature=vehicleForSale?'Véhicule complet':isEngine&&partOk?'Moteur seul / ensemble':partOk?'Pièce demandée':'Autre / indéterminé';
 if(vehicleForSale)reason='Véhicule complet : ne correspond pas à une pièce vendue seule';
 else if(!partOk||!kindOk)reason='Nature de la pièce non conforme ou insuffisamment démontrée';
 else if(!brandOk||!modelOk||yearMismatch||refMismatch){stars=2;reason='Variante de marque, modèle, année ou référence à vérifier';}
 else if(wantedRef&&refMatches&&yearExplicit){stars=5;reason='Pièce, modèle, année et référence demandée concordants — compatibilité finale à confirmer';}
 else if(yearExplicit){stars=4;reason='Pièce et année concordantes — motorisation/OEM à confirmer';}
 else {stars=3;reason='Pièce et modèle concordants — année, motorisation ou OEM à confirmer';}
 // No guarantee of VIN or compatibility from inferred listing text.
 const vin=String(offer.titre||'').toUpperCase().match(/\b[A-HJ-NPR-Z0-9]{17}\b/)?.[0]||null;
 return {etoiles:stars,motif_correspondance:reason,nature_offre:nature,vin_annonce:vin,reference_annonce:offerRef,correspondance_confirmee:false,annonce_vehicle_complet:vehicleForSale};
}
export function categorizePieceOffer(offer,piece){
 const match=classifyPieceOffer(offer,piece);
 // Preserve listing as a lead, but never claim exact fitment without proof.
 return {...offer,...match,comparabilite:match.etoiles>=4&&piece.reference_constructeur&&match.etoiles===5?'exacte':'a_verifier',alerte:match.etoiles<4?match.motif_correspondance:offer.alerte||'OEM/motorisation à vérifier'};
}
