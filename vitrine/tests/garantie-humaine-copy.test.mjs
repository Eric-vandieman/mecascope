import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('discovery and marketing emphasize the outcome without an authorization claim',()=>{
 for(const page of ['index.html','tarifs.html','comment.html','faq.html','qui-sommes-nous.html','espace-pro.html']){
  const source=read(page);
  assert.doesNotMatch(source,/empreinte bancaire|empreintes sécurisés|d[’']empreinte/i,page);
  assert.match(source,/0 € de frais de recherche humaine|aucun frais de recherche humaine n’est dû/i,page);
  assert.match(source,/intégralement remboursés/,page);
 }
 const flow=read('recherche-automatique.html');
 const start=flow.indexOf('id="meca-auto-human"'), payment=flow.indexOf('id="meca-human-total-price"');
 assert.ok(start>0&&payment>start);
 assert.doesNotMatch(flow.slice(0,payment-95),/empreinte bancaire/i);
 assert.match(flow.slice(payment),/Autorisation bancaire Stripe obligatoire/);
 assert.match(flow.slice(payment),/temporairement réservé par votre banque/);
 assert.match(flow.slice(payment),/J’autorise le débit du seul montant dû en cas de résultat conforme vérifié/);
 assert.match(flow.slice(payment),/id="meca-auto-human-early"/);
});
test('cash paid, authorization release and web are distinguished in the terms',()=>{
 const terms=read('legal.html');
 assert.match(terms,/l’empreinte est libérée sans débit/);
 assert.match(terms,/devis distinct couvert par la même garantie/);
 assert.match(terms,/frais encaissés pour cette recherche sont alors intégralement remboursés/);
 assert.match(terms,/La garantie ne couvre pas le forfait Web déjà payé/);
 assert.match(read('tarifs.html'),/Les recherches Web restent distinctes/);
 assert.match(read('mission.html'),/Autoriser mon empreinte bancaire/);
});
