import test from 'node:test';
import assert from 'node:assert/strict';
import {offerVisible,marketVisible,isExternal,externalDetails,contactReason,validPrice,validCountry} from '../vitrine/lib/prestige-offmarket.mjs';
const now=Date.parse('2026-12-20T12:00:00Z'),owner='seller',classic={user_id:'buyer',status:'approved',privilege_tier:'classic'},black={...classic,privilege_tier:'black',privilege_until:'2027-01-01'},president={user_id:'09eef6c5-c9c9-4dad-93ba-11b9185cb1a7',status:'approved'},offer=(intent,hours,status='published')=>({intent,owner_id:owner,status,published_at:new Date(now-hours*3600000).toISOString()});
test('off-market displays exclusively published sale or considering offerings, not collection',()=>{
 for(const intent of ['sale','considering']){assert.equal(offerVisible(offer(intent,49),classic,{},'buyer',now),true);assert.equal(offerVisible(offer(intent,47),classic,{},'buyer',now),false);assert.equal(offerVisible(offer(intent,1),black,{},'buyer',now),true);assert.equal(offerVisible(offer(intent,1),president,{},president.user_id,now),true);assert.equal(offerVisible(offer(intent,200,'draft'),classic,{},'buyer',now),false);assert.equal(offerVisible(offer(intent,95),null,{buyer:true},'guest',now),false);assert.equal(offerVisible(offer(intent,96),null,{buyer:true},'guest',now),true)}
 assert.equal(offerVisible(offer('collection',200),black,{},'buyer',now),false);
 assert.equal(marketVisible(offer('collection',200),classic,{},'buyer',now),true);
 assert.equal(offerVisible(offer('sale',200),{...classic,status:'suspended'},{buyer:true},'buyer',now),false);
});
test('external inventory is marked explicitly, requires owner role server-side, hosted source not projected by public fields',()=>{
 const d=externalDetails({brand:'Porsche',private_source:'https://private.example'});assert.equal(isExternal({details:d}),true);assert.equal(isExternal({details:{brand:'Porsche'}}),false);assert.equal(validPrice('100000'),true);assert.equal(validPrice('0'),false);assert.equal(validCountry('France'),true);assert.equal(validCountry(''),false);
});
test('off-market inquiry types are explicit for the administrator',()=>{
 assert.match(contactReason({kind:'negotiation',reason:'Offre 85000 EUR'}),/^Négociation du prix/);
 assert.match(contactReason({kind:'information',reason:'historique'}),/^Demande de renseignements/);
 assert.match(contactReason({kind:'interest'}),/^Intérêt pour le véhicule/);
});

test('legacy published Porsche goes to Selection Prestige; unverified exclusivity is never shown or discounted',async()=>{
 const {marketSection,distributionDetails,exclusivityVerified,sellerCommission}=await import('../vitrine/lib/prestige-offmarket.mjs');
 const legacy={...offer('sale',200),details:{brand:'Porsche',model:'911',market_origin:'external'}};
 assert.equal(marketSection(legacy),'selection');
 const pending={...legacy,details:distributionDetails({...legacy.details,market_exclusive_verified_at:'2026-12-19'},'exclusive')};
 assert.equal(marketSection(pending),null);assert.equal(offerVisible(pending,president,{},president.user_id,now),false);assert.equal(sellerCommission(pending,'classic','outside'),6);
 const confirmed={...pending,details:{...pending.details,market_exclusive_verified_at:'2026-12-20'}};
 assert.equal(exclusivityVerified(confirmed),true);assert.equal(marketSection(confirmed),'exclusive');assert.equal(sellerCommission(confirmed,'gold','network'),1);
 assert.equal(offerVisible(confirmed,classic,{},'buyer',now),true);
 assert.equal(marketSection({...confirmed,details:distributionDetails(confirmed.details,'selection',{preserve:true})}),'selection');
 assert.equal(distributionDetails(confirmed.details,'selection').market_exclusive_verified_at,undefined);
 assert.ok(distributionDetails(confirmed.details,'exclusive',{preserve:true}).market_exclusive_verified_at);
});
test('buyers never see verified exclusive inventory regardless of publication age',()=>{
 const c={...offer('sale',1000),details:{market_distribution:'exclusive',market_exclusive_verified_at:'2026-12-19'}};
 for(const m of [null,{status:'pending'},{status:'rejected'},{status:'suspended'}]){assert.equal(offerVisible(c,m,{buyer:true},'guest',now),false);assert.equal(marketVisible(c,m,{buyer:true},'guest',now),false);}
 assert.equal(offerVisible(c,classic,{},'buyer',now),true);
 assert.equal(offerVisible({...c,details:{market_distribution:'selection'}},null,{buyer:true},'guest',now),true);
});
