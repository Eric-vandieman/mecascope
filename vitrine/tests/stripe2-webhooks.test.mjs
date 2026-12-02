import test from 'node:test';
import assert from 'node:assert/strict';
import handleAuto from '../lib/auto-payment-webhook.mjs';
import handleHuman from '../lib/human-payment-webhook.mjs';
import handleExpress from '../lib/express-payment-webhook.mjs';

const uuid=x=>[x.repeat(8),x.repeat(4),x.repeat(4),x.repeat(4),x.repeat(12)].join('-');
const presets=[
 {name:'automatique',handler:handleAuto,flag:'MECASCOPE_AUTO_PAYMENTS_ENABLED',service:'mecascope_auto',idKey:'recherche_id',amounts:[990,1990],rpc:'meca_auto_enregistrer_intent',refundRpc:'meca_auto_marquer_remboursement'},
 {name:'humaine',handler:handleHuman,flag:'MECASCOPE_HUMAN_PAYMENTS_ENABLED',service:'mecascope_human_2',idKey:'recherche_humaine_id',amounts:[2000,2500,3000,3500,3990,4000,4490,5000,5500,6000,6500,6990,7000,7490],rpc:'meca_human_confirmer_paiement',refundRpc:'meca_human_marquer_remboursement'},
 {name:'Express',handler:handleExpress,flag:'MECASCOPE_EXPRESS_PAYMENTS_ENABLED',service:'mecascope_express_2',idKey:'recherche_humaine_id',amounts:[2000,5000],rpc:'meca_express_confirmer_paiement',refundRpc:'meca_express_marquer_remboursement'}
];
function makeRes(){
 return {status(n){this.statusCode=n;return this},json(x){this.value=x;return this}};
}
async function runCase(preset,amount,kind='payment',refunded=amount){
 const originalFetch=globalThis.fetch;
 const originalFlag=process.env[preset.flag];
 const metadata={service:preset.service,commande_id:uuid('a'),utilisateur:uuid('b'),
  [preset.idKey]:uuid('c'),montant_centimes:String(amount)};
 const session={id:'cs_live_test_fixture',mode:'payment',status:'complete',payment_status:'paid',
  currency:'eur',livemode:true,metadata,amount_total:amount,payment_intent:'pi_test_fixture'};
 const intent={id:'pi_test_fixture',currency:'eur',livemode:true,metadata,
  amount_received:amount,latest_charge:{amount_refunded:refunded}};
 const calls=[];
 process.env[preset.flag]='true';
 globalThis.fetch=async (url,args={})=>{
  if(String(url).includes('/v1/checkout/sessions/'))return {ok:true,json:async()=>session};
  if(String(url).includes('/v1/payment_intents/'))return {ok:true,json:async()=>intent};
  if(String(url).includes('/rest/v1/rpc/')){
   calls.push({rpc:String(url).split('/').at(-1),payload:JSON.parse(args.body)});
   return {ok:true,json:async()=>true};
  }
  throw Error('Unexpected mocked URL');
 };
 try{
  const res=makeRes();
  const event=kind==='payment'?{type:'checkout.session.completed',data:{object:session}}:
   {type:'charge.refunded',data:{object:{payment_intent:'pi_test_fixture'}}};
  assert.equal(await preset.handler(event,res,{key:'sk_live_fixture',url:'https://mock.supabase.example',admin:'service_mock'}),true);
  assert.equal(res.statusCode,200);
  return {res,calls};
 }finally{
  globalThis.fetch=originalFetch;
  if(originalFlag===undefined)delete process.env[preset.flag];else process.env[preset.flag]=originalFlag;
 }
}
for(const preset of presets){
 for(const amount of preset.amounts){
  test(preset.name+' valide le paiement Stripe simulé de '+(amount/100).toFixed(2)+' €',{concurrency:false},async()=>{
   const r=await runCase(preset,amount,'payment');
   assert.ok(r.calls.some(x=>x.rpc===preset.rpc));
   assert.ok(r.calls.some(x=>x.payload.p_montant===amount));
  });
 }
 test(preset.name+' synchronise un remboursement complet',{concurrency:false},async()=>{
  const r=await runCase(preset,preset.amounts[0],'refund');
  assert.ok(r.calls.some(x=>x.rpc===preset.refundRpc));
 });
 test(preset.name+' ignore un remboursement seulement partiel',{concurrency:false},async()=>{
  const r=await runCase(preset,preset.amounts[0],'refund',Math.floor(preset.amounts[0]/2));
  assert.equal(r.calls.some(x=>x.rpc===preset.refundRpc),false);
 });
}
