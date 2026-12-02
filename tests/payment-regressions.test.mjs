import assert from 'node:assert/strict';
import test from 'node:test';
import handleAuto from '../vitrine/lib/auto-payment-webhook.mjs';
import handleEmpreinte from '../vitrine/lib/empreinte-webhook-handler.mjs';
import {CLE_RESERVATION_DEVIS,montantAutorisationDevis,montantCaptureDevis,tarifReservationDevis} from '../vitrine/lib/empreinte-montant.mjs';

const user='ca440a79-13dc-4b89-a37d-e66e2d9bf5ef';
const quote='93c828c5-ec9b-438e-8e71-405cfdb9fbc7';
const order='75af01c1-df05-4d30-bf38-d9288cf9dfc9';
const cfg={key:'fake',url:'https://mock.invalid',admin:'fake'};
const response=()=>({code:null,data:null,status(n){this.code=n;return this;},json(data){this.data=data;return this;}});

test('confirmation des deux prix Web et reconnaissance des anciennes commandes',async t=>{
 const old=process.env.MECASCOPE_AUTO_PAYMENTS_ENABLED;
 process.env.MECASCOPE_AUTO_PAYMENTS_ENABLED='true';
 t.after(()=>{if(old===undefined)delete process.env.MECASCOPE_AUTO_PAYMENTS_ENABLED;else process.env.MECASCOPE_AUTO_PAYMENTS_ENABLED=old;});
 const calls=[];
 let session,intent;
 t.mock.method(globalThis,'fetch',async (url,options)=>{
  if(url.includes('/checkout/sessions/'))return Response.json(session);
  if(url.includes('/payment_intents/'))return Response.json(intent);
  calls.push([url.split('/').at(-1),JSON.parse(options.body)]);
  return Response.json(true);
 });
 for(const amount of [490,990,1990]){
  const metadata={service:'mecascope_auto',recherche_id:quote,commande_id:order,utilisateur:user,montant_centimes:String(amount)};
  session={id:'cs_live_meca',mode:'payment',livemode:true,status:'complete',payment_status:'paid',currency:'eur',amount_total:amount,metadata,payment_intent:'pi_meca'};
  let res=response();
  const confirm={type:'checkout.session.completed',data:{object:session}};
  await handleAuto(confirm,res,cfg);
  assert.equal(res.code,200);
  assert.equal(calls.at(-1)[0],'meca_auto_enregistrer_intent');
  assert.equal(calls.at(-1)[1].p_montant,amount);
  intent={id:'pi_meca',livemode:true,currency:'eur',amount_received:amount,metadata,latest_charge:{amount_refunded:amount}};
  const refund={type:'charge.refunded',data:{object:{payment_intent:'pi_meca'}}};
  res=response(); await handleAuto(refund,res,cfg);
  assert.equal(res.data.refund,true);
  assert.equal(calls.at(-2)[0],'meca_auto_marquer_remboursement');
  assert.equal(calls.at(-2)[1].p_montant,amount);
  assert.equal(calls.at(-1)[0],'meca_auto_synchroniser_remboursement_reclamation');
  const before=calls.length;
  intent.latest_charge.amount_refunded=amount-1;
  res=response(); await handleAuto(refund,res,cfg);
  assert.equal(res.data.partial_refund,true);
  assert.equal(calls.length,before);
 }
 const before=calls.length;
 session={...session,amount_total:491,metadata:{...session.metadata,montant_centimes:'490'}};
 const res=response();
 t.mock.method(console,'error',()=>{});
 await handleAuto({type:'checkout.session.completed',data:{object:session}},res,cfg);
 assert.equal(res.code,503);
 assert.equal(calls.length,before);
});

test('la création et la validation de l’empreinte partagent le montant devis + options',async t=>{
 const writes=[];
 let row,pi;
 t.mock.method(globalThis,'fetch',async (url,options)=>{
  if(url.includes('/payment_intents/'))return Response.json(pi);
  if(options.method==='PATCH'){writes.push(JSON.parse(options.body));return Response.json([{id:quote}]);}
  assert.match(url,/reservation_option,details/);
  return Response.json([row]);
 });
 const e={type:'checkout.session.completed',data:{object:{mode:'payment',payment_status:'unpaid',payment_intent:'pi_meca',metadata:{service:'mecascope_unitaire_empreinte',dossier_id:quote}}}};
 for(const [offre,express_option,reservation_option,devis_total_personnalise_centimes,expected,tarif] of [
  ['ciblee',null,false,null,3900],['ciblee',null,true,null,4900],['ciblee','48h',false,null,5900],
  ['ciblee','48h',true,null,6900],['ciblee','24h',true,null,9900],
  ['expert','24h',true,20150,26150],['web_mondiale',null,false,null,1900],
  ['ciblee',null,true,null,4400,500],['ciblee','48h',true,null,6400,500],
  ['ciblee','24h',true,null,9400,500],['expert','24h',true,20150,25650,500]
 ]){
  row={details:tarif?{[CLE_RESERVATION_DEVIS]:tarif}:{},id:quote,mode_paiement:'empreinte',devis_decision:'accepte',offre,express_option,reservation_option,devis_total_personnalise_centimes};
  assert.equal(montantAutorisationDevis(row),expected);
  pi={id:'pi_meca',currency:'eur',status:'requires_capture',capture_method:'manual',livemode:true,metadata:{service:'mecascope_unitaire_empreinte',dossier_id:quote},amount:expected};
  const res=response();await handleEmpreinte(e,res,cfg);
  assert.equal(res.code,200);
  assert.equal(writes.at(-1).empreinte_montant_centimes,expected);
  assert.equal(writes.at(-1).empreinte_statut,'autorisee');
 }
 assert.equal(montantAutorisationDevis({...row,offre:'web_mondiale',reservation_option:true}),null);
 const before=writes.length;
 row={...row,offre:'ciblee',reservation_option:true,devis_total_personnalise_centimes:null};
 pi={...pi,amount:3900};
 const res=response();await handleEmpreinte(e,res,cfg);
 assert.equal(res.code,409);
 assert.equal(writes.length,before);
});


test('nouveaux devis à 5 €, anciens à 10 €, capture sans supplément non acquis',()=>{
 const pending={mode_paiement:'empreinte',offre:'ciblee',devis_decision:'en_attente'};
 assert.equal(tarifReservationDevis(pending),500);
 assert.equal(tarifReservationDevis({...pending,details:{[CLE_RESERVATION_DEVIS]:1000}}),500);
 const legacy={...pending,devis_decision:'accepte',reservation_option:true,empreinte_montant_centimes:4900};
 const recent={...legacy,details:{[CLE_RESERVATION_DEVIS]:500},empreinte_montant_centimes:4400};
 for(const [d,hold] of [[legacy,4900],[recent,4400]]){
  assert.equal(montantAutorisationDevis(d),hold);
  assert.equal(montantCaptureDevis(d),3900);
  assert.equal(montantCaptureDevis({...d,reservation_validee:true}),hold);
 }
 assert.equal(montantCaptureDevis({...recent,empreinte_montant_centimes:4900}),null);
 assert.equal(montantCaptureDevis({...legacy,empreinte_montant_centimes:4400}),null);
});
