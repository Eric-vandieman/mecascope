import test from 'node:test';
import assert from 'node:assert/strict';
import {recambiofacilCatalogue,isRecambiofacilDomain} from '../vitrine/lib/auto-recambiofacil.mjs';
import {searchTavily} from '../vitrine/lib/recherche-autonome-task.mjs';

const criteria={zone:'monde',vehicleType:'automobile',brand:'Seat',model:'Leon',part:'aile avant droite',ref:'1p0 821 022 a',formule_voulue:'1990',vin:'WVWZZZ1JZXW000001',email:'client@example.invalid'};
const demo='https://www.recambiofacil.com/fr-fr/buscador?ref=1P0821022A';
test('exact public deep link, no user or vehicle data, and no France-only redirect',()=>{
 assert.deepEqual(recambiofacilCatalogue(criteria),{reference:'1P0821022A',url:demo});
 for(const change of [{zone:'france'},{vehicleType:'scooter'},{ref:''},{ref:criteria.vin},{ref:criteria.email},{ref:'0612345678'},{ref:'5#?fq=1abc'},{ref:'abcde'}])assert.equal(recambiofacilCatalogue({...criteria,...change}),null);
 assert.equal(isRecambiofacilDomain(new URL(demo)),true);
 assert.equal(isRecambiofacilDomain(new URL('https://recambiofacil.com.example.invalid/')),false);
});
test('public demo is not added as a payable candidate by the Web engine',async t=>{
 const old=process.env.TAVILY_API_KEY;
 process.env.TAVILY_API_KEY='test';
 t.after(()=>{if(old===undefined)delete process.env.TAVILY_API_KEY;else process.env.TAVILY_API_KEY=old;});
 const result={title:'Aile avant droite Seat Leon 1P0821022A',content:'Seat Leon. Aile avant droite disponible.'};
 t.mock.method(globalThis,'fetch',async url=>{
  assert.equal(url,'https://api.tavily.com/search');
  return Response.json({results:[{...result,url:demo},{...result,url:'https://piece.example.fr/aile-seat-leon'}]});
 });
 const out=await searchTavily(criteria);
 assert.equal(out.statut,'ok');
 assert.deepEqual(out.pistes.map(p=>p.url),['https://piece.example.fr/aile-seat-leon']);
});
