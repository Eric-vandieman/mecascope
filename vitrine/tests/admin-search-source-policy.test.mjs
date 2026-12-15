import {test} from 'node:test';
import assert from 'node:assert/strict';
import {excludedSearchDomains,isExcludedSearchResult,facebookListingLink} from '../lib/admin-search-sources.mjs';
import {searchAdminFacebook,facebookFocus} from '../lib/admin-facebook-search.mjs';
import {deepWebPayload,parseDeepWeb} from '../lib/admin-deep-web.mjs';
import {vehicleWeb} from '../lib/admin-form-search.mjs';

const lbc='https://www.leboncoin.fr/ad/voitures/555019300';
const facebook='https://www.facebook.com/marketplace/item/105834894653/';
const vendor='https://www.garage-public.fr/annonce/touran-2013';
const vehicle={searchZone:'france',brands:['Volkswagen'],models:['Touran'],vehicleType:'automobile',budget:'8500',yearMin:'2010'};
const part={brand:'Renault',model:'Kadjar',part:'connecteur faisceau',ref:'164A0HV80B',vin:'VF3ABCD1234567890',description_precise:'Client client@example.com'};

test('hard exclusion of Leboncoin variants and web redirects, no collateral domain exclusions',()=>{
 for(const url of [lbc,'https://mobile.leboncoin.fr./ad/a','https://leboncoin.com/a',
  'https://google.com/url?q='+encodeURIComponent(lbc),'https://lbc.fr/abc'])assert.equal(isExcludedSearchResult(url),true,url);
 for(const url of [vendor,facebook,'https://vendeur.fr/annonce/leboncoin', 'https://pasleboncoin.fr/fiche'])assert.equal(isExcludedSearchResult(url),false,url);
});
test('Facebook only surfaces individual Marketplace links, not a results page or a private group',()=>{
 assert.equal(facebookListingLink(facebook+'?fbclid=tracking'),facebook);
 for(const url of ['https://www.facebook.com/marketplace/search/?query=touran','https://www.facebook.com/login',
  'https://www.facebook.com/groups/123/permalink/789','https://facebook.com.attacker.invalid/marketplace/item/123456/',
  'https://l.facebook.com/l.php?u='+encodeURIComponent(lbc)])assert.equal(facebookListingLink(url),null,url);
 const f=facebookFocus('part',part);
 assert.match(decodeURIComponent(f.url),/Kadjar\+connecteur\+faisceau/);assert.doesNotMatch(f.query,/VF3AB|example.com/);
});
test('the public Facebook query is isolated, no non-Facebook result or expired listing accepted',async()=>{
 const data=await searchAdminFacebook('vehicle',vehicle,{env:{TAVILY_API_KEY:'synthetic'},fetcher:async(url,params)=>{
  const body=JSON.parse(params.body);assert.deepEqual(body.include_domains,['facebook.com']);
  assert.match(body.query,/Volkswagen Touran/);assert.equal(params.redirect,'error');
  return Response.json({results:[{url:lbc,title:'VW Touran'},{url:vendor,title:'VW Touran'},
   {url:facebook+'?tracking=1',title:'Volkswagen Touran 2013'},{url:facebook,title:'VW Touran'},
   {url:'https://facebook.com/marketplace/item/88888888/',title:'VW Touran vendu',content:'Cette annonce n’est plus disponible'},
   {url:'https://facebook.com/marketplace/item/99999999/',title:'Peugeot 106'}]});
 }});
 assert.equal(data.statut,'ok');assert.deepEqual(data.pistes,[{url:facebook,titre:'Volkswagen Touran 2013'}]);
 assert.match(data.url,/marketplace\/search/);
 assert.equal((await searchAdminFacebook('vehicle',vehicle,{env:{},fetcher:()=>{throw Error('must not fetch')}})).statut,'non_configure');
});
test('deep web never admits Leboncoin and keeps Facebook outside the ranked list',()=>{
 const rows=[lbc,facebook,vendor].map(url=>({url,titre:'Volkswagen Touran 2013',annee:2013,etat:'documentee',prix_eur:7300,lieu:'France',correspondance:'Touran 2013'}));
 const data={output:[{type:'web_search_call',status:'completed',action:{type:'search',sources:rows.map(x=>({url:x.url}))}},
  ...rows.map(x=>({type:'web_search_call',status:'completed',action:{type:'open_page',url:x.url}})),
  {type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify({annonces:rows})}]}]};
 const result=parseDeepWeb(data,'vehicle',vehicle);assert.deepEqual(result.pistes.map(x=>x.url),[vendor]);
 assert.deepEqual(result.facebook_pistes,[{url:facebook,titre:'Volkswagen Touran 2013'}]);
 assert.match(deepWebPayload('vehicle',vehicle).instructions,/Ne cherche pas et ne cite jamais Le Bon Coin/);
});
test('standard vehicle web query passes domain exclusion to Tavily and keeps non-LBC vendors',async()=>{
 const resp=await vehicleWeb(vehicle,{env:{TAVILY_API_KEY:'synthetic'},fetcher:async(url,params)=>{
  if(url.endsWith('/search')){
   const p=JSON.parse(params.body);assert.deepEqual(p.exclude_domains,excludedSearchDomains);
   return Response.json({results:[{url:lbc,title:'Volkswagen Touran 2013'},{url:vendor,title:'Volkswagen Touran 2013'}]});
  }
  return Response.json({results:[]});
 }});
 assert.equal(resp.statut,'ok');assert.equal(resp.pistes.some(x=>x.url===lbc),false);
});
