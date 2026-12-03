import test from 'node:test';
import assert from 'node:assert/strict';
import {searchOpenAIWeb,lookupPayload,openAIAvailable} from '../lib/auto-openai-web.mjs';
import {computeAutoReport} from '../lib/recherche-autonome-task.mjs';

const env={OPENAI_API_KEY:'synthetic',TAVILY_API_KEY:'synthetic',MECASCOPE_OPENAI_WEB_MODE:'admin',
 SUPABASE_URL:'https://mock-db.supabase.local',SUPABASE_SERVICE_ROLE_KEY:'fake'};
const criterion={brand:'Audi',model:'A3',year:'2009',part:'Moteur lève-vitre avant droit',ref:'8P01959802M',zone:'france',formule_voulue:'990',
 vin:'WVWZZZ1JZXW000001',registration:'AB-123-CD',email:'mock@private.fr',phone:'0612345678',notes:'Le client s’appelle Exemple',contact:'Humain Privé'};
const source='https://pieces-vendeur.fr/offre/leve-vitre-audi-8p01959802m';
const wrong='https://pieces-vendeur.fr/offre/gauche';
const noOrigin='https://pieces-vendeur.fr/offre/sans-depart';
const invented='https://pieces-vendeur.fr/offre/absente';
const title='Moteur lève-vitre avant droit Audi A3 2009';
const citation=(url,title)=>({type:'url_citation',url,title});
const output=annotations=>({output:[{type:'web_search_call',status:'completed'},{type:'message',role:'assistant',
 content:[{type:'output_text',text:'Faux stock. Faux lien https://generated.example.fr/invente.',annotations}]}]});
const json=(data,status=200)=>new Response(JSON.stringify(data),{status});

test('sends only technical data to OpenAI, preserves exact reference, one search maximum',()=>{
 const p=lookupPayload({...criterion,part:criterion.part+' - AB-123-CD - mock@private.fr - 06 12 34 56 78 - WVWZZZ1JZXW000001'});
 assert.equal(JSON.parse(p.input).reference,criterion.ref);
 assert.equal(JSON.parse(p.input).piece.replace(/[\s-]+$/,''),criterion.part);
 assert.equal(p.max_tool_calls,1);assert.equal(p.store,false);assert.equal(p.tools[0].user_location.country,'FR');
 for(const key of ['vin','registration','email','phone','notes','contact'])assert.ok(!p.input.includes(criterion[key]),key);
 assert.equal(openAIAvailable('public',env),false);
 assert.equal(openAIAvailable(undefined,{...env,MECASCOPE_OPENAI_WEB_MODE:'public'}),false);
});

test('explicit enablement and positive shared budget required, no calls otherwise',async()=>{
 let count=0;const fetcher=async url=>{count++;assert.match(url,/meca_openai_web_reserver$/);return json(false)};
 assert.equal((await searchOpenAIWeb(criterion,'admin',{env:{...env,OPENAI_API_KEY:''},fetcher})).statut,'non_active');
 assert.equal((await searchOpenAIWeb(criterion,'public',{env,fetcher})).statut,'non_active');
 assert.equal(count,0);
 assert.equal((await searchOpenAIWeb(criterion,'admin',{env,fetcher})).statut,'quota_ou_indisponible');
 assert.equal(count,1);
});

test('only cited public deep URLs with listing proof from independent source',async()=>{
 const fetcher=async (url,options)=>{
  if(url.endsWith('reserver'))return json(true);
  if(url.includes('openai.com'))return json(output([
   citation(source,title),citation(wrong,title.replace('droit','gauche')),citation(invented,title),
   citation('https://localhost.local/listing/a',title),citation('https://xn--mcascope-b1a.fr/admin/secret-listing',title),
   citation('https://pieces-vendeur.fr/recherche/resultats?q=part',title)
  ]));
  assert.equal(url,'https://api.tavily.com/extract');
  assert.deepEqual(JSON.parse(options.body).urls,[source,wrong,invented]);
  return json({results:[
   {url:source,raw_content:'# '+title+'\nRéférence '+criterion.ref+' · 84 EUR · En stock. Expédié depuis la France.'},
   {url:wrong,raw_content:'# Modèles similaires et promotions\n84 EUR'},
   {url:'https://pieces-vendeur.fr/offre/redirect',raw_content:'# '+title+'\n84 EUR'},
   {url:invented,raw_content:'# '+title+'\nLe vendeur ne propose qu’un manuel technique.'}
  ]});
 };
 const r=await searchOpenAIWeb(criterion,'admin',{env,fetcher});
 assert.equal(r.statut,'fiches_lues');assert.equal(r.requetes,1);
 assert.deepEqual(r.results.map(x=>x.url),[source]);assert.match(r.results[0].content,/84 EUR/);
});

