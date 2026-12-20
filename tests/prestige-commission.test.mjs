import test from 'node:test';
import assert from 'node:assert/strict';
import {commissionRate,commissionEstimate,quoteFor} from '../vitrine/lib/concierge-catalog.mjs';
import {commissionRate as browserRate,commissionEstimate as browserEstimate} from '../vitrine/prestige/concierge-catalog.mjs';
import {dreamRate} from '../vitrine/lib/prestige-matching.mjs';
test('success fees by card, for either transaction context',()=>{
 for(const [tier,outside,network] of [['classic',6,5],['black',5,4],['black_founder',5,4],['gold',4,3],['gold_founder',4,3]]){
  assert.equal(commissionRate(tier,'outside'),outside);assert.equal(commissionRate(tier,'network'),network);
  assert.equal(browserRate(tier,'outside'),outside);assert.equal(browserEstimate(50000,tier,'network'),500*network);
  assert.equal(commissionEstimate(50000,tier,'outside'),500*outside);
  assert.equal(dreamRate(tier),network-1);
 }
});
test('estimates preserve cents and do not invent missing prices',()=>{
 assert.equal(commissionEstimate('12345.67','classic','outside'),740.74);
 for(const price of ['',null,undefined,-1,'inconnu',0,Infinity])assert.equal(commissionEstimate(price,'gold','network'),null);
});
test('concierge quote matches current card rates',()=>{
 for(const [tier,outside,network] of [['classic',6,5],['black',5,4],['gold',4,3]]){
  const m={status:'approved',privilege_tier:tier,privilege_until:'2099-01-01'};
  for(const scope of ['outside','network']){
   const q=quoteFor('sale',{amount:50000,scope},tier);
   assert.equal(q.commission.outside,outside);assert.equal(q.commission.network,network);
   assert.equal(q.commission.estimated,50000*(scope==='outside'?outside:network));
  }
 }
});
test('verified seller exclusivity is a fixed 1 percent and cannot be requested via form details',()=>{
 for(const tier of ['classic','black','gold']){
  const q=quoteFor('sale',{amount:100000,scope:'outside'},tier,{exclusiveSeller:true});
  assert.equal(q.commission.outside,1);assert.equal(q.commission.network,1);assert.equal(q.commission.estimated,100000);
  assert.equal(quoteFor('acquisition',{amount:100000,scope:'outside'},tier,{exclusiveSeller:true}).commission.outside,commissionRate(tier,'outside'));
  assert.equal(quoteFor('sale',{amount:100000,scope:'outside',exclusiveSeller:true},tier).commission.outside,commissionRate(tier,'outside'));
 }
});
