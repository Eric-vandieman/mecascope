import test from 'node:test';
import assert from 'node:assert/strict';
import handle from '../vitrine/api/unitaire.mjs';
import {decompteEmpreinteHumaineV2,montantAutorisationDevis,montantCaptureDevis} from '../vitrine/lib/empreinte-montant.mjs';
import {createHash,createHmac} from 'node:crypto';

const id='31d74708-f2ea-4ac5-ac95-fe757ac0cbd8',uid='e8b35097-e0b4-4a2d-a351-67be9f5d490b';
const host='mecascope.test', token=createHmac('sha256','test-only').update('meca-unitaire-v1:'+id+':devis_envoye').digest('hex');
const accepted=new Date(Date.now()-100000000).toISOString();
const dayPast=new Date(Date.now()-26*3600000).toISOString();
const env={SUPABASE_URL:'https://mock.invalid',SUPABASE_PUBLISHABLE_KEY:'mock',SUPABASE_SERVICE_ROLE_KEY:'mock',STRIPE_SECRET_KEY:'sk_live_mock',RESEND_API_KEY:'mock',MECASCOPE_MAIL_FROM:'no-reply@example.test',MECASCOPE_ENABLE_LIVE_BILLING:'true',STRIPE_WEBHOOK_SECRET:'test-only'};
const makeDetails=()=>({_meca_human_hold_v1:true,_meca_human_session:uid,_meca_web_credit_centimes:490,
 _meca_livraison_souhaitee:true,_meca_reservation_devis_centimes:500,_meca_human_hold_max_centimes:11000,
 _meca_consentement_version:'humain-empreinte-20261202',_meca_demarrage_anticipe:true,_meca_retractation_explicite:true});
const make=()=>({id,reference:'M-TEST',offre:'ciblee',mode_paiement:'empreinte',statut:'devis_envoye',devis_decision:'accepte',devis_accepte_le:accepted,devis_version:1,
 devis_total_personnalise_centimes:3990,express_option:'24h',reservation_option:true,options_paiement_avance:true,
 email:'client@example.test',jeton_hash:createHash('sha256').update(token).digest('hex'),details:makeDetails()});

test('nouveau devis : montant plafonné, crédit autorisé et validité des consentements',()=>{
 const d=make();
 assert.equal(montantAutorisationDevis(d),11000);
 for(const key of ['_meca_consentement_version','_meca_demarrage_anticipe','_meca_retractation_explicite','_meca_human_hold_max_centimes','_meca_human_session']){
  const details={...d.details};delete details[key];assert.equal(montantAutorisationDevis({...d,details}),null);
 }
 assert.equal(montantAutorisationDevis({...d,details:{...d.details,_meca_web_credit_centimes:1990}}),null);
 assert.equal(montantAutorisationDevis({...d,devis_total_personnalise_centimes:14900}),null);
 assert.equal(montantCaptureDevis({...d,empreinte_montant_centimes:11000}),null);
 const verified={...d,details:{...d.details,_meca_resultat_scope_confirme:true,_meca_livraison_confirmee:true},
  empreinte_montant_centimes:11000,express_validee:true,recherche_debut_le:dayPast,resultat_verifie_le:new Date().toISOString()};
 assert.equal(montantCaptureDevis(verified),5500); // base 39,90 - 4,90 + livraison seule
 assert.equal(decompteEmpreinteHumaineV2(verified).expressDu,0);
 assert.equal(montantCaptureDevis({...verified,details:{...verified.details,_meca_livraison_souhaitee:false,_meca_human_hold_max_centimes:9000},empreinte_montant_centimes:9000}),3500);
 assert.equal(montantCaptureDevis({...verified,empreinte_montant_centimes:200000}),null);
});