test('moteur complet applique référence exacte, côté et départ de France aux sources OpenAI',async t=>{
 const oldFetch=globalThis.fetch, saved=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));
 Object.assign(process.env,env);
 t.after(()=>{globalThis.fetch=oldFetch;for(const [k,v] of Object.entries(saved)){if(v===undefined)delete process.env[k];else process.env[k]=v}});
 const wrongRef='https://pieces-vendeur.fr/offre/autre-reference';
 {
  globalThis.fetch=async (url,op)=>{
   if(url.includes('meca_openai_web_reserver'))return json(true);
   if(url==='https://api.openai.com/v1/responses')return json(output([citation(source,title),citation(wrong,title.replace('droit','gauche')),citation(noOrigin,title),citation(wrongRef,title)]));
   if(url==='https://api.tavily.com/search')return json({results:[]});
   if(url==='https://api.tavily.com/extract'){
    if(JSON.parse(op.body).format==='text')return json({results:[]});
    const p=(u,heading,ref,geography)=>({url:u,raw_content:'# '+heading+'\nRéférence '+ref+' · 84 EUR · En stock. '+geography});
    return json({results:[
     p(source,title,criterion.ref,'Expédié depuis la France.'),
     p(wrong,title.replace('droit','gauche'),criterion.ref,'Expédié depuis la France.'),
     p(noOrigin,title,criterion.ref,'Livraison en France.'),
     p(wrongRef,title,'8P01959802N','Expédié depuis la France.')
    ]});
   }
   assert.fail('Unexpected outbound call '+url);
  };
  const report=await computeAutoReport(criterion,{context:'admin'});
  assert.equal(report.recherche_openai.fiches_verifiees,4);
  assert.equal(report.recherche_openai.liens_admissibles,1);
  assert.equal(report.pistes.find(p=>p.url===source)?.preuves.port.dispatchFrance,true);
  assert.ok(!report.pistes.find(p=>p.url===wrong));
  assert.ok(!report.pistes.find(p=>p.url===noOrigin)?.preuves.port.dispatchFrance);
  assert.ok(!report.pistes.find(p=>p.url===wrongRef)?.oem_exact_annonce);
  assert.equal(report.moteur_revision,'auto2-oem-exact-v1');
  globalThis.fetch=async url=>{
   if(url.includes('meca_openai_web_reserver'))return json(true);
   if(url.includes('api.openai.com'))return json({},429);
   if(url.includes('api.tavily.com'))return json({results:[]});
   assert.fail('Unexpected outbound call '+url);
  };
  const fallback=await computeAutoReport(criterion,{context:'admin'});
  assert.equal(fallback.recherche_openai.statut,'openai_http_429');assert.equal(fallback.pistes.length,0);
 }
});

test('billing failure gets a bounded diagnostic without exposing OpenAI message',async()=>{
 const fetcher=async url=>url.endsWith('reserver')?json(true):json({error:{
  code:'credit_balance_exhausted',message:'private detail',
 }},429);
 const r=await searchOpenAIWeb(criterion,'admin',{env,fetcher});
 assert.deepEqual(r,{statut:'quota_openai',results:[],requetes:1});
});

test('OpenAI is only a fallback after the existing searches and proof checks; one eligible link is enough',async t=>{
 const oldFetch=globalThis.fetch, saved=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));
 Object.assign(process.env,{...env,MECASCOPE_OPENAI_WEB_MODE:'public'});
 t.after(()=>{globalThis.fetch=oldFetch;for(const [k,v] of Object.entries(saved)){if(v===undefined)delete process.env[k];else process.env[k]=v}});
 let operations=[],proof='Expédié depuis la France.';
 globalThis.fetch=async (url,options)=>{
  if(url==='https://api.tavily.com/search'){
   operations.push('sources');
   const batch=JSON.parse(options.body);
   return json({results:batch.include_domains?[]:[{title,url:source,content:'Référence '+criterion.ref+' · 84 EUR · En stock. '+proof}]});
  }
  if(url==='https://api.tavily.com/extract'){operations.push('verification');return json({results:[]});}
  if(url.includes('meca_openai_web_reserver')){operations.push('quota');return json(true);}
  if(url==='https://api.openai.com/v1/responses'){operations.push('OpenAI');return json(output([]));}
  assert.fail('Unexpected outbound call '+url);
 };
 const existing=await computeAutoReport(criterion,{context:'public'});
 assert.equal(existing.appels_api.openai_web,0);
 assert.equal(existing.recherche_openai.statut,'evite_resultat_admissible');
 assert.ok(existing.pistes[0].pertinence_etoiles>=4);
 assert.ok(!operations.includes('quota'));
 operations=[];proof='Livraison en France.'; 
 const fallback=await computeAutoReport(criterion,{context:'public'});
 assert.equal(fallback.appels_api.openai_web,1);
 assert.equal(fallback.recherche_openai.statut,'aucune_citation');
 assert.ok(fallback.pistes[0].pertinence_etoiles<4);
 const trigger=operations.indexOf('OpenAI');
 assert.equal(operations.filter(x=>x==='OpenAI').length,1);
 assert.ok(operations.indexOf('quota')>operations.lastIndexOf('sources'));
 assert.ok(trigger>operations.lastIndexOf('verification'));
 operations=[];
 const monde=await computeAutoReport({...criterion,zone:'monde',formule_voulue:'1990'},{context:'public'});
 assert.equal(monde.appels_api.openai_web,0);
 assert.ok(!operations.includes('quota'));
 operations=[];
 const timeLimited=await computeAutoReport(criterion,{context:'public',deadline:Date.now()+6000});
 assert.equal(timeLimited.recherche_openai.statut,'evite_delai');
 assert.ok(!operations.includes('quota'));
});
