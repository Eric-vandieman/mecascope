const f=(key,label,options={})=>[key,label,options];
const req={required:true}, long={long:true,required:true}, optional={long:true};
const select=(key,label,values)=>f(key,label,{required:true,choices:[['','Choisir…'],...values.map(v=>Array.isArray(v)?v:[v,v])]});
const vehicle=[f('brand','Marque',req),f('model','Modèle / version',req),f('year','Année'),f('mileage','Kilométrage (km)',{type:'number'})];
const scope=select('scope','Transaction envisagée',[['outside','Hors réseau du Cercle'],['network','Entre deux membres validés'],['unknown','À déterminer avec Éric']]);
const amount=f('amount','Prix ou budget envisagé (€)',{type:'number'});
const notes=f('message','Précisions utiles pour Éric',optional);
const contact=f('phone','Téléphone de rappel (facultatif)');
const item=(id,title,description,fields)=>({id,title,description,fields:[...fields,notes,contact]});
export const services=[
item('acquisition','Acquisition confidentielle','Recherche personnalisée et négociation sous mandat Mécascope.',[...vehicle,amount,scope,f('criteria','Configuration, options, couleur et historique recherchés',long),f('area','Pays ou zone de recherche',req),f('deadline','Échéance souhaitée')]),
item('sale','Vente confidentielle','Valorisation, sélection des acheteurs et négociation privée.',[...vehicle,amount,scope,f('condition','État du véhicule, historique et justificatifs disponibles',long),f('location','Localisation du véhicule',req),f('deadline','Délai souhaité')]),
item('parts','Recherche de pièces rares','Sourcing humain de pièces d’origine, rares ou de collection.',[...vehicle,f('part','Pièce exacte recherchée',req),f('reference','Référence OEM / VIN (facultatif)'),select('zone','Périmètre de recherche',[['fr','France'],['intl','International']]),select('condition','État souhaité',['Neuf','Occasion','Reconditionné','Indifférent']),f('budget','Budget pièce (€)',{type:'number'}),f('deadline','Urgence / délai')]),
item('inspection','Inspection avant achat','Contrôle sur place et rapport avant décision.',[...vehicle,f('location','Ville, code postal et pays du véhicule',req),select('zone','Type de déplacement',[['local','Le Mans et rayon 50 km'],['frday','France · journée'],['frnight','France · avec nuitée'],['europe','Europe · deux jours'],['custom','Autre / expertise spécifique']]),f('listing','Lien vers l’annonce (si disponible)'),f('concerns','Points de contrôle prioritaires',long),f('deadline','Date souhaitée')]),
item('transport','Convoyage et récupération en Europe','Rapatriement ou organisation du transport, de porte à porte.',[...vehicle,f('pickup','Adresse ou ville de départ et pays',req),f('destination','Adresse ou ville de livraison et pays',req),select('mode','Mode de transport',['Convoyage par la route','Transport sur plateau / camion','Transport fermé','À conseiller']),select('condition','Véhicule roulant ?',['Oui','Non','À confirmer']),f('deadline','Dates souhaitées')]),
item('history','Expertise et recherche d’historique','Recherche de provenance, documents, cohérence du dossier.',[...vehicle,f('vin','Numéro de châssis (facultatif)'),f('documents','Documents et informations déjà disponibles',long),f('purpose','Objectif de l’expertise',req)]),
item('passport','Passeport Mécascope','Vérification manuelle des justificatifs et attribution éventuelle du label Prestige.',[...vehicle,f('vin','Numéro de châssis (facultatif)'),f('documents','Carte grise, factures et historique disponibles',long),f('purpose','Motif de la demande')]),
item('admin','Gestion administrative','Accompagnement immatriculation, import et formalités.',[...vehicle,select('procedure','Formalité souhaitée',[['registration','Carte grise française'],['import','Import / immatriculation d’un véhicule étranger'],['other','Autres formalités']]),f('origin','Pays d’origine du véhicule'),f('documents','Situation et documents disponibles',long)]),
item('restoration','Restauration et spécialistes','Recherche d’artisans et pilotage du projet de restauration.',[...vehicle,select('type','Nature des travaux',['Restauration complète','Mécanique','Carrosserie / peinture','Sellerie','Autre']),f('condition','État actuel et travaux attendus',long),f('location','Localisation du véhicule',req),f('budget','Budget envisagé (€)',{type:'number'})]),
item('storage','Stockage sécurisé','Recherche d’un lieu de conservation adapté à votre collection.',[...vehicle,f('location','Zone souhaitée',req),f('duration','Durée et date de début',req),f('requirements','Besoins : accès, sécurité, hygrométrie, maintien de charge…',long)]),
item('detailing','Detailing et protection PPF','Sélection d’un professionnel et coordination des soins.',[...vehicle,select('type','Prestation',['Detailing intérieur et extérieur','Protection PPF','Traitement céramique','Correction de peinture','Conseil personnalisé']),f('location','Ville / zone souhaitée',req),f('condition','État de la carrosserie et résultat recherché',long)]),
item('exchange','Échange de véhicules','Rapprochement confidentiel, avec Éric comme seul intermédiaire.',[...vehicle,f('wanted','Véhicule souhaité en échange',req),f('amount','Valeur estimée de votre véhicule (€)',{type:'number'}),f('difference','Soulte éventuelle (€)',{type:'number'}),f('criteria','Conditions et critères d’échange',long)])
];
export const tiers={classic:'Membre classique',black_founder:'Prestige Black Fondateur',black:'Prestige Black',gold_founder:'Prestige Gold Fondateur',gold:'Prestige Gold'};
export function activeTier(m,now=Date.now()){return m?.status==='approved'&&Object.hasOwn(tiers,m.privilege_tier)&&m.privilege_tier!=='classic'&&Date.parse(m.privilege_until)>now?m.privilege_tier:'classic'}
export const euros=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(n/100);
export function quoteFor(id,d={},tier='classic'){
 const paid=tier!=='classic',gold=tier.startsWith('gold'),discount=paid?20:0;
 const lines=[]; let base=null,commission=null;
 if(id==='acquisition')base=7900;
 if(id==='parts'&&d.zone)base=d.zone==='fr'?3990:6990;
 if(id==='admin'&&d.procedure==='registration')base=4900;
 if(base!==null){const net=Math.round(base*(100-discount)/100);lines.push('Honoraires Mécascope : '+euros(net)+(paid?' au lieu de '+euros(base)+' (−20 %)':''));}
 if(id==='parts'&&!d.zone)lines.push('France : '+euros(paid?3192:3990)+' · International : '+euros(paid?5592:6990));
 if(id==='admin'&&!d.procedure)lines.push('Carte grise française : '+euros(paid?3920:4900)+' hors taxes et frais d’immatriculation.');
 if(id==='acquisition'||id==='sale'){
 const outside=gold?4:5,network=gold?3:4;
 commission={outside,network,scope:d.scope||'unknown'};
 lines.push('Commission à la réalisation : '+outside+' % hors réseau · '+network+' % entre membres validés.');
 const n=Number(d.amount);if(n>0&&n<=1e9&&['outside','network'].includes(d.scope)){commission.estimated=Math.round(n*100*commission[d.scope]/100);lines.push('Estimation de la commission : '+euros(commission.estimated)+' (sous réserve du prix final et du statut des parties).');}
 }
 if(id==='inspection'){const refs={local:'349 €',frday:'550 à 950 €',frnight:'850 à 1 250 €',europe:'1 200 à 1 800 €'};lines.push(d.zone&&refs[d.zone]?'Référence publique indicative : '+refs[d.zone]:'Tarif de référence : à partir de 349 € autour du Mans, autres déplacements sur devis.');}
 if(base===null&&!['sale','parts','admin'].includes(id)||id==='admin'&&d.procedure&&d.procedure!=='registration')lines.push('Sur devis personnalisé'+(paid?' · −20 % sur les honoraires Mécascope éligibles.':'.'));
 if(id==='exchange')lines.push('Les commissions éventuelles sont précisées dans le devis en fonction de la transaction.');
 lines.push('Frais externes, taxes, pièces, transport et débours non remisés. Aucun paiement à cette étape.');
 return {tier,tierLabel:tiers[tier]||tiers.classic,discount,base,net:base===null?null:Math.round(base*(100-discount)/100),commission,lines};
}
export function normalizeDetails(service,raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Formulaire incomplet.');
 const d={};for(const [key,label,opt={}] of service.fields){const value=typeof raw[key]==='string'?raw[key].trim():'';if(opt.required&&!value)throw Error('Champ obligatoire : '+label);if(value.length>(opt.long?3000:300))throw Error('Champ trop long : '+label);if(value&&opt.choices&&!opt.choices.some(([v])=>v===value))throw Error('Choix invalide : '+label);if(value&&opt.type==='number'&&(!Number.isFinite(Number(value))||Number(value)<0||Number(value)>1e9))throw Error('Montant ou valeur invalide : '+label);d[key]=value;}
 return d;
}
