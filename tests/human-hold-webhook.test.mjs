import test from 'node:test';
import assert from 'node:assert/strict';
import webhook from '../vitrine/lib/empreinte-webhook-handler.mjs';

test('Stripe confirme une empreinte incomplète à débiter sans la capturer et envoie un récapitulatif durable une seule fois',async t=>{
 const vars={STRIPE_WEBHOOK_SECRET:'whsec_factice',RESEND_API_KEY:'fake',MECASCOPE_MAIL_FROM:'Mécascope <recette@example.invalid>'};
 const old=Object.fromEntries(Object.keys(vars).map(k=>[k,process.env[k]]));
 Object.assign(process.env,vars);
 t.after(()=>{for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 const id='441bfb18-0c6b-47b6-b35e-0dcd3703d23e',pi='pi_testHold',charge='ch_testHold';
 const limit=Math.floor(Date.now()/1000)+5*86400;
 const dossier={id,reference:'MEC-H-TEST',email:'recette@example.invalid',mode_paiement:'empreinte',offre:'expert',
  devis_decision:'accepte',devis_accepte_le:new Date().toISOString(),devis_total_personnalise_centimes:6990,
  express_option:'24h',reservation_option:true,
  details:{_meca_human_hold_v1:true,_meca_human_session:id,_meca_web_credit_centimes:490,
   _meca_consentement_version:'humain-empreinte-20261202',_meca_demarrage_anticipe:true,_meca_retractation_explicite:true,
   _meca_reservation_devis_centimes:500,_meca_livraison_souhaitee:true,_meca_human_hold_max_centimes:14000,
   brand:'Seat',model:'Leon',part:'Aile avant droite',budget:'250'}};
 const escrow={id:pi,latest_charge:charge,capture_method:'manual',livemode:true,currency:'eur',
  status:'requires_capture',amount:14000,metadata:{service:'mecascope_unitaire_empreinte',dossier_id:id}};
 let sent=0, linked=0;
 t.mock.method(globalThis,'fetch',async (u,o={})=>{
  assert.ok(!u.endsWith('/capture'));
  if(u.includes('/payment_intents/'))return Response.json(escrow);
  if(u.includes('/charges/'))return Response.json({id:charge,payment_intent:pi,payment_method_details:{card:{capture_before:limit}}});
  if(u==='https://api.resend.com/emails'){
   sent++;const mail=JSON.parse(o.body);assert.equal(mail.to[0],dossier.email);
   assert.match(mail.text,/Aucun débit au démarrage/);assert.match(mail.text,/Gestion de livraison/);
   assert.match(mail.text,/4,90/);assert.match(mail.text,/Aile avant droite/);
   return Response.json({id:'msg_factice'});
  }
  if(o.method==='PATCH'&&u.includes('devis_email_envoye_le=is.null')){
   Object.assign(dossier,JSON.parse(o.body));return Response.json({});
  }
  if(o.method==='PATCH'){
   if(dossier.empreinte_payment_intent)return Response.json([]);
   const changes=JSON.parse(o.body);linked++; assert.equal(changes.empreinte_capture_avant,new Date(limit*1000).toISOString());
   assert.equal(changes.empreinte_statut,'autorisee');Object.assign(dossier,changes);return Response.json([dossier]);
  }
  return Response.json([dossier]);
 });
 async function run(){
  const res={status(c){this.code=c;return this;},json(data){this.data=data;return this;}};
  const event={type:'checkout.session.completed',data:{object:{mode:'payment',payment_status:'unpaid',payment_intent:pi,
   metadata:{service:'mecascope_unitaire_empreinte',dossier_id:id}}}};
  await webhook(event,res,{key:'sk_live_factice',url:'https://mock.invalid',admin:'admin'});
  assert.equal(res.code,200);
 }
 await run();await run();assert.equal(sent,1);assert.equal(linked,1);
});
