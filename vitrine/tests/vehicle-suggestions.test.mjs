import {test} from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../api/vehicle-catalog.mjs';
import {intakeRecord} from '../lib/intake-request.mjs';
import {adminSearchCriteria} from '../lib/admin-form-search.mjs';
async function query(q){
 const res={headers:{},setHeader(k,v){this.headers[k]=v},status(v){this.code=v;return this},json(v){this.body=v;return this}};
 return await catalog({method:'GET',query:q},res);
}
test('Catalogue partagé : marques, modèles et recherche libre par modèle',async()=>{
 const makes=await query({action:'makes',type:'automobile'});
 assert.equal(makes.headers['Access-Control-Allow-Origin'],'https://mecascope-administration.vercel.app');
 assert.ok(makes.body.items.some(b=>b.name==='Renault'));
 const models=await query({action:'models',type:'automobile',make:'local:Renault'});
 assert.ok(models.body.items.some(m=>m.name==='Clio'));
 const out=await query({action:'model-search',type:'autre',q:'Clio'});
 assert.ok(out.body.items.some(m=>m.name==='Clio'&&m.brand==='Renault'));
 const c3=await query({action:'model-search',type:'automobile',q:'c3'});
 assert.ok(c3.body.items.some(m=>m.name==='C3'));
 const utils=await query({action:'makes',type:'utilitaire'});
 assert.ok(utils.body.items.some(m=>m.name==='Renault'));
 const tractor=await query({action:'models',type:'agricole',make:'local:Massey Ferguson'});
 assert.ok(tractor.body.items.some(m=>/135/.test(m.name)));
});
test('Une référence précise permet de laisser le véhicule vide, mais un texte libre reste possible',()=>{
 const form={kind:'part',zone:'france',category:'automobile',year:'2009',partName:'Pompe à eau',
  details:'Pompe pour motorisation à vérifier',firstName:'Test',lastName:'Exemple',email:'test@example.invalid',phone:'0600000000'};
 assert.equal(intakeRecord({...form,oem:'8200612519'}).details.brand,'');
 assert.equal(adminSearchCriteria({...form,oem:'8200612519'}).ref,'8200612519');
 assert.throws(()=>intakeRecord({...form,oem:'pompe'}),/marque et le modèle/);
 assert.throws(()=>adminSearchCriteria({...form,oem:'pompe'}),/référence précise/);
 assert.equal(intakeRecord({...form,make:'Constructeur rare',model:'Modèle inconnu du catalogue',oem:'8200612519'}).details.model,'Modèle inconnu du catalogue');
});
