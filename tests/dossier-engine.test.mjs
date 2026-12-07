import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dossierSearchCriteria} from '../vitrine/lib/admin-search-criteria.mjs';
import handler from '../administration/api/prix-piece.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('uses the technical criteria and zone of the original public request without leaking contact fields',()=>{
 const criteria=dossierSearchCriteria({
  details:{brand:'Other',model:'Other',searchZone:'france',email:'private@example.invalid'},
  criteres_web:{formule_voulue:'1990',vehicleType:'moto',brand:'Honda',model:'CB750',part:'Carburateur Keihin',ref:'ABC-001',acceptCompatible:'non'}
 });
 assert.equal(criteria.zone,'monde');assert.equal(criteria.formule_voulue,'1990');assert.equal(criteria.brand,'Honda');
 assert.equal(criteria.ref,'ABC-001');assert.equal(Object.hasOwn(criteria,'email'),false);
 assert.equal(dossierSearchCriteria({details:{marque:'Citroën',modele:'2CV',piece:'Allumeur'}}).zone,'france');
 assert.equal(dossierSearchCriteria({criteres_web:criteria},'france').formule_voulue,'990');
});

test('same canonical moteur request works for an archived dossier without paying, messaging, or reopening',async t=>{
 const before=globalThis.fetch,ob=process.env.SUPABASE_URL,ok=process.env.SUPABASE_PUBLISHABLE_KEY;
 process.env.SUPABASE_URL='https://mock-db.invalid';process.env.SUPABASE_PUBLISHABLE_KEY='fake';
 t.after(()=>{
  globalThis.fetch=before;
  if(ob===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=ob;
  if(ok===undefined)delete process.env.SUPABASE_PUBLISHABLE_KEY;else process.env.SUPABASE_PUBLISHABLE_KEY=ok;
 });
 const id='12345678-4321-4123-a423-123456789012', calls=[];
 const chosen={url:'https://pieces.example.org/article/123',titre:'Allumeur 2CV',etoiles:5,ordre:1};
 const report={pistes:[{...chosen,pertinence_etoiles:5},{url:'https://pieces.example.org/article/456',titre:'Autre',pertinence_etoiles:2}],recherche_openai:{statut:'evite_resultat_admissible'}};
 const criteria={brand:'Citroën',model:'2CV',part:'Allumeur',formule_voulue:'990'};
 globalThis.fetch=async (url,opts)=>{
  const args=JSON.parse(opts.body);calls.push({url,args,opts});
  if(url.endsWith('/meca_admin_base_recherche'))return Response.json({details:criteria,cloture_admin_le:'2026-12-01',web_id:id,criteres_web:criteria,resultats_web:report});
  if(url.endsWith('/meca_admin_estimation_piece'))return Response.json(args.p_estimation);
  if(url.endsWith('/meca_admin_offres_piece'))return Response.json([]);
  if(url.endsWith('/meca_admin_selection_documentaire'))return Response.json([chosen]);
  if(url==='https://xn--mcascope-b1a.fr/api/particulier-auth?action=recherche-auto')return Response.json({resultats:report,criteres:criteria});
  assert.fail('Unexpected external action: '+url);
 };
 async function run(body){
  const res={status(n){this.code=n;return this},setHeader(){},json(x){this.data=x;return this}};
  await handler({method:'POST',headers:{host:'admin.example.invalid',origin:'https://admin.example.invalid',cookie:'__Host-admin=admin-token-fake'},body:{id,...body}},res);
  return res;
 }
 const current=await run({refresh:true,type:'particulier',zone:'france'});
 assert.equal(current.code,200);
 assert.deepEqual(current.data.estimation.sources.map(x=>x.admis_web),[true,false]);
 assert.deepEqual(current.data.estimation.selection_web,[chosen]);
 const engine=calls.find(c=>c.url.includes('particulier-auth'));
 assert.equal(engine.opts.redirect,'error');
 assert.deepEqual(engine.args,{id,type:'particulier',action:'admin-engine-search',zone:'france'});
 calls.length=0;
 const archived=await run({action:'dossier-engine-original',type:'particulier'});
 assert.equal(archived.code,200);assert.equal(archived.data.estimation.recherche_origine_web,true);
 assert.equal(archived.data.enregistre,false);
 assert.equal(calls.some(c=>c.url.includes('particulier-auth')||c.args.p_estimation!=null),false);
 calls.length=0;
 const passive=await run({action:'dossier-engine-search',refresh:true,type:'passif'});
 assert.equal(passive.code,200);assert.equal(passive.data.enregistre,false);
 assert.equal(calls.some(c=>c.url.includes('meca_admin_estimation_piece')),false);
});
test('public preview and admin comparison use the same SQL selector without adding a closed-state filter',()=>{
 const sql=read('supabase/migrations/20261207184500_recherche_dossiers_parite.sql');
 assert.equal((sql.match(/from mecascope_interne\.auto_selection_documentaire\(/gi)||[]).length,2);
 assert.match(sql,/where id=p_dossier and supprime_admin_le is null/);
 assert.doesNotMatch(sql,/cloture_admin_le is null/);
 assert.match(read('administration/admin-live.js'),/runSearchShortcut\.onclick=.*estimateCurrentPrice\(true\)/);
});
