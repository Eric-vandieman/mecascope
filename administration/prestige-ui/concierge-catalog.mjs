const f=(key,label,options={})=>[key,label,options];
const req={required:true}, long={long:true,required:true}, optional={long:true};
const select=(key,label,values)=>f(key,label,{required:true,choices:[['','Choisir…'],...values.map(v=>Array.isArray(v)?v:[v,v])]});
const vehicle=[f('brand','Marque',req),f('model','Modèle / version',req),f('year','Année'),f('mileage','Kilométrage (km)',{type:'number'})];
const scope=select('scope','Transaction envisagée',[['outside','Hors réseau du Cercle'],['network','Entre deux membres validés'],['unknown','À déterminer avec Éric']]);
const amount=f('amount','Prix ou budget envisagé (€)',{type:'number'});
const notes=f('message','Précisions utiles pour Éric',optional);
const contact=f('phone','Téléphone de rappel (facultatif)');
export const scheduleFields=[
 f('schedule_mode','Disponibilités',{choices:[['preferences','Choix de créneaux'],['flexible','À convenir avec Éric']]}),
 f('preferred_date_1','Premier choix · date',{type:'date'}),
 f('preferred_time_1','Premier choix · heure',{type:'time'}),
 f('preferred_date_2','Deuxième choix · date',{type:'date'}),
 f('preferred_time_2','Deuxième choix · heure',{type:'time'})
];
const item=(id,title,description,fields)=>({id,title,description,fields:[...fields,...scheduleFields,notes,contact]});
const place=f('location','Ville, code postal et pays de l’intervention',req);
const time=f('deadline','Autres contraintes de délai ou fréquence (facultatif)');
const count=f('quantity','Nombre de véhicules',{type:'number'});
const access=f('access','Précisions d’accès au lieu (garage, stationnement, etc.)',optional);
const home=(id,title,description,fields)=>({...item(id,title,description,[...vehicle,...fields,place,time,access]),group:'home'});
export const services=[
item('gps','Protection GPS et géolocalisation','Recherche et installation par un professionnel d’un traceur adapté, avec consentement du propriétaire et abonnement éventuel sur devis.',[...vehicle,place,f('requirements','Besoins de sécurité et équipement actuel',long)]),
item('valet','Voiturier automobile sur rendez-vous','Collecte et retour de votre véhicule à domicile, sous réserve de disponibilité et de couverture du prestataire.',[...vehicle,f('pickup','Adresse de prise en charge',req),f('destination','Destination et retour souhaité',req),f('requirements','Contraintes et prestation à organiser',long)]),
item('closed_transport','Transport confidentiel en remorque fermée','Coordination d’un transporteur assuré, France et Europe.',[...vehicle,f('pickup','Lieu de départ',req),f('destination','Lieu de livraison',req),f('requirements','Contraintes de chargement',optional)]),
item('financing','Étude de financement','Demande d’étude auprès d’un partenaire financier habilité, sous réserve de disponibilité et de son accord. Aucun crédit accordé par Mécascope.',[...vehicle,amount,f('deposit','Apport envisagé (€)',{type:'number'}),f('duration','Durée souhaitée'),f('requirements','Projet et besoins',optional)]),
item('authenticity','Authenticité, provenance et matching numbers','Organisation d’un contrôle indépendant des numéros, de la provenance et de la conformité documentaire.',[...vehicle,place,f('requirements','Vérifications souhaitées',long)]),
item('experiences','Expériences, circuit et rallyes','Étude d’une expérience automobile privée : journée circuit, rallye, visite et événement du Cercle. Tarifs et disponibilité confirmés sur devis.',[f('type','Expérience souhaitée',req),f('location','Circuit ou région souhaitée',req),count,f('requirements','Participants et attentes',long)]),

item('acquisition','Acquisition confidentielle','Recherche personnalisée et négociation sous mandat Mécascope.',[...vehicle,amount,scope,f('criteria','Configuration, options, couleur et historique recherchés',long),f('area','Pays ou zone de recherche',req),f('deadline','Échéance souhaitée')]),
item('sale','Vente confidentielle','Valorisation, sélection des acheteurs et négociation privée.',[...vehicle,amount,scope,f('condition','État du véhicule, historique et justificatifs disponibles',long),f('location','Localisation du véhicule',req),f('deadline','Délai souhaité')]),
item('parts','Recherche de pièces rares','Sourcing humain de pièces d’origine, rares ou de collection.',[...vehicle,f('part','Pièce exacte recherchée',req),f('reference','Référence OEM / VIN (facultatif)'),select('zone','Périmètre de recherche',[['fr','France'],['intl','International']]),select('condition','État souhaité',['Neuf','Occasion','Reconditionné','Indifférent']),f('budget','Budget pièce (€)',{type:'number'}),f('deadline','Urgence / délai')]),
item('inspection','Inspection avant achat et convoyage en Europe','Inspection complète sur place, avec récupération du véhicule et livraison en option. Toute mission de récupération comprend une inspection préalable.',[...vehicle,select('mission','Prestation souhaitée',[['inspection','Inspection avant achat uniquement'],['recovery','Inspection et récupération du véhicule']]),f('location','Ville, code postal et pays du véhicule',req),select('zone','Type de déplacement',[['local','Le Mans et rayon 50 km'],['frday','France · journée'],['frnight','France · avec nuitée'],['europe','Europe · deux jours'],['custom','Autre / expertise spécifique']]),f('listing','Lien vers l’annonce (si disponible)'),f('concerns','Points de contrôle prioritaires',long),f('destination','Adresse ou ville de livraison et pays',{required:true,when:{mission:'recovery'}}),f('mode','Mode de transport',{...select('mode','Mode de transport',['Convoyage par la route','Transport sur plateau / camion','Transport fermé','À conseiller'])[2],when:{mission:'recovery'}}),f('condition','Véhicule roulant ?',{...select('condition','Véhicule roulant ?',['Oui','Non','À confirmer'])[2],when:{mission:'recovery'}}),f('deadline','Date souhaitée')]),
item('history','Expertise et recherche d’historique','Recherche de provenance, documents, cohérence du dossier.',[...vehicle,f('vin','Numéro de châssis (facultatif)'),f('documents','Documents et informations déjà disponibles',long),f('purpose','Objectif de l’expertise',req)]),
item('passport','Passeport Mécascope','Vérification manuelle des justificatifs et attribution éventuelle du label Prestige.',[...vehicle,f('vin','Numéro de châssis (facultatif)'),f('documents','Carte grise, factures et historique disponibles',long),f('purpose','Motif de la demande')]),
item('admin','Gestion administrative','Accompagnement immatriculation, import et formalités.',[...vehicle,select('procedure','Formalité souhaitée',[['registration','Carte grise française'],['import','Import / immatriculation d’un véhicule étranger'],['other','Autres formalités']]),f('origin','Pays d’origine du véhicule'),f('documents','Situation et documents disponibles',long)]),
item('restoration','Restauration, spécialistes et detailing','Recherche d’artisans spécialisés, pilotage de restauration, detailing et protection PPF.',[...vehicle,select('type','Nature des travaux',['Restauration complète','Mécanique','Carrosserie / peinture','Sellerie','Detailing intérieur et extérieur','Protection PPF','Traitement céramique','Correction de peinture','Conseil personnalisé','Autre']),f('condition','État du véhicule et résultat recherché',long),f('location','Localisation du véhicule',req),f('budget','Budget envisagé (€)',{type:'number'}),f('deadline','Échéance souhaitée')]),
item('storage','Stockage sécurisé','Recherche d’un lieu de conservation adapté à votre collection.',[...vehicle,f('location','Zone souhaitée',req),f('duration','Durée et date de début',req),f('requirements','Besoins : accès, sécurité, hygrométrie, maintien de charge…',long)]),
item('exchange','Échange de véhicules','Rapprochement confidentiel, avec Éric comme seul intermédiaire.',[...vehicle,f('wanted','Véhicule souhaité en échange',req),f('amount','Valeur estimée de votre véhicule (€)',{type:'number'}),f('difference','Soulte éventuelle (€)',{type:'number'}),f('criteria','Conditions et critères d’échange',long)]),
home('home_clean','Nettoyage automobile à domicile','Un professionnel vient chez vous pour nettoyer et soigner votre véhicule. Éric sélectionne le prestataire, organise le rendez-vous et vous remet un devis unique.',[select('type','Nettoyage souhaité',['Extérieur','Intérieur','Intérieur et extérieur','Nettoyage approfondi','Entretien régulier de la collection']),count,select('condition','État du véhicule',['Entretien courant','Très sale','Taches ou odeurs à traiter','Véhicule délicat / collection']),select('utilities','Accès à l’eau et à l’électricité',['Les deux','Eau uniquement','Électricité uniquement','Aucun','À confirmer'])]),
home('routine_service','Révisions et entretien courant','Prise de rendez-vous auprès d’un spécialiste, intervention à domicile si possible ou organisation de l’aller-retour à l’atelier.',[select('type','Entretien souhaité',['Révision périodique','Vidange et filtres','Contrôle des niveaux','Diagnostic / voyant','Autre entretien']),f('condition','Historique, symptômes ou échéance d’entretien',optional),select('pickup','Prise en charge souhaitée',['Intervention sur place si possible','Aller-retour à l’atelier','À conseiller'])]),
home('technical_control','Contrôle technique sans déplacement','Éric organise le rendez-vous, la prise en charge et le retour du véhicule selon disponibilité.',[select('type','Contrôle souhaité',['Contrôle technique périodique','Contre-visite','Contrôle volontaire']),f('expiry','Date d’échéance du contrôle'),select('condition','Véhicule roulant et assuré ?',['Oui','Non','À confirmer'])]),
home('mobile_tyres','Pneumatiques et jantes à domicile','Recherche des pneus adaptés, livraison et montage par un professionnel mobile lorsque cette intervention est possible.',[select('type','Besoin',['Remplacement de pneus','Permutation saisonnière','Crevaison à examiner','Équilibrage / contrôle','Stockage des pneus']),f('reference','Dimensions et références des pneus'),count,f('criteria','Marque, homologation ou jantes spécifiques',optional)]),
home('battery','Batterie et maintien de charge','Organisation du diagnostic et du remplacement de batterie, ou de la pose d’un maintien de charge compatible.',[select('type','Besoin',['Batterie à remplacer','Diagnostic batterie / démarrage','Maintien de charge','Contrôle préventif']),f('condition','Symptômes, type de batterie ou équipement existant',optional)]),
home('glass','Vitrage et petites réparations','Organisation d’un professionnel pour vitrage, impacts, petites réparations ou examen des défauts, sur place lorsque réalisable.',[select('type','Besoin',['Impact pare-brise','Vitrage à remplacer','Débosselage sans peinture','Rayure ou défaut mineur','Autre réparation légère']),f('condition','Décrivez le défaut et son emplacement',long)]),
home('seasonal','Préparation saisonnière et remise en route','Organiser les contrôles de votre véhicule avant une sortie, un voyage ou après une longue période d’immobilisation.',[select('type','Objectif',['Sortie de stockage','Préparation avant voyage','Préparation hiver','Contrôle avant rassemblement','Remise en route après immobilisation']),f('condition','Durée d’immobilisation et travaux déjà réalisés',optional),count]),
home('collection_care','Intendance de collection','Planifier des visites régulières et des contrôles de conservation par des professionnels pendant votre absence.',[count,select('type','Fréquence souhaitée',['Une visite','Mensuelle','Trimestrielle','À définir']),f('requirements','Contrôles attendus : charge, pression, état visuel, conditions de stockage…',long)]),
home('garage_equipment','Équipement de votre garage privé','Recherche de housses, maintien de charge, sécurité, éclairage, solutions de rangement et mise en relation avec des installateurs qualifiés.',[select('type','Équipement souhaité',['Housse de protection','Maintien de charge','Sécurité / alarme','Éclairage','Rangement / équipement de garage','Contrôle de l’humidité','Autre']),f('requirements','Dimensions, contraintes et résultat souhaité',long),f('budget','Budget indicatif (€)',{type:'number'})]),
home('photo_service','Photographie automobile privée','Organisation d’un photographe automobile pour votre collection, chez vous ou sur un lieu convenu.',[select('type','Objet de la séance',['Portrait du véhicule','Photographies de collection','Dossier de vente','Vidéo / présentation']),count,f('criteria','Ambiance et type de présentation souhaités',optional)]),
home('accessories','Accessoires et personnalisation légère','Sourcing, livraison et installation professionnelle des accessoires adaptés à votre véhicule.',[select('type','Besoin',['Accessoires de confort','Accessoires de protection','Multimédia / équipement','Personnalisation légère','Autre']),f('requirements','Accessoire recherché et contraintes de compatibilité',long),f('budget','Budget indicatif (€)',{type:'number'})]),
home('bespoke','Une demande sur mesure','Une envie, une contrainte ou une tâche automobile à déléguer ? Éric étudie votre demande et organise la prestation si elle est réalisable.',[f('requirements','Que souhaitez-vous confier à Mécascope ?',long),f('budget','Budget indicatif (€)',{type:'number'})])

];
export const archivedServices=[item('transport','Convoyage et récupération en Europe','Rapatriement ou organisation du transport, de porte à porte.',[...vehicle,f('pickup','Adresse ou ville de départ et pays',req),f('destination','Adresse ou ville de livraison et pays',req),select('mode','Mode de transport',['Convoyage par la route','Transport sur plateau / camion','Transport fermé','À conseiller']),select('condition','Véhicule roulant ?',['Oui','Non','À confirmer']),f('deadline','Dates souhaitées')]),
item('detailing','Detailing et protection PPF','Sélection d’un professionnel et coordination des soins.',[...vehicle,select('type','Prestation',['Detailing intérieur et extérieur','Protection PPF','Traitement céramique','Correction de peinture','Conseil personnalisé']),f('location','Ville / zone souhaitée',req),f('condition','État de la carrosserie et résultat recherché',long)])];
export const tiers={classic:'Membre classique',black_founder:'Prestige Black Fondateur',black:'Prestige Black',gold_founder:'Prestige Gold Fondateur',gold:'Prestige Gold',vip_founder:'Prestige VIP Fondateur',vip:'Prestige VIP'};
export function activeTier(m,now=Date.now()){return m?.status==='approved'&&Object.hasOwn(tiers,m.privilege_tier)&&m.privilege_tier!=='classic'&&Date.parse(m.privilege_until)>now?m.privilege_tier:'classic'}
export const euros=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(n/100);
// Success fee by the tier of the party paying it, independent of the other party's card.
export const commissionRates=Object.freeze({
 classic:Object.freeze({outside:6,network:5}),
 black:Object.freeze({outside:5,network:4}),
 gold:Object.freeze({outside:4,network:3}),
 vip:Object.freeze({outside:2,network:2}),signature:Object.freeze({outside:2,network:1})
});
export function commissionRate(tier,scope){
 const key=tier==='signature'?'signature':String(tier||'').startsWith('vip')?'vip':String(tier||'').startsWith('gold')?'gold':String(tier||'').startsWith('black')?'black':'classic';
 return commissionRates[key][scope==='network'?'network':'outside'];
}
export function commissionEstimate(price,tier,scope){
 const n=Number(price);return Number.isFinite(n)&&n>0&&n<=1e9?Math.round(n*commissionRate(tier,scope))/100:null;
}
export const isVipTier=tier=>String(tier||'').startsWith('vip');
// An active VIP receives Gold pricing for vehicles outside the identified coverage.
export const coveredTier=(tier,vehicleId,ids=[])=>isVipTier(tier)&&!ids.includes(vehicleId)?'gold':tier;
export const conciergeDiscount=tier=>isVipTier(tier)?100:String(tier).startsWith('gold')?20:String(tier).startsWith('black')?10:0;
export function quoteFor(id,d={},tier='classic',{exclusiveSeller=false,commissionTier=tier}={}){
 const paid=tier!=='classic',gold=/^(gold|vip)/.test(tier),discount=conciergeDiscount(tier),urgentFee=d.urgent==='yes'&&!isVipTier(tier)?5000:0;
 const lines=[]; let base=null,commission=null;const startingAt=id==='restoration';
 const fixed={acquisition:7900,history:4900,passport:2900,admin:6900,restoration:24900,storage:7900};
 if(Object.hasOwn(fixed,id))base=fixed[id];
 if(id==='parts'&&['fr','intl'].includes(d.zone))base=d.zone==='fr'?5990:7990;
 const net=base===null?null:Math.round(base*(100-discount)/100);
 if(base!==null)lines.push('Honoraires Mécascope : '+(startingAt?'à partir de ':'')+euros(net)+(paid?' au lieu de '+euros(base)+' (−'+discount+' %)':''));
 if(id==='parts'&&!d.zone)lines.push('France : '+euros(Math.round(5990*(100-discount)/100))+' · International : '+euros(Math.round(7990*(100-discount)/100))+(paid?' (−'+discount+' %)':''));
 if(id==='admin')lines.push('Immatriculation, import et formalités : hors taxes et frais administratifs externes.');
 if(id==='restoration')lines.push('Tarif de départ pour la recherche et le pilotage. Travaux et prestations des spécialistes sur devis.');
 if(id==='storage')lines.push('Recherche du lieu de conservation : loyer et frais de stockage non compris.');
 if(id==='acquisition'||id==='sale'){
 const exclusive=id==='sale'&&exclusiveSeller===true,outside=exclusive?1:commissionRate(commissionTier,'outside'),network=exclusive?1:commissionRate(commissionTier,'network');
 commission={outside,network,scope:d.scope||'unknown',...(exclusive?{exclusiveSeller:true}:{})};
 lines.push(exclusive?'Commission vendeur : 1 % si l’exclusivité Off Market reste valide à la vente.':'Commission à la réalisation, par partie : '+outside+' % hors réseau · '+network+' % entre membres validés.');
 const n=Number(d.amount);if(n>0&&n<=1e9&&(exclusive||['outside','network'].includes(d.scope))){commission.estimated=Math.round(n*(exclusive?1:commission[d.scope]));lines.push('Estimation de votre commission : '+euros(commission.estimated)+' (sous réserve du prix final et du statut des parties).');}
 }
 if(id==='inspection'){const refs={local:'349 €',frday:'550 à 950 €',frnight:'850 à 1 250 €',europe:'1 200 à 1 800 €'};lines.push(d.zone&&refs[d.zone]?'Tarif indicatif : '+refs[d.zone]:'Tarif de référence : à partir de 349 € autour du Mans, autres déplacements sur devis.');if(d.mission==='recovery')lines.push('Inspection incluse dans la mission de récupération ; transport, itinéraire et frais de déplacement confirmés sur devis.');else if(!d.mission)lines.push('Récupération du véhicule avec inspection préalable : devis selon le trajet.');if(paid)lines.push('−'+discount+' % sur les honoraires Mécascope éligibles, hors frais externes.');}
 if(services.some(s=>s.id===id&&s.group==='home'))lines.push('Sur devis personnalisé'+(paid?' · −'+discount+' % sur les honoraires Mécascope éligibles.':'.'),'Un devis Mécascope pour l’organisation et la prestation externe, selon disponibilité locale.');
 if(['gps','valet','closed_transport','financing','authenticity','experiences'].includes(id))lines.push('Sur devis, sous réserve de disponibilité et des conditions du partenaire.');
 if(id==='exchange')lines.push('Sur devis personnalisé'+(paid?' · −'+discount+' % sur les honoraires Mécascope éligibles.':'.'),'Les commissions éventuelles sont précisées dans le devis en fonction de la transaction.');
 if(isVipTier(tier))lines.push('VIP · honoraires Mécascope inclus pour ce véhicule couvert ; urgence sans supplément. Les commissions et les frais des prestataires restent dus.');
 if(urgentFee)lines.push('Traitement urgent 24 h/24 · supplément fixe de '+euros(urgentFee)+' non remisé, sous réserve de disponibilité.');
 lines.push('Frais externes, taxes, pièces, transport et débours non remisés. Aucun paiement à cette étape.');
 return {tier,tierLabel:tiers[tier]||tiers.classic,discount,base,net,urgentFee,total:net===null?null:net+urgentFee,startingAt,commission,lines};
}
export function fieldApplies(opt,details){return !opt?.when||Object.entries(opt.when).every(([k,v])=>details?.[k]===v)}
export function normalizeDetails(service,raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Formulaire incomplet.');
 const d={};if(raw.urgent==='yes')d.urgent='yes';for(const [key,label,opt={}] of service.fields){if(!fieldApplies(opt,raw))continue;const value=typeof raw[key]==='string'?raw[key].trim():'';if(opt.required&&!value)throw Error('Champ obligatoire : '+label);if(value.length>(opt.long?3000:300))throw Error('Champ trop long : '+label);if(value&&opt.choices&&!opt.choices.some(([v])=>v===value))throw Error('Choix invalide : '+label);if(value&&opt.type==='number'&&(!Number.isFinite(Number(value))||Number(value)<0||Number(value)>1e9))throw Error('Montant ou valeur invalide : '+label);d[key]=value;}
 if(d.quantity&&(!Number.isSafeInteger(Number(d.quantity))||Number(d.quantity)<1))throw Error('Indiquez un nombre entier de véhicules.');
 const dateToday=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 for(const n of [1,2]){const date=d['preferred_date_'+n],time=d['preferred_time_'+n];if(date||time){if(!date||!time)throw Error('Indiquez la date et l’heure du créneau '+n+'.');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||date<dateToday)throw Error('Date de créneau invalide ou passée.');if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Horaire de créneau invalide.');}}
 if(d.schedule_mode==='preferences'&&!d.preferred_date_1)throw Error('Indiquez votre premier créneau souhaité.');
 if(d.preferred_date_2&&!d.preferred_date_1)throw Error('Indiquez le premier créneau avant le deuxième.');
 if(d.preferred_date_1&&d.preferred_date_1===d.preferred_date_2&&d.preferred_time_1===d.preferred_time_2)throw Error('Choisissez deux créneaux différents.');
 if(d.schedule_mode==='flexible'&&(d.preferred_date_1||d.preferred_date_2))throw Error('Choisissez des créneaux ou des disponibilités flexibles.');
 return d;
}

// Le coût fournisseur est une somme en centimes. La majoration se calcule sur ce coût,
// sans remise sur la facture du prestataire.
export function partnerQuote(providerCents,markup,tier='classic',urgent=false){
 if(!Number.isSafeInteger(providerCents)||providerCents<=0||providerCents>100000000||![20,25,30].includes(markup)||!Object.hasOwn(tiers,tier))throw Error('Coût ou majoration invalide.');
 const fee=Math.round(providerCents*markup/100),discount=conciergeDiscount(tier),netFee=Math.round(fee*(100-discount)/100);
 const urgentFee=urgent&&!isVipTier(tier)?5000:0;return {providerCents,markup,fee,netFee,discount,urgentFee,total:providerCents+netFee+urgentFee};
}

export function manualConciergeQuote(fee,tier='classic',urgent=false,external=0){if(!Number.isSafeInteger(fee)||fee<0||fee>99999999||!Number.isSafeInteger(external)||external<0||external>99999999)throw Error('Honoraires ou frais invalides.');const discount=conciergeDiscount(tier),netFee=Math.round(fee*(100-discount)/100),urgentFee=urgent&&!isVipTier(tier)?5000:0;return {providerCents:external,fee,netFee,discount,urgentFee,total:external+netFee+urgentFee};}
