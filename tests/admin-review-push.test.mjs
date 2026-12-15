import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {timingSafeEqual} from 'node:crypto';

test('The review push is generic and opens the associated private invoice tab',async()=>{
 const source=readFileSync(new URL('../administration/api/push.mjs',import.meta.url),'utf8')
  .replace(/^import .*$/gm,'').replace('export const config','const config').replace('export default async function handler','async function handler');
 const id='12345678-9abc-4def-abcd-0123456789ab',dossier='fedcba98-7654-4abc-8765-43210abcdef0';
 const env={SUPABASE_URL:'https://mock-db.supabase.local',SUPABASE_PUBLISHABLE_KEY:'test',MECA_PUSH_DB_SECRET:'test-hook',
  MECA_VAPID_PUBLIC:'test',MECA_VAPID_PRIVATE:'test'};
 const served=[];
 const fetch=async(url,opt)=>{
  const reply=val=>({ok:true,status:200,async text(){return JSON.stringify(val)}});
  if(url.endsWith('/meca_push_claim'))return reply({claimed:true,id,event_type:'avis_client',source_type:'unitaire',dossier_id:dossier,reference:'Avis private-ref',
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
 assert.match(served[0].title,/Nouvel avis client/);
 assert.equal(served[0].url,'/#/admin/demandes?dossier='+dossier+'&onglet=facture');
 assert.doesNotMatch(served[0].body,/private-ref/);
});

test('Review alert enqueue has a single attachment-free insert trigger, no historical send',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261215084900_notifications_avis_client.sql',import.meta.url),'utf8');
 assert.match(sql,/'avis:facturation:'\|\|new.facture_id/);
 assert.match(sql,/after insert on public.meca_avis_facturation/i);
 assert.doesNotMatch(sql,/new\.(commentaire|qualite|relation|prenom_public|ville_publique)/i);
 assert.doesNotMatch(sql,/^\s*insert\s+into\s+(?!.*trigger)/mi);
});
