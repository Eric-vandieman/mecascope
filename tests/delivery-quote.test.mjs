import assert from 'node:assert/strict';
import test from 'node:test';
import handler from '../vitrine/lib/recherche-autonome-task.mjs';

const id='441bfb18-0c6b-47b6-b35e-0dcd3703d23e';
const publicHost='mecascope.test';
const search={id,formule:'expert',telephone:'0600000000',acceptConditions:true};
const direct={...search,vehicleType:'automobile',brand:'BMW',model:'535d',part:'moteur complet',contact:'Test exemple',email:'exemple@example.invalid'};

test('demande distincte à 20 € : demande directe et après recherche, sans Stripe',async t=>{
 const original={};
 const env={SUPABASE_URL:'https://mock.invalid',SUPABASE_PUBLISHABLE_KEY:'test_public',SUPABASE_SERVICE_ROLE_KEY:'test_service'};
 for(const [k,v] of Object.entries(env)){original[k]=process.env[k];process.env[k]=v;}
 t.after(()=>{for(const [k,v] of Object.entries(original)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
 const calls=[];
 t.mock.method(globalThis,'fetch',async (url,options)=>{
  if(url.endsWith('/auth/v1/user'))return Response.json({id,is_anonymous:true});
  assert.match(url,/^https:\/\/mock\.invalid\/rest\/v1\/rpc\//);
  const api=url.split('/').at(-1),body=JSON.parse(options.body);calls.push({api,body});
  if(api==='meca_auto_souhait_livraison')return Response.json(true);
  assert.equal(api,'meca_auto_demande_humaine_livraison');
  return Response.json({recherche_id:id,choix:{id},livraison:{demandee:body.p_livraison===true,montant_centimes:body.p_livraison===true?2000:0,devis_separe:true,paiement_automatique:false}});
 });
 const call=async body=>{
  const res={setHeader(){},status(n){this.code=n;return this;},json(x){this.data=x;return this;}};
  await handler({method:'POST',headers:{host:publicHost,origin:'https://'+publicHost,cookie:'__Host-mecascope-particulier=test'},body},res);
  return res;
 };
 for(const [action,data] of [['human-direct',direct],['human-select',search]]){
  for(const livraison of [true,false]){
   const res=await call({action,...data,livraison});
   assert.equal(res.data.livraison.montant_centimes,livraison?2000:0);
   assert.equal(res.data.livraison.paiement_automatique,false);
   assert.equal(calls.at(-1).body.p_livraison,livraison);
   assert.equal(calls.at(-1).body.p_recherche,action==='human-direct'?null:id);
   assert.equal(calls.at(-1).body.p_criteres===null,action==='human-select');
  }
 }
 const before=calls.length;
 const invalid=await call({action:'human-select',...search,livraison:'oui'});
 assert.equal(invalid.code,400);
 assert.equal(calls.length,before);
 const legacy=await call({action:'human-delivery-option',id,souhaite:true});
 assert.equal(legacy.data.enregistre,true);
 assert.equal(calls.at(-1).api,'meca_auto_souhait_livraison');
});
