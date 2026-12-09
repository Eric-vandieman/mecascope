import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import dossierAPI from '../api/unitaire.mjs';
import stripeWebhook from '../api/stripe-live-webhook.mjs';
import {modeDirect,serviceDirect,debutApresRetractation} from '../lib/paiement-devis-humain.mjs';

const id='41304801-003a-4f73-bba2-ac3a8b7b76b5',token='a'.repeat(64),sessionId='cs_live_neverreal';
const metadata={service:serviceDirect,dossier_id:id,devis_version:'2'};
const env={SUPABASE_URL:'https://test-db.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake-role',SUPABASE_PUBLISHABLE_KEY:'fake-public',
 STRIPE_SECRET_KEY:'sk_live_fake_never_called',STRIPE_WEBHOOK_SECRET:'fake-secret',RESEND_API_KEY:'fake',MECASCOPE_MAIL_FROM:'Mécascope <contact@example.com>',MECASCOPE_ENABLE_LIVE_BILLING:'true'};
const makeRes=()=>{
 const output={status:200,body:null};
 return [output,{setHeader(){},status(n){output.status=n;return this;},json(x){output.body=x;},end(){}}];
};
const sameOrigin={host:'mecascope.test',origin:'https://mecascope.test'};
const Q=(v,code=200)=>Response.json(v,{status:code});
function setup(t,overrides={}){
 const row={id,mode_paiement:modeDirect,devis_version:2,statut:'devis_envoye',devis_decision:'en_attente',options_paiement_avance:true,
  offre:'ciblee',email:'mock@example.com',reference:'MECA-TEST',devis_total_personnalise_centimes:3990,details:{budget:'100'},...overrides};
 const stripe={id:sessionId,livemode:true,mode:'payment',metadata,client_reference_id:id,amount_total:3990,currency:'eur',status:'open',payment_status:'unpaid',url:'https://checkout.stripe.com/c/pay/neverreal'};
 const refund={id:'re_neverreal',status:'pending',amount:3990,currency:'eur',payment_intent:'pi_neverreal'};
 const calls=[];
 const previous=Object.fromEntries(Object.keys(env).map(x=>[x,process.env[x]]));Object.assign(process.env,env);
 t.after(()=>{for(const [k,v] of Object.entries(previous))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 t.mock.method(globalThis,'fetch',async(u,o={})=>{
  const parsed=new URL(u);calls.push({parsed,...o});
  if(parsed.host==='api.stripe.com'){
   if(parsed.pathname.startsWith('/v1/refunds'))return Q(refund);
   return Q(stripe);
  }
  assert.equal(parsed.host,'test-db.invalid');
  if(parsed.pathname==='/auth/v1/user')return Q({id,email_confirmed_at:'confirmed'});
  if(parsed.pathname.endsWith('/meca_admins'))return Q([{user_id:id}]);
  assert.match(parsed.pathname,/meca_demandes_unitaires$/);
  for(const name of ['initial_session','initial_paid_at','devis_version','statut','devis_decision','mode_paiement']){
   const rule=parsed.searchParams.get(name);if(!rule)continue;
   if(rule==='is.null'&&row[name]!=null||rule.startsWith('eq.')&&String(row[name])!==rule.slice(3))return Q([]);
  }
  if(o.method==='PATCH')Object.assign(row,JSON.parse(o.body));
  return Q([row]);
 });
 return {row,stripe,refund,calls,async invoke(action,body={},admin=false){
  const [out,res]=makeRes();
  await dossierAPI({method:'POST',headers:{...sameOrigin,...(admin?{authorization:'Bearer test-admin'}:{})},body:{action,id,token,...body}},res);
  return out;
 },async webhook(valid=true){
  const [out,res]=makeRes(),rawBody=JSON.stringify({livemode:true,type:'checkout.session.completed',data:{object:{id:sessionId,metadata}}});
  const timestamp=Math.floor(Date.now()/1000);
  const mac=createHmac('sha256',env.STRIPE_WEBHOOK_SECRET).update(timestamp+'.'+rawBody).digest('hex');
  await stripeWebhook({method:'POST',rawBody,headers:{'stripe-signature':'t='+timestamp+',v1='+(valid?mac:'0'.repeat(64))}},res);
  return out;
 }};
}
test('real entry point: only matching accepted quote can open direct card checkout; only signed paid session starts research',async t=>{
 const x=setup(t);
 assert.equal((await x.invoke('checkout',{stage:'initial'})).status,409);
 assert.equal((await x.invoke('decision',{choice:'accepter',acceptLegal:true,montantCentimes:1,express:'',reservation:false})).status,400);
 assert.equal((await x.invoke('decision',{choice:'accepter',acceptLegal:true,montantCentimes:3990,express:'24h',reservation:false})).status,400);
 assert.equal((await x.invoke('decision',{choice:'accepter',acceptLegal:true,demarrageAnticipe:true,retractationReconnue:true,montantCentimes:3990,express:'',reservation:false})).status,200);
 assert.equal(x.row.initial_paid_at,undefined);
 assert.equal((await x.invoke('checkout',{stage:'initial'})).body.checkoutUrl,x.stripe.url);
 assert.equal(x.row.initial_session,sessionId);
 assert.equal((await x.invoke('checkout',{stage:'initial'})).body.checkoutUrl,x.stripe.url);
 const stripePosts=x.calls.filter(c=>c.parsed.host==='api.stripe.com'&&c.method==='POST');
 assert.equal(stripePosts.length,1);
 const fields=new URLSearchParams(stripePosts[0].body);
 assert.equal(fields.get('line_items[0][price_data][unit_amount]'),'3990');
 assert.equal(fields.get('payment_intent_data[capture_method]'),null);
 assert.equal(fields.get('invoice_creation[enabled]'),'true');
 assert.equal((await x.webhook(false)).status,400);
 Object.assign(x.stripe,{status:'complete'});
 assert.equal((await x.webhook()).body.pending,true);
 assert.equal(x.row.initial_paid_at,undefined);
 Object.assign(x.stripe,{payment_status:'paid',payment_intent:'pi_neverreal',amount_total:3991});
 assert.equal((await x.webhook()).status,503);
 x.stripe.amount_total=3990;
 assert.equal((await x.webhook()).status,200);
 assert.equal(x.row.statut,'acompte_paye');
 const paid=x.row.initial_paid_at;
 assert.ok(paid);assert.equal(x.row.recherche_debut_le,paid);
 assert.equal((await x.webhook()).status,200);
 assert.equal(x.row.initial_paid_at,paid);
 assert.equal((await x.invoke('checkout',{stage:'initial'})).status,409);
});
test('documented admin failure requires explicit authorization and reconciles a pending full refund without repeating it',async t=>{
 const x=setup(t,{devis_decision:'accepte',initial_session:sessionId,initial_paid_at:'already paid',statut:'acompte_paye'});
 Object.assign(x.stripe,{status:'complete',payment_status:'paid',payment_intent:'pi_neverreal'});
 const body={raisonEchec:'Aucune pièce conforme dans le délai convenu.',confirmerRemboursement:true};
 assert.equal((await x.invoke('admin-fail',body)).status,403);
 assert.equal((await x.invoke('admin-fail',{},true)).status,400);
 const pending=await x.invoke('admin-fail',body,true);
 assert.equal(pending.status,202);assert.equal(pending.body.pending,true);assert.equal(x.row.statut,'acompte_paye');
 x.refund.status='succeeded';
 assert.equal((await x.invoke('admin-fail',body,true)).status,200);
 assert.equal(x.row.statut,'echec');assert.ok(x.row.details._meca_devis_rembourse_le);
 assert.equal(x.calls.filter(c=>c.parsed.pathname==='/v1/refunds'&&c.method==='POST').length,1);
 assert.equal((await x.invoke('admin-fail',body,true)).body.already,true);
});
test('old issued hold still creates manual authorization, not a direct payment',async t=>{
 const x=setup(t,{mode_paiement:'empreinte',devis_decision:'accepte'});
 const result=await x.invoke('checkout',{stage:'initial'});
 assert.equal(result.body.mode,'empreinte');
 const stripePost=x.calls.find(c=>c.parsed.host==='api.stripe.com'&&c.method==='POST');
 assert.equal(new URLSearchParams(stripePost.body).get('payment_intent_data[capture_method]'),'manual');
});

test('unselected early execution still allows payment, never starts research before deadline',async t=>{
 const x=setup(t);
 const accepted={choice:'accepter',acceptLegal:true,montantCentimes:3990,express:'',reservation:false};
 assert.equal((await x.invoke('decision',{...accepted,demarrageAnticipe:true,retractationReconnue:false})).status,400);
 assert.equal((await x.invoke('decision',{...accepted,demarrageAnticipe:false,retractationReconnue:false})).status,200);
 assert.equal(x.row.details._meca_devis_execution_anticipee,false);
 assert.equal((await x.invoke('checkout',{stage:'initial'})).status,200);
 Object.assign(x.stripe,{status:'complete',payment_status:'paid',payment_intent:'pi_neverreal'});
 assert.equal((await x.webhook()).status,200);
 assert.equal(x.row.recherche_debut_le,null);
 assert.ok(Date.parse(x.row.details._meca_devis_debut_prevu_le)>Date.now()+13*86400000);
 assert.equal(debutApresRetractation('2026-12-11T12:00:00Z'),'2026-12-28T23:00:00.000Z');
 assert.equal(debutApresRetractation('2026-03-15T12:00:00Z'),'2026-03-30T22:00:00.000Z');
});
