// Documentary qualification. No seller outside this documented list gains
// French-origin status from its domain name, business address or delivery area.
const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const stock=/\b(?:en stock|in stock|une seule piece disponible)\b/i;
const inactive=/\b(?:rupture|indisponible|out of stock|epuise|sur commande|precommande|vendu|a reapprovisionner|not in stock|pas en stock|non disponible|stock fournisseur)\b/i;
const brands={
 'careco.fr':{route:/^\/[a-z0-9-]+\/\d{4,}-[a-z0-9-]+\.html$/i,
  document:'https://careco.fr/content/3-conditions-utilisation',
  label:/\bpiece demonte[e]? et controle[e]? en france\b/i},
 'gpa26.com':{route:/^\/fr\/(?:reference\/\d{4,}\/?|(?:[a-z0-9-]+\/)*\d{4,}-[a-z0-9-]+\.html)$/i,
  document:'https://www.gpa26.com/fr/index.php?controller=contact'}
};
export function franceProductSource(url){
 const host=String(url?.hostname||'').replace(/^www\./,'').toLowerCase();
 const p=brands[host];
 return url?.protocol==='https:'&&p?.route.test(url.pathname)?p:null;
}
export function attachFranceOrigin(port,url,productText){
 if(port?.dispatchOutsideFrance||port?.dispatchFrance)return port;
 const proof=franceProductSource(url);
 const content=fold(productText);
 if(!proof||inactive.test(content))return port;
 const explicitLocal=/\b(?:expedie(?:e|s|es)?|expedition|envoi)\s+depuis\s+(?:la\s+)?drome\s*\(26\)/i.test(content);
 const gpa=String(url?.hostname||'').replace(/^www\./,'')==='gpa26.com';
 if(gpa&&explicitLocal)return {...port,dispatchFrance:true,
  dispatchEvidence:{kind:'depart_local_annonce',document:url.href}};
 if(!stock.test(content)||proof.label&&!proof.label.test(content))return port;
 return {...port,dispatchFrance:true,
  dispatchEvidence:{kind:'stock_propre_localise',document:proof.document}};
}
export function frenchDedicatedFitment(criteria,offer,yearDocumented){
 const title=fold(offer.titre).replace(/[^a-z0-9]+/g,' ');
 const want=fold(criteria.part).replace(/[^a-z0-9]+/g,' ');
 if(criteria.ref||criteria.gearbox_ref||criteria.engine||!['moto','scooter'].includes(criteria.vehicleType)||
    !yearDocumented||!offer.fiche_fr_identifiee||!offer.preuves?.port?.dispatchFrance||
    !['stock_declare_par_la_page','stock_declare_par_page_fournisseur'].includes(offer.stock_declare)||
    !Number.isFinite(offer.prix_eur)||offer.prix_eur<=0||
    /\b(?:universel|kit|adaptateur|connecteur|fiche|reparation|boitier seul)\b/.test(title))return false;
 // Narrow case: a dedicated charging regulator explicitly documented for the
 // same exact model and requested production year. No general auto uplift.
 return /\b(?:regulateur|redresseur)\b/.test(want)&&/\b(?:regulateur|redresseur)\b/.test(title)&&
  [criteria.brand,criteria.model].every(value=>{
   const term=fold(value).replace(/[^a-z0-9]+/g,' ').trim();
   return term&&(' '+title.trim()+' ').includes(' '+term+' ');
  });
}
export function listingYearStatus(title,year){
 if(!year||!/^\d{4}$/.test(String(year)))return 'inconnue';
 const actual=Number(year);
 const s=fold(title).replace(/[–—−]/g,'-');
 let matched=false;
 // A bounded range means an application interval, not two alternative years.
 const rest=s.replace(/\b((?:19|20)\d{2})\s*(?:-|a|to)\s*((?:19|20)\d{2})\b|\((\d{2})\s*-\s*(\d{2})\)/g,
  (all,a,b,shortA,shortB)=>{
   const expand=y=>Number(y)+(Number(y)>=70?1900:2000);
   const from=a?Number(a):expand(shortA),to=b?Number(b):expand(shortB);
   if(to<from||to-from>35)return all;
   if(actual>=from&&actual<=to)matched=true;
   return ' [plage] ';
  });
 if(matched||new RegExp('(?:^|[^0-9])'+actual+'(?:$|[^0-9])').test(rest))return 'documentee';
 return /\[plage\]|\b(?:19|20)\d{2}\b/.test(rest)?'contradictoire':'inconnue';
}
