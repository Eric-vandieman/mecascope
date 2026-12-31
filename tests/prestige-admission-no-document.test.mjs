import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('admission has no mandatory vehicle or ownership document and late declaration remains available',()=>{
 const api=read('vitrine/lib/prestige.mjs'),club=read('vitrine/prestige/club.js');
 const apply=api.split('\n').find(x=>x.includes("a==='apply'&&"));
 assert.match(apply,/p_details:hasVehicle\?d:null/);assert.match(apply,/p_avatar:key/);assert.doesNotMatch(apply,/ownerDeclared|attestation de propriété/);
 const initial=club.split('\n').find(x=>x.includes("let f=form('Votre profil',"));
 assert.doesNotMatch(initial,/admission_category|ownerDeclared|carte grise/);assert.match(club,/function firstVehicleForm/);assert.match(api,/a==='admission-vehicle'/);
 for(const p of ['vitrine/prestige/admin.js','administration/prestige-ui/admin.js']){const admin=read(p),ready=admin.split('\n').find(x=>x.includes('const candidateReady='));assert.doesNotMatch(ready,/admission_car_id/);assert.doesNotMatch(admin,/admit.disabled=!car/);}
});
