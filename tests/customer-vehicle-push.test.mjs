import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {timingSafeEqual} from 'node:crypto';

const source=readFileSync(new URL('../administration/api/push.mjs',import.meta.url),'utf8')
 .replace(/^import .*$/gm,'').replace('export const config','const config')
 .replace('export default async function handler','async function handler');
const eventId='12345678-1234-1234-1234-123456789012';
const device={endpoint:'https://fcm.googleapis.com/fcm/send/random',keys:{p256dh:'abc',auth:'def'}};
const useMocks=(eventType,subscribers=[device],clientPrivate='mock-client-private')=>{
 const sent=[],operations=[];
 const env={SUPABASE_URL:'https://mock.invalid',MECA_PUSH_DB_SECRET:'test-hook',MECA_VAPID_PUBLIC:'mock-admin-public',MECA_VAPID_PRIVATE:'mock-admin-private',MECA_CLIENT_VAPID_PUBLIC:'mock-client-public',MECA_CLIENT_VAPID_PRIVATE:clientPrivate};
 const context={Buffer,URL,AbortSignal,timingSafeEqual,process:{env},
  webpush:{sendNotification:async(...a)=>sent.push(a)},
  fetch:async(url,params)=>{
   const args=JSON.parse(params.body);operations.push({url,args});
   return new Response(JSON.stringify(url.endsWith('_claim')?{claimed:true,id:eventId,event_type:eventType,reference:'private-ref',contenu:'private-message',subscribers}:{}));
  }
 };
 const handler=vm.runInNewContext(source+'\nhandler',context);
 async function invoke(action='dispatch-client',secret='test-hook'){
  const output={};
  const res={setHeader(){},status(code){output.code=code;return this},json(body){output.body=body}};
  await handler({method:'POST',headers:{'x-meca-push-secret':secret},body:{action,id:eventId}},res);
  return output;
 }
 return {sent,operations,invoke};
};

test('paid vehicle message uses customer keys and only generic public-space link',async()=>{
 const x=useMocks('message_vehicule');
 const o=await x.invoke();
 assert.equal(o.code,200);assert.equal(o.body.sent,1);
 const [,payload,{vapidDetails}]=x.sent[0];
 assert.equal(vapidDetails.privateKey,'mock-client-private');
 assert.equal(JSON.parse(payload).url,'/mon-espace.html#demandes');
 assert.match(JSON.parse(payload).title,/Nouveau message/);
 assert.doesNotMatch(payload,/private-ref|private-message|pièce a été trouvée/);
 assert.equal(x.operations.at(-1).args.p_success,true);
});
test('existing quote still works and admin alerts use separate keys',async()=>{
 const x=useMocks('devis_disponible');await x.invoke();
 assert.match(JSON.parse(x.sent[0][1]).title,/devis/);
 const y=useMocks('nouvelle_demande_vehicule');await y.invoke('dispatch');
 assert.equal(y.sent[0][2].vapidDetails.privateKey,'mock-admin-private');
});
test('no device is a no-op, missing client VAPID records failure, bad hook is rejected',async()=>{
 let x=useMocks('message_vehicule',[],'');await x.invoke();
 assert.equal(x.operations.at(-1).args.p_success,true);assert.equal(x.sent.length,0);
 x=useMocks('message_vehicule',[device],'');await x.invoke();
 assert.equal(x.operations.at(-1).args.p_success,false);assert.equal(x.sent.length,0);
 x=useMocks('message_vehicule');assert.equal((await x.invoke('dispatch-client','wrong-hook')).code,403);
 assert.equal(x.operations.length,0);
});
