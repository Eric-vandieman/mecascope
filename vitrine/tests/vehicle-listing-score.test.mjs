import {test} from 'node:test';
import assert from 'node:assert/strict';
import {qualifyVehicleListings} from '../lib/vehicle-listing-score.mjs';
import {compareOpenAI} from '../lib/admin-form-search.mjs';
const request={vehicleType:'automobile',brands:['Renault'],models:['Clio IV'],budget:'10000',yearMin:'2017',mileageMax:'100000',fuel:'Diesel',
 searchZone:'rayon',postalCode:'72000',radiusKm:'100',gearbox:'manuelle',registrationRequired:'oui',inspectionRequired:'oui',requiredOptions:'attelage'};
const base={titre:'Renault Clio 4 dCi 2019 manuelle',extrait:'Prix : 8 500 € | 82 000 km | ville : Le Mans (72000) | CT favorable, carte grise en règle, attelage',source:'Tavily'};
const ad=(id,change={})=>({...base,url:'https://www.lacentrale.fr/auto-occasion-annonce-'+id+'.html',...change});
const communes=async url=>{
 assert.ok(url.startsWith('https://geo.api.gouv.fr/'));
 const cp=new URL(url).searchParams.get('codePostal');
 return Response.json([{nom:cp==='72000'?'Le Mans':'Marseille',centre:{coordinates:cp==='72000'?[0.2,48]:[5.36,43.3]}}]);
};

test('Les preuves de l’annonce donnent un score, pas un score attribué par le modèle',async()=>{
 const source=[ad(123456),ad(123456,{url:ad(123456).url+'?utm_source=test'}),ad(333333,{extrait:'Prix : 11 000 € | 80 000 km'}),
  ad(444444,{titre:'Renault Clio 4 TCe 2019 essence'}),ad(555555,{extrait:base.extrait.replace('Le Mans (72000)','Marseille (13000)')}),
  ad(666666,{titre:'Renault Captur dCi 2019 manuelle'}),ad(777777,{extrait:'Loyer : 400 € par mois | 80 000 km | ville : Le Mans (72000)'}),
  ad(888888,{extrait:'Prix : 8 500 € | 80 000 km | sans carte grise, sans attelage'}),
  ad(999999,{url:'https://www.leboncoin.fr/recherche?category=2'})];
 const {pistes,ecartees}=await qualifyVehicleListings(request,source,{env:{},fetcher:communes});
 assert.equal(ecartees,6);
 assert.equal(pistes.length,2);
 assert.equal(pistes[0].site,'La Centrale');assert.equal(pistes[0].pertinence_etoiles,5);
 assert.equal(pistes[0].prix_eur,8500);assert.equal(pistes[0].distance_km,0);
 assert.equal(pistes[1].pertinence_etoiles,3);assert.equal(pistes[1].prix_eur,null);
 assert.ok(pistes[1].points_a_verifier.includes('Budget'));
});
test('Une annonce OpenAI n’obtient pas 5 étoiles à partir du texte généré',async()=>{
 const link='https://www.lacentrale.fr/auto-occasion-annonce-908765.html';
 const r=await compareOpenAI('vehicle',request,{env:{OPENAI_API_KEY:'test',TAVILY_API_KEY:'test',SUPABASE_URL:'https://base.example.org',SUPABASE_SERVICE_ROLE_KEY:'test'},
  fetcher:async(url,init)=>{
   if(url.includes('meca_openai_web_reserver'))return Response.json(true);
   if(url.includes('openai.com'))return Response.json({output:[{type:'web_search_call',status:'completed'},{type:'message',role:'assistant',
    content:[{text:'Prix : 1 000 € tout est OK',annotations:[{type:'url_citation',url:link,title:base.titre}]}]}]});
   if(url.endsWith('/extract'))return Response.json({results:[{url:link,raw_content:'## '+base.titre+'\nPrix : 9 000 € | 80 000 km\n## Annonces similaires\nCarte grise en règle et attelage, 1 000 €'}]});
   return communes(url,init);
  }});
 assert.equal(r.pistes.length,1);assert.equal(r.pistes[0].prix_eur,9000);assert.equal(r.pistes[0].pertinence_etoiles,3);
 assert.ok(r.pistes[0].points_a_verifier.includes('Carte grise'));
});
test('Finition et motorisation renseignées influencent la note sans inventer de correspondance',async()=>{
 const settings={...request,trim:'GT',engine:'1.5 dCi 115'};
 const result=await qualifyVehicleListings(settings,[
  ad(443322,{titre:'Renault Clio 4 GT 1,5 dCi 115 Diesel 2019 manuelle'}),
  ad(443323,{titre:'Renault Clio 4 GT Line 1.5 dCi 90 Diesel 2019 manuelle'})
 ],{env:{},fetcher:communes});
 assert.equal(result.pistes[0].pertinence_etoiles,5);
 assert.ok(result.pistes[0].criteres_confirmes.includes('Finition'));
 assert.ok(result.pistes[0].criteres_confirmes.includes('Motorisation'));
 assert.equal(result.pistes[1].pertinence_etoiles,3);
 assert.ok(result.pistes[1].points_a_verifier.includes('Finition'));
 assert.ok(result.pistes[1].points_a_verifier.includes('Motorisation'));
});
