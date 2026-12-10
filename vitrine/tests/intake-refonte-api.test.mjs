import test from 'node:test';
import assert from 'node:assert/strict';
import handler,{intakeRecord} from '../lib/intake-request.mjs';
import {vehicleInvoiceTerms} from '../lib/factures-directes.mjs';
const date=new Date('2026-12-09T15:40:00Z');
const id='ab3efcad-3014-49d2-a91d-5b749ed31323';
const fields={kind:'part',zone:'international',firstName:'Exemple',lastName:'Recette',email:'RECETTE@example.invalid',phone:'06 00 00 00 00',category:'automobile',make:'BMW',model:'535d',year:'2014',partName:'Pompe',details:'Moteur diesel',oem:'A456'};
test('intake keeps mandatory scope and contact, only part starts the 24h timer',()=>{
 const part=intakeRecord(fields,id,date);
 assert.equal(part.details.searchZone,'monde');assert.equal(part.details.ref,'A456');
 assert.equal(part.details._meca_reply_due_at,'2026-12-10T15:40:00.000Z');
 assert.equal(part.telephone,'0600000000');assert.equal(part.email,'recette@example.invalid');
 for(const field of ['zone','oem','firstName','lastName','email','phone'])assert.throws(()=>intakeRecord({...fields,[field]:''},id,date));
 const vehicle=intakeRecord({...fields,kind:'vehicle',make:'',model:'',budgetMax:12000,mileageMax:90000,yearMin:2016},id,date);
 assert.equal(vehicle.details._meca_reply_due_at,undefined);
 assert.equal(vehicle.details.budget,'12000');
 assert.equal(vehicle.details.year,'2016');
 assert.equal(vehicle.details.part,'Véhicule complet');
});
test('validated form reaches the authoritative dossier store, with no email or payment request',async t=>{
 t.mock.method(globalThis,'fetch',async (url,options)=>{
  assert.equal(url,'https://data.example.invalid/rest/v1/meca_demandes_unitaires?on_conflict=id');
  assert.equal(options.method,'POST');
  const data=JSON.parse(options.body);assert.equal(data.statut,'deposee');assert.equal(data.details._meca_intake_kind,'part');
  return new Response(null,{status:201});
 });
 const env=process.env;process.env={...env,SUPABASE_URL:'https://data.example.invalid',SUPABASE_SERVICE_ROLE_KEY:'server-test'};
 t.after(()=>process.env=env);
 const res={setHeader(){},status(n){this.code=n;return this;},json(x){this.data=x;return this;}};
 await handler({method:'POST',headers:{host:'meca.example.invalid',origin:'https://meca.example.invalid','content-type':'application/json'},body:fields},res);
 assert.equal(res.code,201);assert.match(res.data.reference,/^MEC-PIE-/);assert.equal(res.data.sent,true);
});
test('vehicle stage terms use authoritative cents and do not double-charge the 79 euros',()=>{
 assert.equal(vehicleInvoiceTerms({plan:'vehicule_depart',accord_vehicule:true}).amount,7900);
 assert.throws(()=>vehicleInvoiceTerms({plan:'vehicule_depart'}));
 const complement=prix_vehicule=>vehicleInvoiceTerms({plan:'vehicule_solde',achat_vehicule:true,prix_vehicule});
 assert.equal(complement('12000').amount,28100);
 assert.equal(complement('9000,50').amount,19102);
 assert.throws(()=>complement('2500'),/Aucun complément/);
 assert.throws(()=>complement('2640'),/inférieur à/);
 assert.equal(complement('2649,84').amount,50);
 assert.equal(vehicleInvoiceTerms({plan:'vehicule_solde',achat_vehicule:true,prix_vehicule:'12000'},1).amount,4100);
 assert.throws(()=>vehicleInvoiceTerms({plan:'vehicule_solde',prix_vehicule:'12000'}),/Confirmez l’achat/);
});

test('vehicle radius and requested criteria persist as structured data without leaking to part intake',()=>{
 const vehicle={...fields,kind:'vehicle',zone:'radius',postalCode:'01000',radiusKm:'100',budgetMax:12000,budgetMin:5000,make:'Renault, Peugeot',model:'Clio ; 208',yearMin:2016,mileageMax:100000,
  criteriaVersion:2,fuel:'Hybride',seats:'5',converted:'non',inspectionRequired:'oui',registrationRequired:'oui',serviceHistoryRequired:'non',
  constraints:'Faible hauteur',requiredOptions:'Attelage'};
 const data=intakeRecord(vehicle,id,date).details;
 assert.deepEqual(data.brands,['Renault','Peugeot']);
 assert.deepEqual(data.models,['Clio','208']);
 for(const [key,val] of Object.entries({searchZone:'rayon',postalCode:'01000',radiusKm:'100',fuel:'Hybride',seats:'5',inspectionRequired:'oui',registrationRequired:'oui',serviceHistoryRequired:'non',converted:'non',constraints:'Faible hauteur',requiredOptions:'Attelage'}))assert.equal(data[key],val,key);
 for(const radiusKm of ['',99,201])assert.throws(()=>intakeRecord({...vehicle,radiusKm},id,date),/code postal/);
 assert.throws(()=>intakeRecord({...vehicle,postalCode:'1234'},id,date),/code postal/);
 assert.throws(()=>intakeRecord({...fields,zone:'radius'},id,date),/zone/);
 assert.throws(()=>intakeRecord({...vehicle,fuel:'invalid'},id,date),/énergie/);
 assert.throws(()=>intakeRecord({...vehicle,inspectionRequired:''},id,date),/contrôle technique/);
 const national=intakeRecord({...vehicle,zone:'france'},id,date).details;
 assert.equal(national.postalCode,undefined);
 assert.equal(national.radiusKm,undefined);
});
test('Les champs facultatifs de finition et motorisation sont enregistrés pour un véhicule',()=>{
 const row=intakeRecord({...fields,kind:'vehicle',budgetMax:12000,vehicleTrim:'Allure',vehicleEngine:'1.5 BlueHDi 130'},id,date);
 assert.equal(row.details.trim,'Allure');
 assert.equal(row.details.engine,'1.5 BlueHDi 130');
});
