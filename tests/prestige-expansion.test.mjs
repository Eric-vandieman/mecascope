import test from 'node:test';
import assert from 'node:assert/strict';
import {dreamMatch,dreamRate} from '../vitrine/lib/prestige-matching.mjs';
import {services,quoteFor,activeTier} from '../vitrine/lib/concierge-catalog.mjs';
const dream={owner_id:'a',status:'pending',details:{priority:'dream',brand:'Porsche',model:'911',version:'GT2',budget:'100000',match_eligible_since:'2026-12-01T10:00:00Z'}};
const car={owner_id:'b',status:'published',intent:'sale',published_at:'2026-12-19T10:00:00Z',first_sale_published_at:'2026-12-19T10:00:00Z',details:{brand:'Porsche',model:'911',version:'GT2',price:'90000'}};
test('dream bonus requires prior criteria, separate approved seller, compatible exact version and price',()=>{
 assert.equal(dreamMatch(dream,car),true);assert.equal(dreamMatch(dream,{...car,first_sale_published_at:'2026-11-30T00:00:00Z'}),false);assert.equal(dreamMatch({...dream,details:{...dream.details,match_eligible_since:'2026-12-20T00:00:00Z'}},car),false);assert.equal(dreamMatch(dream,{...car,owner_id:'a'}),false);assert.equal(dreamMatch(dream,{...car,details:{...car.details,version:'GT3'}}),false);assert.equal(dreamMatch(dream,{...car,details:{...car.details,price:'120000'}}),false);assert.equal(dreamRate('gold'),2);assert.equal(dreamRate('black'),3);
});
test('new services have quote terms without fictitious partner price',()=>{for(const id of ['gps','valet','closed_transport','financing','authenticity','experiences']){assert.ok(services.some(s=>s.id===id));assert.match(quoteFor(id).lines.join(' '),/Sur devis/)}assert.equal(activeTier({status:'approved',privilege_tier:'black',privilege_until:'2000-01-01'}),'classic')});
