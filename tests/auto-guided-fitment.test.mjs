import test from 'node:test';
import assert from 'node:assert/strict';
import '../vitrine/auto-refinement.js';
import {alternativePartQuery,gearboxEvidence,wrongDocumentedSide} from '../vitrine/lib/auto-search-fitment.mjs';
import {partRelationship} from '../vitrine/lib/auto-part-terms.mjs';
import {searchReference} from '../vitrine/lib/auto-france-sources.mjs';
const m=globalThis.MecaRefinement;
test('un seul renseignement ciblé, et aucun détail inventé quand la référence est déjà connue',()=>{
 const box={part:'Boîte de vitesses automatique'};
 assert.equal(m.choose(box).field,'gearbox_ref');
 assert.deepEqual(m.patch(box,m.choose(box),'eyj'),{field:'gearbox_ref',value:'EYJ'});
 const lamp={part:'Phare avant'};
 assert.equal(m.choose(lamp).field,'side');
 assert.deepEqual(m.patch(lamp,m.choose(lamp),'Droite'),{field:'part',value:'Phare avant droite'});
 const seal={part:'Segment racleur de relevage'};
 assert.equal(m.choose(seal).field,'dimension');
 assert.deepEqual(m.patch(seal,m.choose(seal),'90'),{field:'part',value:'Segment racleur de relevage 90 mm'});
 assert.equal(m.choose({...seal,ref:'9876543210'}),null);
 assert.ok(m.patch({part:'Phare gauche'},m.choose({part:'Phare gauche'}),'VF1ABCD2345678901').error);
});
test('les synonymes internationaux gardent la pièce et le bon côté',()=>{
 const c={part:'Compresseur de climatisation'};
 assert.ok(partRelationship(c,'Air conditioning compressor Peugeot 308').match);
 assert.ok(!partRelationship(c,'Compressor clutch Peugeot 308').match);
 assert.equal(alternativePartQuery('Cardan arrière droit','en'),'drive shaft CV axle right rear');
 assert.equal(wrongDocumentedSide('Lève-vitre avant droit','Front left window regulator'),true);
 assert.equal(wrongDocumentedSide('Lève-vitre avant droit','Front right window regulator'),false);
 assert.equal(wrongDocumentedSide('Cardan arrière droit','Antriebswelle vorne rechts'),true);
});
test('les codes courts de transmission servent à chercher, sans accepter un code proche',()=>{
 const c={part:'Boîte de vitesses automatique',gearbox_ref:'EYJ'};
 assert.equal(searchReference(c),'EYJ');
 assert.equal(gearboxEvidence(c,'Boîte Audi A6 Allroad EYJ'), 'code_exact');
 assert.equal(gearboxEvidence(c,'Boîte Audi A6 Allroad EYJX'), 'non_demontre');
 assert.equal(gearboxEvidence(c,'Boîte Audi A6 Allroad','Code boîte : EYJ. Occasion.'), 'code_exact');
 assert.equal(gearboxEvidence(c,'Boîte Audi A6 Allroad','Compatibilité générale Audi'),'non_demontre');
});
