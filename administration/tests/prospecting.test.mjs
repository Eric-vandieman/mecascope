import test from 'node:test';
import assert from 'node:assert/strict';
import {candidate} from '../lib/prospecting.mjs';
const now=Date.parse('2026-12-15T17:00:00Z');
const x={url:'https://forum.example.fr/posts/123?utm_source=a',title:'Je recherche une voiture BMW',content:'Budget 15 000 €',published_date:'2026-12-15T16:30:00Z'};
test('dated purchase request, canonical URL',()=>{const r=candidate(x,now);assert.equal(r.url,'https://forum.example.fr/posts/123');assert.equal(r.budget,'15 000 €');});
test('reject old, ambiguous, sale and disallowed domains',()=>{for(const patch of [{published_date:'2026-12-14T16:30:00Z'},{published_date:'2026-12-15'},{title:'À vendre BMW'},{url:'https://www.leboncoin.fr/ad/123'},{url:'https://www.facebook.com/groups/123/'},{url:'https://interencheres.com/lot/123'},{published_date:'2026-12-15T18:00:00Z'}])assert.equal(candidate({...x,...patch},now),null);});
test('direct public group post URL only',()=>assert.ok(candidate({...x,url:'https://www.facebook.com/groups/123/posts/456/'},now)));

test('Tavily RFC 1123 date',()=>assert.ok(candidate({...x,published_date:'Tue, 15 Dec 2026 16:30:00 GMT'},now)));
