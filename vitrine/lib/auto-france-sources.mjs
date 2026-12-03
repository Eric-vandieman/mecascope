import {gearboxCode} from './auto-search-fitment.mjs';
// QP: only indexed public pages via the existing licensed search provider.
// A directory/domain is a discovery source, not a seller or inventory guarantee.
const sources={
 careco:['careco.fr','Caréco',/^\/[a-z0-9-]+\/\d{4,}-[a-z0-9-]+\.html$/i],
 marin:['ets-marin.fr','ETS Marin',/^\/[^/]+\/\d+-.+\.html$/i],
 autopieces:['autopieces.fr','AutoPieces.fr',/^\/pieces-auto\/\d+\//i],
 street:['street-moto-piece.fr','Street Moto Pièce',/^\/[^/]+\/\d+-.+\.html$/i],
 avs:['avsmoto.fr','AVS Moto'],
 mxquad:['mx-quad.fr','MX Quad',/^\/[^/]+\/\d+-.+\.html$/i],
 opisto:['opisto.fr','Opisto',/^\/fr\/auto\/fiche-produit\/\d+\//i],
 gpa:['gpa26.com','GPA',/^\/fr\/reference\/\d{4,}\/?$/i],
 francecasse:['boutique.francecasse.fr','France Casse',/\/\d{4,}-[^/]+\.html$/i],
 alberdi:['alberdi.fr','Alberdi'],
 oscaro:['oscaro.com','Oscaro'],
 mister:['mister-auto.com','Mister-Auto'],
 partauto:['partauto.fr','Partauto'],
 accimoto:['accimoto.com','Accimoto',/\/\d+\/piece\/moto\/?$/i],
 loisirs:['motoetloisirs.fr','Moto et Loisirs',/\/\d{4,}-[^/]+\.html$/i],
 bike:['bike-parts.fr','Bike-Parts Honda'],
 becanerie:['la-becanerie.com','La Bécanerie'],
 p2r:['100p2r.fr','100P2R'],
 ox:['oxmoto.com','Oxmoto'],
 kymco:['pieces-kymco.com','Pièces Kymco'],
 polaris:['esprit-polaris.com','Esprit Polaris'],
 canam:['esprit-canam.com','Esprit Can-Am'],
 tracto:['tracto-pieces.fr','Tracto-Pièces',/\/\d{3,}-[^/]+\.html$/i],
 tractoocc:['tracto-pieces-occasion.fr','Tracto-Pièces Occasion'],
 prodeal:['prodealcenter.fr','Prodealcenter',/\/[^/]+-\d{4,}\.html$/i],
 agram:['agram.fr','Agram'],
 mehari:['mehariclub.com','Méhari Club Cassis'],
 melun:['melun-retro-passion.com','Melun Rétro Passion'],
 merca:['mecatechnic.com','Mecatechnic'],
 bretagne:['bretagneautoretro.fr','Bretagne Auto Rétro']
};
const byFamily={
 automobile:['gpa','careco','opisto','francecasse','marin','autopieces','alberdi','oscaro','mister','partauto'],
 moto:['street','avs','accimoto','bike','ox','p2r','loisirs'],
 scooter:['street','accimoto','becanerie','bike','p2r','loisirs'],
 quad:['mxquad','street','p2r','ox','accimoto'],
 agricole:['tracto','tractoocc','prodeal','agram'],
 collection:['merca','melun','bretagne','opisto','gpa']
};
const descriptor={automobile:'auto',moto:'moto',scooter:'scooter',quad:'quad SSV',agricole:'tracteur agricole',collection:'voiture ancienne'};
const brandSpecific={
 quad:{polaris:['polaris'], 'can am':['canam'], 'can-am':['canam'], kymco:['kymco'], honda:['bike']},
 scooter:{kymco:['kymco'],honda:['bike']},moto:{kymco:['kymco'],honda:['bike']},
 collection:{citroen:['mehari']}
};
const fold=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const digits=v=>String(v||'').replace(/\D/g,'');
const lettersNumbers=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const hostOf=url=>String(url?.hostname||'').toLowerCase().replace(/^www\./,'');
const keyOf=url=>Object.keys(sources).find(k=>sources[k][0]===hostOf(url));
const multiCountry=new Set(['opisto','bike','kymco']);
const localizationOnly=/(?:^|\.)(?:cipere\.fr|autodoc\.fr|autoparts24\.fr|piecesauto24\.fr|ovoko\.fr|ebay\.fr|wemoto\.fr|rrr\.lt|kleinanzeigen\.de)$/i;
const permissionRequired=/(?:^|\.)(?:agrizone\.net|agriaffaires\.com|machineryzone\.fr|azmotors\.fr|surplusmotos\.com|cam-agri-parts\.fr|cassetom\.fr)$/i;
export function isFranceQuery(criteria){
 return criteria?.formule_voulue==='990'&&criteria?.zone!=='monde';
}
export function searchTerms(value){
 return String(value||'').replace(/[‐‑‒–—−]/g,'-').replace(/\b[\w.%+-]+@[\w.-]+\.[a-z]{2,}\b/giu,' ')
  .replace(/\b[A-HJ-NPR-Z0-9]{17}\b/gi,' ')
  .replace(/\b[A-Z]{2}[- ]\d{3}[- ][A-Z]{2}\b/gi,' ')
  .replace(/(?:\+33\s*[1-9](?:[ .-]?\d{2}){4}|\b0[1-9](?:[ .-]\d{2}){4}\b)/g,' ')
  .replace(/\s+/g,' ').trim();
}
export function searchReference(criteria){
 const value=String(criteria.ref||gearboxCode(criteria)||criteria.gearbox_ref||'').trim();
 if(!criteria.ref&&value&&value===gearboxCode(criteria))return value;
 if(!/^[A-Z0-9][A-Z0-9 ._/-]{2,36}$/i.test(value)||!/[0-9]/.test(value))return '';
 if(lettersNumbers(value)===lettersNumbers(criteria.vin)||lettersNumbers(value)===lettersNumbers(criteria.registration))return '';
 if(digits(value).length===10&&/^0[1-9]\d{8}$/.test(value)&&digits(criteria.phone)===digits(value))return '';
 return searchTerms(value);
}
export function franceTargetedRequest(criteria){
 if(!isFranceQuery(criteria))return null;
 const type=byFamily[criteria.vehicleType]?criteria.vehicleType:'automobile';
 const preferred=brandSpecific[type]?.[fold(criteria.brand)]||[];
 const keys=[...new Set([...preferred,...byFamily[type]])];
 const ref=searchReference(criteria);
 const part=searchTerms(criteria.part);
 const vehicle=[criteria.brand,criteria.model].map(searchTerms).filter(Boolean).join(' ');
 // No year or engine on the discovery query: avoid excluding suppliers that
 // put the vehicle year/engine on another line. Validation still checks them.
 const query=[ref?'"'+ref+'"':'',vehicle,part,descriptor[type],'pièce détachée'].filter(Boolean).join(' ').slice(0,320);
 return {query,kind:'france',domains:keys.map(k=>sources[k][0]),family:type};
}
export function frenchSupplierName(url){return sources[keyOf(url)]?.[1]||'';}
export function frenchSearchIndexOnly(url){
 return (!!keyOf(url)&&!['careco','street','mxquad','marin','gpa'].includes(keyOf(url)))||permissionRequired.test(hostOf(url));
}
export function frenchResultSource(url,title,excerpt,country){
 const k=keyOf(url),host=hostOf(url);
 if(permissionRequired.test(host))return null;
 const declared=country?.origine?.startsWith('Lieu annoncé');
 if(declared&&country.pays!=='France')return null;
 const raw=fold(title+' '+excerpt);
 if(/\b(?:expedie(?:e|es|s)? depuis|en stock en entrepot|shipping from|warehouse in|vendeur (?:base|situe) en)\s*(?:l['’]\s*|le\s+|la\s+|les\s+|aux\s+)?(?:belgique|royaume[- ]uni|allemagne|italie|espagne|pays[- ]bas|etats[- ]unis|lituanie|pologne)\b/.test(raw))return null;
 const franceDeclared=(declared&&country.pays==='France')||
  /\b(?:vendeur|casse|fournisseur) (?:professionnel )?(?:francais|base en france|situe en france|implante en france)\b|\b(?:vendeur|fournisseur|localisation|adresse du vendeur)\s*[:–-]?\s*(?:[^.!;\n]{0,80}[, ]+)?\bfrance\b/.test(raw);
 if(localizationOnly.test(host)&&!franceDeclared)return null;
 // .fr alone is not proof of seller location on international marketplaces.
 // Keep such results out of the paid France search unless seller is located.
 if(multiCountry.has(k)&&!franceDeclared&&k!=='opisto')return null;
 if(!k&&!franceDeclared&&!host.endsWith('.fr'))return null;
 return {pays:'France',origine:franceDeclared?'Lieu français indiqué dans l’annonce (à vérifier)':k?
  k==='opisto'?'Réseau français Opisto.fr ; lieu réel de la pièce à vérifier':'Fournisseur français identifié ; lieu réel de la pièce à vérifier':
  'Domaine français ; lieu réel de la pièce à vérifier',
  source:k?sources[k][1]:null,
  // Only an individually identifiable commercial listing on a curated
  // supplier can strengthen a strict OEM signal. Generic catalogue pages can't.
  fiche:!!(k&&sources[k][2]?.test(url.pathname))};
}

export function frenchListingOppositeSide(part,title){
 const words=s=>new Set(fold(s).split(/[^a-z]+/).filter(Boolean));
 const a=words(part),b=words(title);
 return (a.has('gauche')&&!a.has('droite')&&!a.has('droit')&&!b.has('gauche')&&(b.has('droite')||b.has('droit')))||
 ((a.has('droite')||a.has('droit'))&&!a.has('gauche')&&b.has('gauche')&&!b.has('droite')&&!b.has('droit'))||
 (a.has('avant')&&!a.has('arriere')&&b.has('arriere')&&!b.has('avant'))||
 (a.has('arriere')&&!a.has('avant')&&b.has('avant')&&!b.has('arriere'));
}
