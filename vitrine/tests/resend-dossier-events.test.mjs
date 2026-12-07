import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {Readable} from 'node:stream';
import handler from '../api/resend-webhook.mjs';

test('only signed Resend events store their exact provider date; clicking never writes an opened event',async t=>{
 const key=Buffer.alloc(32,7),saved=globalThis.fetch;
 const env={RESEND_WEBHOOK_SIGNING_SECRET:'whsec_'+key.toString('base64'),SUPABASE_URL:'https://mock-db.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake-role'};
 const old=Object.fromEntries(Object.keys(env).map(x=>[x,process.env[x]]));Object.assign(process.env,env);
 t.after(()=>{globalThis.fetch=saved;for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 const savedEvents=[];
 globalThis.fetch=async (url,options)=>{
  if(url.endsWith('/rpc/meca_resend_evenement'))savedEvents.push(JSON.parse(options.body));
  return new Response('[]',{status:200});
 };
 const date='2026-12-07T16:00:00.000Z',id='41304801-003a-4f73-bba2-ac3a8b7b76b5';
 const payload=JSON.stringify({type:'email.clicked',created_at:date,data:{email_id:id,from:'Mécascope <contact@xn--mcascope-b1a.fr>'}});
 const time=Math.floor(Date.now()/1000),msg='test-svix',signed=createHmac('sha256',key).update(msg+'.'+time+'.'+payload).digest('base64');
 async function send(sig){
  const req=Readable.from([Buffer.from(payload)]);req.method='POST';req.headers={'svix-id':msg,'svix-timestamp':String(time),'svix-signature':'v1,'+sig};
  let code;await handler(req,{setHeader(){},status(x){code=x;return this;},json(){}});
  return code;
 }
 assert.equal(await send('bad'),401);
 assert.equal(await send(signed),200);
 assert.deepEqual(savedEvents,[{p_id:id,p_type:'email.clicked',p_date:date}]);
});
