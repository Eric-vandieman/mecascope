import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeOpenAIProbe,syntheticCriteria} from '../lib/openai-web-probe.mjs';

test('private one-shot ticket, fixed criteria, no customer data or secrets in diagnostics',async()=>{
 const token='a'.repeat(64),env={OPENAI_API_KEY:'synthetic-openai',MECASCOPE_OPENAI_WEB_MODE:'admin',
  SUPABASE_URL:'https://mock-db.supabase.local',SUPABASE_SERVICE_ROLE_KEY:'fake'};
 let stored=true,checks=0,probes=0;
 const probe=makeOpenAIProbe({env,fetcher:async(url,request)=>{
  assert.match(url,/\/rpc\/meca_openai_probe_utiliser$/);
  checks++;const actual=JSON.parse(request.body).p_empreinte;
  assert.notEqual(actual,token);
  const allow=stored&&actual===createHash('sha256').update(token).digest('hex');if(allow)stored=false;
  return new Response(JSON.stringify(allow));
 },compute:async(criteria,opts)=>{
  probes++;assert.deepEqual(criteria,syntheticCriteria);assert.deepEqual(opts,{context:'admin'});
  return {recherche_openai:{statut:'fiches_lues',fiches_verifiees:1,liens_admissibles:1},appels_api:{openai_web:1},pistes:[{url:'https://private-listing.fr/a'}]};
 }});
 const run=async (method,value)=>{const state={};await probe({method,headers:{'x-meca-probe':value},body:{ref:'FOO'}},
  {setHeader(k,v){assert.equal(v,'private, no-store')},status(n){state.code=n;return this},json(b){state.data=b;return this}});return state;};
 assert.equal((await run('GET',token)).code,404);
 assert.equal((await run('POST','incorrect')).code,404);assert.equal(checks,0);
 assert.equal((await run('POST','b'.repeat(64))).code,404);
 const pass=await run('POST',token);assert.equal(pass.code,200);assert.equal(pass.data.openai_fiches,1);
 assert.ok(!JSON.stringify(pass).includes('private-listing'));
 assert.equal((await run('POST',token)).code,404);
 assert.equal(probes,1);assert.equal(checks,3);
});
