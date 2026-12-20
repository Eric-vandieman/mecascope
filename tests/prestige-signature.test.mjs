import test from 'node:test';
import assert from 'node:assert/strict';
import {signatureCatalog,signaturePlans,signatureQuote,classifySignature,signatureTerms} from '../vitrine/lib/prestige-signature.mjs';
import {readFileSync} from 'node:fs';
const vehicle=(catalogId,extra={})=>({catalogId,year:2022,mileage:15000,...extra});
test('catalog unique, explicit, four categories',()=>{
 assert.ok(signatureCatalog.length>=700);
 assert.equal(new Set(signatureCatalog.map(x=>x.id)).size,signatureCatalog.length);
 assert.deepEqual(new Set(signatureCatalog.map(x=>x.tier)),new Set(Object.keys(signaturePlans)));
 assert.equal(classifySignature('Porsche','911','GT3 RS').tier,'supercar');
 assert.equal(classifySignature('Porsche','911','Carrera S').tier,'gt');
 assert.equal(classifySignature('Porsche','918 Spyder').tier,'exception');
 assert.equal(classifySignature('Ford','Mustang Shelby GT500').tier,'sport');
 assert.equal(classifySignature('Ferrari','488 Pista').tier,'supercar');
 assert.equal(classifySignature('Porsche','911'),null);
});
test('annual prices are server-calculated and client amounts ignored',()=>{
 const q=signatureQuote([vehicle('ford-mustangshelbygt500',{amount:1,tier:'sport'}),vehicle('porsche-911carreras'),vehicle('ferrari-488gtb')]);
 assert.equal(q.total,3500000);assert.equal(q.termsVersion,signatureTerms.version);
 assert.equal(q.requiresReview,false);
 assert.equal(q.vehicles[0].amount,750000);
});
test('exception and unlisted variants never default to cheaper category',()=>{
 const q=signatureQuote([vehicle('bugatti-chiron'),vehicle('ford-mustanggt')]);
 assert.equal(q.total,null);assert.equal(q.subtotal,750000);
 const unknown=signatureQuote([vehicle('fake',{brand:'Unknown',model:'Special'})]);
 assert.equal(unknown.total,null);assert.equal(unknown.vehicles[0].tier,'review');
 assert.throws(()=>signatureQuote([vehicle('ford-mustanggt',{mileage:''})]));
 assert.throws(()=>signatureQuote(Array(4).fill(vehicle('ford-mustanggt'))));
});
test('public offer stays price-free and server endpoint is gated',()=>{
 const html=readFileSync(new URL('../vitrine/prestige/index.html',import.meta.url),'utf8');
 assert.match(html,/Prestige Signature/);assert.doesNotMatch(html,/7\s?500\s?€|17\s?500\s?€|10\s?000\s?€/);
 const server=readFileSync(new URL('../vitrine/lib/prestige.mjs',import.meta.url),'utf8');
 assert.ok(server.indexOf("if(m.status!=='approved')throw")<server.indexOf("a==='signature-catalog'"));
 assert.match(server,/signatureQuote\(b.vehicles\)/);
});

test('approved limits and strict maintenance coverage are captured in the quote snapshot',()=>{
 assert.equal(signatureTerms.version,'2026-12-20-v3');
 assert.deepEqual(Object.values(signaturePlans).map(p=>[p.revisionLimit,p.tireLimit]),[[90000,140000],[150000,180000],[300000,300000],[null,null]]);
 const q=signatureQuote([vehicle('ford-mustangshelbygt500',{revisionLimit:99999999,tireLimit:99999999}),vehicle('porsche-911carreras'),vehicle('ferrari-488gtb')]);
 assert.deepEqual(q.vehicles.map(v=>[v.revisionLimit,v.tireLimit]),[[90000,140000],[150000,180000],[300000,300000]]);
 assert.ok(signatureTerms.excluded.some(x=>x.includes('Embrayage')));assert.ok(signatureTerms.excluded.some(x=>x.includes('disques de frein')));
});

 test('Signature contract includes concierge access and listed services without extending maintenance caps',()=>{
 const included=signatureTerms.included.join(' '),excluded=signatureTerms.excluded.join(' ');
 for(const term of ['Conciergerie personnelle illimitée','24 h/24 et 7 j/7','50 €','matching numbers','Recherche de pièces rares','Expertise et recherche d’historique','Passeport Mécascope','Gestion administrative','Intendance de collection'])assert.ok(included.includes(term),term);
 for(const term of ['Acquisition confidentielle','Vente confidentielle','Inspection avant achat','Échange de véhicules','remorque fermée','Protection GPS','Expériences automobiles','Stockage sécurisé','Équipement du garage privé','housses','batterie neuve','achat et pose de pièces rares'])assert.ok(excluded.includes(term),term);
 assert.equal(signatureQuote([vehicle('ford-mustanggt')]).termsVersion,signatureTerms.version);
 });
