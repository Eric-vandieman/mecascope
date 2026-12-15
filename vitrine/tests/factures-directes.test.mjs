import test from 'node:test';
import assert from 'node:assert/strict';
import {administerInvoice,handleDirectInvoiceWebhook,normalizeInvoice,invoiceConflict} from '../lib/factures-directes.mjs';
const a='11111111-abcd-4567-8111-abcdef123456',b='22222222-abcd-4567-8111-abcdef123456',invoiceRow='33333333-abcd-4567-8111-abcdef123456';
process.env.MECASCOPE_AVIS_SECRET='test-review-secret';
const mailId=i=>'44444444-abcd-4567-8111-'+String(i).padStart(12,'0');
const sentEvents={'email.delivered':'2026-12-14T14:31:21.230Z','email.opened':'2026-12-14T14:31:23.741Z'};
const source={id:a,reference:'TEST',contact:'Client fictif',email:'exemple@example.invalid'};
const payload={operation:'send',id:a,requestId:b,confirmed:true,recipient:source.email,plan:'france',name:'Client fictif',line1:'1 rue Fictive',postal:'72000',city:'Le Mans',country:'FR'};
function harness({existingPayment=false,mismatch=false,missingSendAck=false,vehicleRate=null,dossierDetails={},activeQuote=false,trackingDown=false,reviewAlreadyGiven=false}={}){
 let records=[],inv;const operations=[],mail=[],keys=new Map(),dossier={...source,details:dossierDetails,empreinte_statut:existingPayment?'autorisee':null,...(activeQuote?{devis_envoye_le:'2026-11-30',devis_decision:'en_attente'}:{})};
 if(vehicleRate!==null){
  Object.assign(dossier,{initial_paid_at:'2026-12-10',initial_session:'cs_live_QUOTE1',mode_paiement:'paiement_direct',devis_version:1,devis_total_personnalise_centimes:7900,
   details:{_meca_devis_interactif:true,_meca_intake_kind:'vehicle',...(vehicleRate===3?{_meca_devis_taux_vehicule:3}:{})}});
 }
 const fetcher=async(url,opt)=>{
  const u=new URL(url),p=u.pathname, method=opt.method;
  if(u.host==='db.example'){
   if(p.endsWith('meca_avis_facturation'))return Response.json(reviewAlreadyGiven?[{recu_le:'2026-12-14T20:00:00Z'}]:[]);
   if(p.endsWith('meca_demandes_unitaires'))return Response.json([dossier]);
   const body=opt.body&&JSON.parse(opt.body),query=Object.fromEntries(u.searchParams);
   if(p.endsWith('/rpc/meca_service_factures_courriels')){
    assert.deepEqual(body,{p_dossier:a});
    if(trackingDown)return new Response('',{status:503});
    return Response.json(Object.fromEntries(records.filter(r=>r.dossier_id===body.p_dossier).map(r=>[r.id,{
     payment:r.paiement_resend_id?{acceptedAt:r.envoye_le,events:sentEvents}:null,
     receipt:r.pdf_resend_id?{acceptedAt:r.pdf_envoye_le,events:{}}:null
    }])));
   }
   if(method==='POST'){
    if(records.some(x=>x.demande_id===body.demande_id||['preparation','open'].includes(x.statut)))return new Response('',{status:409});
    const row={...body,id:invoiceRow,statut:'preparation',cree_le:new Date().toISOString()};records.push(row);return Response.json([row]);
   }
   const rows=records.filter(r=>Object.entries(query).filter(([k,v])=>v.startsWith('eq.')||k==='statut'&&v==='neq.paid'||k==='envoi_tente_le'&&v==='is.null').every(([k,v])=>v==='neq.paid'?r[k]!=='paid':v==='is.null'?!r[k]:r[k]===v.slice(3)));
   if(method==='PATCH')rows.forEach(x=>{
    if(body.numero_stripe&&!x.numero_stripe&&!x.envoi_tente_le)x.reference_mensuelle='MS-1226001';
    Object.assign(x,body);
   });
   return Response.json(rows);
  }
  if(u.host==='api.resend.com'){
   const k=opt.headers['Idempotency-Key'];
   if(!keys.has(k)){mail.push(JSON.parse(opt.body));keys.set(k,{id:mailId(mail.length)});}
   return Response.json(keys.get(k));
  }
  assert.equal(u.host,'api.stripe.com'); assert.equal(opt.headers['Stripe-Version'],'2026-11-18.endive');
  if(p.endsWith('/checkout/sessions/cs_live_QUOTE1'))return Response.json({id:dossier.initial_session,livemode:true,mode:'payment',metadata:{service:'mecascope_devis_humain_v1',dossier_id:a,devis_version:'1'},client_reference_id:a,amount_total:7900,currency:'eur',status:'complete',payment_status:'paid'});
  if(method==='GET')return Response.json(inv);
  const x=Object.fromEntries(opt.body),k=opt.headers['Idempotency-Key'];
  assert.match(k,/^meca-facture-/);
  if(keys.has(k))return Response.json(keys.get(k));
  operations.push(p);
  let result;
  if(p.endsWith('/customers')){assert.equal(x.email,source.email);assert.equal(x['address[country]'],'FR');result={id:'cus_Test',livemode:true}}
  else if(p.endsWith('/invoices')){
   assert.equal(x.auto_advance,'false');assert.equal(x.collection_method,'send_invoice');assert.equal(x.pending_invoice_items_behavior,'exclude');
   inv={id:'in_Test',livemode:true,customer:x.customer,collection_method:x.collection_method,currency:'eur',total:0,status:'draft',
    metadata:{service:x['metadata[service]'],facture_id:x['metadata[facture_id]'],dossier_id:x['metadata[dossier_id]']}};
   result=inv;
  }else if(p.endsWith('/invoiceitems')){
   assert.equal(x.invoice,inv.id);inv.total=Number(x.amount)+(mismatch?25:0);
   result={invoice:inv.id,amount:Number(x.amount),livemode:true};
  }else if(p.endsWith('/finalize')){
   inv.status='open';inv.number='MECA-572';inv.status_transitions={finalized_at:1797250000};inv.hosted_invoice_url='https://invoice.stripe.com/i/fictif';result=inv;
  }else if(p.endsWith('/send'))result=inv;
  else throw Error('Unexpected route '+p);
  keys.set(k,structuredClone(result));
  if(missingSendAck&&p.endsWith('/send'))throw Error('Network interrupted');
  return Response.json(result);
 };
 const config={key:'stub',admin:'stub',url:'https://db.example',fetcher};
 return {config,operations,records,mail,getInvoice:()=>inv};
}
test('real presets and integer EUR amounts; billing street required',()=>{
 assert.equal(normalizeInvoice(payload).amount,3990);
 assert.equal(normalizeInvoice({...payload,plan:'expert',amount:3}).amount,6990);
 assert.equal(normalizeInvoice({...payload,plan:'custom',amount:5489,label:'Recherche à la demande'}).amount,5489);
 assert.throws(()=>normalizeInvoice({...payload,plan:'custom',amount:49,label:'Test'}));
 assert.throws(()=>normalizeInvoice({...payload,line1:''}));
});
test('confirmation, exact amount, direct pay, and replay cannot send twice',async()=>{
 const {config,operations}=harness();
 await assert.rejects(administerInvoice({...payload,confirmed:false},config),/Confirmez/);
 const first=await administerInvoice(payload,config);
 assert.equal(first.invoice.status,'open');assert.ok(first.invoice.sentAt);assert.equal(first.invoice.trackingReference,'MS-1226001');assert.equal(first.invoice.stripeNumber,'MECA-572');
 assert.equal(first.invoice.hostedUrl,'https://invoice.stripe.com/i/fictif');
 await administerInvoice(payload,config);
 assert.deepEqual(operations,['/v1/customers','/v1/invoices','/v1/invoiceitems','/v1/invoices/in_Test/finalize','/v1/invoices/in_Test/send']);
 await assert.rejects(administerInvoice({...payload,requestId:a},config),/déjà ouverte/);
});
test('active hold and wrong amount never generate an invoice finalization or email',async()=>{
 let h=harness({existingPayment:true});await assert.rejects(administerInvoice(payload,h.config),/Ne facturez pas deux fois/);
 assert.equal(h.operations.length,0);
 h=harness({mismatch:true});await assert.rejects(administerInvoice(payload,h.config),/mismatch/);
 assert.equal(h.operations.some(x=>/finalize|send/.test(x)),false);
});
test('network loss after Stripe sending uses same key, and webhook reflects verified paid status',async()=>{
 const h=harness({missingSendAck:true});
 await assert.rejects(administerInvoice(payload,h.config),/Network interrupted/);
 assert.ok(h.records[0].envoi_tente_le);assert.equal(h.records[0].envoye_le,undefined);
 const retry=await administerInvoice(payload,h.config);assert.ok(retry.invoice.sentAt);
 assert.equal(h.operations.filter(x=>x.endsWith('/send')).length,1);
 const inv=h.getInvoice();inv.status='paid';inv.amount_paid=3990;
 const res={status(n){this.code=n;return this},json(b){this.body=b;return this}};
 assert.equal(await handleDirectInvoiceWebhook({type:'invoice.paid',data:{object:inv}},res,h.config),true);
 assert.equal(res.code,200);assert.equal(h.records[0].statut,'paid');
 await handleDirectInvoiceWebhook({type:'invoice.paid',data:{object:inv}},res,h.config);
 assert.equal(res.code,200);assert.ok(h.records[0].regle_le);
});

