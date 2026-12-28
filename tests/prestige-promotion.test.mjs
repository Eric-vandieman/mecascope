import test from 'node:test';
import assert from 'node:assert/strict';
import {promotionState,updatePromotion,PROMOTION_END} from '../vitrine/prestige-promotion.mjs';
import {opening} from '../vitrine/prestige/opening.mjs';
test('the inauguration and temporary home CTA have independent Paris-time deadlines',()=>{
 assert.equal(new Date(PROMOTION_END).toISOString(),'2027-01-06T23:00:00.000Z');
 assert.deepEqual(promotionState(opening-1),{beforeOpening:true,showRegistration:true});
 assert.deepEqual(promotionState(opening),{beforeOpening:false,showRegistration:true});
 assert.deepEqual(promotionState(PROMOTION_END-1),{beforeOpening:false,showRegistration:true});
 assert.deepEqual(promotionState(PROMOTION_END),{beforeOpening:false,showRegistration:false});
 const registration={hidden:false},inspection={hidden:true};
 const doc={getElementById:id=>({'meca-home-prestige-cta':registration,'meca-home-inspection-cta':inspection})[id]};
 updatePromotion(doc,PROMOTION_END-1);assert.equal(registration.hidden,false);assert.equal(inspection.hidden,true);
 updatePromotion(doc,PROMOTION_END);assert.equal(registration.hidden,true);assert.equal(inspection.hidden,false);
});
