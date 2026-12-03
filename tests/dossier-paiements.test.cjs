const test=require('node:test');
const assert=require('node:assert/strict');
const {webLink,webLines,humanLines,passiveLines}=require('node:vm').runInNewContext(require('node:fs').readFileSync(require('node:path').join(__dirname,'../administration/dossier-paiements.js'),'utf8')+';module.exports',{module:{exports:{}}});
const id='41304801-003a-4f73-bba2-ac3a8b7b76b5',when='2026-12-03T19:00:00Z';
test('no linkage from customer email or unrelated research id',()=>{
 assert.equal(webLink({email:'person@example.com',recherche_id:id,details:{research_id:id}}),null);
 assert.equal(webLink({details:{_meca_web_recherche:id}}),id);
 assert.match(webLines(id,{id:'wrong',commandes:[{statut:'payee'}]})[0].text,/non vérifié/);
 assert.match(webLines(null,null)[0].text,/Aucun règlement Web lié/);
});
test('confirmed basket is not double counted with its command or complement',()=>{
 const lines=webLines(id,{id,commandes:[{statut:'payee',montant_centimes:490,payee_le:when}],
  complements:[{statut:'payee',prix_centimes:300,payee_le:when}],
  paniers:[{statut:'remboursee',montant_total_centimes:790,payee_le:when}]});
 assert.equal(lines.length,1);assert.match(lines[0].text,/Remboursé.*7,90/);
 assert.match(webLines(id,{id,commandes:[{statut:'payee',montant_centimes:490}]})[0].text,/non confirmé/);
});
test('authorized hold, amount captured, and selected options are different evidence',()=>{
 const base={mode_paiement:'empreinte',empreinte_montant_centimes:7900,express_option:'48h',details:{_meca_livraison_souhaitee:true}};
 assert.match(humanLines({...base,empreinte_statut:'autorisee'})[0].text,/sans débit.*79,00/);
 const captured=humanLines({...base,empreinte_statut:'capturee',empreinte_capturee_le:when});
 assert.doesNotMatch(captured[0].text,/79,00/);assert.match(captured[1].text,/pas nécessairement/);
 assert.ok(captured.some(x=>/Option demandée ; non confirmée/.test(x.text)));
 assert.match(humanLines({mode_paiement:'acompte_solde',initial_paid_at:when})[0].text,/Réglé/);
});
test('passive offer stays distinct from a settled payment',()=>{
 assert.match(passiveLines({statut:'piste_a_verifier'})[0].text,/aucun règlement/);
 assert.match(passiveLines({statut:'offre_envoyee',proposition_envoyee_le:when})[0].text,/aucun règlement/);
 assert.match(passiveLines({statut:'paye',paiement_confirme_le:when})[0].text,/7,90 € réglés/);
});
