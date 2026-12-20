import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {quoteFor,partnerQuote} from '../vitrine/lib/concierge-catalog.mjs';
test('Black gets 10%, Gold 20%, never on provider expense or commissions',()=>{
 for(const [tier,discount] of [['classic',0],['black',10],['black_founder',10],['gold',20],['gold_founder',20]]){
  const q=partnerQuote(10000,20,tier);assert.equal(q.providerCents,10000);assert.equal(q.discount,discount);assert.equal(q.total,10000+2000*(100-discount)/100);
  assert.equal(quoteFor('history',{},tier).net,4900*(100-discount)/100);
  assert.equal(quoteFor('sale',{},tier).commission.outside,tier.startsWith('gold')?4:tier.startsWith('black')?5:6);
 }
});
test('client and API catalog copies agree',()=>assert.equal(readFileSync('vitrine/lib/concierge-catalog.mjs','utf8'),readFileSync('vitrine/prestige/concierge-catalog.mjs','utf8')));
test('membership and push routes are gated, device scope separate',()=>{
 const api=readFileSync('vitrine/lib/prestige.mjs','utf8'),migration=readFileSync('supabase/migrations/20261220113000_prestige_adhesion_push.sql','utf8'),club=readFileSync('vitrine/prestige/club.js','utf8');
 assert.match(api,/membership-quote.*!approved\|\|isPresident\(m\)\|\|!stripeReady/);
 assert.match(migration,/after update of status on public.meca_prestige_payments/);
 assert.match(migration,/new.status='paid'/);assert.match(migration,/new.status='refunded'/);
 assert.match(club,/scope:'\/prestige\//);assert.match(migration,/prestige=\(n.event_type like 'prestige_%'\)/);
 assert.match(club,/Notification.requestPermission/);
});
