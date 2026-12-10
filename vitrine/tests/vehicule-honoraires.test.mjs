import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {missionDraft} from '../lib/ordre-mission.mjs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('public pages advertise 3 percent, 79 euros minimum, with matching example amounts',()=>{
 for(const f of ['index','tarifs','legal','comment','faq','demande-recherche','rechercher-un-vehicule','rechercher-une-piece']){
  const html=read(f+'.html');
  assert.match(html,/3 % (?:du|de son) prix/);
  assert.match(html,/minimum (?:total )?(?:de )?79 €/);
  assert.doesNotMatch(html,/1 % (?:du|de son) prix/);
 }
 assert.match(read('tarifs.html'),/360 € : 79 € au démarrage puis 281 €/);
 assert.match(read('legal.html'),/2 500 €, les honoraires restent de 79 €/);
});
test('new quotes use the new rate; retries of legacy quotes preserve the original agreed wording',()=>{
 const d={email:'demo@example.invalid',reference:'TEST',details:{_meca_intake_kind:'vehicle'},statut:'deposee'};
 assert.match(missionDraft(d,{}).text,/3 % du prix d’achat.*puis 221 €/);
 assert.match(missionDraft({...d,statut:'devis_envoye'},{}).text,/1 % du prix d’achat.*puis 21 €/);
 assert.match(missionDraft({...d,statut:'devis_envoye',revision_demandee_le:'2026-12-10'},{}).text,/3 % du prix d’achat/);
});
