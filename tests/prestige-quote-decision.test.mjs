import test from 'node:test';
import assert from 'node:assert/strict';
import {handleDossiers} from '../vitrine/lib/prestige-dossiers.mjs';
test('free passport is manually confirmed, accepts quote, sends accepted PDF without initiating Stripe',async()=>{
 const uid='11111111-1111-1111-1111-111111111111',id='22222222-2222-2222-2222-222222222222',dossier='33333333-3333-3333-3333-333333333333';
 const member={status:'approved',full_name:'Membre Test',email:'test@example.invalid'},doc={id,owner_id:uid,dossier_id:dossier,kind:'quote',title:'Renouvellement du passeport',published_at:'2026-12-22T09:00:00Z',created_at:'2026-12-22T09:00:00Z',payload:{member:uid,reference:'DEV-TEST',lines:[{qty:1,cents:0,vat:0,label:'Renouvellement décidé gratuit'}]}};
 let calls=0,mail=0;const db=async(t,q,method,body)=>{if(t==='admin_documents'){if(method==='PATCH'){Object.assign(doc,body);calls++;}return [doc]}if(t==='concierge')return [{id:dossier,owner_id:uid,service_key:'passport',status:'contacted'}];if(t==='work')return [{stage:'client_wait',quote:{payment_confirmed:true,payment_amount:0}}];if(t==='members')return [member];if(t==='profiles'||t==='inbox')return [];throw Error(t)};
 const notify=async(to,subject,body,key,attachments)=>{assert.equal(to,member.email);assert.equal(Buffer.from(attachments[0].content,'base64').subarray(0,4).toString(),'%PDF');mail++;return true;};
 let result;const res={status(n){assert.equal(n,200);return this},json(x){result=x;return this}};
 await handleDossiers({db,uid,m:member,user:{id:uid,email:member.email},a:'document-decision',b:{id,decision:'accepted',confirm:true},req:{method:'POST',query:{}},res,notify});
 assert.equal(calls,1);assert.equal(mail,1);assert.equal(doc.member_decision,'accepted');assert.deepEqual(result,{ok:true,emailSent:true,free:true});
});
