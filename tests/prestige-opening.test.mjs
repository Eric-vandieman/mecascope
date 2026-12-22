import test from 'node:test';
import assert from 'node:assert/strict';
import {opening,countdown,isBeforeOpening,OPENING_LABEL} from '../vitrine/prestige/opening.mjs';
test('Prestige opens on January 6 at 18:00 Paris time (17:00 UTC)',()=>{
 assert.equal(new Date(opening).toISOString(),'2027-01-06T17:00:00.000Z');
 assert.equal(OPENING_LABEL,'6 janvier 2027 à 18 h');
 assert.equal(isBeforeOpening(Date.parse('2027-01-01T00:00:00+01:00')),true);
 assert.equal(isBeforeOpening(opening-1),true);
 assert.equal(isBeforeOpening(opening),false);
 assert.equal(isBeforeOpening(opening+1),false);
 assert.deepEqual(countdown(opening-86400000-3600000-60000-1000),[1,1,1,1]);
 assert.deepEqual(countdown(opening-1),[0,0,0,1]);
 assert.deepEqual(countdown(opening),[0,0,0,0]);
 assert.deepEqual(countdown(opening+1000),[0,0,0,0]);
});
