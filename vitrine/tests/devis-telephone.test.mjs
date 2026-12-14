import test from 'node:test';
import assert from 'node:assert/strict';
import {telephoneDecision,telephoneBlock,registerTelephoneDecision} from '../lib/devis-telephone.mjs';
import {invoiceConflict} from '../lib/factures-directes.mjs';
const id='3bcaad7d-2641-4263-a91f-902637d52794',now=()=> '2026-12-14T13:55:00.000Z';
const quote={id,statut:'devis_envoye',offre:'ciblee',mode_paiement:'empreinte',devis_decision:'en_attente',devis_version:2,devis_envoye_le:now(),modifie_le:now(),details:{part:'Boîte automatique'}};
const payload={id,decision:'accepte',quoteVersion:2,montant:3990,confirmed:true};
function mock(initial=quote,{invoice=false,stale=false}={}){
 let state=initial;
 const calls=[];
 return {read:()=>state,calls,query:async (path,options)=>{
  calls.push(path);
  if(options?.method==='PATCH'){
   assert.match(path,/devis_decision=eq.en_attente/);
   assert.match(path,/empreinte_payment_intent=is.null/);
   assert.match(path,/modifie_le=eq\./);
   if(stale)return [];
   state={...state,...JSON.parse(options.body)};return [state];
  }
  if(path.startsWith('meca_factures_directes'))return invoice?[{id:'exists'}]:[];
  return [state];
 }};
}
test('legacy parts quote: verbal agreement opens invoice, not a financial or online signature event',async()=>{
 const x=mock();assert.equal(invoiceConflict(quote).code,'devis_actif');
 const response=await registerTelephoneDecision(payload,x.query,'admin-id',{now});
 assert.equal(response.status,200);assert.equal(response.montant,3990);
 const d=x.read();assert.equal(d.details.part,'Boîte automatique');assert.equal(d.devis_accepte_le,undefined);
 assert.equal(telephoneDecision(d).admin_id,'admin-id');assert.equal(invoiceConflict(d),null);
 assert.equal(invoiceConflict({...d,solde_paid_at:now()}).code,'deja_regle');
 assert.equal(invoiceConflict({...d,initial_session:'session'}).code,'paiement_en_cours');
 assert.equal((await registerTelephoneDecision(payload,x.query,'admin-id',{now})).status,200);
 assert.equal(x.calls.length,4);
});
test('refusal blocks invoice and subsequent agreement on this version; a new version is independent',async()=>{
 const x=mock();assert.equal((await registerTelephoneDecision({...payload,decision:'refuse'},x.query,'admin-id',{now})).status,200);
 assert.equal(x.read().statut,'refuse');assert.equal(invoiceConflict(x.read()).code,'devis_refuse_telephone');
 assert.equal((await registerTelephoneDecision(payload,x.query,'admin-id',{now})).status,409);
 assert.equal(telephoneDecision({...x.read(),devis_version:3}),null);
});
test('rejects invalid amount, stale screen, competing payment, vehicle, and active invoice',async()=>{
 for(const data of [{...payload,montant:12.3},{...payload,confirmed:false}])assert.equal((await registerTelephoneDecision(data,mock().query,'admin')).status,400);
 for(const d of [{...quote,devis_version:3},{...quote,empreinte_statut:'autorisee'},{...quote,initial_session:'cs'}, {...quote,details:{_meca_intake_kind:'vehicle'}},{...quote,devis_decision:'accepte'}])assert.equal((await registerTelephoneDecision(payload,mock(d).query,'admin')).status,409);
 assert.equal((await registerTelephoneDecision(payload,mock(quote,{invoice:true}).query,'admin')).status,409);
 assert.equal((await registerTelephoneDecision(payload,mock(quote,{stale:true}).query,'admin')).status,409);
 assert.equal(telephoneBlock(quote),null);
});