test('historical and archived dossiers can prepare invoices; active quote and hold are explained',()=>{
 assert.equal(invoiceConflict({cloture_admin_le:'2026-12-01',devis_envoye_le:'2026-11-29',devis_decision:'en_attente'}),null);
 assert.equal(invoiceConflict({devis_envoye_le:'2026-11-29',devis_decision:'en_attente'}).code,'devis_actif');
 assert.equal(invoiceConflict({empreinte_statut:'autorisee'}).code,'paiement_en_cours');
 assert.equal(invoiceConflict({solde_paid_at:'2026-11-29'}).code,'deja_regle');
});

test('new and previously agreed vehicle rates stay distinct all the way to the Stripe invoice',async()=>{
 for(const [vehicleRate,amount] of [[3,22100],[1,2100]]){
  const h=harness({vehicleRate});
  const list=await administerInvoice({operation:'list',id:a},h.config);
  assert.equal(list.vehicleRate,vehicleRate);
  const balance={...payload,plan:'vehicule_solde',vehicleRate,amount,achat_vehicule:true,prix_vehicule:'10000'};
  await assert.rejects(administerInvoice({...balance,amount:amount+1},h.config),/Régénérez l’aperçu/);
  await assert.rejects(administerInvoice({...balance,vehicleRate:vehicleRate===1?3:1},h.config),/Régénérez l’aperçu/);
  assert.equal(h.operations.length,0);
  const out=await administerInvoice(balance,h.config);
  assert.equal(out.invoice.amount,amount);
  assert.equal(h.records[0].vehicule_taux_pct,vehicleRate);
  assert.equal(h.getInvoice().total,amount);
  await administerInvoice(balance,h.config);
  assert.equal(h.operations.filter(x=>x.endsWith('/send')).length,1);
 }
});

