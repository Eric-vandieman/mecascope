import test from 'node:test';
import assert from 'node:assert/strict';
import {readDeliveryEvidence as read, mergeDeliveryEvidence as merge} from '../vitrine/lib/auto-delivery-evidence.mjs';
test('port et prix de la pièce restent séparés',()=>{
 assert.deepEqual(read('Pièce : 129 €. Frais de port : 14,95 €. Expédié depuis la France.'),{
  amount:14.95,conflict:false,dispatchFrance:true,dispatchOutsideFrance:false});
 assert.equal(read('Pièce : 129 €').amount,null);
});
test('les conditions et contradictions laissent le port inconnu',()=>{
 assert.equal(read('Livraison offerte dès 150 €').amount,null);
 assert.equal(read('Livraison à partir de 9,90 €').amount,null);
 assert.equal(read('Livraison gratuite').amount,0);
 assert.equal(read('Port 12 € | livraison 30 €').amount,null);
 assert.equal(merge(read('Port 12 €'),read('Port 13 €')).amount,null);
});
test('livraison vers la France ou siège français ne prouvent pas un départ France',()=>{
 assert.equal(read('Société française. Livraison en France.').dispatchFrance,false);
 assert.equal(merge(read('Expédition depuis la France'),read('Expédié depuis la Belgique')).dispatchFrance,false);
});
test('une origine niée ou incertaine ne peut pas qualifier la France',()=>{
 assert.equal(read('Non expédié depuis la France.').dispatchFrance,false);
 assert.equal(read('Expédition depuis la France ou la Belgique.').dispatchFrance,false);
 assert.equal(read('Expédition directement depuis la France.').dispatchFrance,true);
});
