import assert from 'node:assert/strict';
import test from 'node:test';
import {searchTavily} from '../vitrine/lib/recherche-autonome-task.mjs';
import {matchesMotuvoRequest,motuvoListing,motuvoQuery,shouldSearchMotuvo} from '../vitrine/lib/auto-motuvo.mjs';
const criteria={vehicleType:'automobile',brand:'BMW',model:'535d',year:'2014',engine:'N57D30T1',ref:'N57D30T1',part:'moteur complet',zone:'monde',formule_voulue:'1990',vin:'WVWZZZ1JZXW000001',description_precise:'mon-adresse@example.com'};
const good={url:'https://motuvo.eu/en/engines/n57d30t1-230kw-engine?tracking=x',title:'N57D30A N57D30T1 - Moteur | Motuvo.eu',content:'Part number N57D30T1. BMW 535d diesel 230 kW. Disponible.'};
const generic={url:'https://example.fr/offre-bmw',title:'Moteur BMW 535d N57D30T1',content:'BMW 535d, vendeur en France.'};
test('spécialiste limité aux moteurs auto internationaux',()=>{
 assert.equal(shouldSearchMotuvo(criteria),true);
 for(const x of [{zone:'france'},{vehicleType:'moto'},{part:'support moteur'},{part:'moteur de lève-vitre'},{part:'moteur essuie-glace'},{part:'boîte de vitesse'}])assert.equal(shouldSearchMotuvo({...criteria,...x}),false);
});
test('fiche directe, variantes et périmètre',()=>{
 assert.equal(motuvoListing(new URL(good.url)).href,'https://motuvo.eu/fr/engines/n57d30t1-230kw-engine');
 for(const url of ['https://motuvo.eu/fr/makes/bmw','https://motuvo.eu/fr/engines','https://motuvo.eu.fake/fr/engines/x','https://motuvo.eu:8443/fr/engines/x','http://motuvo.eu/fr/engines/x'])assert.equal(motuvoListing(new URL(url)),null);
 assert.equal(matchesMotuvoRequest(criteria,'Moteur N57D30T10','',new URL('https://motuvo.eu/fr/engines/n57d30t10')),false);
 assert.equal(matchesMotuvoRequest(criteria,'Moteur N57D30T10','Numéro de pièce : N57D30T10',new URL('https://motuvo.eu/fr/engines/n57d30t10')),false);
 assert.equal(matchesMotuvoRequest(criteria,'Support moteur N57D30T1','',new URL(good.url)),false);
 assert.equal(matchesMotuvoRequest({...criteria,part:'bloc moteur'},good.title,good.content,new URL(good.url)),false);
 assert.equal(matchesMotuvoRequest(criteria,good.title,good.content,new URL(good.url)),true);
 assert.equal(matchesMotuvoRequest(criteria,'Moteur N57D30T1 - Engine block','',new URL(good.url)),false);
});
test('la requête Motuvo ne transmet pas les champs de contact, le VIN, ni le texte libre',()=>{
 const query=motuvoQuery({...criteria,engine:'N57D30T1 test@example.com WVWZZZ1JZXW000001 06 01 02 03 04'});
 assert.match(query,/N57D30T1 BMW 535d 2014/);
 assert.doesNotMatch(query,/WVWZZZ|example|06 01|adresse/);
});
test('appel ciblé, dédoublonnage, mode France et repli',async t=>{
 const old=process.env.TAVILY_API_KEY;
 process.env.TAVILY_API_KEY='test';
 t.after(()=>{if(old===undefined)delete process.env.TAVILY_API_KEY;else process.env.TAVILY_API_KEY=old;});
 const calls=[];
 let targetedError=false;
 t.mock.method(globalThis,'fetch',async (url,options)=>{
  assert.equal(url,'https://api.tavily.com/search');
  const body=JSON.parse(options.body); calls.push(body);
  if(body.include_domains&&targetedError)return Response.json({}, {status:503});
  return Response.json({results:body.include_domains?[good,{...generic,url:'https://unexpected.example/fr/engines/x'}, {...good,url:'https://motuvo.eu/fr/makes/bmw'}, {...good,url:'https://motuvo.eu/fr/engines/n57d30t10',title:'N57D30T10 - Moteur',content:'BMW 535d. Numéro de pièce N57D30T10.'}]:[generic,{...good,url:'https://motuvo.eu/fr/engines/n57d30t1-230kw-engine'}]});
 });
 const out=await searchTavily(criteria);
 assert.equal(calls.filter(c=>c.include_domains?.[0]==='motuvo.eu').length,1);
 assert.equal(out.requêtes,calls.length);
 assert.equal(out.pistes.length,2);
 const motuvo=out.pistes.find(p=>p.source==='Motuvo');
 assert.equal(motuvo.pays_annonce,'Lituanie');
 assert.equal(motuvo.stock_confirme,false);
 assert.equal(motuvo.oem_verifie,false);
 assert.equal(motuvo.prix_eur,null);
 assert.doesNotMatch(motuvo.titre,/Motuvo/i);
 calls.length=0;
 const fr=await searchTavily({...criteria,zone:'france',formule_voulue:'990'});
 assert.equal(calls.every(c=>c.country==='france'&&!c.include_domains?.includes('motuvo.eu')),true);
 assert.equal(calls.filter(c=>c.include_domains?.includes('opisto.fr')).length,1);
 assert.equal(fr.pistes.length,1);
 assert.equal(fr.pistes[0].source,'Tavily');
 targetedError=true;
 const fallback=await searchTavily(criteria);
 assert.equal(fallback.statut,'ok');
 assert.equal(fallback.pistes.length,2);
});
