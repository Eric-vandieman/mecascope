import {test} from 'node:test';
import assert from 'node:assert/strict';
import {adminSearchCriteria} from '../lib/admin-form-search.mjs';
import {deepWebPayload,parseDeepWeb,searchAdminDeepWeb} from '../lib/admin-deep-web.mjs';
import handler from '../api/particulier-auth.mjs';
const vehicle={kind:'vehicle',zone:'international',category:'automobile',registrationRequired:'oui',inspectionRequired:'non',serviceHistoryRequired:'non',make:'BMW',model:'Série 3',budgetMax:'6300',yearMin:'2013',fuel:'Diesel',bodyStyle:'Touring',transmission:'Automatique',details:'Année 2013 exclusivement et exemple@test.fr'};
const part={kind:'part',zone:'france',category:'automobile',make:'Peugeot',model:'106',partName:'moteur 1.3 Rallye',vin:'VF3ABCD1234567890',oem:'TU2J2',reference:'MFZ',details:'Contact exemple@test.fr'};
const env={OPENAI_API_KEY:'synthetic',SUPABASE_URL:'https://db.example.org',SUPABASE_SERVICE_ROLE_KEY:'synthetic'};
const id=n=>'https://occasion-vendeur.fr/annonce/bmw-touring-'+n;
const row=(n,more={})=>({url:id(n),titre:'BMW 320d Touring 2013',annee:2013,etat:'documentee',prix_eur:6200,boite:'Automatique',correspondance:'Touring / diesel / automatique',...more});
const mock=(rows,{found=rows.map(x=>x.url),open=[]}={})=>({output:[
 {type:'web_search_call',status:'completed',action:{type:'search',sources:found.map(url=>({url}))}},
 ...open.map(url=>({type:'web_search_call',status:'completed',action:{type:'open_page',url}})),
 {type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify({synthese:'Résultats recoupés',annonces:rows})}]}]});
test('Normalisation véhicules et pièces, recherche web obligatoire, zéro VIN ou contact transmis',()=>{
 const p=deepWebPayload('part',adminSearchCriteria(part),part);
 assert.match(p.input,/TU2J2/);assert.match(p.input,/MFZ/);assert.doesNotMatch(JSON.stringify(p),/VF3AB|exemple@test/);
 assert.equal(p.tools[0].user_location.country,'FR');assert.equal(p.store,false);assert.equal(p.tool_choice,'required');
 const v=deepWebPayload('vehicle',adminSearchCriteria(vehicle),vehicle);
 assert.match(v.input,/6300/);assert.match(v.input,/Automatique/);assert.match(v.input,/exclusivement/);
 assert.doesNotMatch(v.input,/exemple@test/);assert.equal(v.max_tool_calls,7);
});
test('Classement avec preuves de citation, budget, doublons, lien inventé et annonce vendue',()=>{
 const c=adminSearchCriteria(vehicle);
 const rows=[row(1),row(1,{url:id(1)+'?utm_source=tracking'}),row(2),row(3,{prix_eur:6950}),row(4,{a_verifier:'Annonce désactivée'}),row(5),
  row(6,{etat:'alternative'}),row(7,{url:'https://leboncoin.fr/recherche?text=BMW'})];
 const data=mock(rows,{found:[id(1),id(2),id(3),id(4),id(6),rows.at(-1).url],open:[id(1)]});
 const result=parseDeepWeb(data,'vehicle',c);
 assert.deepEqual(result.pistes.map(p=>[p.url,p.etat,p.page_consultee]),[
  [id(1),'documentee',true],[id(2),'incertaine',false],[id(6),'alternative',false]]);
 assert.equal(result.ecartees,2);
});
test('Pas de résultats inventés si web absent ou format tronqué',()=>{
 assert.equal(parseDeepWeb({},'part',{}).statut,'aucun_appel_web_confirme');
 assert.equal(parseDeepWeb({status:'incomplete',output:[{type:'web_search_call',status:'completed'}]},'part',{}).statut,'reponse_incomplete');
});
test('Le budget partagé n’est consommé que sur recherche autorisée',async()=>{
 let calls=0;
 const r=await searchAdminDeepWeb('part',adminSearchCriteria(part),part,{env,fetcher:async(url)=>{
  ++calls;assert.match(url,/meca_openai_web_reserver/);return Response.json(false);
 }});
 assert.equal(calls,1);assert.equal(r.statut,'quota_ou_indisponible');
});
test('Route privée traverse les appels rôle, quota, recherche OpenAI pour les deux formulaires',async()=>{
 const keys=['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SERVICE_ROLE_KEY','OPENAI_API_KEY'];
 const saved=Object.fromEntries(keys.map(k=>[k,process.env[k]]));Object.assign(process.env,env,{SUPABASE_PUBLISHABLE_KEY:'test'});
 const prev=global.fetch;const calls=[];
 global.fetch=async (url,init)=>{
  calls.push(url);
  if(url.includes('meca_admin_stats_demandes_types'))return init.headers.Authorization==='Bearer admin'?Response.json({}):new Response('',{status:403});
  if(url.includes('meca_openai_web_reserver'))return Response.json(true);
  assert.equal(url,'https://api.openai.com/v1/responses');
  const search=JSON.parse(init.body);
  return Response.json(mock([row(1,{titre:search.input.includes('TU2J2')?'Peugeot 106 Rallye TU2J2':'BMW Touring'})],{open:[id(1)]}));
 };
 const run=(criteria,token)=>handler({method:'POST',query:{action:'recherche-auto'},headers:{authorization:'Bearer '+token},
  body:{action:'admin-form-search',mode:'web',criteria}},{setHeader(){},status(s){this.code=s;return this;},json(body){this.body=body;return this;}});
 try{
  assert.equal((await run(part,'client')).code,403);assert.equal(calls.length,1);
  assert.match((await run(part,'admin')).body.pistes[0].titre,/TU2J2/);
  assert.match((await run(vehicle,'admin')).body.pistes[0].titre,/Touring/);
  assert.equal(calls.length,7);
 }finally{global.fetch=prev;for(const k of keys){if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k]}}
});
test('places et boîte : écarts exclus, données manquantes à vérifier',()=>{
 const c=adminSearchCriteria({...vehicle,seats:'7',transmission:'Manuelle'});
 assert.equal(c.seats,'7');
 assert.equal(c.gearbox,'Manuelle');
 const rows=[row(10,{places:5,boite:'Manuelle'}),row(11,{places:7,boite:'Automatique'}),
  row(12,{places:7,boite:'Manuelle'}),row(13,{places:null,boite:null}),row(14,{places:7,boite:'BVM'})];
 const result=parseDeepWeb(mock(rows,{open:rows.map(x=>x.url)}),'vehicle',c);
 assert.deepEqual(result.pistes.map(x=>[x.url,x.etat,x.places_annonce,x.boite_annonce]),[
  [id(12),'documentee',7,'Manuelle'],[id(14),'documentee',7,'Manuelle'],[id(13),'incertaine',null,null]]);
 assert.equal(result.ecartees,2);
 assert.match(result.pistes.at(-1).a_verifier,/places à confirmer/);
 assert.match(result.pistes.at(-1).a_verifier,/Boîte manuelle à confirmer/);
});
