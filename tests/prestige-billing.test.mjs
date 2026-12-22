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
 const originalFetch=globalThis.fetch, savedEnv={...process.env};let row=null,sessionRequests=0,decision=null;
 process.env.MECASCOPE_ENABLE_LIVE_BILLING='true';process.env.STRIPE_SECRET_KEY='sk_live_mock_not_a_real_key';process.env.STRIPE_WEBHOOK_SECRET='mock';
 const u={id:'owner',email:'owner@example.invalid'},q={id:'request',owner_id:'owner',service_key:'home_clean',service:'Nettoyage',status:'contacted'};
 const db=async(t,query,method,body)=>{if(t==='concierge')return [q];if(t==='work')return [{stage:'client_wait',quote:{payment_confirmed:true,payment_amount:15000}}];if(t==='admin_documents')return [{id:'quote',member_decision:decision,payload:{lines:[{qty:1,cents:12500,vat:2000}]}}];if(t==='billing_customers')return [{stripe_customer:'cus_mock'}];if(t==='payments'){if(method==='POST')row={...body,attempt:'attempt-id',status:'pending',attempted_at:new Date().toISOString()};if(method==='PATCH')Object.assign(row,body);return row?[row]:[];}throw Error(t)};
 globalThis.fetch=async (url,options)=>{if(url.endsWith('/checkout/sessions')){sessionRequests++;const p=options.body;assert.equal(p.get('customer'),'cus_mock');assert.equal(p.get('line_items[0][price_data][unit_amount]'),'15000');assert.equal(p.get('saved_payment_method_options[payment_method_save]'),'enabled');assert.equal(p.has('payment_method_types'),false);assert.equal(options.headers['Idempotency-Key'],'prestige-payment-attempt-id');return Response.json({id:'cs_mock',url:'https://checkout.stripe.com/mock'})}if(url.endsWith('/checkout/sessions/cs_mock'))return Response.json({status:'open',url:'https://checkout.stripe.com/mock'});throw Error(url)};
 try{
  await assert.rejects(checkoutRequest(db,u,{id:q.id,amount:15000,confirm:true},false),/acceptez/i);assert.equal(sessionRequests,0);assert.equal(row,null);decision='refused';await assert.rejects(checkoutRequest(db,u,{id:q.id,amount:15000,confirm:true},false),/acceptez/i);assert.equal(sessionRequests,0);decision='accepted';
  await assert.rejects(checkoutRequest(db,u,{id:q.id,amount:14999,confirm:true},false),/montant|devis/i);
  assert.equal(sessionRequests,0);
  assert.equal((await checkoutRequest(db,u,{id:q.id,amount:15000,confirm:true},false)).url,'https://checkout.stripe.com/mock');
  assert.equal((await checkoutRequest(db,u,{id:q.id,amount:15000,confirm:true},false)).url,'https://checkout.stripe.com/mock');assert.equal(sessionRequests,1);
 }finally{globalThis.fetch=originalFetch;for(const k of ['MECASCOPE_ENABLE_LIVE_BILLING','STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET']){if(savedEnv[k]===undefined)delete process.env[k];else process.env[k]=savedEnv[k]}}
});

test('member sees only confirmed quote description, not internal costs or margin',async()=>{
 const {billingView}=await import('../vitrine/lib/prestige-billing.mjs');
 const requests=[{id:'a',status:'contacted',service_key:'home_clean'},{id:'b',status:'contacted',service_key:'home_clean'}];
 const db=async(t)=>['payments','admin_documents'].includes(t)?[]:[{id:'a',stage:'client_wait',quote:{payment_confirmed:true,payment_amount:15000,client_description:'Lavage complet',providerCents:10000,netFee:5000},note:'privé'},{id:'b',stage:'quote_ready',quote:{client_description:'Brouillon'}}];
 const [a,b]=await billingView(db,'owner',requests);
 assert.equal(a.payableAmount,15000);assert.equal(a.quoteDescription,'Lavage complet');assert.equal(a.quote,undefined);assert.equal(a.note,undefined);
 assert.equal(b.payableAmount,null);assert.equal(b.quoteDescription,null);
});

test('webhook only marks matching paid Checkout, rejects wrong amount or customer, preserves paid status on repeated events',async()=>{
 const {handlePrestigeBilling}=await import('../vitrine/lib/prestige-billing.mjs');
 const old=globalThis.fetch;let patches=0,row={id:'req',owner_id:'owner',attempt:'attempt',amount:15000,stripe_session:'cs_ok',status:'pending'};
 globalThis.fetch=async(url,opt)=>{if(url.includes('billing_customers'))return Response.json([{stripe_customer:'cus_ok'}]);if(url.includes('payments')){if(opt.method==='PATCH'&&['pending','failed'].includes(row.status)){Object.assign(row,JSON.parse(opt.body));patches++}return Response.json([row])}throw Error(url)};
 const payload={id:'cs_ok',mode:'payment',currency:'eur',amount_total:15000,customer:'cus_ok',payment_status:'paid',payment_intent:'pi_ok',metadata:{prestige_payment:'req',prestige_attempt:'attempt'}};
 const send=async(o,type='checkout.session.completed')=>{let code;const res={status(n){code=n;return this},json(){return this}};assert.equal(await handlePrestigeBilling({type,created:1797760000,data:{object:o}},res,{url:'https://mock.invalid',admin:'mock',key:'mock'}),true);return code};
 try{assert.equal(await send({...payload,amount_total:100}),503);assert.equal(await send({...payload,customer:'cus_other'}),503);assert.equal(await send({...payload,payment_status:'unpaid'}),200);assert.equal(patches,0);assert.equal(await send(payload),200);assert.equal(row.status,'paid');assert.equal(patches,1);assert.equal(await send(payload),200);assert.equal(await send(payload,'checkout.session.async_payment_failed'),200);assert.equal(patches,1);assert.equal(row.status,'paid')}finally{globalThis.fetch=old}
});

test('quote TTC is computed from HT and VAT; rejects missing, invalid or mismatched quotes',async()=>{const {documentTotal,assertAcceptedQuote}=await import('../vitrine/lib/prestige-billing.mjs');const doc={member_decision:'accepted',payload:{lines:[{qty:2,cents:10000,vat:2000}]}};assert.equal(documentTotal(doc),24000);assert.equal(assertAcceptedQuote(doc,24000),true);assert.throws(()=>assertAcceptedQuote(doc,23999),/acceptez/i);assert.throws(()=>assertAcceptedQuote(null,24000),/acceptez/i);assert.equal(documentTotal({payload:{lines:[{qty:1,cents:-1,vat:2000}]}}),null);});
