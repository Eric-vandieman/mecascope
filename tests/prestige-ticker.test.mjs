import assert from 'node:assert/strict';
import {Rotation,SPEED,HOUR,families} from '../vitrine/prestige/live-ticker.mjs';
import {categories,message,tickerMember,tickerAdmin} from '../vitrine/lib/prestige-ticker.mjs';
const event=id=>({id,kind:'member',created_at:new Date(0).toISOString()});
assert.equal(SPEED,34);assert.equal(Object.keys(categories).length,17);assert.equal(new Set(Object.values(families)).size,7);
const r=new Rotation();r.replace([event(1),event(2)]);assert.equal(r.next(0).id,1);assert.equal(r.next(1).id,2);assert.equal(r.next(2).id,1);r.replace([event(1),event(2),event(3)]);assert.equal(r.next(HOUR-1).id,3);assert.equal(r.retired.size,0);r.replace([event(1),event(2),event(3),event(4)]);assert.equal(r.next(HOUR+1).id,4);assert(r.retired.has(1));assert.notEqual(r.next(HOUR+2).id,1);
assert.equal(message({kind:'member',pseudo:null}),'Bienvenue à un nouveau membre du cercle');assert(!message({kind:'sale',brand:'VIN',model:'secret'}).includes('secret'));assert.equal(message({kind:'unrecognized'}),null);
let calls=0;const db=async()=>{calls++;return []};await assert.rejects(tickerMember(db,'uid',false,false,'ticker-live','GET',{},x=>x),{status:403});await assert.rejects(tickerMember(db,'uid',true,true,'ticker-live','GET',{},x=>x),{status:403});assert.equal(calls,0);await assert.rejects(tickerAdmin(db,'ticker-outcome','POST',{id:'fake',confirm:true,kind:'sale'}),{status:400});assert.equal(calls,0);
console.log('Ticker checks passed');
