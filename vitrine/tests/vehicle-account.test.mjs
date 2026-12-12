import test from 'node:test';
import assert from 'node:assert/strict';
import {sendVehicleAccountInvite,vehicleAccessHandler,vehicleReturnPath} from '../lib/vehicle-account.mjs';
import {createHash} from 'node:crypto';
const id='41304801-003a-4f73-bba2-ac3a8b7b76b5', owner='41304802-003a-4f73-bba2-ac3a8b7b76b5', nonce='41304803-003a-4f73-bba2-ac3a8b7b76b5', quote='1'.repeat(64);
const fixture={id,email:'personne@example.test',telephone:'0123456789',particulier_id:null,
 details:{_meca_intake_kind:'vehicle',_meca_devis_interactif:true,firstName:'Test',lastName:'Client'},
 mode_paiement:'paiement_direct',devis_decision:'accepte',devis_total_personnalise_centimes:7900,
 initial_session:'cs_live_fake_only_test',initial_paid_at:'2026-12-12T12:00:00Z'};
test('Vehicle payment opens only after confirmed checkout, through one mailbox-only invitation',async t=>{
 const env={STRIPE_WEBHOOK_SECRET:'fake',SUPABASE_URL:'https://mock-db.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake-role',SUPABASE_PUBLISHABLE_KEY:'fake-pub',RESEND_API_KEY:'fake'};
 const old=Object.fromEntries(Object.keys(env).map(x=>[x,process.env[x]]));Object.assign(process.env,env);
 const prev=globalThis.fetch;
 t.after(()=>{globalThis.fetch=prev;for(const [k,v] of Object.entries(old))v===undefined?delete process.env[k]:process.env[k]=v;});
 let d={...fixture,initial_paid_at:null},record={nonce,dossier_id:id,expires_at:new Date(Date.now()+3600000).toISOString(),sent_at:null,consumed_at:null,redeem_lock:null};
 let outgoing=[],generated=0,verified=0,badUser=false;
 globalThis.fetch=async (url,options)=>{
  const u=new URL(url),p=options.body?JSON.parse(options.body):null;
  if(u.host==='api.resend.com'){outgoing.push(p);return Response.json({id:'simulated'});}
  assert.equal(u.host,'mock-db.invalid');
  if(u.pathname.endsWith('/meca_demandes_unitaires')){
   if(u.searchParams.has('jeton_hash')&&u.searchParams.get('jeton_hash')!=='eq.'+createHash('sha256').update(quote).digest('hex'))return Response.json([]);
   if(options.method==='PATCH')d={...d,...p};
   return Response.json([d]);
  }
  if(u.pathname.endsWith('/rpc/meca_service_vehicle_access_ticket'))return Response.json(record);
  if(u.pathname.endsWith('/meca_vehicle_access_tickets')){
   if(options.method==='PATCH')record={...record,...p};
   return Response.json([record]);
  }
  if(u.pathname.endsWith('/admin/generate_link')){
   generated++;assert.equal(p.email,fixture.email);assert.equal(p.data.nom,'Client');
   return Response.json({id:owner,user_metadata:{profil:'particulier'},hashed_token:'a'.repeat(64)});
  }
  if(u.pathname.endsWith('/verify')){
   verified++;assert.equal(p.type,'magiclink');return Response.json({access_token:'access',refresh_token:'refresh',expires_in:3600});
  }
  if(u.pathname.endsWith('/user'))return Response.json({id:owner,email:badUser?'autre@example.test':fixture.email,user_metadata:{profil:'particulier'},email_confirmed_at:'confirmed'});
  throw Error('Appel non simulé : '+u.pathname);
 };
 async function go(action,fields={},origin='https://meca.test'){
  const r={statusCode:200,body:null,headers:{},setHeader(k,v){this.headers[k]=v;},status(c){this.statusCode=c;return this;},json(x){this.body=x;return this;}};
  await vehicleAccessHandler({method:'POST',headers:{host:'meca.test',origin},body:{action,...fields}},r);return r;
 }
 assert.equal(vehicleReturnPath(quote),'/acces-vehicule.html#paiement='+quote);
 assert.equal((await go('vehicle-return',{quote})).body.ready,false);
 assert.equal((await sendVehicleAccountInvite(id)).ready,false);
 assert.equal(outgoing.length,0);d.initial_paid_at=fixture.initial_paid_at;
 assert.equal((await go('vehicle-return',{quote})).body.sent,false);
 assert.equal((await sendVehicleAccountInvite(id)).sent,true);
 assert.equal((await sendVehicleAccountInvite(id)).sent,true);
 assert.equal(outgoing.length,1);assert.deepEqual(outgoing[0].to,[fixture.email]);
 const ticket=/#ouvrir=([0-9a-f.-]+)/.exec(outgoing[0].text)[1];assert(ticket);
 const ret=await go('vehicle-return',{quote});assert.deepEqual(ret.body,{ready:true,sent:true});assert(!ret.headers['Set-Cookie']);
 assert.equal((await go('vehicle-redeem',{ticket},'https://elsewhere.test')).statusCode,403);
 assert.equal((await go('vehicle-redeem',{ticket:ticket.slice(0,-1)+(ticket.endsWith('0')?'1':'0')})).statusCode,400);
 assert.equal(generated,0);
 badUser=true;assert.equal((await go('vehicle-redeem',{ticket})).statusCode,503);
 assert.equal(d.particulier_id,null);assert.equal(record.redeem_lock,null);
 badUser=false;const redeemed=await go('vehicle-redeem',{ticket,email:'attaque@example.test'});
 assert.equal(redeemed.body.authenticated,true);assert.match(redeemed.headers['Set-Cookie'][0],/HttpOnly/);
 assert.equal(d.particulier_id,owner);assert(record.consumed_at);
 assert.equal((await go('vehicle-redeem',{ticket})).statusCode,400);assert.equal(generated,2);assert.equal(verified,2);
});
