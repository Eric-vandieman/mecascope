import test from 'node:test';
import assert from 'node:assert/strict';
import {activeTier,coveredTier,commissionRate,manualConciergeQuote,partnerQuote,quoteFor} from '../vitrine/lib/concierge-catalog.mjs';
import {publicMember} from '../vitrine/lib/prestige-member.mjs';
import {memberCardKind} from '../vitrine/prestige/card-display.mjs';
import {monthlyCheckoutFields,checkoutMonthly,billingView} from '../vitrine/lib/prestige-billing.mjs';
test('VIP status and diamond avatar require a current paid privilege',()=>{
 const m={user_id:'vip',pseudo:'Roadster',full_name:'Private Person',status:'approved',privilege_tier:'vip_founder',privilege_until:'2099-01-01'};
 assert.equal(activeTier(m),'vip_founder');assert.equal(publicMember(m).avatarTier,'vip');assert.equal(memberCardKind(publicMember(m)),'vip');
 assert.equal(memberCardKind(publicMember({...m,privilege_until:'2000-01-01'})),null);
 assert.equal(activeTier({...m,status:'pending'}),'classic');
});
test('only covered vehicles receive zero concierge charges and zero urgency; commissions preserved',()=>{
 for(const t of ['vip','vip_founder']){
  assert.equal(coveredTier(t,'a',['a','b','c']),t);assert.equal(coveredTier(t,'d',['a','b','c']),'gold');assert.equal(coveredTier(t,undefined,['a','b','c']),'gold');
  const q=manualConciergeQuote(10000,t,true,20000);assert.equal(q.total,20000);assert.equal(q.discount,100);assert.equal(q.urgentFee,0);assert.equal(q.netFee,0);
  assert.equal(manualConciergeQuote(10000,t,true).total,0);
  assert.equal(partnerQuote(20000,25,t,true).total,20000);assert.equal(commissionRate(t,'outside'),2);assert.equal(commissionRate(t,'network'),2);
  assert.equal(quoteFor('admin',{urgent:'yes'},t).total,0);
  assert.equal(manualConciergeQuote(10000,coveredTier(t,'d',['a']),true,20000).total,33000);
 }
});
test('VIP Checkout uses the correct subscription prices and sends covered IDs to server reservation RPC',async()=>{
 for(const [tier,amount] of [['vip_founder',39900],['vip',49900]]){const f=monthlyCheckoutFields({id:'m',attempt:'a',tier,amount},'cus_test');assert.equal(f.mode,'subscription');assert.equal(f['line_items[0][price_data][unit_amount]'],String(amount));assert.match(f['line_items[0][price_data][product_data][name]'],/VIP/);}
 const oldEnv={...process.env},oldFetch=globalThis.fetch;process.env.MECASCOPE_ENABLE_LIVE_BILLING='true';process.env.STRIPE_SECRET_KEY='sk_live_mock';process.env.STRIPE_WEBHOOK_SECRET='mock';
 const row={id:'m',owner_id:'u',tier:'vip_founder',amount:39900,status:'pending',attempt:'a',attempted_at:new Date().toISOString()};
 const db=async(t,q,method,body)=>{if(t==='rpc/meca_prestige_vip_quote'){assert.deepEqual(body,{p_uid:'u',p_amount:39900,p_vehicles:['a','b','c']});return {id:'m'}}if(t==='monthly')return [row];if(t==='billing_customers')return [{stripe_customer:'cus_test'}];throw Error(t)};
 globalThis.fetch=async(url,opt)=>{assert.match(url,/checkout\/sessions$/);assert.equal(opt.body.get('line_items[0][price_data][unit_amount]'),'39900');return Response.json({id:'cs_test',url:'https://checkout.stripe.com/mock'})};
 try{assert.equal((await checkoutMonthly(db,{id:'u'},{tier:'vip',amount:39900,vehicleIds:['a','b','c'],confirm:true})).url,'https://checkout.stripe.com/mock');}finally{globalThis.fetch=oldFetch;for(const k of ['MECASCOPE_ENABLE_LIVE_BILLING','STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET']){if(oldEnv[k]===undefined)delete process.env[k];else process.env[k]=oldEnv[k];}}
});
test('a zero EUR confirmed VIP quote is included and not payable by Stripe',async()=>{
 const [v]=await billingView(async t=>t==='payments'?[]:[{id:'a',stage:'client_wait',quote:{payment_confirmed:true,payment_amount:0,tier:'vip',client_description:'Organisation entretien'}}],'u',[{id:'a',status:'contacted',service_key:'home_clean'}]);
 assert.equal(v.included,true);assert.equal(v.payableAmount,null);assert.equal(v.quoteDescription,'Organisation entretien');
});

test('VIP transactions retain 2% even for vehicles outside the included concierge coverage',()=>{
 for(const t of ['vip','vip_founder']) for(const scope of ['outside','network']){
  const q=quoteFor('acquisition',{amount:100000,scope},coveredTier(t,'outside',['a']),{commissionTier:t});
  assert.equal(q.discount,20);assert.equal(q.commission.estimated,200000);assert.equal(q.commission.outside,2);assert.equal(q.commission.network,2);
  assert.equal(quoteFor('sale',{amount:100000,scope},t,{exclusiveSeller:true}).commission.estimated,100000);
 }
});
