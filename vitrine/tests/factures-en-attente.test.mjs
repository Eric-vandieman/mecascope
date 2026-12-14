import test from 'node:test';
import assert from 'node:assert/strict';
import {administerInvoice} from '../lib/factures-directes.mjs';
function inventory(states){
 const seen=[];
 const rows=states.map((s,i)=>({id:'local-'+i,dossier_id:'dossier-'+i,stripe_invoice_id:'in_Test'+i,stripe_customer_id:'cus_Test'+i,montant_centimes:3990}));
 const fetcher=async(url,opt)=>{
  const u=new URL(url);seen.push([u,opt.method]);
  if(u.host==='db.example'){
   assert.equal(u.searchParams.get('envoye_le'),'not.is.null');
   assert.equal(u.searchParams.get('statut'),'not.in.(paid,void)');
   return Response.json(rows);
  }
  assert.equal(u.host,'api.stripe.com');assert.equal(opt.method,'GET');
  const index=Number(u.pathname.split('in_Test')[1]);
  const row=rows[index];
  if(states[index]==='failure')return new Response('',{status:500});
  return Response.json({id:row.stripe_invoice_id,livemode:true,customer:row.stripe_customer_id,collection_method:'send_invoice',currency:'eur',total:3990,metadata:{service:'mecascope_facture_directe_v1',facture_id:row.id,dossier_id:row.dossier_id},...states[index]});
 };
 return {seen,config:{key:'test',url:'https://db.example',admin:'test',fetcher}};
}
test('sums only Stripe balance for sent, open invoices, including partial payments',async()=>{
 const {seen,config}=inventory([{status:'open',amount_remaining:1990},{status:'open',amount_remaining:3990},{status:'paid',amount_remaining:0},{status:'void',amount_remaining:0},{status:'uncollectible',amount_remaining:3990}]);
 assert.deepEqual(await administerInvoice({operation:'pending_summary'},config),{amount:5980,count:2});
 assert(seen.every(([,method])=>method==='GET'));
});
test('returns zero for no sent invoices but never reports an incomplete sum',async()=>{
 assert.deepEqual(await administerInvoice({operation:'pending_summary'},inventory([]).config),{amount:0,count:0});
 await assert.rejects(administerInvoice({operation:'pending_summary'},inventory([{status:'open',amount_remaining:3990},'failure']).config));
 await assert.rejects(administerInvoice({operation:'pending_summary'},inventory([{status:'draft',amount_remaining:3990}]).config));
});
