import test from 'node:test';
import assert from 'node:assert/strict';
import { exactListedOem, requiresExactOem } from '../lib/auto-exact-reference.mjs';
const request={ref:'1P0 821 022 A',acceptCompatible:'non'};
const listing=(titre,extrait='',extra={})=>({titre,extrait,annee_coherente:true,...extra});
test('retains the exact code in a title or a clearly identified listing excerpt',()=>{
 assert.deepEqual(exactListedOem(request,listing('Aile droite SEAT LEON 1P0-821-022-A')),
  {reference:'1P0821022A',emplacement:'titre_annonce'});
 assert.deepEqual(exactListedOem(request,listing('Aile droite SEAT LEON','Référence OEM : 1P0 821 022 A, aile d’occasion.')),
  {reference:'1P0821022A',emplacement:'reference_annonce'});
});
test('rejects the incorrect Leon and Toledo results from the customer journey',()=>{
 assert.equal(exactListedOem(request,listing('Aile avant droite Seat Leon (1M1)','OEM 1M0821022 / 1J0919183D')),null);
 assert.equal(exactListedOem(request,listing('AILE AVANT DROITE POUR SEAT TOLEDO','Réf : 5P0821022A')),null);
});
test('rejects prefixes, suffixes, bare excerpt echoes, component-only or contradiction',()=>{
 for(const bad of [
  listing('Aile 1P0821022'),listing('Aile 1P0821022AB'),listing('Aile 1P0821022A-B'),
  listing('Aile 1P0 821 022 A B'), listing('Aile X1P0821022A'),
  listing('Aile','Résultats liés à 1P0821022A'),
  listing('Aile compatible avec 1P0821022A'),listing('Aile','Compatible avec OEM 1P0821022A'),
  listing('Raccord 1P0821022A','',{composant_seul:true}),
  listing('Aile 1P0821022A','',{preuves:{references_oem:[{reference:'1M0821022'}]}}),
 ])assert.equal(exactListedOem(request,bad),null,bad.titre+' '+bad.extrait);
});
test('does not apply the exact filter without an OEM or with documented alternatives allowed',()=>{
 assert.equal(requiresExactOem({ref:'',acceptCompatible:'non'}),false);
 assert.equal(requiresExactOem({ref:'1P0821022A',acceptCompatible:'oui'}),false);
 assert.equal(requiresExactOem({ref:'1P0821022A'}),true);
});
