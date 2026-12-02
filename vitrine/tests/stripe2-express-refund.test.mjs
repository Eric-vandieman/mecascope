import test from 'node:test';
import assert from 'node:assert/strict';
import {processExpressOverdueRefunds} from '../lib/express-refund-task.mjs';

const original={...Object.fromEntries([
 'MECASCOPE_EXPRESS_AUTO_REFUNDS_ENABLED','MECASCOPE_EXPRESS_PAYMENTS_ENABLED','MECASCOPE_ENABLE_LIVE_BILLING',
 'STRIPE_SECRET_KEY','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'
].map(k=>[k,process.env[k]]))};
const uuid='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const job={commande_id:uuid,payment_intent_id:'pi_ExpressFixture',montant_centimes:2000,
 echeance_le:'2020-12-01T10:00:00Z',refund_id:null};

async function verify({enabled=true,list=[job],service='mecascope_express_2',status='succeeded'}={}){
 const oldFetch=globalThis.fetch;
 const calls=[];
 Object.assign(process.env,{
  MECASCOPE_EXPRESS_AUTO_REFUNDS_ENABLED:enabled?'true':'false',
  MECASCOPE_EXPRESS_PAYMENTS_ENABLED:'true',MECASCOPE_ENABLE_LIVE_BILLING:'true',
  STRIPE_SECRET_KEY:'sk_live_fixture',SUPABASE_URL:'https://mock.supabase.example',
  SUPABASE_SERVICE_ROLE_KEY:'mock_service'
 });
 globalThis.fetch=async (url,args={})=>{
  calls.push({url:String(url),method:args.method||'GET'});
  if(url.endsWith('/rpc/meca_express_lister_remboursements_echus'))
   return {ok:true,json:async()=>list};
  if(url.includes('/v1/payment_intents/'))
   return {ok:true,json:async()=>({
    id:'pi_ExpressFixture',currency:'eur',livemode:true,status:'succeeded',amount_received:2000,
    metadata:{service,commande_id:uuid}
   })};
  if(url.includes('/v1/refunds/re_ExpressFixture'))
   return {ok:true,json:async()=>({id:'re_ExpressFixture',status:'succeeded',
    payment_intent:'pi_ExpressFixture',amount:2000})};
  if(url.endsWith('/v1/refunds'))
   return {ok:true,json:async()=>({id:'re_ExpressFixture',status,
    payment_intent:'pi_ExpressFixture',amount:2000})};
  if(url.includes('/rpc/'))return {ok:true,json:async()=>true};
  throw Error('Unexpected mocked request '+url);
 };
 try{return {output:await processExpressOverdueRefunds(),calls};}
 finally{
  globalThis.fetch=oldFetch;
  for(const [k,v] of Object.entries(original))
   if(v===undefined)delete process.env[k];else process.env[k]=v;
 }
}
const posted=r=>r.calls.filter(x=>x.url.endsWith('/v1/refunds')&&x.method==='POST').length;
test('par défaut, remboursement automatique totalement désactivé',{concurrency:false},async()=>{
 const r=await verify({enabled:false});
 assert.equal(r.output.enabled,false);assert.equal(r.calls.length,0);
});
test('aucun paiement arrivé à échéance ne déclenche de remboursement',{concurrency:false},async()=>{
 const r=await verify({list:[]});
 assert.equal(r.output.refunds_requested,0);assert.equal(posted(r),0);
});
test('supplément Express payé et hors délai : remboursement intégral et synchronisation',{concurrency:false},async()=>{
 const r=await verify();
 assert.equal(posted(r),1);assert.equal(r.output.refunds_requested,1);
 assert.ok(r.calls.some(x=>x.url.endsWith('/rpc/meca_express_marquer_remboursement')));
});
test('remboursement asynchrone : statut en cours sans le marquer remboursé',{concurrency:false},async()=>{
 const r=await verify({status:'pending'});
 assert.equal(posted(r),1);
 assert.ok(!r.calls.some(x=>x.url.endsWith('/rpc/meca_express_marquer_remboursement')));
});
test('réconciliation : un remboursement déjà créé ne peut pas être créé une deuxième fois',{concurrency:false},async()=>{
 const r=await verify({list:[{...job,refund_id:'re_ExpressFixture',statut:'remboursement_en_cours'}]});
 assert.equal(posted(r),0);assert.equal(r.output.refunds_requested,1);
});
test('paiement Stripe d’un autre service : aucun remboursement',{concurrency:false},async()=>{
 const r=await verify({service:'un_autre_service'});
 assert.equal(posted(r),0);assert.equal(r.output.errors,1);
});
