import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import mainWebhook from '../api/stripe-live-webhook.mjs';
const uuid='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
async function scenario(plan,price,credits){
 const vars={
  MECASCOPE_ENABLE_LIVE_BILLING:'true',STRIPE_WEBHOOK_SECRET:'whsec_mock',
  STRIPE_SECRET_KEY:'sk_live_fixture',SUPABASE_URL:'https://mock.supabase.local',
  SUPABASE_SERVICE_ROLE_KEY:'service_mock',
  STRIPE_PRICE_PRO5:'price_1UkRojEiChhaPDNJRLagWP4w',
  STRIPE_PRICE_PRO10:'price_1UiDRwEiChhaPDNJwz04Gb31'
 };
 const original=Object.fromEntries(Object.keys(vars).map(k=>[k,process.env[k]]));
 const originalFetch=globalThis.fetch;
 const event={id:'evt_fixture',type:'invoice.paid',livemode:true,data:{object:{
  id:'in_fixture',status:'paid',amount_paid:plan==='pro5'?24900:39900,
  lines:{data:[{pricing:{price_details:{price}},period:{end:Math.floor(Date.now()/1000)+86400*25}}]},
  parent:{subscription_details:{subscription:'sub_fixture'}}}}};
 const buffer=Buffer.from(JSON.stringify(event));
 const stamp=Math.floor(Date.now()/1000);
 const signature=createHmac('sha256','whsec_mock').update(stamp+'.').update(buffer).digest('hex');
 const calls=[];
 globalThis.fetch=async (url,args={})=>{
  if(String(url).includes('/v1/subscriptions/sub_fixture'))
   return {ok:true,json:async()=>({livemode:true,id:'sub_fixture',customer:'cus_fixture',
    metadata:{service:'mecascope',garage_id:uuid,plan},status:'active',
    items:{data:[{price:{id:price}}]}})};
  if(String(url).includes('/rest/v1/rpc/')){
   calls.push({rpc:String(url).split('/').at(-1),payload:JSON.parse(args.body)});
   return {ok:true,json:async()=>true};
  }
  throw Error('Unexpected mocked route '+url);
 };
 Object.assign(process.env,vars);
 const response={setHeader(){},status(n){this.statusCode=n;return this},
  json(v){this.value=v;return this},end(){return this}};
 const request={method:'POST',headers:{'stripe-signature':'t='+stamp+',v1='+signature},
  rawBody:buffer};
 try{
  await mainWebhook(request,response);
  assert.equal(response.statusCode,200);
  assert.ok(calls.some(x=>x.rpc==='meca_stripe_lier_abonnement'&&x.payload.p_credits===credits));
  assert.ok(calls.some(x=>x.rpc==='meca_stripe_crediter_facture'&&typeof x.payload.p_periode_fin==='string'));
 }finally{
  globalThis.fetch=originalFetch;
  for(const [k,v] of Object.entries(original)){if(v===undefined)delete process.env[k];else process.env[k]=v}
 }
}
test('nouveau PRO5 249€ : facture signée, attribution de 10 crédits',{concurrency:false},
 ()=>scenario('pro5','price_1UkRojEiChhaPDNJRLagWP4w',10));
test('nouveau PRO10 399€ : facture signée, attribution de 20 crédits',{concurrency:false},
 ()=>scenario('pro10','price_1UiDRwEiChhaPDNJwz04Gb31',20));
test('ancien PRO5 349€ : maintien de la reconnaissance des renouvellements',{concurrency:false},
 ()=>scenario('pro5','price_1UfgjCEiChhaPDNJPIpf3no5',10));
test('ancien PRO10 649€ : maintien de la reconnaissance des renouvellements',{concurrency:false},
 ()=>scenario('pro10','price_1UfgjEEiChhaPDNJaYAoF4N9',20));

test('ancien PRO5 199€ : renouvellement toujours reconnu',{concurrency:false},
 ()=>scenario('pro5','price_1UiDRuEiChhaPDNJQ8Wg4cN4',10));
test('ancien PRO5 179€ : renouvellement toujours reconnu',{concurrency:false},
 ()=>scenario('pro5','price_1UkRdFEiChhaPDNJQhg8MNKa',10));
test('ancien PRO10 299€ : renouvellement toujours reconnu',{concurrency:false},
 ()=>scenario('pro10','price_1UkRdGEiChhaPDNJfF5G16T2',20));
