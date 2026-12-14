import {test} from 'node:test';
import assert from 'node:assert/strict';
import {adminClientIntake} from '../lib/admin-client-intake.mjs';
import {intakeRecord} from '../lib/intake-request.mjs';
import handler from '../api/unitaire.mjs';
const contact={firstName:'Émilie',lastName:'Exemple',email:'ESSAI@example.invalid',phone:'06 00 00 00 00',
 clientType:'professionnel',company:'Garage Exemple',siret:'123 456 789 01234',nonce:'f3a5b436-0227-4e68-9b48-262a179b6bbc'};
const part={...contact,kind:'part',zone:'france',category:'automobile',make:'Renault',model:'Clio',partName:'Pompe à eau',
 partTrim:'Intens',partBudget:'70',partFuel:'Diesel',registration:'ab-123-cd',acceptCompatible:'oui'};
const vehicle={...contact,kind:'vehicle',zone:'radius',category:'automobile',make:'Renault, Peugeot',model:'Clio, 208',postalCode:'72000',radiusKm:'100',
 vehicleTrim:'GT Line',vehicleEngine:'1.0 TCe 90',budgetMax:'10000',inspectionRequired:'oui',registrationRequired:'oui',serviceHistoryRequired:'non'};
test('Les coordonnées Pro ne créent ni compte ni abonnement',()=>{
 const x=adminClientIntake({...contact,kind:'contact'},'test');
 assert.deepEqual(x,{p_contact:{firstName:'Émilie',lastName:'Exemple',email:'essai@example.invalid',phone:'0600000000',
  clientType:'professionnel',company:'Garage Exemple',siret:'12345678901234'},p_dossier:null});
 assert.throws(()=>adminClientIntake({...contact,kind:'contact',siret:'123'},'test'),/SIRET/);
});
test('Deux dossiers complets partagent une identité sans mélanger leurs critères',()=>{
 const v=adminClientIntake({...vehicle,_meca_devis_interactif:true},'test'),p=adminClientIntake(part,'test');
 assert.notEqual(p.p_dossier.id,v.p_dossier.id);
 assert.equal(p.p_dossier.id,adminClientIntake(part,'test').p_dossier.id);
 assert.equal(v.p_dossier.details._meca_intake_kind,'vehicle');
 assert.equal(v.p_dossier.details.searchZone,'rayon');
 assert.equal(v.p_dossier.details.trim,'GT Line');assert.equal(v.p_dossier.details.engine,'1.0 TCe 90');
 assert.equal(v.p_dossier.details._meca_devis_interactif,undefined);
 assert.equal(p.p_dossier.details.acceptCompatible,'oui');
 assert.equal(p.p_dossier.details.budget,'70');assert.equal(p.p_dossier.details.trim,'Intens');
 assert.throws(()=>intakeRecord(part),/Indiquez l’année/);
});
test('Action réseau admin nécessite un vrai rôle ; ne touche à aucun paiement',async t=>{
 const env={SUPABASE_URL:'https://mock-db.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake-role',SUPABASE_PUBLISHABLE_KEY:'fake-public',
 STRIPE_SECRET_KEY:'sk_live_fake_never_called',STRIPE_WEBHOOK_SECRET:'fake-secret',RESEND_API_KEY:'fake',MECASCOPE_MAIL_FROM:'Mécascope <contact@xn--mcascope-b1a.fr>'};
 const old=Object.fromEntries(Object.keys(env).map(x=>[x,process.env[x]]));Object.assign(process.env,env);
 const previousFetch=globalThis.fetch;
 t.after(()=>{globalThis.fetch=previousFetch;for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 let rpc=0;
 globalThis.fetch=async (url,options)=>{
  const u=new URL(url);assert.equal(u.host,'mock-db.invalid');
  if(u.pathname==='/auth/v1/user')return Response.json({id:'simulated',email_confirmed_at:'confirmed'});
  if(u.pathname.endsWith('/meca_admins'))return Response.json([{user_id:'simulated'}]);
  if(u.pathname.endsWith('/meca_admin_convertir_prospect')){
   rpc++;assert.equal(options.headers.Authorization,'Bearer admin-factice');
   const d=JSON.parse(options.body);assert.equal(d.p_dossier,contact.nonce);assert.equal(d.p_criteres,null);assert.equal(d.p_contact.prospect,undefined);
   return Response.json({ok:true,id:d.p_dossier});
  }
  if(u.pathname.endsWith('/meca_admin_creer_fiche_demande')){
   rpc++;assert.equal(options.headers.Authorization,'Bearer admin-factice');
   const d=JSON.parse(options.body);return Response.json({ok:true,id:d.p_dossier.id});
  }
  throw Error('Appel non attendu');
 };
 async function go(authorized,extras={}){
  let code=0;
  await handler({method:'POST',headers:{host:'mecascope.test',origin:'https://mecascope.test',...(authorized?{authorization:'Bearer admin-factice'}:{})},
   body:{action:'admin-client-intake',input:vehicle,...extras}},{setHeader(){},status(s){code=s;return this;},json(){}});
  return code;
 }
 assert.equal(await go(false),403);assert.equal(rpc,0);
 assert.equal(await go(true),201);assert.equal(rpc,1);
 assert.equal(await go(true,{prospectId:contact.nonce,input:{...contact,kind:'contact',prospect:true}}),200);assert.equal(rpc,2);
});

test('Prospect can save a pseudo or an empty identity without creating a fake address',()=>{
 const minimal={prospect:true,prospectSource:'leboncoin',kind:'contact',nonce:contact.nonce,firstName:'PseudoLBC'};
 const p=adminClientIntake(minimal,'test');
 assert.equal(p.p_contact.firstName,'PseudoLBC');assert.equal(p.p_contact.email,'');assert.equal(p.p_contact.phone,'');
 assert.equal(p.p_dossier.details._meca_intake_kind,'prospect');
 assert.equal(adminClientIntake({...minimal,firstName:''},'test').p_contact.firstName,'');
 assert.throws(()=>adminClientIntake({...minimal,email:'invalid'},'test'),/valides/);
 assert.throws(()=>adminClientIntake({...minimal,prospect:false},'test'),/Renseignez/);
 const criteria={...part,...minimal,kind:'part',email:'',phone:'',lastName:'',clientType:''};
 assert.equal(adminClientIntake(criteria,'test').p_dossier.details.part,'Pompe à eau');
 assert.throws(()=>intakeRecord(criteria),/Indiquez votre nom/);
});
