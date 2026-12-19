import test from 'node:test';
import assert from 'node:assert/strict';
import {memberCardKind} from '../vitrine/prestige/card-display.mjs';
import {publicMember} from '../vitrine/lib/prestige-member.mjs';
const m={user_id:'someone',status:'approved',pseudo:'Roadster',full_name:'Private Person',privilege_until:'2099-01-01'};
test('only active certified tiers display card artwork; the president is unique',()=>{
 assert.equal(memberCardKind(publicMember({...m,privilege_tier:'black_founder'})),'black');
 assert.equal(memberCardKind(publicMember({...m,privilege_tier:'gold'})),'gold');
 assert.equal(memberCardKind(publicMember({...m,privilege_tier:'gold',privilege_until:'2000-01-01'})),null);
 assert.equal(memberCardKind(publicMember({...m,privilege_tier:'classic'})),null);
 assert.equal(memberCardKind(publicMember({...m,user_id:'09eef6c5-c9c9-4dad-93ba-11b9185cb1a7',privilege_tier:'classic'})),'president');
 assert.equal(memberCardKind({demo:true,avatarTier:'gold'}),null);
 assert.equal(memberCardKind({pseudo:'Eric',avatarTier:'classic'}),null);
});
