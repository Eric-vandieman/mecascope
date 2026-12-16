import { test } from 'node:test';
import assert from 'node:assert/strict';
import handle, { safePassiveProviderUrl } from '../lib/passif-payment-webhook.mjs';

const id='76fed912-c978-4329-ba59-dfb43ec28005',sid='cs_live_passif_test',url='https://db.example.org';
const metadata={service:'mecascope_passif_790',passif_id:id};
const event=type=>({type,data:{object:{id:sid,metadata}}});
const complete=event('checkout.session.completed'),asyncPaid=event('checkout.session.async_payment_succeeded');

function setup(t,{stripe={},fournisseur_url='https://pieces.fr/shop?id=11&stock=1'}={}){
 const row={id,dossier_id:'22222222-abcd-4567-8111-abcdef123456',origine_dossier:'unitaire',statut:'offre_envoyee',preuve_verifiee_le:'2026-12-03',fournisseur_url,prenom:'<Eric>',email:'test@example.com'};
 const calls=[],fault={};
 t.mock.method(globalThis,'fetch',async(u,o)=>{
  calls.push({url:u,...o});
  if(u.includes('api.stripe.com'))return Response.json({id:sid,metadata,livemode:true,status:'complete',payment_status:'paid',currency:'eur',amount_total:790,mode:'payment',...stripe});
  if(u.includes('api.resend.com'))return fault.mail||Response.json({id:'msg-1'});
  assert.match(u,/stripe_session_id=eq.cs_live_passif_test/);
  if(o.method==='PATCH'){
   const body=JSON.parse(o.body);
   if(body.lien_envoye_le&&fault.db)return Response.json([], {status:500});
   Object.assign(row,body);
  }
  return Response.json([row]);
 });
 const names=['RESEND_API_KEY','MECASCOPE_MAIL_FROM','STRIPE_WEBHOOK_SECRET','MECASCOPE_AVIS_SECRET'];
 const original=names.map(name=>process.env[name]);
 process.env.MECASCOPE_AVIS_SECRET='mock-review';process.env.RESEND_API_KEY='mock';process.env.MECASCOPE_MAIL_FROM='mock@example.com';process.env.STRIPE_WEBHOOK_SECRET='whsec_mock_passif';
 t.after(()=>names.forEach((key,i)=>original[i]===undefined ? delete process.env[key] : process.env[key]=original[i]));
 return {row,calls,fault,async invoke(evt=complete){
  const res={statusCode:0,status(n){this.statusCode=n;return this;},json(data){this.body=data;}};
  assert.equal(await handle(evt,res,{key:'mock',url,admin:'mock'}),true);
  return res;
 }};
}

test('verified asynchronous processing has no unlock until Stripe confirms payment',async t=>{
 const state=setup(t,{stripe:{payment_status:'unpaid'}});
 const res=await state.invoke();
 assert.equal(res.statusCode,200);assert.equal(res.body.pending,true);assert.equal(state.calls.length,1);
 assert.equal(state.row.paiement_confirme_le,undefined);
});

test('rejects payment/session/metadata mismatch before any database mutation',async t=>{
 const state=setup(t,{stripe:{amount_total:791}});
 assert.equal((await state.invoke()).statusCode,503);
 assert.equal(state.calls.length,1);
});

test('link rejected before unlock if stored supplier URL is unsafe',async t=>{
 const state=setup(t,{fournisseur_url:'https://public.fr@127.1/private'});
 assert.equal((await state.invoke()).statusCode,503);
 assert.equal(state.calls.length,2);assert.equal(state.row.paiement_confirme_le,undefined);
 for(const u of ['https://[::1]/','https://2130706433/','https://abc.local/','https://abc.com:81/','http://abc.com/','https://abc.com\\@foo.fr/'])
  assert.equal(safePassiveProviderUrl(u),null,u);
 assert.equal(safePassiveProviderUrl('https://pièces.fr/oem').pathname,'/oem');
});

test('replays a paid row after incomplete Resend response, no second capture or unlock',async t=>{
 const state=setup(t);
 state.fault.mail=Response.json({});
 assert.equal((await state.invoke()).statusCode,503);assert.equal(state.row.statut,'paye');
 assert.equal(state.row.lien_envoye_le,undefined);
 delete state.fault.mail;
 assert.equal((await state.invoke(asyncPaid)).statusCode,200);
 assert.equal(state.row.lien_resend_id,'msg-1');
 assert.equal((await state.invoke()).statusCode,200);
 const mails=state.calls.filter(x=>x.url==='https://api.resend.com/emails');
 assert.equal(mails.length,2);
 assert.match(JSON.parse(mails[1].body).html,/avis-client\.html\?paiement=1#t=l\..*Laisser un avis sur Mécascope/);
 assert.equal(mails[0].body,mails[1].body);
 assert.match(JSON.parse(mails[1].body).html,/passif-paiement\.html\?dossier=[a-f0-9-]+&amp;preuve=[a-f0-9]{64}/);
 assert.equal(mails[0].headers['Idempotency-Key'],mails[1].headers['Idempotency-Key']);
 assert.match(JSON.parse(mails[1].body).html,/https:\/\/pieces.fr\/shop\?id=11&amp;stock=1/);
 assert.equal(state.calls.filter(x=>x.method==='PATCH'&&JSON.parse(x.body).paiement_confirme_le).length,1);
});

test('Resend accepted but sent marker storage fails: replay uses same key, then skips',async t=>{
 const state=setup(t);
 state.fault.db=true;
 assert.equal((await state.invoke()).statusCode,503);
 delete state.fault.db;
 assert.equal((await state.invoke()).statusCode,200);
 assert.equal((await state.invoke()).statusCode,200);
 const keys=state.calls.filter(x=>x.url==='https://api.resend.com/emails').map(x=>x.headers['Idempotency-Key']);
 assert.deepEqual(keys,['meca-passif-link-'+sid,'meca-passif-link-'+sid]);assert.ok(state.row.lien_envoye_le);
});
