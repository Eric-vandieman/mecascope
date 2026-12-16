import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/unitaire.mjs';
import {missionDraft,missionBlockReason,missionPreviewToken,missionPreviewConfirmed,missionSubject} from '../lib/ordre-mission.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {vehicleCgvAttachment,vehicleCgvFile,vehicleCgvHash,vehicleCgvUrl,vehicleCgvVersion} from '../lib/annexe-cgv-vehicule.mjs';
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
  if(u.pathname.endsWith('/rpc/meca_service_numero_devis')){
   const numbering=JSON.parse(options.body);assert.equal(numbering.p_dossier,id);
   return R('MS-D1226'+String(numbering.p_version).padStart(3,'0'));
  }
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
 assert.match(sent[0].html,/Devis n° MS-D1226001/);
 assert.match(sent[0].html,/mission\.html\?t=[a-f0-9]{64}/);
 assert.equal(archives[0].p_sujet,missionSubject);assert.equal(archives[0].p_montant,5490);
 assert.equal(d.devis_total_personnalise_centimes,5490);assert.equal(montantAutorisationDevis(d),5490);
 assert.equal(d.devis_decision,'en_attente');assert.equal(d.initial_paid_at,undefined);
 assert.ok(d.devis_email_envoye_le);
 assert.equal((await run('admin-send-mission',{...fields,...confirmation})).code,409);
 assert.equal(sent.length,1);
});

