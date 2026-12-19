import test from 'node:test';
import assert from 'node:assert/strict';
import {confirmedAmount,paymentSummary,checkoutRequest} from '../vitrine/lib/prestige-billing.mjs';
test('only a final amount explicitly approved by the operator is payable',()=>{
 const q={status:'contacted',service_key:'home_clean',pricing:{net:7900}};
 assert.equal(confirmedAmount(q,{stage:'quote_ready',quote:{total:15000}}),null);
 assert.equal(confirmedAmount(q,{stage:'client_wait',quote:{total:15000}}),null);
 const w={stage:'client_wait',quote:{payment_confirmed:true,payment_amount:15000}};
 assert.equal(confirmedAmount(q,w),15000);assert.equal(confirmedAmount({...q,status:'closed'},w),null);assert.equal(confirmedAmount({...q,service_key:'wallet_open'},w),null);
 assert.equal(confirmedAmount(q,{...w,quote:{payment_confirmed:true,payment_amount:1}}),null);
});
test('public payment summary never exposes Stripe identifiers',()=>{
 assert.deepEqual(paymentSummary({id:'id',status:'paid',amount:15000,paid_at:'date',stripe_session:'secret',stripe_payment_intent:'secret'}),{id:'id',status:'paid',amount:15000,paidAt:'date'});
});
test('fail closed without live billing',async()=>{
 const saved=process.env.MECASCOPE_ENABLE_LIVE_BILLING;delete process.env.MECASCOPE_ENABLE_LIVE_BILLING;
 try{await assert.rejects(checkoutRequest(()=>{throw Error('must not fetch')},{},{confirm:true,amount:15000},false),/indisponible/)}finally{if(saved!==undefined)process.env.MECASCOPE_ENABLE_LIVE_BILLING=saved}
});
test('checkout uses the owned, confirmed amount, saved card consent and stable idempotency',async()=>{
 const originalFetch=globalThis.fetch, savedEnv={...process.env};let row=null,sessionRequests=0;
 process.env.MECASCOPE_ENABLE_LIVE_BILLING='true';process.env.STRIPE_SECRET_KEY='sk_live_mock_not_a_real_key';process.env.STRIPE_WEBHOOK_SECRET='mock';
 const u={id:'owner',email:'owner@example.invalid'},q={id:'request',owner_id:'owner',service_key:'home_clean',service:'Nettoyage',status:'contacted'};
 const db=async(t,query,method,body)=>{if(t==='concierge')return [q];if(t==='work')return [{stage:'client_wait',quote:{payment_confirmed:true,payment_amount:15000}}];if(t==='billing_customers')return [{stripe_customer:'cus_mock'}];if(t==='payments'){if(method==='POST')row={...body,attempt:'attempt-id',status:'pending',attempted_at:new Date().toISOString()};if(method==='PATCH')Object.assign(row,body);return row?[row]:[];}throw Error(t)};
 globalThis.fetch=async (url,options)=>{if(url.endsWith('/checkout/sessions')){sessionRequests++;const p=options.body;assert.equal(p.get('customer'),'cus_mock');assert.equal(p.get('line_items[0][price_data][unit_amount]'),'15000');assert.equal(p.get('saved_payment_method_options[payment_method_save]'),'enabled');assert.equal(p.has('payment_method_types'),false);assert.equal(options.headers['Idempotency-Key'],'prestige-payment-attempt-id');return Response.json({id:'cs_mock',url:'https://checkout.stripe.com/mock'})}if(url.endsWith('/checkout/sessions/cs_mock'))return Response.json({status:'open',url:'https://checkout.stripe.com/mock'});throw Error(url)};
 try{
  await assert.rejects(checkoutRequest(db,u,{id:q.id,amount:14999,confirm:true},false),/montant|devis/i);
  assert.equal(sessionRequests,0);
  assert.equal((await checkoutRequest(db,u,{id:q.id,amount:15000,confirm:true},false)).url,'https://checkout.stripe.com/mock');
  assert.equal((await checkoutRequest(db,u,{id:q.id,amount:15000,confirm:true},false)).url,'https://checkout.stripe.com/mock');assert.equal(sessionRequests,1);
 }finally{globalThis.fetch=originalFetch;for(const k of ['MECASCOPE_ENABLE_LIVE_BILLING','STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET']){if(savedEnv[k]===undefined)delete process.env[k];else process.env[k]=savedEnv[k]}}
});