test('a separate custom line works on vehicle and inspection dossiers, but not against an active quote',async()=>{
 for(const kind of ['vehicle','inspection']){
  const custom={...payload,plan:'custom',amount:4112,label:'Autre prestation convenue'};
  const h=harness({dossierDetails:{_meca_intake_kind:kind}});
  const out=await administerInvoice(custom,h.config);
  assert.equal(out.invoice.amount,4112);
  assert.equal(out.invoice.vehicleStage,null);
  assert.equal(out.invoice.inspectionStage,null);
  const conflict=harness({dossierDetails:{_meca_intake_kind:kind},activeQuote:true});
  await assert.rejects(administerInvoice(custom,conflict.config),/devis déjà envoyé/);
  assert.deepEqual(conflict.operations,[]);
 }
});

test('branded PDF preview is read-only and the customer PDF is sent only after payment',async()=>{
 const originalKey=process.env.RESEND_API_KEY;process.env.RESEND_API_KEY='mock';
 try{
  const h=harness();
  const document={serviceDate:'2025-12-10',includes:'Recherche de références\nVérification des annonces'};
  const input={...payload,amount:3990,document};
  const preview=await administerInvoice({...input,operation:'preview_pdf'},h.config);
  assert.match(preview.pdf,/^JVBER/);
  assert.equal(h.records.length,0);assert.equal(h.operations.length,0);assert.equal(h.mail.length,0);
  await assert.rejects(administerInvoice({...input,document:{...document,serviceDate:''}},h.config),/date réelle/);
  const created=await administerInvoice(input,h.config);
  assert.equal(created.invoice.branded,true);
  assert.equal(created.invoice.pdfUrl,null);
  assert.equal(h.mail.length,1);assert.equal(h.mail[0].subject,'Votre lien de paiement Mécascope');assert.equal(h.mail[0].attachments,undefined);assert.match(h.mail[0].text,/MS-1226001/);
  assert.equal(h.operations.some(p=>p.endsWith('/send')),false);
  assert.equal(h.records[0].document_data.address.line1,input.line1);
  await assert.rejects(administerInvoice({id:a,operation:'paid_pdf',invoiceId:invoiceRow},h.config),/indisponible/);
  const inv=h.getInvoice();
  const res={status(n){this.code=n;return this},json(b){this.body=b;return this}};
  await handleDirectInvoiceWebhook({type:'invoice.paid',data:{object:inv}},res,h.config);
  assert.equal(res.code,500);assert.equal(h.mail.length,1);
  inv.status='paid';inv.amount_paid=3990;inv.status_transitions.paid_at=1797250100;
  await handleDirectInvoiceWebhook({type:'invoice.paid',data:{object:inv}},res,h.config);
  assert.equal(res.code,200);assert.equal(h.mail.length,2);
  assert.match(h.mail[1].attachments[0].content,/^JVBER/);assert.match(h.mail[1].text,/MS-1226001/);
  assert.equal(h.mail[1].attachments[0].filename,'Mecascope-Facture-MECA-572.pdf');
  assert.ok(h.records[0].pdf_envoye_le);
  const downloaded=await administerInvoice({id:a,operation:'paid_pdf',invoiceId:invoiceRow},h.config);
  assert.equal(downloaded.pdf,h.mail[1].attachments[0].content);
  await handleDirectInvoiceWebhook({type:'invoice.paid',data:{object:inv}},res,h.config);
  assert.equal(h.mail.length,2);
 }finally{if(originalKey===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=originalKey;}
});

test('editable mails preview the amount without an active link, then send through Stripe and Resend in order',async()=>{
 const originalKey=process.env.RESEND_API_KEY;process.env.RESEND_API_KEY='mock';
 try{
  const h=harness({dossierDetails:{part:'Clignotant arrière'}});
  const document={serviceDate:'2025-12-10',includes:'Recherche de références\nVérification des annonces'};
  const input={...payload,amount:3990,document};
  const initial=await administerInvoice({...input,operation:'preview_pdf',emailOnly:true},h.config);
  assert.match(initial.emails.payment.body,/Clignotant arrière/);
  assert.match(initial.emails.payment.body,/Recherche de références/);
  assert.match(initial.emails.payment.html,/Payer la facture · 39,90 €/);
  assert.doesNotMatch(initial.emails.payment.html,/href=/);
  assert.equal(initial.pdf,undefined);
  assert.equal(h.operations.length,0);
  assert.equal(h.mail.length,0);
  const messages={payment:{subject:'Règlement de votre recherche',body:'Bonjour,\n\nLa recherche est terminée. <script>alert(1)</script>'},receipt:{subject:'Merci pour votre règlement',body:'Bonjour,\n\nMerci à vous.'}};
  const edited=await administerInvoice({...input,operation:'preview_pdf',emailOnly:true,document:{...document,messages}},h.config);
  assert.equal(edited.emails.receipt.body,messages.receipt.body);
  assert.match(edited.emails.payment.html,/&lt;script&gt;/);
  assert.doesNotMatch(edited.emails.payment.html,/<script>/);
  await assert.rejects(administerInvoice({...input,operation:'preview_pdf',emailOnly:true,document:{...document,messages:{payment:{subject:'Bonjour\nCC : client'}}}},h.config),/longueur/);
  const created=await administerInvoice({...input,document:{...document,messages}},h.config);
  assert.equal(created.invoice.amount,3990);
  assert.equal(h.mail.length,1);assert.equal(h.mail[0].subject,messages.payment.subject);
  assert.match(h.mail[0].html,/href="https:\/\/invoice\.stripe\.com\/i\/fictif"/);
  assert.match(h.mail[0].html,/Payer la facture · 39,90 €/);
  assert.equal(h.mail[0].attachments,undefined);
  const inv=h.getInvoice();
  inv.status='paid';inv.amount_paid=3990;inv.status_transitions.paid_at=1797250100;
  const res={status(n){this.code=n;return this},json(b){this.body=b;return this}};
  await handleDirectInvoiceWebhook({type:'invoice.paid',data:{object:inv}},res,h.config);
  assert.equal(res.code,200);
  assert.equal(h.mail.length,2);assert.equal(h.mail[1].subject,messages.receipt.subject);
  assert.match(h.mail[1].html,/avis-client\.html\?paiement=1#t=/);
  assert.match(h.mail[1].html,/Laisser un avis sur Mécascope/);
  assert.match(h.mail[1].text,/Merci à vous.*MECA-572.*39,90 €/s);
  assert.match(h.mail[1].attachments[0].content,/^JVBER/);
  await handleDirectInvoiceWebhook({type:'invoice.paid',data:{object:inv}},res,h.config);
  assert.equal(h.mail.length,2);
 }finally{if(originalKey===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=originalKey;}
});

test('invoice email tracking is dossier-only and separates payment mail from paid PDF',async()=>{
 const originalKey=process.env.RESEND_API_KEY;process.env.RESEND_API_KEY='mock';
 try{
  const h=harness();
  const input={...payload,document:{serviceDate:'2025-12-10',includes:'Recherche de références'}};
  await administerInvoice(input,h.config);
  assert.equal(h.records[0].paiement_resend_id,mailId(1));
  assert.equal(h.records[0].pdf_resend_id,undefined);
  await administerInvoice(input,h.config);
  assert.equal(h.mail.length,1);
  const first=(await administerInvoice({operation:'list',id:a},h.config)).invoices[0];
  assert.deepEqual(first.mailTracking,{payment:{acceptedAt:first.sentAt,events:sentEvents},receipt:null});
  assert.equal(JSON.stringify(first).includes(mailId(1)),false);
  const inv=h.getInvoice();inv.status='paid';inv.amount_paid=3990;inv.status_transitions.paid_at=1797250100;
  const res={status(n){this.code=n;return this},json(b){this.body=b;return this}};
  await handleDirectInvoiceWebhook({type:'invoice.paid',data:{object:inv}},res,h.config);
  const paid=(await administerInvoice({operation:'list',id:a},h.config)).invoices[0];
  assert.equal(h.records[0].pdf_resend_id,mailId(2));
  assert.deepEqual(paid.mailTracking.receipt,{acceptedAt:paid.pdfSentAt,events:{}});
  assert.equal(h.mail.length,2);
  const degraded=harness({trackingDown:true});
  await administerInvoice(input,degraded.config);
  const stillVisible=(await administerInvoice({operation:'list',id:a},degraded.config)).invoices[0];
  assert.equal(stillVisible.status,'open');assert.equal(stillVisible.mailTrackingUnavailable,true);
 }finally{if(originalKey===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=originalKey;}
});

 test('receipt contains a paid link but does not ask a customer who has already answered',async()=>{
 const old=process.env.RESEND_API_KEY;process.env.RESEND_API_KEY='stub';
 try{
  const h=harness({reviewAlreadyGiven:true});
  await administerInvoice({...payload,document:{serviceDate:'2025-12-14',includes:'Vérification de la référence et de la disponibilité.'}},h.config);
  const inv=h.getInvoice();
  inv.status='paid';inv.amount_paid=3990;inv.status_transitions.paid_at=1797250100;
  const res={status(n){this.code=n;return this},json(b){this.body=b;return this}};
  await handleDirectInvoiceWebhook({type:'invoice.paid',data:{object:inv}},res,h.config);
  assert.equal(res.code,200);
  assert.match(h.mail[1].html,/Voir le règlement sur Mécascope/);
  assert.doesNotMatch(h.mail[1].html,/Laisser un avis sur Mécascope/);
 }finally{if(old===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=old;}
 });
