import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../lib/recherche-autonome-task.mjs';

const ids={research:'443f9c51-3031-49a6-adbd-253a02baa143',user:'177a3645-ef09-467e-a5b1-7136f31011c0',cmd:'3046cf51-d540-4504-b4b0-6a65910f86d0',basket:'76d62cab-c58c-4c36-af45-0f832394e4c4'};
const sid='cs_live_sim_checkout';
const contact={acceptLegal:true,nom:'Recette',prenom:'Camille',email:'recette@example.invalid'};
const open='https://checkout.stripe.com/c/pay/cs_live_sim_checkout';
Object.assign(process.env,{SUPABASE_URL:'https://mock.example.invalid',SUPABASE_PUBLISHABLE_KEY:'stub',SUPABASE_SERVICE_ROLE_KEY:'stub',MECASCOPE_AUTO_PAYMENTS_ENABLED:'true',MECASCOPE_ENABLE_LIVE_BILLING:'true',STRIPE_SECRET_KEY:'sk_live_stub_only'});
const actualFetch=globalThis.fetch;
async function execute({state,group=false,amount=490,action='checkout',withContact=true,mismatched=false}={}){
 const total=amount+(group?300:0),calls=[];
 let linked=!!state,revision=0;
 globalThis.fetch=async (url,options)=>{
  const u=new URL(url),path=u.pathname.split('/').pop();calls.push([path,options.body,options.headers]);
  if(path==='user')return Response.json({id:ids.user,is_anonymous:true});
  if(path==='meca_auto_session_paiement_attente')return Response.json(linked?{commande_id:ids.cmd,session_id:sid,panier_id:group?ids.basket:null,montant_centimes:total}:{});
  if(path===sid)return Response.json({id:sid,status:state,payment_status:state==='complete'?'paid':'unpaid',mode:'payment',livemode:true,amount_total:total,currency:'eur',url:open,
   metadata:{service:group?'mecascope_auto_panier':'mecascope_auto',panier_id:group?ids.basket:undefined,recherche_id:ids.research,utilisateur:ids.user,commande_id:mismatched?ids.basket:ids.cmd,montant_centimes:String(total)}});
  if(path==='meca_auto_reinitialiser_session_expiree'){
   assert.deepEqual(JSON.parse(options.body),{p_commande:ids.cmd,p_session:sid});
   linked=false;revision++;return Response.json(true);
  }
  if(path==='meca_auto_preparer_commande')return Response.json({commande_id:ids.cmd,montant_centimes:amount,checkout_revision:revision,stripe_session_id:linked?sid:null});
  if(path==='meca_auto_panier_etat')return Response.json({nombre_complements:group?1:0});
  if(path==='meca_auto_panier_preparer')return Response.json({complements:1,base_centimes:amount,total_centimes:total,panier_id:ids.basket});
  if(path==='sessions')return Response.json({id:'cs_live_fake_new',url:'https://checkout.stripe.com/new'});
  if(path==='meca_auto_attacher_contact_session')return Response.json(true);
  throw Error(path);
 };
 try{
 const res={code:200,data:null,setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;return this;}};
 await handler({method:'POST',headers:{origin:'https://meca.example.invalid',host:'meca.example.invalid',cookie:'__Host-mecascope-particulier=stub'},body:{action,id:ids.research,coordonnees:withContact?contact:undefined}},res);
 return {...res,calls};
 }finally{globalThis.fetch=actualFetch}
}
test('first opening requires contact, forwards listed prices and links the buyer before redirect',async()=>{
 const absent=await execute({withContact:false});assert.equal(absent.code,400);
 assert.ok(!absent.calls.some(([p])=>p==='sessions'));
 for(const amount of [490,990])for(const group of [false,true]){
  const r=await execute({amount,group});assert.equal(r.data.checkout_url,'https://checkout.stripe.com/new');
  const [,body,headers]=r.calls.find(([p])=>p==='sessions');
  assert.equal(Number(body.get('line_items[0][price_data][unit_amount]')),amount);
  assert.equal(body.get('customer_email'),contact.email);
  assert.match(headers['Idempotency-Key'],new RegExp('-0-'+(amount+(group?300:0))+'-'));
 }
});
test('reuses open Stripe session and does not create a duplicate payment',async()=>{
 for(const group of [false,true]){
  const r=await execute({state:'open',group,action:'checkout-resume',withContact:false});
  assert.equal(r.data.checkout_url,open);assert.ok(!r.calls.some(([p])=>p==='sessions'));
 }
});
test('waits after success and refuses unrelated Stripe sessions without opening new ones',async()=>{
 const pending=await execute({state:'complete'});
 assert.equal(pending.data.confirmation_en_attente,true);
 assert.ok(!pending.calls.some(([p])=>p==='sessions'));
 const mismatch=await execute({state:'open',mismatched:true});
 assert.equal(mismatch.code,409);assert.ok(!mismatch.calls.some(([p])=>p==='sessions'));
});
test('renews only after Stripe reports an expired session',async()=>{
 const r=await execute({state:'expired',group:true});
 assert.equal(r.data.checkout_url,'https://checkout.stripe.com/new');
 const [,body,headers]=r.calls.find(([p])=>p==='sessions');
 assert.match(headers['Idempotency-Key'],/-1-790-/);
 assert.equal(body.get('line_items[1][price_data][unit_amount]'),'300');
});
