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
test('initial invoice must be paid; complement uses the agreed rate rounded to cents less 79€',()=>{
 assert.equal(invoices.startPaid([{vehicleStage:'vehicule_depart',status:'open'}]),false);
 assert.equal(invoices.startPaid([{vehicleStage:'vehicule_depart',status:'paid'}]),true);
 assert.equal(invoices.startPaid([{vehicleStage:'vehicule_solde',status:'paid'}]),false);
 assert.equal(invoices.vehicleComplement(invoices.parseAmount('9000,50')),19102);
 assert.equal(invoices.vehicleComplement(invoices.parseAmount('7900'),1),0);
 assert.equal(invoices.vehicleComplement(invoices.parseAmount('7949'),1),49);
 assert.equal(invoices.vehicleComplement(invoices.parseAmount('1000')),0);
});

test('vehicle radius, multiple criteria and explicit requirement choices display clearly',()=>{
 const vehicle={details:{_meca_intake_kind:'vehicle',searchZone:'rayon',postalCode:'01000',radiusKm:'100',brand:'Renault / Peugeot',brands:['Renault','Peugeot'],models:['Clio','208','208'],inspectionRequired:'oui',registrationRequired:'non',serviceHistoryRequired:'oui',converted:'',requiredOptions:'Climatisation et attelage',constraints:'Pas de véhicule accidenté'}};
 const fields=intake.searchInfo(vehicle);
 const byLabel=Object.fromEntries(fields.map(({label,value})=>[label,value]));
 assert.equal(byLabel.Marques,'Renault / Peugeot');
 assert.equal(byLabel['Modèles'],'Clio / 208');
 assert.equal(byLabel['Zone de recherche'],'Dans un rayon de 100 km autour du code postal 01000');
 assert.equal(byLabel['Contrôle technique'],'Obligatoire');
 assert.equal(byLabel['Carte grise'],'Non obligatoire');
 assert.equal(byLabel['Historique d’entretien'],'Obligatoire');
 assert.equal(byLabel['Véhicule aménagé'],'Indifférent');
 assert.equal(byLabel['Options indispensables'],'Climatisation et attelage');
 assert.equal(byLabel['Critères impératifs'],'Pas de véhicule accidenté');
 assert.equal(fields.find(field=>field.label==='Options indispensables').long,true);
 assert.equal(fields.findIndex(field=>field.label==='Zone de recherche')<fields.findIndex(field=>field.label==='Contrôle technique'),true);
});

test('older vehicles keep free-text brand/model and unrelated part requests ignore vehicle-only criteria',()=>{
 const old={details:{_meca_intake_kind:'vehicle',brand:'Ford',model:'Focus',searchZone:'france'}};
 const toLabels=row=>Object.fromEntries(intake.searchInfo(row).map(({label,value})=>[label,value]));
 assert.equal(toLabels(old).Marque,'Ford');
 assert.equal(toLabels(old)['Modèle'],'Focus');
 assert.equal(toLabels(old)['Zone de recherche'],'France');
 assert.equal(toLabels(old)['Véhicule aménagé'],undefined);
 assert.equal(toLabels({details:{part:'Radiateur',postalCode:'72000',inspectionRequired:'non',requiredOptions:'Hayton'}})['Contrôle technique'],undefined);
});
