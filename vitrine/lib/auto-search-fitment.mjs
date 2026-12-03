const canonical=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const categories=[
 {any:/\b(compresseur.*(?:clim(?:atisation)?|air conditionn(?:e|ement)?)|a c compressor|air conditioning compressor|klimakompressor)\b/, title:/\b(compresseur|a c compressor|air conditioning compressor|klimakompressor|compresor de aire acondicionado)\b/,aux:/\b(embrayage|poulie|clutch|pulley|detendeur|valve|kit joints)\b/,fr:'compresseur air conditionné climatisation',en:'air conditioning AC compressor',de:'Klimakompressor'},
 {any:/\b(leve vitre|leve glace|window regulator|window lift motor|fensterheber)\b/, title:/\b(leve vitre|leve glace|window regulator|window lift motor|fensterheber|elevalunas)\b/,fr:'lève-vitre mécanisme moteur de vitre',en:'window regulator window lift',de:'Fensterheber'},
 {any:/\b(radiateur de chauffage|heater core|heater matrix|heizungswarmetauscher)\b/,title:/\b(radiateur de chauffage|heater core|heater matrix|heizungswarmetauscher|radiador calefaccion)\b/,fr:'radiateur de chauffage habitacle',en:'heater core heater matrix',de:'Heizungswärmetauscher'},
 {any:/\b(retroviseur|door mirror|wing mirror|aussenspiegel)\b/,title:/\b(retroviseur|door mirror|wing mirror|aussenspiegel|retrovisor)\b/,aux:/\b(coque|cache|glace|mirror glass|cover|cap|couverture)\b/,fr:'rétroviseur extérieur',en:'door mirror wing mirror',de:'Außenspiegel'},
 {any:/\b(vilebrequin|crankshaft|kurbelwelle)\b/,title:/\b(vilebrequin|crankshaft|kurbelwelle|ciguenal)\b/,aux:/\b(capteur|coussinet|sensor|bearing|poulie|pulley)\b/,fr:'vilebrequin',en:'crankshaft',de:'Kurbelwelle'},
 {any:/\b(cardan|drive shaft|cv axle|antriebswelle)\b/,title:/\b(cardan|drive shaft|driveshaft|cv axle|antriebswelle|palier de transmision)\b/,aux:/\b(soufflet|collier|boot|clamp)\b/,fr:'cardan arbre de transmission',en:'drive shaft CV axle',de:'Antriebswelle'},
 {any:/\b(regulateur|redresseur|rectifier|gleichrichter)\b/,title:/\b(regulateur|redresseur|rectifier|gleichrichter|regulator)\b/,fr:'redresseur régulateur de tension',en:'voltage regulator rectifier',de:'Gleichrichter Spannungsregler'}
];
export const vehicleSide=value=>{
 const v=canonical(value), tags=new Set();
 if(/\b(gauche|left|links|izquierd[ao]|sinistr[ao]|lh)\b/.test(v))tags.add('gauche');
 if(/\b(droits?|droites?|right|rechts|derech[ao]|destr[ao]|rh)\b/.test(v))tags.add('droit');
 if(/\b(avant|front|vorne|delanter[ao]|anteriore)\b/.test(v))tags.add('avant');
 if(/\b(arriere|rear|hinten|traser[ao]|posteriore)\b/.test(v))tags.add('arriere');
 return tags;
};
export function wrongDocumentedSide(part,title){
 const a=vehicleSide(part),b=vehicleSide(title);
 return [['gauche','droit'],['avant','arriere']].some(([x,y])=>
  a.has(x)&&!a.has(y)&&b.has(y)&&!b.has(x)||a.has(y)&&!a.has(x)&&b.has(x)&&!b.has(y));
}
export function sideExplicitlyDocumented(part,title){
 const a=vehicleSide(part),b=vehicleSide(title);
 return [...a].every(x=>b.has(x));
}
export function partCategoryMatch(part,title){
 const c=categories.find(x=>x.any.test(canonical(part)));
 if(!c||c.aux?.test(canonical(part)))return null; // a sub-part request remains specific
 const heading=canonical(title);
 return {match:c.title.test(heading)&&!c.aux?.test(heading)};
}
export function alternativePartQuery(part,language){
 const value=canonical(part);
 const c=categories.find(x=>x.any.test(value)&&!x.aux?.test(value));
 if(!c)return '';
 const local={fr:{gauche:'gauche',droit:'droit',avant:'avant',arriere:'arrière'},en:{gauche:'left',droit:'right',avant:'front',arriere:'rear'},de:{gauche:'links',droit:'rechts',avant:'vorne',arriere:'hinten'}};
 return [c[language],...[...vehicleSide(part)].map(x=>local[language]?.[x])].filter(Boolean).join(' ');
}
const transmission=/\b(?:boite (?:de vitesses?|automatique|manuelle)|gearbox|getriebe|transmission automatique)\b/;
export function gearboxCode(criteria){
 if(!transmission.test(canonical(criteria?.part)))return '';
 const v=String(criteria.gearbox_ref||'').trim().toUpperCase();
 if(!/^[A-Z0-9][A-Z0-9 ._/-]{1,23}$/.test(v))return '';
 const k=v.replace(/[^A-Z0-9]/g,'');
 return /[A-Z]/.test(k)&&k.length>=3&&!/^(?:AUTO|MANUELLE|MANUAL|AUTOMATIQUE|BOITE|GEARBOX)$/.test(k)&&!(/^[A-HJ-NPR-Z0-9]{17}$/.test(k))?k:'';
}
export function gearboxEvidence(criteria,title,snippet=''){
 const code=gearboxCode(criteria);
 if(!code)return 'sans_code';
 const esc=[...code].join('[ ._/-]*');
 const titleRx=new RegExp('(?:^|[^A-Z0-9./_-])'+esc+'(?:$|[^A-Z0-9./_-]|[./_-](?![A-Z0-9]))','i');
 const labelRx=new RegExp('\\b(?:code(?: de)? bo[iî]te|r[eé]f[eé]rence(?: de)? bo[iî]te|gearbox code|getriebecode)\\s*[:=]?\\s*'+esc+'(?:$|[^A-Z0-9./_-]|[./_-](?![A-Z0-9]))','i');
 return titleRx.test(title)||labelRx.test(snippet)?'code_exact':'non_demontre';
}
