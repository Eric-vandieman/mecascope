import test from 'node:test';
import assert from 'node:assert/strict';
import {paidInvoiceLink,reviewLink,reviewToken,normalizeReview,collectInvoiceReview,adminInvoiceReview} from '../lib/avis-facture.mjs';
import {invoiceMessages,renderInvoiceMail} from '../lib/facture-mails.mjs';
const id='11111111-abcd-4567-8111-abcdef123456',dossier='22222222-abcd-4567-8111-abcdef123456';
const row={id,dossier_id:dossier,cree_le:new Date().toISOString(),document_data:{review_invite:true},envoye_le:new Date().toISOString(),statut:'open'};
const k='stub-signature-only',url=reviewLink(row,k),token=new URLSearchParams(new URL(url).hash.slice(1)).get('t');
test('review invitation grants only a time-limited, invoice-specific capability',()=>{
 assert.equal(reviewToken(token,k),id);
 assert.equal(reviewToken(token,k+'wrong'),null);
 assert.equal(reviewToken(token.replace(id,dossier),k),null);
 assert.equal(reviewToken(token,k,Date.now()/1000+100*86400),null);
 assert.equal(reviewLink({...row,document_data:{review_invite:false}},k),null);
 assert.equal(new URL(url).search,'');
});
test('private responses are accepted without consent and publishing identity is never retained without it',()=>{
 const privateReview=normalizeReview({quality:4,relationship:5,comment:'Un vrai retour',wish:'Autre service',first:'Marc',initial:'D',city:'Tours'});
 assert.equal(privateReview.accord_publication,false);
 assert.equal(privateReview.commentaire,'Un vrai retour');
 assert.equal(privateReview.prenom_public,'');
 assert.equal(privateReview.ville_publique,'');
 assert.throws(()=>normalizeReview({quality:5,relationship:5,consent:true}),/commentaire/);
 assert.throws(()=>normalizeReview({quality:5,relationship:5,consent:true,comment:'test',first:'Jean Dupont'}),/prénom/);
 const publicReview=normalizeReview({quality:1,relationship:2,consent:true,comment:'Avis critique',first:'Jean-Luc',initial:'D',city:'Le Mans',recommend:'non'});
 assert.equal(publicReview.accord_publication,true);assert.equal(publicReview.recommander,'non');assert.equal(publicReview.qualite,1);
});
test('form sends one response to the correct dossier and never exposes private fields to the link holder',async()=>{
 let saved=null;const calls=[];
 const query=async(path,opts={})=>{
  calls.push(path);
  if(path.startsWith('meca_factures_directes'))return [{id,dossier_id:dossier,envoye_le:row.envoye_le,statut:row.statut,review_invite:'true'}];
  if(path.startsWith('meca_demandes_unitaires'))return [{id:dossier}];
  if(opts.method==='POST'){saved??=JSON.parse(opts.body);return null;}
  if(path.includes('select=recu_le'))return saved?[{recu_le:row.cree_le}]:[];
  return saved?[{...saved,recu_le:row.cree_le}]:[];
 };
 assert.deepEqual(await collectInvoiceReview({operation:'info',token},query,k),{accepted:false});
 await assert.rejects(collectInvoiceReview({operation:'submit',token:'wrong'},query,k),/invalide/);
 assert.deepEqual(await collectInvoiceReview({operation:'submit',token,quality:4,relationship:5,comment:'Privé'},query,k),{accepted:true});
 assert.equal(saved.dossier_id,dossier);assert.equal(saved.facture_id,id);
 await collectInvoiceReview({operation:'submit',token,quality:1,relationship:2,comment:'Ne pas écraser'},query,k);
 assert.equal(saved.commentaire,'Privé');
 assert.deepEqual(await collectInvoiceReview({operation:'info',token},query,k),{accepted:true});
 const admin=await adminInvoiceReview(query,{id:dossier,contact:'Nom sensible',details:{part:'Clignotant'}});
 assert.equal(admin.review.commentaire,'Privé');
 assert.equal(admin.review.part,'Clignotant');
 assert.doesNotMatch(JSON.stringify(admin),/Nom sensible/);
});
test('warm email uses the linked name, actual scope, unchanged amount, and an inert review preview',()=>{
 const m=invoiceMessages({advance:false,lines:['Contrôle de la référence']},'Recherche manuelle de pièces',null,'Boîte automatique','Monsieur Exemple');
 assert.match(m.payment.body,/Bonjour Monsieur Exemple,/);
 assert.match(m.payment.body,/Merci d’avoir fait appel à Mécascope/);
 assert.match(m.payment.body,/Nous avons réalisé pour vous/);
 assert.match(m.payment.body,/Contrôle de la référence/);
 const draft=renderInvoiceMail('payment',m.payment,{amount:3990,reviewPreview:true});
 assert.match(draft.html,/Payer la facture · 39,90 €.*Laisser un avis sur Mécascope/s);
 assert.doesNotMatch(draft.html,/href="/);
 const real=renderInvoiceMail('payment',m.payment,{amount:3990,url:'https://invoice.stripe.com/i/EXEMPLE',reviewUrl:url});
 assert.match(real.html,/href="https:\/\/invoice\.stripe\.com\/i\/EXEMPLE"/);
 assert.ok(real.html.includes(url));
 assert.match(renderInvoiceMail('receipt',m.receipt,{amount:3990,number:'EXEMPLE'}).html,/facture acquittée est jointe en PDF/);
});

test('paid status is visible only with a valid token and a confirmed payment; prior reviews suppress the form',async()=>{
 const paid={...row,statut:'paid',regle_le:new Date().toISOString()};
 assert.equal(paidInvoiceLink(row,k),null);
 const link=new URL(paidInvoiceLink(paid,k));
 assert.equal(link.searchParams.get('paiement'),'1');
 const signed=new URLSearchParams(link.hash.slice(1)).get('t');
 let current={...row,review_invite:'true'},previous=[];
 const query=async(path)=>path.startsWith('meca_factures_directes')?[current]:path.startsWith('meca_demandes_unitaires')?[{id:dossier}]:previous;
 await assert.rejects(collectInvoiceReview({operation:'paid-info',token:signed},query,k),/invalide/);
 current={...paid,review_invite:'true'};
 assert.deepEqual(await collectInvoiceReview({operation:'paid-info',token:signed},query,k),{paid:true,reviewAllowed:true,accepted:false});
 previous=[{recu_le:paid.regle_le}];
 assert.deepEqual(await collectInvoiceReview({operation:'paid-info',token:signed},query,k),{paid:true,reviewAllowed:true,accepted:true});
 current.review_invite='false';
 assert.deepEqual(await collectInvoiceReview({operation:'paid-info',token:signed},query,k),{paid:true,reviewAllowed:false,accepted:false});
 await assert.rejects(collectInvoiceReview({operation:'submit',token:signed},query,k),/invalide/);
});