test('Vehicle quote, editable draft, question, refusal and checkout with mocked DB, Resend, Stripe',async t=>{
 const env={SUPABASE_URL:'https://mock-db.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake-role',SUPABASE_PUBLISHABLE_KEY:'fake-public',
 STRIPE_SECRET_KEY:'sk_live_fake_never_called',STRIPE_WEBHOOK_SECRET:'fake-secret',RESEND_API_KEY:'fake',MECASCOPE_MAIL_FROM:'Mécascope <contact@xn--mcascope-b1a.fr>',MECASCOPE_ENABLE_LIVE_BILLING:'true'};
 const old=Object.fromEntries(Object.keys(env).map(x=>[x,process.env[x]]));Object.assign(process.env,env);
 const previousFetch=globalThis.fetch;
 t.after(()=>{globalThis.fetch=previousFetch;for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 let d={...structuredClone(fixture),details:{_meca_intake_kind:'vehicle',brand:'Renault',model:'Clio',trim:'Intens',engine:'1.0 TCe 90',budget:'10000',searchZone:'france',_meca_devis_formule_appel:'Monsieur Test',inspectionRequired:'oui',registrationRequired:'oui',serviceHistoryRequired:'oui',constraints:'Caméra de recul'}};
 const mails=[],negotiations=[],payments=[],archives=[],questions=[];
 const R=x=>Response.json(x);
 globalThis.fetch=async (url,options)=>{
  const u=new URL(url),payload=options.body&&options.body.startsWith('{')?JSON.parse(options.body):null;
  if(u.host==='api.resend.com'){mails.push(payload);return R({id:'246ac661-61c8-4fd7-8414-a383cc85f983'});}
  if(u.host==='api.stripe.com'){
   payments.push(new URLSearchParams(options.body));
   assert.equal(u.pathname,'/v1/checkout/sessions');
   return R({id:'cs_live_fake_quote_demo',livemode:true,mode:'payment',metadata:{service:'mecascope_devis_humain_v1',dossier_id:id,devis_version:String(d.devis_version)},client_reference_id:id,amount_total:7900,currency:'eur',status:'open',payment_status:'unpaid',url:'https://checkout.stripe.com/c/pay/cs_live_fake_quote_demo'});
  }
  assert.equal(u.host,'mock-db.invalid');
  if(u.pathname==='/auth/v1/user'){
   const access=options.headers?.Authorization;
   if(access==='Bearer fake-owner'||access==='Bearer fake-other')
    return R({id,email_confirmed_at:'confirmed',email:access==='Bearer fake-owner'?d.email:'other@example.com',user_metadata:{profil:'particulier'}});
   return R({id,email_confirmed_at:'confirmed'});
  }
  if(u.pathname.endsWith('/meca_admins'))return R([{user_id:id}]);
  if(u.pathname.endsWith('/rpc/meca_service_numero_devis')){
   const numbering=JSON.parse(options.body);assert.equal(numbering.p_dossier,id);
   return R('MS-D1226'+String(numbering.p_version).padStart(3,'0'));
  }
  if(u.pathname.endsWith('/meca_factures_directes'))return R([]);
  if(u.pathname.endsWith('/meca_devis_historique'))return R(null);
  if(u.pathname.endsWith('/rpc/meca_devis_courriel_archive_v2')){archives.push(payload);return R(null);}
  if(u.pathname.endsWith('/rpc/meca_client_conversation')){
   if(payload.p_message)questions.push(payload.p_message);
   return R({reference:d.reference,messages:[]});
  }
  if(u.pathname.endsWith('/rpc/meca_service_negocier_devis')){
   if(d.revision_demandee_le||d.devis_decision!=='en_attente')return R(false);
   assert.equal(payload.p_hash,d.jeton_hash);assert.equal(payload.p_version,d.devis_version);
   negotiations.push(payload);d.revision_demandee_le='2026-12-09T14:00:00Z';return R(true);
  }
  if(u.pathname.endsWith('/meca_demandes_unitaires')){
   if(u.searchParams.has('jeton_hash')&&u.searchParams.get('jeton_hash')!=='eq.'+d.jeton_hash)return R([]);
   if(options.method==='PATCH')d={...d,...payload};
   return R([d]);
  }
  throw Error('Unexpected mocked endpoint '+u.pathname);
 };
 async function go(action,fields={},authorized=false){
  let code=200,body;
  await handler({method:'POST',headers:{host:'mecascope.test',origin:'https://mecascope.test',...(authorized?{authorization:'Bearer test-admin'}:{})},body:{action,id,...fields}},{
   setHeader(){},status(x){code=x;return this;},json(x){body=x;return this;}
  });
  return {code,body};
 }
 async function publish(fields={}){
  const payload={offre:'approfondie',...fields};
  const preview=await go('admin-preview-mission',payload,true);
  assert.equal(preview.code,200,JSON.stringify(preview.body));
  assert.equal(preview.body.amount,7900);
  assert.match(preview.body.html,/3 % du prix d’achat final/);
  assert.match(preview.body.html,/à l’achat confirmé, sans attendre la livraison/);
  assert.match(preview.body.html,/jointes en PDF/);
  assert.match(preview.body.html,/Poser une question/);
  assert.match(preview.body.vehicleMessage,/Bonjour Monsieur Test,/);
  assert.match(preview.body.vehicleMessage,/Contrôle technique : En règle exigé/);
  assert.match(preview.body.vehicleMessage,/Carte grise : En règle exigée/);
  assert.match(preview.body.vehicleMessage,/Caméra de recul/);
  for(const anchor of ['accepter','refuser','question'])assert.match(preview.body.html,new RegExp('mission\\.html#'+anchor));
  assert.doesNotMatch(preview.body.html,/#negociation|négocier/i);
  assert.deepEqual(preview.body.attachments,[{filename:vehicleCgvFile,url:vehicleCgvUrl}]);
  assert.equal(payments.length,0);
  const send=await go('admin-send-mission',{...payload,confirmed:true,previewToken:preview.body.previewToken},true);
  assert.equal(send.code,200,JSON.stringify(send.body));
  assert.deepEqual(mails.at(-1).attachments,[vehicleCgvAttachment]);
  assert.match(mails.at(-1).text,/Devis n° MS-D1226/);
  assert.match(mails.at(-1).text,/Refuser le devis : https:\/\/[^\n]+#refuser/);
  const pdf=Buffer.from(mails.at(-1).attachments[0].content,'base64');
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
  assert.deepEqual(pdf,readFileSync(new URL('../documents/'+vehicleCgvFile,import.meta.url)));
  assert.equal(createHash('sha256').update(pdf).digest('hex'),vehicleCgvHash);
  return /mission\.html\?t=([a-f0-9]{64})/.exec(mails.at(-1).html)[1];
 }
 const copy={offre:'approfondie',vehicleMessage:'Bonjour Monsieur Test,\n\nVotre texte modifié <script>sans HTML</script>.'};
 const changedPreview=await go('admin-preview-mission',copy,true);
 assert.equal(changedPreview.code,200);
 assert.equal(changedPreview.body.vehicleMessage,copy.vehicleMessage);
 assert.match(changedPreview.body.html,/&lt;script&gt;sans HTML&lt;\/script&gt;/);
 assert.match(changedPreview.body.html,/79 € TTC/);
 assert.equal((await go('admin-send-mission',{...copy,vehicleMessage:copy.vehicleMessage+' changement',confirmed:true,previewToken:changedPreview.body.previewToken},true)).code,409);
 assert.equal(mails.length,0);
 const before=await publish();
 assert.equal(d.mode_paiement,'paiement_direct');assert.equal(d.details._meca_devis_interactif,true);
 assert.equal(d.details._meca_devis_taux_vehicule,3);
 assert.equal(d.details._meca_devis_cgv_version,vehicleCgvVersion);
 assert.equal(d.details._meca_devis_cgv_sha256,vehicleCgvHash);
 assert.equal(archives[0].p_montant,7900);
 assert.equal((await go('negotiate-quote',{token:before,reason:'Prix trop élevé',changes:'Adapter le périmètre'})).code,409);
 assert.equal((await go('request-revision',{token:before,explanation:'Question'})).code,409);
 const mailCount=mails.length;
 assert.equal((await go('send-message',{token:before,message:'Quel délai pour la recherche ?'})).code,200);
 assert.deepEqual(questions,['Quel délai pour la recherche ?']);
 assert.equal(mails.length,mailCount+1); // notification simulée à Mécascope
 assert.equal(d.devis_decision,'en_attente');assert.equal(d.revision_demandee_le??null,null);
 assert.equal(negotiations.length,0);assert.equal(payments.length,0);
 const accepted={choice:'accepter',acceptLegal:true,montantCentimes:7900,express:'',reservation:false,demarrageAnticipe:false,retractationReconnue:false};
 assert.equal((await go('decision',{token:before,choice:'refuser'})).code,200);
 const revised=await publish({notes:'Vérification en France'});
 assert.equal(d.devis_version,2);assert.notEqual(before,revised);
 assert.equal((await go('decision',{token:before,choice:'refuser'})).code,404);
 assert.equal((await go('decision',{token:revised,choice:'refuser'})).code,200);assert.equal(d.devis_decision,'refuse');
 assert.equal(payments.length,0);
 const final=await publish({notes:'Devis demandé de nouveau',vehicleOptions:['carte_grise_ue','livraison_fr']});
 assert.match(mails.at(-1).html,/importé de l’Union européenne : 49,00 € TTC/);
 assert.match(mails.at(-1).text,/livraison en France : 29,00 € TTC/);
 assert.deepEqual(d.details._meca_devis_options_vehicule.map(o=>o.id),['livraison_fr','carte_grise_ue']);
 assert.equal(d.devis_version,3);
 assert.equal((await go('decision',{token:final,...accepted,montantCentimes:2})).code,400);
 assert.equal((await go('decision',{token:final,...accepted,acceptLegal:false})).code,400);
 assert.equal((await go('decision',{token:final,...accepted,demarrageAnticipe:true})).code,400);
 assert.equal((await go('decision',{token:final,...accepted})).code,400);
 assert.equal((await go('decision',{token:final,...accepted,vehicleOptions:['carte_grise_us'],vehicleOptionsAmount:6900})).code,400);
 assert.equal((await go('decision',{token:final,...accepted,vehicleOptions:['carte_grise_ue'],vehicleOptionsAmount:4901})).code,400);
 assert.equal((await go('decision',{token:final,...accepted,vehicleOptions:['carte_grise_ue'],vehicleOptionsAmount:4900})).code,200);
 assert.deepEqual(d.details._meca_devis_options_vehicule_acceptees,['carte_grise_ue']);
 assert.equal(d.details._meca_devis_direct_conditions,'vehicule-cgv-'+vehicleCgvVersion);
 const checkout=await go('checkout',{token:final,stage:'initial'});
 assert.equal(checkout.code,200,JSON.stringify(checkout.body));
 assert.equal(payments[0].get('line_items[0][price_data][unit_amount]'),'7900');
 assert.match(payments[0].get('line_items[0][price_data][product_data][name]'),/Recherche de véhicule/);
 assert.equal(payments[0].get('payment_intent_data[capture_method]'),null);
 async function pdf(cookie){
  const result={headers:{}};
  await handler({method:'GET',headers:{host:'mecascope.test',...(cookie?{cookie}:{})},query:{action:'vehicle-accepted-quote',dossier:id}},{
   setHeader(k,v){result.headers[k]=v},status(code){result.code=code;return this;},json(body){result.body=body;},send(body){result.body=body;}
  });
  return result;
 }
 assert.equal((await pdf()).code,401);
 assert.equal((await pdf('__Host-mecascope-particulier=fake-owner')).code,404);
 d.initial_paid_at='2026-12-16T15:50:00Z';d.statut='acompte_paye';
 assert.equal((await pdf('__Host-mecascope-particulier=fake-other')).code,404);
 const file=await pdf('__Host-mecascope-particulier=fake-owner');
 assert.equal(file.code,200,JSON.stringify(file.body));
 assert.equal(file.headers['Content-Type'],'application/pdf');
 assert.equal(file.body.subarray(0,5).toString(),'%PDF-');
 assert.match(file.headers['Content-Disposition'],/MS-D1226003-accepte.pdf/);

});

test('Le complément à 10 000 € est de 221 € et exige le bon règlement initial',async()=>{
 const {vehicleInvoiceTerms}=await import('../lib/factures-directes.mjs');
 const {isPaidVehicleDeparture}=await import('../lib/paiement-devis-humain.mjs');
 const d={id,initial_session:'cs_live_QUOTE1',initial_paid_at:'2026-12-09',mode_paiement:'paiement_direct',devis_version:1,devis_total_personnalise_centimes:7900,
  details:{_meca_devis_interactif:true,_meca_intake_kind:'vehicle'}};
 const paid={id:d.initial_session,livemode:true,mode:'payment',metadata:{service:'mecascope_devis_humain_v1',dossier_id:id,devis_version:'1'},client_reference_id:id,amount_total:7900,currency:'eur',status:'complete',payment_status:'paid'};
 assert.equal(isPaidVehicleDeparture(d,paid),true);
 assert.equal(isPaidVehicleDeparture(d,{...paid,payment_status:'unpaid'}),false);
 assert.equal(isPaidVehicleDeparture(d,{...paid,amount_total:7899}),false);
 assert.equal(vehicleInvoiceTerms({plan:'vehicule_solde',achat_vehicule:true,prix_vehicule:'10000'}).amount,22100);
 assert.equal(vehicleInvoiceTerms({plan:'vehicule_solde',achat_vehicule:true,prix_vehicule:'10000'},1).amount,2100);
 assert.throws(()=>vehicleInvoiceTerms({plan:'vehicule_solde',achat_vehicule:true,prix_vehicule:'2500'}));
});
