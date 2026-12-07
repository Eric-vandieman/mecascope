import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/unitaire.mjs';
import {missionDraft,missionBlockReason,missionPreviewToken,missionPreviewConfirmed,missionSubject} from '../lib/ordre-mission.mjs';
import {montantAutorisationDevis} from '../lib/empreinte-montant.mjs';

const id='41304801-003a-4f73-bba2-ac3a8b7b76b5';
const fixture={
 id,reference:'MECA-TEST-1',contact:'Personne Test',email:'client@example.test',statut:'deposee',mode_paiement:'empreinte',devis_version:1,devis_decision:'en_attente',
 details:{part:'Radiateur',brand:'Renault',model:'Scénic',year:'2006',searchZone:'france',ref:'REF-42',vin:'VIN-PRIVE'}
};
test('mission prices, private criteria and signatures are server controlled',()=>{
 const regular=missionDraft(fixture,{offre:'ciblee',totalCentimes:1});
 assert.equal(regular.amount,3990);
 assert.equal(missionDraft(fixture,{offre:'expert'}).amount,6990);
 assert.equal(missionDraft(fixture,{offre:'expert',custom:true,totalCentimes:5590}).amount,5590);
 assert.doesNotMatch(regular.text,/VIN-PRIVE/);
 assert.throws(()=>missionDraft(fixture,{offre:'expert',custom:true,totalCentimes:1}));
 const time=1796660000000, signed=missionPreviewToken(fixture,regular,'mock-secret',time);
 assert.ok(missionPreviewConfirmed(fixture,regular,signed,'mock-secret',time+500));
 assert.ok(!missionPreviewConfirmed(fixture,{...regular,amount:4000},signed,'mock-secret',time));
 assert.ok(!missionPreviewConfirmed({...fixture,email:'autre@example.test'},regular,signed,'mock-secret',time));
 assert.ok(!missionPreviewConfirmed(fixture,regular,signed,'mock-secret',time+1900000));
 assert.ok(missionBlockReason({...fixture,initial_session:'session'}));
 assert.ok(missionBlockReason({...fixture,cloture_admin_le:'2026-12-07'}));
});

test('preview, explicit send and archive use one exact price, with no Stripe call or live mail',async t=>{
 const env={SUPABASE_URL:'https://mock-db.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake-role',SUPABASE_PUBLISHABLE_KEY:'fake-public',
 STRIPE_SECRET_KEY:'sk_live_fake_never_called',STRIPE_WEBHOOK_SECRET:'fake-secret',RESEND_API_KEY:'fake',MECASCOPE_MAIL_FROM:'Mécascope <contact@xn--mcascope-b1a.fr>',MECASCOPE_ENABLE_LIVE_BILLING:'true'};
 const old=Object.fromEntries(Object.keys(env).map(x=>[x,process.env[x]]));Object.assign(process.env,env);
 const previousFetch=globalThis.fetch;
 t.after(()=>{globalThis.fetch=previousFetch;for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 let d=structuredClone(fixture),sent=[],archives=[],writes=0,invoice=false;
 const R=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
 globalThis.fetch=async (url,options)=>{
  const u=new URL(url);
  if(u.host==='api.resend.com'){sent.push(JSON.parse(options.body));return R({id:'246ac661-61c8-4fd7-8414-a383cc85f983'});}
  assert.equal(u.host,'mock-db.invalid');
  if(u.pathname==='/auth/v1/user')return R({id,email_confirmed_at:'confirmed'});
  if(u.pathname.endsWith('/meca_admins'))return R([{user_id:id}]);
  if(u.pathname.endsWith('/meca_factures_directes'))return R(invoice?[{id}]:[]);
  if(u.pathname.endsWith('/rpc/meca_devis_courriel_archive_v2')){archives.push(JSON.parse(options.body));return R(null);}
  if(u.pathname.endsWith('/meca_demandes_unitaires')){
   if(options.method==='PATCH'){d={...d,...JSON.parse(options.body)};writes++;}
   return R([d]);
  }
  throw Error('Unexpected mocked endpoint '+u.pathname);
 };
 async function run(action,fields={},authorized=true){
  let code=200,body;
  await handler({method:'POST',headers:{host:'mecascope.test',origin:'https://mecascope.test',...(authorized?{authorization:'Bearer test-admin'}:{})},body:{action,id,...fields}},{
   setHeader(){},status(x){code=x;return this;},json(x){body=x;return this;}
  });
  return {code,body};
 }
 const fields={offre:'expert',custom:true,totalCentimes:5490,notes:'<br> précision'};
 assert.equal((await run('admin-preview-mission',fields,false)).code,403);
 invoice=true;assert.equal((await run('admin-preview-mission',fields)).code,409);invoice=false;
 const preview=await run('admin-preview-mission',fields);
 assert.equal(preview.code,200,JSON.stringify(preview.body));
 assert.equal(preview.body.subject,missionSubject);
 assert.match(preview.body.html,/54,90 €/);
 assert.match(preview.body.html,/&lt;br&gt;/);
 assert.doesNotMatch(preview.body.html,/mission\.html\?t=/);
 const confirmation={confirmed:true,previewToken:preview.body.previewToken};
 assert.equal((await run('admin-send-mission',{...fields,...confirmation,totalCentimes:5491})).code,409);
 assert.equal(sent.length,0);assert.equal(writes,0);
 const result=await run('admin-send-mission',{...fields,...confirmation});
 assert.equal(result.code,200,JSON.stringify(result.body));
 assert.equal(sent.length,1);assert.equal(sent[0].subject,missionSubject);
 assert.match(sent[0].html,/mission\.html\?t=[a-f0-9]{64}/);
 assert.equal(archives[0].p_sujet,missionSubject);assert.equal(archives[0].p_montant,5490);
 assert.equal(d.devis_total_personnalise_centimes,5490);assert.equal(montantAutorisationDevis(d),5490);
 assert.equal(d.devis_decision,'en_attente');assert.equal(d.initial_paid_at,undefined);
 assert.ok(d.devis_email_envoye_le);
 assert.equal((await run('admin-send-mission',{...fields,...confirmation})).code,409);
 assert.equal(sent.length,1);
});
