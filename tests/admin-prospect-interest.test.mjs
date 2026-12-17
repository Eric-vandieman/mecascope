import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const window={};
vm.runInNewContext(readFileSync(new URL('../administration/prospect-followup.js',import.meta.url),'utf8'),{window});
const {suggestInterest}=window.mecaProspectFollowup;
const cases=[
 ['petite pièce courante', {_meca_intake_kind:'part',part:'Connecteur de réchauffeur'},1],
 ['moteur auxiliaire', {_meca_intake_kind:'part',part:'Moteur de lève-vitre'},1],
 ['moteur principal', {_meca_intake_kind:'part',part:'Moteur nu 1.6 HDi'},3],
 ['boîte de vitesses', {_meca_intake_kind:'part',part:'Boîte de vitesses automatique'},3],
 ['pièce rare', {_meca_intake_kind:'part',part:'Aile arrière rare'},4],
 ['petit budget', {_meca_intake_kind:'vehicle',budget:5000},2],
 ['milieu de gamme', {_meca_intake_kind:'vehicle',budget:'12 500 €'},3],
 ['budget de 15 000 €', {_meca_intake_kind:'vehicle',budget:15000},4],
 ['grosse recherche', {_meca_intake_kind:'vehicle',budget:68000},5],
 ['voiture de prestige sans budget', {_meca_intake_kind:'vehicle',brand:'Ferrari',model:'California'},5],
 ['véhicule sans budget', {_meca_intake_kind:'vehicle',brand:'Peugeot'},3],
 ['prospect sans critères', {_meca_intake_kind:'prospect'},null],
];
for(const [title,details,score] of cases)test(title,()=>assert.equal(suggestInterest(details).score,score));

const {workStatus,updateWorkBadge}=window.mecaProspectFollowup;
test('waiting for the customer is distinct from research and callbacks',()=>{
 for(const stage of ['vente','reflexion','sans_reponse','criteres','budget','piste','pause'])
  assert.equal(workStatus(stage)?.label,'En attente retour client',stage);
 assert.equal(workStatus('recherche')?.label,'Recherche à poursuivre');
 assert.equal(workStatus('rappel')?.label,'À rappeler');
 for(const stage of ['',undefined,'pret','autre'])assert.equal(workStatus(stage),null);
});
test('saved stage updates the existing badge or hides it',()=>{
 const badge={dataset:{}};
 updateWorkBadge(badge,{_meca_prospect_stage:'reflexion'});
 assert.equal(badge.dataset.workStatus,'client');
 assert.equal(badge.hidden,false);
 updateWorkBadge(badge,{_meca_prospect_stage:'recherche'});
 assert.equal(badge.dataset.workStatus,'search');
 assert.equal(badge.textContent,'Recherche à poursuivre');
 updateWorkBadge(badge,{_meca_prospect_stage:'pret'});
 assert.equal(badge.hidden,true);
});
