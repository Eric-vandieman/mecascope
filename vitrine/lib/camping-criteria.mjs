// Keep the values human-readable for quotes, search and historical dossiers.
const types=new Set(["Profilé", "Intégral", "Capucine", "Fourgon aménagé", "Van aménagé"]);
const layouts=new Set(["Lits jumeaux", "Lit pavillon", "Lit central", "Lit transversal", "Lit à la française", "Lits superposés", "Lit sur dinette", "Lit sous toit relevable"]);
const features=new Set(["Climatisation cabine", "Climatisation cellule", "Chauffage cellule", "Chauffage diesel", "Chauffage gaz", "Chauffage en roulant", "Double plancher", "Isolation hiver", "Moustiquaires", "Cuisine équipée", "Réfrigérateur", "Congélateur", "Four", "Hotte", "Douche séparée", "WC", "WC séparés", "Eau chaude", "Réservoir d’eau propre grande capacité", "Réservoir d’eaux usées hors gel", "Panneaux solaires", "Batterie lithium", "Seconde batterie cellule", "Convertisseur 230 V", "Prise extérieure 230 V", "Chargeur DC-DC", "Réserve de gaz GPL", "Store extérieur", "Soute garage", "Porte-vélos", "Attelage", "Caméra de recul", "Radar de recul", "Régulateur de vitesse", "Vérins de stabilisation", "Suspension pneumatique", "Pneus hiver ou 4 saisons", "Quatre roues motrices", "Antenne TV / satellite"]);
const weights=new Set(['3,5 t maximum','Plus de 3,5 t']);
export const camperScalarFields=['camperType','camperBase','camperTravelSeats','camperBeds','camperLengthMax','camperHeightMax','camperWeight','camperPayloadMin'];
export const camperListFields=['camperLayouts','camperFeatures'];
export const camperLabels={camperType:'Type de camping-car',camperBase:'Porteur ou châssis',camperTravelSeats:'Places assises avec ceinture (minimum)',
 camperBeds:'Couchages (minimum)',camperLengthMax:'Longueur maximale (m)',camperHeightMax:'Hauteur maximale (m)',camperWeight:'PTAC',
 camperPayloadMin:'Charge utile minimale (kg)',camperLayouts:'Types de lits',camperFeatures:'Équipements souhaités'};
export function camperCriteria(raw,invalid){
 const out={};
 for(const [key,allowed] of [['camperType',types],['camperWeight',weights]]){
  if(raw[key]==null||raw[key]==='')continue;
  if(!allowed.has(raw[key]))throw invalid('Vérifiez le type de camping-car et le PTAC.');
  out[key]=raw[key];
 }
 for(const [key,min,max,decimal] of [['camperTravelSeats',1,9],['camperBeds',1,12],['camperLengthMax',2,15,true],['camperHeightMax',1,5,true],['camperPayloadMin',1,5000]]){
  if(raw[key]==null||raw[key]==='')continue;
  const value=typeof raw[key]==='number'||typeof raw[key]==='string'?String(raw[key]).trim().replace(',','.'):'';
  if(!(decimal?/^\d{1,2}(?:\.\d{1,2})?$/:/^\d{1,4}$/).test(value)||Number(value)<min||Number(value)>max)
   throw invalid('Vérifiez le critère : '+camperLabels[key]+'.');
  out[key]=String(Number(value));
 }
 if(typeof raw.camperBase==='string'&&raw.camperBase.trim())out.camperBase=raw.camperBase.trim().replace(/[\x00-\x1f\x7f]+/g,' ').slice(0,100);
 for(const [key,allowed] of [['camperLayouts',layouts],['camperFeatures',features]]){
  const values=raw[key];
  if(values==null||values==='')continue;
  if(!Array.isArray(values)||values.length>allowed.size||values.some(v=>!allowed.has(v)))
   throw invalid('Vérifiez les options sélectionnées du camping-car.');
  if(values.length)out[key]=[...new Set(values)];
 }
 return out;
}
