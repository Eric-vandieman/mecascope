import {test} from 'node:test';
import assert from 'node:assert/strict';
import {adminSearchCriteria,vehicleWeb,compareOpenAI} from '../lib/admin-form-search.mjs';
import handler from '../api/particulier-auth.mjs';
import admin from '../../administration/api/prix-piece.mjs';
import {execFileSync} from 'node:child_process';
const part={kind:'part',zone:'international',category:'automobile',make:'Bertone',model:'Freeclimber 2',year:'1992',partName:'radiateur de chauffage',vin:'ZBB18600007700433',oem:'12345',details:'filets 19 x 14,5 x 5 exemple@test.fr'};
const vehicle={kind:'vehicle',zone:'radius',category:'automobile',make:'Renault, Toyota',model:'Zoe, Yaris',postalCode:'72000',radiusKm:'100',budgetMax:'8000',fuel:'Hybride',registrationRequired:'oui',inspectionRequired:'oui',serviceHistoryRequired:'non',requiredOptions:'attelage',vehicleTrim:'Intens',vehicleEngine:'R135'};
test('Les champs du formulaire interne restent synchronisés',()=>execFileSync(process.execPath,['scripts/sync-admin-search-form.mjs','--check']));
test('Critères véhicule et pièce, sans coordonnées, avec validation serveur',()=>{
 const p=adminSearchCriteria(part);
 assert.equal(p.formule_voulue,'1990');assert.equal(p.part,'radiateur de chauffage');
 assert.equal(p.ref,'12345');assert.doesNotMatch(p.description_precise,/@/);
 assert.equal(adminSearchCriteria({...part,year:'',vin:'',oem:''}).year,'');
 const v=adminSearchCriteria({...vehicle,phone:'+33600000000',firstName:'Exemple'});
 assert.deepEqual(v.brands,['Renault','Toyota']);assert.equal(v.radiusKm,'100');assert.equal(v.requiredOptions,'attelage');
 assert.equal(v.trim,'Intens');assert.equal(v.engine,'R135');
 assert.equal(v.phone,undefined);assert.equal(v.firstName,undefined);
 assert.throws(()=>adminSearchCriteria({...vehicle,radiusKm:'110'}),/code postal/);
 assert.throws(()=>adminSearchCriteria({...vehicle,budgetMin:'9000'}),/budget/);
});
test('Véhicules : requêtes localisées et liens dédupliqués',async()=>{
 const q=[];
 const response=await vehicleWeb(adminSearchCriteria(vehicle),{env:{TAVILY_API_KEY:'fake'},fetcher:async(_,init)=>{
  if(!_.endsWith('/search'))return Response.json({results:[]});
  q.push(JSON.parse(init.body));
  return Response.json({results:[{url:'https://annonces.fr/annonce/toyota-yaris-0001',title:'Toyota Yaris hybride 2019',content:'Prix : 7 500 € • 121 000 km'},{url:'https://annonces.fr/search/123',title:'Recherche'}]});
 }});
 assert.equal(q.length,3);
 assert.ok(q.every(x=>!(x.query.includes('Zoe')&&x.query.includes('Yaris'))));
 for(const x of q){assert.match(x.query,/72000/);assert.match(x.query,/Intens/);assert.match(x.query,/R135/);assert.equal(x.country,'france')}
 assert.equal(response.pistes.length,1);
});
test('OpenAI : appel web attesté, liens annotés uniquement, pas de VIN, quota partagé',async()=>{
 const env={OPENAI_API_KEY:'test',SUPABASE_URL:'https://db.example.org',SUPABASE_SERVICE_ROLE_KEY:'secret'};
 let calls=0;
 const r=await compareOpenAI('part',adminSearchCriteria(part),{env,fetcher:async(url,init)=>{
  calls++;
  if(url.includes('meca_openai_web_reserver'))return Response.json(true);
  assert.equal(url,'https://api.openai.com/v1/responses');
  assert.match(init.body,/"web_search"/);assert.doesNotMatch(init.body,/ZBB186|exemple@test/);
  return Response.json({output:[{type:'web_search_call',status:'completed'},{type:'message',role:'assistant',content:[{text:'Faux lien https://autres.fr/a',annotations:[{type:'url_citation',url:'https://vendeur.fr/piece/123',title:'Pièce à vendre'},{type:'url_citation',url:'https://127.0.0.1/piece/123',title:'Lien privé'}]}]}]});
 }});
 assert.equal(calls,2);assert.deepEqual(r.pistes.map(x=>x.url),['https://vendeur.fr/piece/123']);
 const no=await compareOpenAI('part',adminSearchCriteria(part),{env,fetcher:async()=>Response.json(false)});
 assert.equal(no.statut,'quota_ou_indisponible');
});
const res=()=>({setHeader(){},status(s){this.code=s;return this},json(b){this.body=b;return this}});
test('Route serveur : pas de recherche fournisseur avant confirmation du rôle',async()=>{
 const previous=global.fetch;
 const env=process.env;const keys=['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SERVICE_ROLE_KEY','TAVILY_API_KEY'];
 const saved=Object.fromEntries(keys.map(k=>[k,env[k]]));
 Object.assign(env,{SUPABASE_URL:'https://db.example.org',SUPABASE_PUBLISHABLE_KEY:'test',SUPABASE_SERVICE_ROLE_KEY:'test',TAVILY_API_KEY:'test'});
 const calls=[];
 global.fetch=async (url,init)=>{
  calls.push(url);
  if(url.includes('meca_admin_stats_demandes_types'))return init.headers.Authorization==='Bearer admin'?Response.json({}):new Response('',{status:403});
  if(url.endsWith('/extract'))return Response.json({results:[]});
  if(url.includes('geo.api.gouv.fr'))return Response.json([]);
  assert.equal(url,'https://api.tavily.com/search');
  return Response.json({results:[{url:'https://vendeur.fr/annonce/renault-zoe-123456',title:'Renault Zoe',content:'Prix : 7 500 €'}]});
 };
 try{
  const request={method:'POST',query:{action:'recherche-auto'},body:{action:'admin-form-search',mode:'mecascope',criteria:vehicle}};
  assert.equal((await handler({...request,headers:{}},res())).code,403);
  assert.equal((await handler({...request,headers:{authorization:'Bearer client'}},res())).code,403);
  assert.equal(calls.length,1);
  const r=await handler({...request,headers:{authorization:'Bearer admin'}},res());
  assert.equal(r.code,200);assert.equal(r.body.pistes.length,1);
  assert.equal((await admin({method:'POST',headers:{host:'admin.example.org',origin:'https://admin.example.org'},body:request.body},res())).code,401);
 }finally{global.fetch=previous;for(const k of keys){if(saved[k]===undefined)delete env[k];else env[k]=saved[k]}}
});
