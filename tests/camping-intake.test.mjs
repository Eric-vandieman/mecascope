import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import {intakeRecord} from '../vitrine/lib/intake-request.mjs';
import {adminSearchCriteria,vehicleWeb} from '../vitrine/lib/admin-form-search.mjs';
import {adminClientIntake} from '../vitrine/lib/admin-client-intake.mjs';
import {missionDraft} from '../vitrine/lib/ordre-mission.mjs';
import {camperCriteria,camperListFields,camperScalarFields} from '../vitrine/lib/camping-criteria.mjs';
const browserModule={exports:{}};
runInThisContext('(function(module){'+readFileSync(new URL('../administration/dossier-saisie.js',import.meta.url),'utf8')+'\n})')(browserModule);
const {searchInfo}=browserModule.exports;
const camping={kind:'vehicle',category:'camping',zone:'france',firstName:'Exemple',lastName:'Test',email:'interne@example.invalid',
 phone:'0600000000',make:'',model:'',criteriaVersion:2,budgetMin:20000,budgetMax:30000,vehicleEngine:'Mercedes',transmission:'Manuelle',
 inspectionRequired:'non',registrationRequired:'oui',serviceHistoryRequired:'non',details:'Recherche en France',camperType:'Profilé',
 camperBase:'Mercedes Sprinter',camperTravelSeats:'4',camperBeds:'4',camperLengthMax:'7,20',camperHeightMax:'3.15',
 camperWeight:'3,5 t maximum',camperPayloadMin:'450',camperLayouts:['Lits jumeaux','Lit pavillon'],camperFeatures:['Climatisation cabine','Panneaux solaires']};
const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('Vehicules publics et administration partagent tous les critères camping-car',()=>{
 for(const path of ['vitrine/rechercher-un-vehicule.html','vitrine/demande-recherche.html','administration/formulaire-champs.html']){
  const markup=file(path);
  assert.match(markup,/<option value="scooter" data-part-only>Scooter/);
  assert.match(markup,/<option value="camping" data-vehicle-only>Camping-car/);
  assert.match(markup,/<fieldset data-camper hidden disabled>/);
  for(const name of [...camperScalarFields,...camperListFields,'lightVehicleType'])assert.ok(markup.includes('name="'+name+'"'),path+': '+name);
  for(const key of camperListFields){
   const values=[...markup.matchAll(new RegExp('name="'+key+'" value="([^"]*)"','g'))].map(m=>m[1]);
   assert.deepEqual(camperCriteria({[key]:values},Error)[key],values);
  }
 }
 assert.match(file('vitrine/rechercher-une-piece.html'),/<option value="scooter">Scooter/);
});
test('Deux lits, deux équipements et places ceinturées arrivent dans le dossier, la recherche et le devis',()=>{
 const row=intakeRecord(camping);
 assert.deepEqual(row.details.camperLayouts,camping.camperLayouts);
 assert.equal(row.details.seats,'');
 assert.equal(row.details.camperTravelSeats,'4');
 assert.equal(row.details.camperLengthMax,'7.2');
 const admin=adminClientIntake({...camping,clientType:'particulier',nonce:'f6f28e42-5e99-43ae-8e15-81b7ff53ef74'},'local_test');
 assert.equal(admin.p_dossier.details.camperBeds,'4');
 const result=Object.fromEntries(searchInfo(row).map(x=>[x.label,x.value]));
 assert.equal(result['Types de lits'],'Lits jumeaux, Lit pavillon');
 assert.equal(result['Équipements camping-car'],'Climatisation cabine, Panneaux solaires');
 const criteria=adminSearchCriteria(camping);
 assert.deepEqual(criteria.camperFeatures,camping.camperFeatures);
 const quote=missionDraft(row,{}).text;
 assert.match(quote,/Couchages \(minimum\) : 4/);
 assert.match(quote,/Lits jumeaux, Lit pavillon/);
});
test('La liste de préférences est contrôlée et ne fuit pas vers la recherche voiture',()=>{
 assert.throws(()=>intakeRecord({...camping,camperBeds:13}),/Couchages/);
 assert.throws(()=>intakeRecord({...camping,camperFeatures:['<div>']}),/options sélectionnées/);
 assert.throws(()=>intakeRecord({...camping,camperLayouts:'Lit pavillon'}),/options sélectionnées/);
 const car=intakeRecord({...camping,category:'automobile',seats:'7'});
 assert.equal(car.details.camperBeds,undefined);
 assert.equal(car.details.seats,'7');
 assert.equal(intakeRecord({...camping,category:'quad',lightVehicleType:'scooter'}).details.lightVehicleType,'scooter');
});
test('Le moteur interne utilise le porteur, les couchages et le type de lit',async()=>{
 const requests=[];
 const r=await vehicleWeb(adminSearchCriteria(camping),{env:{TAVILY_API_KEY:'fake'},fetcher:async(url,request)=>{
  assert.equal(new URL(url).hostname,'api.tavily.com');
  requests.push(JSON.parse(request.body).query);
  return new Response('{"results":[]}');
 }});
 assert.equal(r.statut,'ok');
 assert.match(requests[0],/camping-car.*Mercedes Sprinter.*4 couchages.*Lits jumeaux.*Lit pavillon/);
});
