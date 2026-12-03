import test from 'node:test';
import assert from 'node:assert/strict';
import {PassThrough} from 'node:stream';
import {createHmac} from 'node:crypto';
import main from '../api/stripe-live-webhook.mjs';

test('Stripe live route validates exact restored JSON bytes before routing',async t=>{
 const env={STRIPE_WEBHOOK_SECRET:'fixture-signature',STRIPE_SECRET_KEY:'sk_live_fixture',SUPABASE_URL:'https://mock-db.example',SUPABASE_SERVICE_ROLE_KEY:'fake-role',MECASCOPE_ENABLE_LIVE_BILLING:'true'};
 const before=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
 t.after(()=>{for(const [k,v] of Object.entries(before))if(v===undefined)delete process.env[k];else process.env[k]=v});
 const candidate=Buffer.from('{ "livemode": true, "type":"demo.unhandled", "data": {"object": {}} }\n');
 const run=async (payload,signature)=>{
  const stream=new PassThrough();
  const req={method:'POST',headers:{'content-type':'application/json','stripe-signature':signature},
   get body(){throw Error('JSON getter must not be used')},
   on(name,listener){stream.on(name,listener);return req}};
  const res={setHeader(){},status(n){this.code=n;return this},json(doc){this.doc=doc;return this}};
  const pending=main(req,res);stream.end(payload);await pending;return res;
 };
 const timestamp=Math.floor(Date.now()/1000), signature='t='+timestamp+',v1='+createHmac('sha256',env.STRIPE_WEBHOOK_SECRET).update(timestamp+'.').update(candidate).digest('hex');
 const exact=await run(candidate,signature);assert.equal(exact.code,200);assert.equal(exact.doc.ignored,true);
 const changed=await run(Buffer.from(JSON.stringify(JSON.parse(candidate))),signature);assert.equal(changed.code,400);assert.equal(changed.doc.message,'Signature invalide');
});
