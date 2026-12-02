import test from 'node:test';
import assert from 'node:assert/strict';
import {computeAutoReport,searchTavily} from '../vitrine/lib/recherche-autonome-task.mjs';
import {franceTargetedRequest,frenchResultSource,searchTerms,frenchListingOppositeSide} from '../vitrine/lib/auto-france-sources.mjs';
import {collectAutoEvidence} from '../vitrine/lib/auto-evidence.mjs';
import {autoPlanRules} from '../vitrine/lib/auto-ranking.mjs';
const seed={vehicleType:'automobile',brand:'Seat',model:'Leon',engine:'2.0 TDI',part:'aile avant droite',ref:'1P0821022A',zone:'france',formule_voulue:'990',acceptCompatible:'non'};
const actual={
 title:'Aile avant droit SEAT Leon II',
 url:'https://www.opisto.fr/fr/auto/fiche-produit/130093564/aile-avant-droit-seat-1p1-comfort-limited',
 content:'SEAT Leon II. Référence constructeur : 1P0821022A. Aile avant droite. 94 €.'
};
test('catalogues ciblés selon les six familles et leurs marques',()=>{
 const cases=[['automobile','Seat','opisto.fr'],['moto','Honda','bike-parts.fr'],
 ['scooter','Kymco','pieces-kymco.com'],['quad','Polaris','esprit-polaris.com'],
 ['agricole','Renault','tracto-pieces.fr'],['collection','Citroën','mehariclub.com']];
 for(const [vehicleType,brand,domain] of cases){
  const q=franceTargetedRequest({...seed,vehicleType,brand});
  assert.equal(q.family,vehicleType);assert.ok(q.domains.includes(domain));
  for(const excl of ['agriaffaires.com','agrizone.net','surplusmotos.com','azmotors.fr','cam-agri-parts.fr'])assert.ok(!q.domains.includes(excl));
 }
 assert.equal(franceTargetedRequest({...seed,zone:'monde',formule_voulue:'1990'}),null);
});
test('pas de VIN, plaque ni coordonnées dans les termes ciblés',()=>{
 const q=franceTargetedRequest({...seed,vin:'WVWZZZ1KZBW000001',registration:'AB-123-CD',
  part:'aile droite VWV123 W VWWZZZ1KZBW000001 AB‑123‑CD AB-123-CD a@exemple.fr 06 12 34 56 78'});
 assert.doesNotMatch(q.query,/WVWZZZ1KZBW000001|AB-123-CD|a@exemple|06 12/);
 assert.match(q.query,/1P0821022A/);
 assert.equal(searchTerms('a@exemple.fr AB-123-CD 06 12 34 56 78'),'');
});
test('domaine .fr international non assimilé à une annonce France et côté contradictoire exclu',()=>{
 assert.equal(frenchResultSource(new URL('https://www.cipere.fr/fr/renault/1'),'Renault','',{}),null);
 assert.equal(frenchResultSource(new URL('https://www.opisto.fr/fr/auto/fiche-produit/123/x'),'','',{pays:'Belgique',origine:'Lieu annoncé par le vendeur (à vérifier)'}),null);
 assert.equal(frenchResultSource(new URL('https://www.agrizone.net/x'),'','Vendeur basé en France',{}),null);
 assert.equal(frenchListingOppositeSide('aile avant droite','Aile avant gauche Seat'),true);
 assert.equal(frenchListingOppositeSide('aile avant droite',actual.title),false);
 assert.equal(collectAutoEvidence({titre:'Épuisé',extrait:''},seed).disponibilite,'annonce_indisponible');
});
test('fiche exacte et distincte admissible, référence légèrement différente et rupture toujours rejetées',async t=>{
 const before=process.env.TAVILY_API_KEY;process.env.TAVILY_API_KEY='fixture';
 t.after(()=>{if(before===undefined)delete process.env.TAVILY_API_KEY;else process.env.TAVILY_API_KEY=before});
 const calls=[];
 t.mock.method(globalThis,'fetch',async (url,option)=>{
  const b=JSON.parse(option.body);calls.push([url,b]);assert.match(url,/\/search$/);
  return Response.json({results:b.include_domains?[
   {...actual,content:actual.content+' Expédition depuis la France.'},
   {...actual,url:actual.url.replace('130093564','130093563'),content:actual.content.replace('1P0821022A','1P0821022AB')},
   {...actual,url:actual.url.replace('130093564','130093565'),title:actual.title.replace('droit','gauche')},
   {...actual,url:actual.url.replace('130093564','130093566'),content:actual.content+' Épuisé.'},
   {...actual,url:actual.url.replace('130093564','130093567'),content:actual.content+' Expédié depuis Belgique.'},
   {...actual,url:'https://www.opisto.fr/fr/auto/marques/seat',title:'Aile avant droit Seat Leon II',content:'Seat Leon. Catalogue : voir nos références, OEM : 1P0821022A.'}
  ]:[{...actual,url:actual.url+'?utm=test'}]});
 });
 const out=await computeAutoReport(seed);
 assert.equal(calls.filter(([,b])=>b.include_domains).length,1);
 assert.ok(calls.every(([,b])=>b.country==='france'));
 const paid=out.pistes.filter(x=>x.pertinence_etoiles>=autoPlanRules(490).minStars&&x.oem_exact_annonce);
 assert.equal(paid.length,1);assert.equal(paid[0].url,actual.url);
 assert.equal(paid[0].pertinence_etoiles,4);assert.equal(paid[0].oem_exact_annonce.reference,seed.ref);
 assert.equal(paid[0].stock_confirme,false);assert.equal(paid[0].oem_verifie,false);
 assert.equal(out.moteur_revision,'auto2-oem-exact-v1');
 assert.equal(out.couverture_france_revision,'fournisseurs-fr-v1');
});
test('si la recherche ciblée est en échec, la recherche générique continue',async t=>{
 const before=process.env.TAVILY_API_KEY;process.env.TAVILY_API_KEY='fixture';
 t.after(()=>{if(before===undefined)delete process.env.TAVILY_API_KEY;else process.env.TAVILY_API_KEY=before});
 t.mock.method(globalThis,'fetch',async (_,o)=>JSON.parse(o.body).include_domains?Response.json({}, {status:429}):Response.json({results:[actual]}));
 assert.equal((await searchTavily(seed)).pistes.length,1);
});
