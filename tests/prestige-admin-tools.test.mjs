import test from 'node:test';
import assert from 'node:assert/strict';
import {financeSummary,normalizeGazette,parseGazette,readableGazette,gazettePDF,uploadPartner} from '../vitrine/lib/prestige-admin-tools.mjs';
test('finance separates paid month, outstanding quotes and theoretical card rates',()=>{
 const d={members:[{user_id:'09eef6c5-c9c9-4dad-93ba-11b9185cb1a7',status:'approved',privilege_tier:'gold',privilege_until:'2027-01-01'},{status:'approved',privilege_tier:'black_founder',privilege_until:'2027-01-01'}],concierge:[{id:'a',payment:{status:'paid',amount:12000,paidAt:'2026-12-01T10:00:00Z'}},{id:'b',service_key:'membership',payment:{status:'paid',amount:4900,paidAt:'2026-11-30T23:10:00Z'}},{id:'c',service_key:'membership',status:'pending'},{id:'d',status:'pending',payment:{status:'pending',amount:5000}}],work:[{id:'c',stage:'client_wait',quote:{payment_confirmed:true,payment_amount:49000}},{id:'d',stage:'client_wait',quote:{payment_confirmed:true,payment_amount:5000}}]};
 const r=financeSummary(d,new Date('2026-12-20'));assert.equal(r.received,16900);assert.equal(r.membershipReceived,4900);assert.equal(r.subscriptionDue,49000);assert.equal(r.serviceDue,5000);assert.equal(r.monthlyEquivalent,4900);
});
test('Gazette generates a valid printable PDF in French, with long words and accents',async()=>{
 const x=normalizeGazette({title:'Gazette Prestige — Éric',date:'2026-12-20',sections:{editorial:'Bienvenue à notre Cercle ! L’été, 100 € — cœur, œil, à bientôt. '+('mot '.repeat(130)),news:'https://example.com/'+('a'.repeat(300))}});
 assert.equal(parseGazette(x.body).date,'2026-12-20'); assert.match(readableGazette(x.body),/Édito du président/);const pdf=await gazettePDF(x);assert.equal(pdf.subarray(0,5).toString(),'%PDF-');assert.ok(pdf.length>1000);
});
test('partner upload rejects arbitrary identifiers and unrecognized bytes',async()=>{await assert.rejects(uploadPartner({db:()=>assert.fail('unexpected')},{id:'../secret',kind:'insurance',data:'AA=='},()=>null),/invalide/);});
