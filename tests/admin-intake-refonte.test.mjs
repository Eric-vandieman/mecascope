import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const get=name=>{
 const module={exports:{}};
 vm.runInNewContext(readFileSync(new URL('../administration/'+name+'.js',import.meta.url),'utf8'),{module});
 return module.exports;
};
const intake=get('dossier-saisie'),invoices=get('factures-directes');

test('legacy piece and new vehicle show criteria without mixing concepts',()=>{
 const legacy={details:{part:'Radiateur',budget:120,vin:'1234'}};
 assert.equal(intake.requestKind(legacy),'part');
 assert.equal(intake.searchInfo(legacy)[0].label,'Pièce recherchée');
 assert.equal(intake.replyDeadline(legacy),'');
 const vehicle={details:{_meca_intake_kind:'vehicle',part:'Véhicule complet',budget:'10000',budgetMin:8000,mileageMax:90000,searchZone:'monde',bodyStyle:'Break',constraints:'en état de rouler',tradeoffs:'couleur libre'}};
 assert.equal(intake.requestKind(vehicle),'vehicle');
 const fields=new Map(intake.searchInfo(vehicle).map(({label,value})=>[label,value.replace(/\s/g,' ')]));
 assert.equal(fields.get('Budget maximal d’achat'),'10 000,00 €');
 assert.equal(fields.get('Kilométrage maximal'),'90 000 km');
 assert.equal(fields.get('Zone de recherche'),'Monde');
 assert.equal(fields.get('Critères impératifs'),'en état de rouler');
 assert.equal(fields.has('Pièce recherchée'),false);
});
test('new piece deadline displays Paris time; invalid and legacy do not receive invented dates',()=>{
 assert.match(intake.replyDeadline({details:{_meca_intake_kind:'part',_meca_reply_due_at:'2026-12-10T14:00:00Z'}}),/10\/12\/2026.+15:00.+Paris/);
 for(const details of [{_meca_intake_kind:'part',_meca_reply_due_at:'oops'},{_meca_reply_due_at:'2026-12-10T14:00:00Z'}])assert.equal(intake.replyDeadline({details}),'');
});
test('initial invoice must be paid; complement is one percent rounded to cents less 79€',()=>{
 assert.equal(invoices.startPaid([{vehicleStage:'vehicule_depart',status:'open'}]),false);
 assert.equal(invoices.startPaid([{vehicleStage:'vehicule_depart',status:'paid'}]),true);
 assert.equal(invoices.startPaid([{vehicleStage:'vehicule_solde',status:'paid'}]),false);
 assert.equal(invoices.vehicleComplement(invoices.parseAmount('9000,50')),1101);
 assert.equal(invoices.vehicleComplement(invoices.parseAmount('7900')),0);
 assert.equal(invoices.vehicleComplement(invoices.parseAmount('7949')),49);
 assert.equal(invoices.vehicleComplement(invoices.parseAmount('1000')),0);
});
