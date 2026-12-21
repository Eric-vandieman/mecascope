import test from 'node:test';
import assert from 'node:assert/strict';
import {vehicleIdentity,normalizeIdentity,matchesVehicle,engineEvidence} from '../vitrine/vehicle-identity.mjs';
test('orthographe corrigée et annonce ancienne retrouvée',()=>{assert.equal(vehicleIdentity({brand:'Porche',model:'911'}).brand,'Porsche');assert.equal(matchesVehicle('Porsche 911',{brand:'Porche',model:'911'}),true);assert.equal(matchesVehicle('Porsche 912',{brand:'Porche',model:'911'}),false);});
test('les véhicules non répertoriés restent saisissables',()=>{const v=normalizeIdentity({brand:'Constructeur Unique ABC',model:'Prototype 47',vehicle_configuration:'unique',vehicle_configuration_note:'Atelier spécialisé'});assert.equal(v.model,'Prototype 47');assert.equal(v.vehicle_configuration,'unique');});
test('motorisations : absence de données jamais assimilée à une incompatibilité',()=>{assert.equal(engineEvidence('3.8',[]),'unknown');assert.equal(engineEvidence('3.8',[{name:'3.8 L essence'}]),'known');assert.equal(engineEvidence('8.0',[{name:'3.8 L essence'}]),'mismatch');});
