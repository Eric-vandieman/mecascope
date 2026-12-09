import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateMessageFiles} from '../administration/lib/message-files.mjs';
import reporting from '../administration/api/reporting.mjs';
import unitaire from '../vitrine/api/unitaire.mjs';
const id='1591cfb7-aa88-43c6-bc19-f2c4fa676fad',msg='d7ea919b-05e9-443b-a64d-d23ae078f30e';
const pdf=Buffer.from('%PDF-1.4\n%%EOF').toString('base64');
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR8sAAAAASUVORK5CYII=';
const response=(payload,status=200)=>Response.json(payload,{status});
function reply(){
 return {headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(body){this.body=body;return this},send(body){this.body=body;return this},end(){return this}};
}
const adminReq=body=>({body,method:'POST',headers:{host:'admin.example',origin:'https://admin.example',cookie:'__Host-admin=admin'}});
test('checks actual file format, legitimate names, size and cumulative limit',()=>{
 assert.deepEqual(validateMessageFiles([{name:'Devis été.pdf',content:pdf},{name:'Photo.PNG',content:png}]).map(f=>f.type),['application/pdf','image/png']);
 assert.throws(()=>validateMessageFiles([{name:'script.pdf',content:Buffer.from('<html>').toString('base64')}]),/ne correspond pas/);
 for(const name of ['.svg','.exe','.docm'])assert.throws(()=>validateMessageFiles([{name,content:png}]),/format invalide/);
 assert.throws(()=>validateMessageFiles(Array(6).fill({name:'x.pdf',content:pdf})),/5 pièces/);
 const large=Buffer.concat([Buffer.from('%PDF-'),Buffer.alloc(1_600_000)]).toString('base64');
 assert.throws(()=>validateMessageFiles(Array(2).fill({name:'x.pdf',content:large})),/3 Mo/);
});
test('admin upload is validated and persisted before notification; Resend gets the exact saved files',async t=>{
 const fakeEnv={SUPABASE_URL:'https://database.example',SUPABASE_PUBLISHABLE_KEY:'test-public',SUPABASE_SERVICE_ROLE_KEY:'test-private',STRIPE_SECRET_KEY:'sk_live_fake_not_used',MECASCOPE_ENABLE_LIVE_BILLING:'true',RESEND_API_KEY:'fake',MECASCOPE_MAIL_FROM:'Mécascope <example@example.invalid>'};
 for(const [k,v] of Object.entries(fakeEnv)){const old=process.env[k];process.env[k]=v;t.after(()=>{if(old===undefined)delete process.env[k];else process.env[k]=old})}
 let persisted=null,sent=null,tracking=null,history=null,download=null;
 t.mock.method(globalThis,'fetch',async (uri,opts={})=>{
  const url=new URL(uri);
  const body=opts.body?JSON.parse(opts.body):null;
  if(url.hostname==='xn--mcascope-b1a.fr'){
   assert.equal(body.action,'admin-notify-with-files');assert.equal(body.messageId,msg);assert.equal(body.id,id);assert.ok(!body.files);
   const v=reply();await unitaire({method:'POST',headers:{origin:'https://xn--mcascope-b1a.fr',host:'xn--mcascope-b1a.fr',authorization:'Bearer admin'},body},v);return response(v.body,v.code);
  }
  if(url.hostname==='api.resend.com'){
   assert.equal(opts.headers['Idempotency-Key'],'dossier-message-'+msg);sent=body;return response({id:'simulated-resend'});
  }
  assert.equal(url.hostname,'database.example');
  if(url.pathname.endsWith('/meca_admin_message_avec_fichiers')){persisted=body;return response(msg)}
  if(url.pathname.endsWith('/meca_admin_messages_avec_fichiers')){history=body;return response({messages:[{id:msg,fichiers:[{id:msg,nom:'Devis.pdf'}]}]})}
  if(url.pathname.endsWith('/meca_admin_telecharger_piece_jointe')){download=body;return response(body.p_dossier===id?[{nom:'été.pdf',mime:'application/pdf',contenu:pdf}]:[])}
  if(url.pathname==='/auth/v1/user')return response({id,email_confirmed_at:'confirmed'});
  if(url.pathname.endsWith('/meca_admins'))return response([{user_id:id}]);
  if(url.pathname.endsWith('/meca_demandes_unitaires'))return response([{id,email:'client@example.invalid',reference:'SYNTH',statut:'deposee',details:{}}]);
  if(url.pathname.endsWith('/meca_service_pieces_jointes_message')){
   assert.equal(opts.headers.apikey,'test-private');assert.deepEqual(body,{p_dossier:id,p_message:msg});
   return response([{nom:'Devis.pdf',mime:'application/pdf',contenu:pdf}]);
  }
  if(url.pathname.endsWith('/meca_messages_dossiers')){
   assert.equal(url.searchParams.get('dossier_id'),'eq.'+id);
   tracking=body;return response({});
  }
  throw Error('fetch inattendu: '+uri);
 });
 const invalid=reply();await reporting(adminReq({action:'chat',id,message:'Bonjour',files:[{name:'bad.pdf',content:png}]}),invalid);
 assert.equal(invalid.code,400);assert.equal(persisted,null);
 const out=reply();await reporting(adminReq({action:'chat',id,message:'',files:[{name:'Devis.pdf',content:pdf}]}),out);
 assert.equal(out.code,200);assert.equal(out.body.emailed,true,out.body.message);
 assert.match(persisted.p_contenu,/pièces jointes/);assert.deepEqual(persisted.p_fichiers,[{name:'Devis.pdf',type:'application/pdf',content:pdf}]);
 assert.deepEqual(sent.to,['client@example.invalid']);assert.deepEqual(sent.attachments,[{filename:'Devis.pdf',content_type:'application/pdf',content:pdf}]);
 assert.equal(tracking.courriel_resend_id,'simulated-resend');
 const logs=reply();await reporting(adminReq({action:'messages',id}),logs);assert.equal(history.p_dossier,id);assert.equal(logs.body.messages[0].fichiers[0].nom,'Devis.pdf');
 const doc=reply();await reporting(adminReq({action:'message_file',id,fileId:msg}),doc);
 assert.deepEqual(download,{p_dossier:id,p_fichier:msg});assert.deepEqual(doc.body,Buffer.from(pdf,'base64'));
 assert.match(doc.headers['Content-Disposition'],/^attachment;/);assert.equal(doc.headers['X-Content-Type-Options'],'nosniff');
 const wrong=reply();await reporting(adminReq({action:'message_file',id:msg,fileId:msg}),wrong);assert.equal(wrong.code,404);
});
