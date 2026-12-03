import {partCategoryMatch} from './auto-search-fitment.mjs';
// Noms alternatifs de pièces et vérification de leur périmètre.
// Un composant seul n'est pas un ensemble complet : toujours le signaler.
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim().replace(/\b(?:gazole|gas-oil)\b/g,'gasoil');
const fuel=/(?:\b(?:gasoil|diesel|carburant|fuel)\b|\balimentation\b.*\b(?:basse pression|amor[cç]age)\b)/;
const bulb=/\b(?:poire\s+(?:(?:d|de)\s+)?amorcage|pompe\s+(?:d\s+|de\s+)?amorcage\s+manuelle|primer\s+bulb|hand\s+primer|fuel\s+primer|ballon\s+amorcage|poire\s+gasoil)\b/;
const circuit=/\b(?:circuit\s+(?:complet\s+)?(?:d\s+|de\s+)?(?:alimentation|gasoil|diesel|carburant)|ligne\s+(?:d\s+|de\s+)?carburant|tuyau(?:terie|x)?\s+(?:d\s+|de\s+)?(?:gasoil|carburant|diesel)|durite(?:s)?\s+(?:gasoil|diesel|carburant)|fuel\s+(?:feed|supply|line|hose|pipe)|conduite\s+carburant|kit\s+(?:d\s+|de\s+)?amorcage)\b/;
const assembly=/\b(?:complet|complete|ensemble|kit|assembly|set|avec\s+poire|with\s+primer)\b/;
export function partIntent(raw){
 const q=norm(raw);
 if(fuel.test(q)&&(/\b(?:amorcage|basse pression|circuit|alimentation|durite|tuyau|conduite|poire|primer)\b/.test(q))){
  const wantsAssembly=/(?:\b(?:circuit|ensemble|kit|complet|complete|ligne\s+alimentation)\b)/.test(q);
  const wantsBulb=bulb.test(q);
  return {kind:'diesel-low-pressure',wantsAssembly,wantsBulb,variants:[
   'circuit alimentation gasoil basse pression',
   'durite gasoil poire amorçage',
   'tuyau alimentation carburant diesel poire amorçage',
   'poire amorçage manuelle diesel',
   'fuel primer bulb diesel fuel line',
   'diesel fuel supply hose hand primer'
  ]};
 }
 return {kind:'generic',wantsAssembly:false,wantsBulb:false,variants:[]};
}
export function partRelationship(criteria,title,excerpt=''){
 const query=norm(criteria.part);
 const name=norm(title),body=norm(excerpt);
 const intent=partIntent(query);
 if(intent.kind==='diesel-low-pressure'){
  const joined=name+' '+body;
  const titleMatches=bulb.test(name)||circuit.test(name);
  if(!titleMatches)return {match:false,componentOnly:false,exact:false,reason:'Type de pièce non documenté dans le titre'};
  const bulbFound=bulb.test(joined),circuitFound=circuit.test(joined),assemblyFound=assembly.test(name)||(/\b(?:circuit|ligne|durite|tuyau|conduite)\b/.test(name)&&bulbFound);
  // Les annonces de poire uniquement sont des pistes partielles, et pas des circuits complets.
  const componentOnly=intent.wantsAssembly&&bulb.test(name)&&!circuit.test(name)&&!assembly.test(name);
  const exact=!componentOnly&&circuitFound&&(!intent.wantsBulb||bulbFound);
  return {match:true,componentOnly,exact,reason:componentOnly?'Poire seule : ne constitue pas un circuit complet':'Type de pièce retrouvé sous une appellation alternative'};
 }
 const specialized=partCategoryMatch(criteria.part,title);
 if(specialized)return {match:specialized.match,componentOnly:false,exact:specialized.match,reason:specialized.match?'Désignation équivalente documentée dans le titre':'Type exact de pièce non documenté'};
 const source=name;
 const synonyms=[
  [/\bbloc moteur\b|\bbloc nu\b/,/\b(bloc moteur|bloc nu|engine block|motorblock|short block)\b/],
  [/\b(?:moteur|motor|engine)\b/,/\b(moteur|motor|engine|komplettmotor)\b/],
  [/\bboite de vitesses?\b/,/\b(boite|transmission|gearbox|getriebe)\b/],
  [/\bculasse\b/,/\b(culasse|cylinder head|zylinderkopf)\b/],
  [/\bphare\b/,/\b(phare|headlight|scheinwerfer)\b/],
  [/\balternateur\b/,/\b(alternateur|alternator|lichtmaschine)\b/],
  [/\bradiateur\b/,/\b(radiateur|radiator|kuhler)\b/],
  [/\bpompe a eau\b/,/\b(pompe a eau|water pump|wasserpumpe)\b/]
 ];
 const category=synonyms.find(([q])=>q.test(query));
 let match=category?category[1].test(source):query.split(' ').filter(x=>x.length>=4&&!['pour','avec','sans','complet','piece','circuit','ensemble'].includes(x)).some(x=>source.includes(x));
 if(category&&/\b(?:moteur|motor|engine)\b/.test(query)&&!(/\b(bloc moteur|bloc nu)\b/.test(query)))match=match&&!/\b(huile|oil filter|support moteur|volant moteur|moteur hs)\b/.test(source);
 return {match,componentOnly:false,exact:match,reason:match?'Désignation cohérente':'Désignation non démontrée'};
}
// Ne jamais transmettre un nom de vendeur, son domaine ou son URL dans l'aperçu.
export function listingPartDesignation(title,criteria){
 const raw=String(title||'').replace(/https?:\/\/\S+/gi,'').slice(0,250);
 const segments=raw.split(/\s+[|•–—]\s+|\s+-\s+|\s+\|\s+/).map(x=>x.trim()).filter(Boolean);
 const ranked=segments.filter(x=>!/(?:www\.|\.com\b|\.fr\b|\.de\b|\.co\.uk\b)/i.test(x));
 const best=ranked.find(x=>partRelationship(criteria,x).match)||ranked.find(x=>x.length>=12&&partRelationship(criteria,x,raw).match);
 return (best||'Désignation exacte non indiquée').slice(0,150);
}
export function listingCountry(url,title='',excerpt=''){
 const host=String(url||'').match(/^https?:\/\/([^/:?#]+)/i)?.[1]?.toLowerCase()||'';
 const endings=[
  ['.co.uk','Royaume-Uni'],['.fr','France'],['.de','Allemagne'],['.it','Italie'],['.es','Espagne'],
  ['.be','Belgique'],['.nl','Pays-Bas'],['.ch','Suisse'],['.at','Autriche'],['.pt','Portugal'],
  ['.pl','Pologne'],['.cz','Tchéquie'],['.uk','Royaume-Uni'],['.us','États-Unis'],
  ['.ca','Canada'],['.au','Australie'],['.jp','Japon'],['.cn','Chine']
 ];
 const explicit=norm(title+' '+excerpt).match(/(?:expedie depuis|shipping from|ships from|vendeur situe en|based in|location|localisation|seller in)\s+(france|allemagne|germany|italie|italy|espagne|spain|belgique|belgium|royaume uni|united kingdom|pays bas|netherlands|etats unis|united states|usa)/);
 const map={france:'France',allemagne:'Allemagne',germany:'Allemagne',italie:'Italie',italy:'Italie',espagne:'Espagne',spain:'Espagne',belgique:'Belgique',belgium:'Belgique','royaume uni':'Royaume-Uni','united kingdom':'Royaume-Uni','pays bas':'Pays-Bas',netherlands:'Pays-Bas','etats unis':'États-Unis','united states':'États-Unis',usa:'États-Unis'};
 if(explicit)return {pays:map[explicit[1]]||'À confirmer',origine:'Lieu annoncé par le vendeur (à vérifier)'};
 const domain=endings.find(([suffix])=>host.endsWith(suffix));
 if(domain)return {pays:domain[1],origine:'Pays indicatif du domaine (lieu réel à confirmer)'};
 return {pays:'Non indiqué',origine:'Pays du vendeur et lieu de la pièce non confirmés'};
}
