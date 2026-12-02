import assert from 'node:assert/strict';
import test from 'node:test';
import handler from '../vitrine/lib/recherche-autonome-task.mjs';

const id='441bfb18-0c6b-47b6-b35e-0dcd3703d23e',requestId='b024e692-43b6-44c1-ac8c-192c7d482409';
test('une seule empreinte pour les recherches humaines et toutes leurs options',async t=>{
 const env={SUPABASE_URL:'https://mock.invalid',SUPABASE_PUBLISHABLE_KEY:'test_public',SUPABASE_SERVICE_ROLE_KEY:'test_service',
  STRIPE_SECRET_KEY:'sk_live_factice',STRIPE_WEBHOOK_SECRET:'whsec_factice',
  MECASCOPE_ENABLE_LIVE_BILLING:'true',MECASCOPE_HUMAN_PAYMENTS_ENABLED:'true'};
 const original=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));
 Object.assign(process.env,env);
 t.after(()=>{for(const [k,v] of Object.entries(original)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url.endsWith('/auth/v1/user'))return Response.json({id,is_anonymous:true});
  assert.match(url,/^https:\/\/mock\.invalid\/rest\/v1\/rpc\//);
  const api=url.split('/').at(-1),body=JSON.parse(options.body);calls.push({api,body});
  if(api==='meca_auto_souhait_livraison')return Response.json(true);
  if(api==='meca_human_empreinte_apercu')return Response.json({credit_centimes:490});
  assert.equal(api,'meca_human_empreinte_deposer');
  return Response.json({id:body.p_id,reference:'MEC-H-TEST'});
 });
 const call=async body=>{
  const res={setHeader(){},status(n){this.code=n;return this;},json(x){this.data=x;return this;}};
  await handler({method:'POST',headers:{host:'mecascope.test',origin:'https://mecascope.test',cookie:'__Host-mecascope-particulier=test'},body},res);
  return res;
 };
 const form={action:'human-hold',nonce:requestId,formule:'expert',express:'24h',reservation:true,livraison:true,montantAttendu:14490,
  cguCgv:true,engagement:true,demarrage:true,retractation:true,budget:'200',telephone:'0600000000',
  vehicleType:'automobile',brand:'BMW',model:'535d',part:'moteur complet',contact:'Test exemple',email:'exemple@example.invalid'};
 const direct=await call(form);
 assert.match(direct.data.mission,/^\/mission\.html\?t=[a-f0-9]{64}&nouvelle=empreinte$/);
 const d=calls.at(-1).body;
 assert.equal(d.p_web,null);assert.equal(d.p_input.criteres.model,'535d');assert.equal(d.p_input.livraison,true);
 assert.equal(d.p_input.montant_attendu,14490);
 const repeat=await call(form);assert.equal(repeat.data.id,direct.data.id);
 const preview=await call({action:'human-hold-preview',id});assert.equal(preview.data.credit_centimes,490);
 const web=await call({...form,id,montantAttendu:14000});
 assert.match(web.data.mission,/^\/mission\.html/);assert.equal(calls.at(-1).body.p_web,id);
 assert.equal(calls.at(-1).body.p_input.criteres,undefined);
 const count=calls.length;
 for(const invalid of [{cguCgv:false},{engagement:false},{demarrage:false},{retractation:false},{budget:''},{livraison:'oui'}]){
  assert.equal((await call({...form,...invalid})).code,400);
 }
 assert.equal(calls.length,count);
 assert.equal((await call({...form,action:'human-direct'})).code,409);
 assert.equal((await call({...form,action:'human-select',id})).code,409);
 const legacy=await call({action:'human-delivery-option',id,souhaite:true});
 assert.equal(legacy.data.enregistre,true);
});
