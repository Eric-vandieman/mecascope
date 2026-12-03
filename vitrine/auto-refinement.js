'use strict';
(()=>{
 const trim=v=>String(v||'').trim();
 const fold=v=>trim(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const usefulRef=v=>/^(?=.*\d)[A-Z0-9._ /-]{5,35}$/i.test(trim(v))&&!/^[A-HJ-NPR-Z0-9]{17}$/i.test(trim(v));
 const motors=/\b(moteur|bloc|vilebrequin|culasse|compresseur|alternateur|injecteur|turbo|pompe a eau|climatisation)\b/i;
 const gearbox=/\b(boite(?! a gants)|gearbox|transmission automatique)\b/i;
 const lateral=/\b(retroviseur|leve[- ]vitre|phare|feu|aile|cardan|porte|ceinture|amortisseur)\b/i;
 const measurement=/\b(segment|roulement|joint|courroie|bague|axe|silentbloc|racleur)\b/i;
 const side=/\b(gauche|droit(?:e)?|left|right)\b/i;
 const dimension=/\b\d{1,4}(?:[.,]\d{1,2})?\s*(?:mm|cm)\b/i;
 const help='/conseils-solutions.html#vues-eclatees';
 function choose(c){
  if(!c||!trim(c.part))return null;
  const p=fold(c.part);
  if(lateral.test(p)&&!side.test(p)&&!usefulRef(c.ref))return {
   field:'side',label:'De quel côté se monte la pièce ?',button:'Relancer avec ce côté',
   tip:'Indiquez le côté gauche ou droit, vu depuis la place du conducteur.',
   options:['Gauche','Droite']};
  if(gearbox.test(p)&&!trim(c.gearbox_ref)&&!usefulRef(c.ref))return {
   field:'gearbox_ref',label:'Quel est le code de la boîte ?',button:'Relancer avec ce code',
   tip:'Relevez le code sur l’étiquette ou le carter de la boîte.',placeholder:'Ex. EYJ',max:24,help};
  if(measurement.test(p)&&!dimension.test(p)&&!usefulRef(c.ref))return {
   field:'dimension',label:'Quelle est la cote principale en mm ?',button:'Relancer avec cette cote',
   tip:'Ajoutez une dimension mesurée ou indiquée dans la documentation de votre pièce.',placeholder:'Ex. 90',max:8,help};
  if(!usefulRef(c.ref)&&motors.test(p)&&!trim(c.engine))return {
   field:'identifiant',label:'Quelle référence ou quel code moteur avez-vous ?',button:'Relancer avec ce détail',
   tip:'La référence gravée sur la pièce est le meilleur indice. Sinon, relevez le code moteur.',
   placeholder:'Saisissez un seul des deux',max:35,help,kinds:[['ref','Référence de la pièce (OEM)'],['engine','Code moteur']]};
  if(!usefulRef(c.ref))return {
   field:'ref',label:'Quelle est la référence inscrite sur la pièce ?',button:'Relancer avec cette référence',
   tip:'Utilisez la référence constructeur (OEM), pas un numéro d’immatriculation ni une référence trouvée au hasard.',placeholder:'Référence de votre pièce',max:35,help};
  // Une référence déjà renseignée ne doit pas déclencher une demande de détail
  // inutile quand le vrai obstacle est le stock, la provenance ou la couverture.
  return null;
 }
 function patch(c,h,value,kind){
  const v=trim(value).toUpperCase();
  if(!c||!h||!v)return {error:'Renseignez le détail avant de relancer.'};
  const field=h.field==='identifiant'&&['ref','engine'].includes(kind)?kind:h.field;
  if(field==='ref')return usefulRef(v)?{field,value:v}:{error:'Saisissez une référence constructeur avec au moins cinq caractères et un chiffre, pas un VIN.'};
  if(field==='gearbox_ref'||field==='engine'){
   if(!/^[A-Z0-9][A-Z0-9 ._/-]{1,34}$/.test(v)||/^[A-HJ-NPR-Z0-9]{17}$/.test(v)||!/[A-Z]/.test(v))return {error:'Saisissez le code technique indiqué sur la pièce ou sa documentation.'};
   return {field,value:v};
  }
  if(field==='side'||field==='dimension'){
   if(field==='side'&&!h.options?.some(x=>x.toUpperCase()===v))return {error:'Choisissez gauche ou droite.'};
   const m=field==='dimension'?v.match(/^(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:MM)?$/):null;
   if(field==='dimension'&&(!m||Number(m[1].replace(',','.'))<=0))return {error:'Saisissez une cote en millimètres, par exemple 90 ou 28,5.'};
   const detail=field==='side'?v.toLowerCase():m[1]+' mm';
   const next=trim(c.part)+' '+detail;
   return next.length<=140?{field:'part',value:next}:{error:'La description est trop longue : ajoutez ce détail via « Modifier mes critères ».'};
  }
  return {error:'Ce détail ne peut pas être ajouté automatiquement.'};
 }
 globalThis.MecaRefinement=Object.freeze({choose,patch});
})();
