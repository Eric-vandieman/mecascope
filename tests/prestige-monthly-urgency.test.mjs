import test from 'node:test';
import assert from 'node:assert/strict';
import {termEnd,monthlyCheckoutFields,handleMonthly} from '../vitrine/lib/prestige-billing.mjs';
import {manualConciergeQuote,partnerQuote} from '../vitrine/lib/concierge-catalog.mjs';
test('monthly pricing is recurring EUR and term is exactly twelve months',()=>{
 for(const [tier,amount] of [['black_founder',4900],['black',6900],['gold_founder',9900],['gold',11900]]){const f=monthlyCheckoutFields({id:'m',attempt:'a',tier,amount},'cus_test');assert.equal(f.mode,'subscription');assert.equal(f['line_items[0][price_data][unit_amount]'],String(amount));assert.equal(f['line_items[0][price_data][recurring][interval]'],'month');}
 assert.equal(new Date(termEnd(Date.parse('2028-02-29T12:00:00Z')/1000)*1000).toISOString(),'2029-02-28T12:00:00.000Z');
});
test('urgent premium is added on top of current member discount; external expense is not discounted',()=>{
 for(const [tier,total] of [['classic',35000],['black',34000],['gold',33000]])assert.equal(manualConciergeQuote(10000,tier,true,20000).total,total);
 assert.equal(partnerQuote(20000,25,'gold',true).total,29000);
});
test('monthly paid invoice activates only matching subscription; failed payment and incorrect amount do not activate',async()=>{
 const original=globalThis.fetch,anchor=Date.parse('2026-12-20T12:00Z')/1000,period=Date.parse('2027-01-20T12:00Z')/1000;
 const row={id:'m',owner_id:'u',tier:'black_founder',amount:4900,attempt:'a',status:'pending'},sub={id:'sub_x',customer:'cus_x',status:'active',billing_cycle_anchor:anchor,metadata:{prestige_monthly:'m',prestige_attempt:'a'},items:{data:[{id:'si_x',quantity:1,price:{unit_amount:4900,currency:'eur',recurring:{interval:'month',interval_count:1}}}]}};
 let calls=0;globalThis.fetch=async(url,opt)=>{assert.match(url,/subscriptions\/sub_x$/);if(opt.method==='POST'){assert.equal(opt.body.get('cancel_at'),String(termEnd(anchor)));sub.cancel_at=termEnd(anchor);}return Response.json(sub)};
 const db=async(t,q,method,body)=>{if(t==='monthly'){if(method==='PATCH')Object.assign(row,body);return [row]}if(t==='billing_customers')return [{stripe_customer:'cus_x'}];if(t==='rpc/meca_prestige_monthly_paid'){calls++;assert.equal(body.p_amount,4900);assert.equal(body.p_period_end,new Date(period*1000).toISOString());return null}throw Error(t)};
 const invoice={id:'in_x',subscription:'sub_x',customer:'cus_x',currency:'eur',status:'paid',amount_paid:4900,billing_reason:'subscription_create',lines:{data:[{amount:4900,subscription_item:'si_x',period:{end:period}}]}};
 const send=(type,o)=>handleMonthly({type,created:anchor,data:{object:o}},db,'mock');
 try{await send('invoice.payment_failed',invoice);assert.equal(calls,0);assert.equal(row.status,'past_due');await assert.rejects(send('invoice.paid',{...invoice,amount_paid:1}),/amount mismatch/);assert.equal(calls,0);await send('invoice.paid',invoice);assert.equal(calls,1);}finally{globalThis.fetch=original}
});
