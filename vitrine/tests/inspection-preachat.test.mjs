import test from 'node:test';
import assert from 'node:assert/strict';
import {administerInvoice,inspectionAmounts} from '../lib/factures-directes.mjs';
const id='01000000-0000-0000-0000-000000000001';
const startId='01000000-0000-0000-0000-000000000002';
const endId='01000000-0000-0000-0000-000000000003';
const recipient='test@example.invalid';
const draft={id,recipient,confirmed:true,operation:'send',name:'Test',line1:'Test',postal:'72000',city:'Le Mans',country:'FR'};
const deposit={...draft,plan:'inspection_acompte',requestId:startId,accord_inspection:true,inspectionTotal:34900,inspectionLocation:'Le Mans, France'};
const balance={...draft,plan:'inspection_solde',requestId:endId,inspection_terminee:true,inspectionTotal:999100,inspectionLocation:'Montant à ignorer'};
function harness(){
 const rows=[],stripe=new Map(),d={id,reference:'TEST',email:recipient,details:{_meca_intake_kind:'vehicle',_meca_devis_interactif:true},initial_paid_at:'2026-12-09',devis_decision:'accepte'};
 const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
 const config={key:'sk_dummy',admin:'admin_dummy',url:'https://test-db.invalid',fetcher:async(input,opts)=>{
  const u=new URL(input),p=u.pathname.split('/'),field=opts.body instanceof URLSearchParams?Object.fromEntries(opts.body):null;
  if(u.hostname==='test-db.invalid'){
   if(p.at(-1)==='meca_demandes_unitaires')return reply([d]);
   const q=u.searchParams,filter=rows.filter(r=>['id','dossier_id','demande_id','inspection_etape'].every(k=>!q.has(k)||q.get(k)==='eq.'+r[k]));
   if(opts.method==='PATCH'){const r=filter[0];Object.assign(r,JSON.parse(opts.body));return reply([r]);}
   if(opts.method==='POST'){
    const body=JSON.parse(opts.body);
    if(rows.some(r=>r.inspection_etape===body.inspection_etape&&r.dossier_id===body.dossier_id))return reply({},409);
    const r={...body,id:body.demande_id,statut:'preparation',cree_le:new Date().toISOString()};
    rows.push(r);return reply([r]);
   }
   return reply(filter);
  }
  assert.equal(u.hostname,'api.stripe.com');
  if(p[2]==='customers')return reply({id:'cus_Trial'+rows.length,livemode:true});
  if(p[2]==='invoices'&&!p[3]){
   const invoice={id:'in_Trial'+rows.length,livemode:true,status:'draft',total:0,currency:'eur',customer:field.customer,collection_method:'send_invoice',
    metadata:{service:field['metadata[service]'],facture_id:field['metadata[facture_id]'],dossier_id:field['metadata[dossier_id]']}};
   assert.match(field.description,/70 % avant déplacement/);
   stripe.set(invoice.id,invoice);return reply(invoice);
  }
  if(p[2]==='invoiceitems'){const i=stripe.get(field.invoice);i.total=Number(field.amount);return reply({livemode:true,invoice:i.id,amount:i.total});}
  const i=stripe.get(p[3]);
  if(p[4]==='finalize'){i.status='open';i.hosted_invoice_url='https://invoice.stripe.com/i/REDACTED';}
  return reply(i);
 }};
 return {rows,stripe,run:b=>administerInvoice(b,config)};
}
test('70/30 exact to cent, rejects invalid prices',()=>{
 assert.deepEqual(inspectionAmounts(34900),{total:34900,deposit:24430,balance:10470});
 assert.deepEqual(inspectionAmounts(34901),{total:34901,deposit:24431,balance:10470});
 assert.deepEqual(inspectionAmounts(139001),{total:139001,deposit:97301,balance:41700});
 assert.throws(()=>inspectionAmounts(34899),{status:400});assert.throws(()=>inspectionAmounts(34900.5),{status:400});
});
test('inspection works independently of the vehicle quote; locks totals; requires paid deposit and report',async()=>{
 const {run,rows,stripe}=harness();
 await assert.rejects(run({...deposit,accord_inspection:false}),{status:400});
 await assert.rejects(run(balance),{status:409});
 const initial=await run(deposit);
 assert.equal(initial.invoice.amount,24430);assert.equal(initial.invoice.inspectionStage,'acompte');assert.equal(initial.invoice.status,'open');
 await assert.rejects(run(balance),{status:409});
 assert.equal((await run(deposit)).invoice.id,initial.invoice.id);
 await assert.rejects(run({...deposit,requestId:endId}),{status:409});
 const i=[...stripe.values()][0];i.status='paid';i.amount_paid=i.total;
 await assert.rejects(run({...balance,inspection_terminee:false}),{status:400});
 const final=await run(balance);
 assert.equal(rows.length,2);assert.equal(final.invoice.amount,10470);assert.equal(final.invoice.inspectionTotal,34900);
 assert.equal(final.invoice.inspectionLocation,'Le Mans, France');assert.ok(rows[1].inspection_fin_confirmee_le);
 assert.equal((await run(balance)).invoice.id,final.invoice.id);
});
