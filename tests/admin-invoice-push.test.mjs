import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {timingSafeEqual} from 'node:crypto';

test('invoice push contains no client or reference and opens the invoice tab',async()=>{
 const source=readFileSync(new URL('../administration/api/push.mjs',import.meta.url),'utf8')
  .replace(/^import .*$/gm,'').replace('export const config','const config').replace('export default async function handler','async function handler');
 const id='12345678-9abc-4def-abcd-0123456789ab',dossier='fedcba98-7654-4abc-8765-43210abcdef0';
 const env={SUPABASE_URL:'https://mock-db.supabase.local',SUPABASE_PUBLISHABLE_KEY:'test',MECA_PUSH_DB_SECRET:'test-hook',
  MECA_VAPID_PUBLIC:'test',MECA_VAPID_PRIVATE:'test'};
 const served=[];
 const fetch=async(url,opt)=>{
  const reply=val=>({ok:true,status:200,async text(){return JSON.stringify(val)}});
  if(url.endsWith('/meca_push_claim'))return reply({claimed:true,id,event_type:'solde_regle',source_type:'unitaire',dossier_id:dossier,reference:'Facture private-ref',
   subscribers:[{endpoint:'https://fcm.googleapis.com/test',keys:{p256dh:'mock',auth:'mock'}}]});
  assert.ok(url.endsWith('/meca_push_finish'));
  assert.equal(JSON.parse(opt.body).p_success,true);
  return reply({});
 };
 const webpush={setVapidDetails(){},async sendNotification(sub,payload){served.push(JSON.parse(payload));}};
 const handler=vm.runInNewContext(source+'\nhandler',{timingSafeEqual,webpush,Buffer,URL,AbortSignal,fetch,process:{env}});
 const res={setHeader(){},status(code){this.code=code;return this;},json(data){this.data=data;return this;}};
 await handler({method:'POST',headers:{'x-meca-push-secret':'test-hook'},body:{action:'dispatch',id}},res);
 assert.equal(res.code,200);assert.equal(res.data.sent,1);
 assert.match(served[0].title,/Facture réglée/);
 assert.equal(served[0].url,'/#/admin/demandes?dossier='+dossier+'&onglet=facture');
 assert.doesNotMatch(served[0].body,/private-ref/);
});


test('invoice trigger uses an immutable dedup key and no historical insert',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261215084000_notification_facture_reglee.sql',import.meta.url),'utf8');
 assert.match(sql,/'paiement:facture-directe:' \|\| new.id,'solde_regle'/);
 assert.match(sql,/after update of statut/i);
 assert.match(sql,/old.statut is distinct from new.statut and new.statut = 'paid'/);
 assert.match(sql,/new.regle_le is not null/);
 assert.doesNotMatch(sql,/^\s*(insert|update)\s+(into|public)/mi);
});
