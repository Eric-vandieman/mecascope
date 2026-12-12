import {test} from 'node:test';
import assert from 'node:assert/strict';
import {confirmerRetrait,retraitApplicable} from '../lib/retractation-vehicule.mjs';
import {checkoutDevisDirect} from '../lib/paiement-devis-humain.mjs';
const d={details:{_meca_devis_interactif:true,_meca_intake_kind:'vehicle'},mode_paiement:'paiement_direct',devis_decision:'accepte',devis_accepte_le:'2026-12-11T19:00:00Z',email:'synthetique@example.test'};
const b={confirmation:true,nom:'Exemple <img>',prenom:'Camille',email:d.email};
const receipt={dossier_id:'00000000-0000-4000-8000-000000000001',reference:'MEC-VEH-TEST',devis_version:2,
 nom:b.nom,prenom:b.prenom,email:d.email,declaration:'Je vous informe que je me rétracte du devis de recherche de véhicule.',recue_le:'2026-12-12T10:22:05Z',initial_session:'cs_live_TEST'};
test('déclaration : devis accepté, confirmation explicite, identité de contact',async()=>{
 const never=()=>assert.fail('Appel externe inattendu');
 assert.equal(retraitApplicable({...d,details:{}}),false);
 assert.equal((await confirmerRetrait({...d,devis_decision:'en_attente'},b,'hash',{query:never})).status,409);
 assert.equal((await confirmerRetrait(d,{...b,confirmation:false},'hash',{query:never})).status,409);
 assert.equal((await confirmerRetrait(d,{...b,email:'autre@example.test'},'hash',{query:never})).status,400);
});
test('reçu daté, envoyé au dossier, contenu encodé et clef idempotente',async()=>{
 let expired=false,tracked=false;
 const q=await confirmerRetrait(d,b,'hash',{query:async (path,options)=>{
   if(path.startsWith('rpc/')){assert.equal(JSON.parse(options.body).p_hash,'hash');return receipt}
   assert.equal(JSON.parse(options.body).accuse_resend_id,'mail-id');tracked=true;
  },email:async (to,subject,html,options)=>{
   assert.equal(to,d.email);assert.ok(subject.includes(receipt.reference));assert.match(html,/&lt;img&gt;/);
   assert.match(options.plain,/11:22:05/);assert.match(options.idempotencyKey,/-v2$/);return 'mail-id';
  },expire:async a=>{assert.equal(a.initial_session,receipt.initial_session);expired=true}});
 assert.equal(q.status,200);assert.equal(q.emailAccepte,true);assert.match(q.texte,/Je vous informe/);
 assert.equal(tracked,true);assert.equal(expired,true);
});
test('rejeu de rétractation : reçu original, pas de nouvel e-mail',async()=>{
 const q=await confirmerRetrait(d,b,'hash',{query:async()=>({...receipt,accuse_resend_id:'existing',initial_paid_at:'2026-12-12T09:00:00Z'}),
  email:()=>assert.fail('Accusé déjà envoyé'),expire:()=>assert.fail('Règlement déjà confirmé')});
 assert.equal(q.recueLe,receipt.recue_le);assert.equal(q.emailAccepte,true);
});
test('un échec e-mail conserve le reçu téléchargeable et permet le renvoi',async()=>{
 const q=await confirmerRetrait(d,b,'hash',{query:async()=>({...receipt,initial_session:null}),email:async()=>{throw Error('simulation')}});
 assert.equal(q.status,200);assert.equal(q.emailAccepte,false);assert.match(q.texte,/Je vous informe/);
});
test('rétractation : aucun nouveau Checkout même si les autres conditions sont réunies',async()=>{
 const q=await checkoutDevisDirect({...d,id:receipt.dossier_id,statut:'devis_envoye',devis_total_personnalise_centimes:7900,
 initial_session:receipt.initial_session,details:{...d.details,_meca_vehicule_retractation_le:receipt.recue_le,
 _meca_devis_direct_cgv_le:d.devis_accepte_le}},'token',{key:'test',query:()=>assert.fail('Pas de nouveau paiement')});
 assert.equal(q.status,409);
});
