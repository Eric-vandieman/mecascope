import assert from 'node:assert/strict';
import test from 'node:test';
import handle from '../lib/recherche-autonome-task.mjs';
import {isHumanPaymentAmount} from '../lib/human-payment-amounts.mjs';
import {expressDevisDansDelai,montantCaptureDevis} from '../lib/empreinte-montant.mjs';

const user='ca440a79-13dc-4b89-a37d-e66e2d9bf5ef', id='93c828c5-ec9b-438e-8e71-405cfdb9fbc7', human='11cf1986-95a9-49d5-836c-19dbcf7586ac', order='05ddccac-fdd8-4589-b8ea-2aacf2fa1570';
const host='mecascope.test';
const serviceWeb='mecascope_auto';
const env={SUPABASE_URL:'https://mock.invalid',SUPABASE_PUBLISHABLE_KEY:'mock',SUPABASE_SERVICE_ROLE_KEY:'mock',STRIPE_SECRET_KEY:'sk_live_mock',MECASCOPE_EXPRESS_PAYMENTS_ENABLED:'true',MECASCOPE_HUMAN_PAYMENTS_ENABLED:'true',MECASCOPE_ENABLE_LIVE_BILLING:'true'};

test('Express 24/48, reprise du bon paiement et réservation après Web France',async t=>{
 const old=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));
 Object.assign(process.env,env);
 t.after(()=>{for(const [key,value] of Object.entries(old)){if(value===undefined)delete process.env[key];else process.env[key]=value;}});
 const setup={};
 const calls=[];
 t.mock.method(globalThis,'fetch',async (url,opt)=>{
  calls.push([url,opt]);
  if(url.endsWith('/auth/v1/user'))return Response.json({id:user,email:'internal@sessions.mecascope.fr',app_metadata:{meca_auto_guest:true}});
  if(url.endsWith('/meca_auto_statut_recherche_humaine'))
   return Response.json({id:human,express_option:setup.express,statut:setup.express?'en_cours':'piece_trouvee',resultat_valide:!setup.express});
  if(url.endsWith('/meca_human_reinitialiser_session_expiree')){setup.reset=true;return Response.json(true);}
  if(/\/meca_(?:express|human)_preparer_commande$/.test(url))
   return Response.json({montant_centimes:setup.amount,commande_id:order,checkout_revision:setup.reset?1:0,stripe_session_id:setup.resume&&!setup.reset?'cs_live_existing':null});
  if(url.includes('/meca_auto_visiteurs?'))return Response.json(setup.contact?[{email:setup.contact}]:[]);
  if(url.endsWith('/checkout/sessions/cs_live_existing'))
   return Response.json({id:'cs_live_existing',livemode:true,mode:'payment',payment_status:'unpaid',status:setup.expired?'expired':'open',currency:'eur',amount_total:setup.amount,url:'https://checkout.stripe.com/preexisting',
    metadata:{service:setup.wrong?serviceWeb:setup.express?'mecascope_express_2':'mecascope_human_2',commande_id:order,recherche_humaine_id:human,utilisateur:user,montant_centimes:String(setup.amount)}});
  if(url.endsWith('/checkout/sessions'))
   return Response.json({id:'cs_live_created',url:'https://checkout.stripe.com/created'});
  if(/\/meca_(?:express|human)_attacher_session$/.test(url))return Response.json(true);
  throw Error('Appel inattendu '+url);
 });
 async function call(action,options){
  for(const key of Object.keys(setup))delete setup[key];
  Object.assign(setup,options);
  calls.length=0;
  const req={method:'POST',headers:{origin:'https://'+host,host,cookie:'__Host-mecascope-particulier=test'},body:{action,id}};
  const res={setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
  await handle(req,res);
  assert.equal(calls.some(([url])=>url.includes('meca_auto_session_paiement_attente')),false);
  return {code:res.code??200,body:res.body,payload:calls.find(([url])=>url.endsWith('/checkout/sessions'))?.[1]?.body};
 }
 for(const [express,amount] of [['24h',5000],['48h',2000]]){
  const res=await call('human-express-checkout',{express,amount,contact:'client@example.test'});
  assert.equal(res.code,200);
  assert.equal(res.payload.get('line_items[0][price_data][unit_amount]'),String(amount));
  assert.equal(res.payload.get('metadata[service]'),'mecascope_express_2');
  assert.equal(res.payload.get('customer_email'),'client@example.test');
 }
 for(const [action,express,amount] of [['human-express-checkout','48h',2000],['human-checkout',undefined,4000]]){
  const resumed=await call(action,{express,amount,resume:true});
  assert.equal(resumed.body.checkout_url,'https://checkout.stripe.com/preexisting');
  assert.equal(resumed.payload,undefined);
  const refused=await call(action,{express,amount,resume:true,wrong:true});
  assert.equal(refused.code,409);
  assert.equal(refused.body.checkout_url,undefined);
  assert.equal(refused.payload,undefined);
  const renewed=await call(action,{express,amount,resume:true,expired:true});
  assert.equal(renewed.code,200);
  assert.equal(renewed.body.checkout_url,'https://checkout.stripe.com/created');
  assert.match(calls.find(([url])=>url.endsWith('/checkout/sessions'))[1].headers['Idempotency-Key'],express?/-1$/:/-1-4000$/);

 }
 for(const amount of [4000,7000]){
  assert.equal(isHumanPaymentAmount(amount),true);
  const res=await call('human-checkout',{amount,contact:'internal@sessions.mecascope.fr'});
  assert.equal(res.code,200);
  assert.equal(res.payload.get('line_items[0][price_data][unit_amount]'),String(amount));
  assert.equal(res.payload.get('metadata[service]'),'mecascope_human_2');
  assert.equal(res.payload.has('customer_email'),false);
 }
});

test('dévis à empreinte : capture sans Express tardif, sans preuve ou non choisi',()=>{
 const base={offre:'ciblee',mode_paiement:'empreinte',devis_decision:'accepte',reservation_option:true,
  details:{_meca_reservation_devis_centimes:500},recherche_debut_le:'2026-11-27T09:00:00Z'};
 for(const [option,hold,hours] of [['24h',9400,24],['48h',6400,48]]){
  const date=(offset)=>new Date(Date.parse(base.recherche_debut_le)+offset*3600000).toISOString();
  const d={...base,express_option:option,empreinte_montant_centimes:hold,express_validee:true,resultat_verifie_le:date(hours)};
  assert.equal(expressDevisDansDelai(d),true);
  assert.equal(montantCaptureDevis({...d,reservation_validee:true}),hold);
  assert.equal(montantCaptureDevis(d),hold-500);
  assert.equal(montantCaptureDevis({...d,resultat_verifie_le:date(hours+1),reservation_validee:true}),4400);
  assert.equal(montantCaptureDevis({...d,resultat_verifie_le:date(hours+1)}),3900);
  assert.equal(montantCaptureDevis({...d,express_validee:false}),3900);
  assert.equal(montantCaptureDevis({...d,resultat_verifie_le:null}),3900);
 }
});
