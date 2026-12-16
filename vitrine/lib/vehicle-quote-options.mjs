const rows=[
 ['livraison_fr','livraison','Gestion de la livraison en France',2900],
 ['livraison_europe','livraison','Gestion de la livraison en Europe',4900],
 ['carte_grise_fr','carte_grise','Accompagnement carte grise française · véhicule déjà immatriculé en France',3900],
 ['carte_grise_ue','carte_grise','Accompagnement carte grise française · véhicule importé de l’Union européenne',4900],
 ['carte_grise_us','carte_grise','Accompagnement carte grise française · véhicule importé des États-Unis',6900],
];
export const vehicleOptionCatalog=Object.freeze(rows.map(([id,group,label,cents])=>Object.freeze({id,group,label,cents})));
const ids=new Set(rows.map(r=>r[0]));
export const optionMoney=cents=>(cents/100).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+' € TTC';
export const vehicleOptionsDisclosure='Ces options sont facultatives, sans effet sur les 79 € réglés au démarrage. Elles sont facturées au solde uniquement si vous achetez un véhicule trouvé dans le cadre de la mission. Les tarifs couvrent la gestion ou l’accompagnement Mécascope, hors transport, taxes, droits, plaques, homologation et frais de tiers. Nous préparons le dossier ; la demande d’immatriculation est déposée par le client ou un professionnel habilité.';
const invalid=()=>Error('Vérifiez les options : seuls les choix de ce devis sont autorisés, au maximum un par catégorie.');
function validate(raw,allowed){
 if(!Array.isArray(raw)||raw.length>allowed.length||new Set(raw).size!==raw.length||raw.some(id=>!allowed.some(o=>o.id===id)))throw invalid();
 return allowed.filter(o=>raw.includes(o.id));
}
export function vehicleOptionsOffered(input){return validate(input,vehicleOptionCatalog);}
export function readVehicleOptions(d){
 const raw=d?.details?._meca_devis_options_vehicule;
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>ids.size||new Set(raw.map(o=>o?.id)).size!==raw.length||raw.some(o=>!ids.has(o?.id)||!['livraison','carte_grise'].includes(o.group)||typeof o.label!=='string'||o.label.length>150||!Number.isSafeInteger(o.cents)||o.cents<1||o.cents>20000))throw invalid();
 return raw;
}
export function chooseVehicleOptions(d,input){
 const offered=readVehicleOptions(d);
 if(offered.length&&input===undefined)throw invalid();
 const chosen=validate(input??[],offered);
 if(new Set(chosen.map(o=>o.group)).size!==chosen.length)throw invalid();
 return chosen;
}
export function acceptedVehicleOptions(d){
 if(d?.devis_decision!=='accepte')return [];
 return chooseVehicleOptions(d,d.details?._meca_devis_options_vehicule_acceptees);
}
export const vehicleOptionsTotal=items=>items.reduce((sum,o)=>sum+o.cents,0);
export const vehicleOptionLines=items=>items.map(o=>o.label+' : '+optionMoney(o.cents));
