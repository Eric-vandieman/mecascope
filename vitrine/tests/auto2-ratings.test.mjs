import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreAutoResult,autoPlanRules} from '../lib/auto-ranking.mjs';
const request={brand:'Renault',model:'Megane',year:'2018',part:'alternateur',engine:'1.5 dCi',ref:'123456789'};
const base={titre:'Alternateur Renault Megane 2018 1.5 dCi OEM 123456789',extrait:'Pièce occasion',annee_coherente:true,stock_declare:'stock_declare_par_la_page',preuves:{references_oem:[{reference:'123456789'}]},risques:[]};
test('même OEM et configuration donnent une note 5/5 mais pas de compatibilité certifiée',()=>{
 const r=scoreAutoResult(request,base);
 assert.equal(r.etoiles,5);
 assert.equal(r.compatibilite_certifiee,false);
});
test('configuration visible et OEM non prouvé donnent 4/5',()=>{
 const r=scoreAutoResult({...request,ref:''},{...base,titre:'Alternateur Renault Megane 2018 1.5 dCi',preuves:{references_oem:[]}});
 assert.equal(r.etoiles,4);
});
test('motorisation non démontrée donne 3/5',()=>{
 const r=scoreAutoResult(request,{...base,titre:'Alternateur Renault Megane 2018 OEM 123456789',extrait:'Prix publié',preuves:{references_oem:[]}});
 assert.equal(r.etoiles,3);
});
test('OEM contradictoire ne peut pas obtenir 4 ou 5 étoiles',()=>{
 const r=scoreAutoResult(request,{...base,titre:'Alternateur Renault Megane 2018 1.5 dCi OEM 000000000',preuves:{references_oem:[{reference:'000000000'}]}});
 assert.equal(r.etoiles,3);
 assert.ok(r.points_a_verifier.some(s=>s.includes('OEM')));
});
test('une annonce indisponible ne peut pas prétendre être vendable',()=>{
 const r=scoreAutoResult(request,{...base,stock_declare:'annonce_indisponible'});
 assert.equal(r.etoiles,1);
});
test('formule 9,90 = trois liens 4/5 ; formule 19,90 = dix liens 3/5',()=>{
 assert.deepEqual(autoPlanRules(990),{maximum:3,minStars:4,selectionClient:true});
 assert.deepEqual(autoPlanRules(1990),{maximum:10,minStars:3,selectionClient:false});
 assert.equal(autoPlanRules(3990),null);
});
