import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('discovery no longer offers the former bank authorization',()=>{
 for(const page of ['index.html','tarifs.html','comment.html','faq.html','qui-sommes-nous.html','espace-pro.html','demande-recherche.html','legal.html']){
  const source=read(page);
  assert.doesNotMatch(source,/empreinte bancaire|empreintes sécurisés|d[’']empreinte/i,page);
 }
 assert.match(read('index.html'),/demande-recherche\.html\?type=piece/);
 assert.match(read('index.html'),/demande-recherche\.html\?type=vehicule/);
 assert.match(read('recherche-automatique.html'),/recherche-legacy-route\.js/);
});
test('new terms distinguish direct refunds, optional lead, fixed-start and success fees',()=>{
 const terms=read('legal.html');
 for(const statement of [/sous 24 heures après réception/,/les frais encaissés .* intégralement remboursés/,/Achat facultatif/,/seul l’éventuel complément/,/3 % de son prix d’achat/,/79 €/,/360 €/,/281 €/,/Les contrats et paiements antérieurs restent régis/])
  assert.match(terms,statement);
});