test('nouveau devis : accès invité, autorisation sans débit, vérification, avis puis capture et contestation',async t=>{
 const old=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));Object.assign(process.env,env);
 t.after(()=>{for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
 let row=make();
 const sent=[],stripePosted=[];
 t.mock.method(globalThis,'fetch',async (path,options)=>{
  if(path.endsWith('/auth/v1/user')){
   const auth=options.headers.Authorization;
   if(auth==='Bearer owner')return Response.json({id:uid});
   if(auth==='Bearer admin')return Response.json({id:'admin-test',email_confirmed_at:accepted});
   return Response.json({id:'different'});
  }
  if(path.includes('/meca_admins?'))return Response.json([{user_id:'admin-test'}]);
  if(path.includes('/meca_demandes_unitaires?')){
   if(options.method==='PATCH'){
    if(path.includes('resultat_refuse_client_le=is.null')&&row.resultat_refuse_client_le)return Response.json([]);
    if(path.includes('details->>_meca_capture_lancee_le=is.null')&&row.details._meca_capture_lancee_le)return Response.json([]);
    Object.assign(row,JSON.parse(options.body));return Response.json([row]);
   }
   return Response.json([row]);
  }
  if(path.startsWith('https://api.resend.com/')){sent.push(JSON.parse(options.body));return Response.json({id:'msg-test'});}
  if(path.startsWith('https://api.stripe.com/')){
   if(options.method==='POST'){
    stripePosted.push({path,body:new URLSearchParams(options.body)});
    if(path.endsWith('/capture'))return Response.json({id:'pi_testhold',status:'succeeded'});
    return Response.json({id:'cs_live_fake',url:'https://checkout.stripe.test/session'});
   }
   if(path.includes('/charges/'))return Response.json({payment_method_details:{card:{capture_before:Math.floor(Date.now()/1000)+24*3600}}});
   return Response.json({id:'pi_testhold',status:'requires_capture',currency:'eur',amount_capturable:11000,latest_charge:'ch_testhold'});
  }throw Error('fetch inattendu '+path);
 });
 async function call(action,data={},who='owner'){
  const method=action==='status'?'GET':'POST',headers={host,origin:'https://'+host};
  if(who==='admin')headers.authorization='Bearer admin';
  else if(who)headers.cookie='__Host-mecascope-particulier='+who;
  const req={method,headers,query:method==='GET'?{action,t:token}:{},body:{action,token,id,...data}};
  const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
  await handle(req,res);return res;
 }
 assert.equal((await call('status',{},'')).code,401);
 assert.equal((await call('status',{},'different')).code,401);
 const view=await call('status');
 assert.equal(view.body.empreinteMontant,110);
 assert.equal(view.body.accountReady,true);
 assert.equal(view.body.resultatNotifie,false);
 const checkout=await call('checkout',{stage:'initial'});
 assert.equal(checkout.code,200);
 assert.equal(stripePosted.at(-1).body.get('payment_intent_data[capture_method]'),'manual');
 assert.equal(stripePosted.at(-1).body.get('line_items[0][price_data][unit_amount]'),'11000');

 Object.assign(row,{recherche_debut_le:dayPast,empreinte_statut:'autorisee',empreinte_payment_intent:'pi_testhold',empreinte_montant_centimes:11000});
 const verification={clientSummary:'Moteur de référence conforme au modèle demandé, en stock et vérifié.',verificationNote:'Contrôles modèle, stock et prix enregistrés.',compatibilityVerified:true,stockVerified:true,priceVerified:true,withinApprovedBudget:true,expressEligible:true,reservationConfirmed:true,deliveryConfirmed:false};
 assert.equal((await call('admin-verify-result',verification,'admin')).code,400);
 assert.equal((await call('admin-verify-result',{...verification,scopeVerified:true},'admin')).code,200);
 assert.equal(row.express_validee,false);
 assert.equal(row.reservation_validee,true);
 assert.equal(row.details._meca_livraison_confirmee,false);
 assert.equal((await call('admin-capture-empreinte',{},'admin')).code,409);
 assert.equal((await call('result-decision',{choice:'accepter',autoriserPaiement:true})).code,409);
 assert.equal((await call('admin-request-result-validation',{},'admin')).code,200);
 assert.match(sent.at(-1).html,/40,00 €/);
 assert.equal((await call('admin-capture-empreinte',{},'admin')).code,409);
 row.devis_email_envoye_le=new Date().toISOString();
 const final=await call('status');assert.equal(final.body.resultatMontant,40);
 const ready=structuredClone(row);
 assert.equal((await call('result-objection',{type:'non-conformite',motif:'Modèle différent'})).code,200);
 assert.equal(row.details._meca_objection_type,'non-conformite');
 assert.equal((await call('admin-capture-empreinte',{},'admin')).code,409);
 assert.equal(stripePosted.filter(x=>x.path.endsWith('/capture')).length,0);
 row=ready;
 assert.equal((await call('admin-capture-empreinte',{},'admin')).code,200);
 assert.equal(stripePosted.at(-1).body.get('amount_to_capture'),'4000');
 assert.equal(row.empreinte_statut,'capturee');
 assert.equal((await call('result-objection',{type:'retractation',motif:''})).code,200);
 assert.equal(row.details._meca_objection_type,'retractation');
 assert.ok(row.details._meca_capture_lancee_le);
});
