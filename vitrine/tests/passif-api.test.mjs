import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import handler from '../lib/passif-api.mjs';

const id='41304801-003a-4f73-bba2-ac3a8b7b76b5', src='a1304c81-003a-4f73-bba2-ac3a8b7b76b5';
const arr=v=>JSON.stringify(v);const R=(v,code=200)=>new Response(arr(v),{status:code});
const base='https://mock-db.supabase.local', srcURL='https://vendeur.example.fr/piece';
const fakeData={origine:'unitaire',nom:'Test',prenom:'Simulation',email:'mock@example.fr',telephone:'0612345678',criteres:{brand:'Renault',model:'Clio',part:'Étrier avant droit',searchZone:'france'}};
async function simulate(t, mock){
 const env={SUPABASE_URL:base,SUPABASE_SERVICE_ROLE_KEY:'fake-role',SUPABASE_PUBLISHABLE_KEY:'fake-pub',
  STRIPE_SECRET_KEY:'sk_live_fake_not_a_real_key',MECASCOPE_ENABLE_LIVE_BILLING:'true',RESEND_API_KEY:'fake',MECASCOPE_MAIL_FROM:'Mecascop <mock@example.fr>',CRON_SECRET:'never-real'};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
 const saved=globalThis.fetch;
 globalThis.fetch=async (url,options={})=>mock(new URL(url),options);
 t.after(()=>{globalThis.fetch=saved;for(const [k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v});
 return async (op,body={},opts={})=>{
  const result={code:200};await handler({method:opts.method||'POST',query:{action:'passif',operation:op,...opts.query},body,
    headers:{origin:'https://demo.mecascope.test',host:'demo.mecascope.test',...opts.headers}},{
     setHeader(){},status(code){result.code=code;return this},json(out){result.body=out;return this}
    });return result;
 };
}
test('legacy dossier: free draft, separate express permission, no charge or message',async t=>{
 let inserted;
 const run=await simulate(t,(u,o)=>{
  const p=u.pathname;
  if(p.endsWith('/meca_admin_reporting'))return R({});
  if(p.endsWith('/meca_passif_source'))return R(fakeData);
  if(p.endsWith('/meca_clients_passifs')&&o.method==='POST'){inserted=JSON.parse(o.body);return R([{id,...inserted}])}
  if(p.endsWith('/meca_clients_passifs'))return R([]);
  assert.fail('Unexpected service: '+p);
 });
 assert.equal((await run('from-dossier',{dossier_id:src,duree:'7'},{headers:{authorization:'Bearer fake-admin'}})).code,400);
 assert.deepEqual((await run('from-dossier',{dossier_id:src,offre_directe:true},{headers:{authorization:'Bearer fake-admin'}})).body,{ok:true,id});
 assert.equal(inserted.statut,'contacte');assert.equal(inserted.dossier_id,src);assert.equal(inserted.consentement_veille_le,undefined);
 await run('from-dossier',{dossier_id:src,duree:'7',consent:true},{headers:{authorization:'Bearer fake-admin'}});
 assert.equal(inserted.duree_jours,7);assert.equal(inserted.statut,'veille');assert.ok(Date.parse(inserted.expire_le)>Date.now());
});
test('public registration preserves dossier, selected duration and does not infer marketing',async t=>{
 let inserted=null,marketing=0;const now=Date.now();
 const run=await simulate(t,(u,o)=>{
  const p=u.pathname;
  if(p==='/auth/v1/user')return R({id});
  if(p.endsWith('/meca_auto_recherche_apercu'))return R({statut:'terminee',liens_disponibles:0});
  if(p.endsWith('/meca_auto_reprendre_dossier'))return R(fakeData.criteres);
  if(p.endsWith('/meca_contacts_manuels'))return R({});
  if(p.endsWith('/meca_auto_consentements_marketing')){marketing++;return R({})}
  if(p.endsWith('/meca_clients_passifs')&&o.method==='POST'){inserted=JSON.parse(o.body);return R([])}
  if(p.endsWith('/meca_clients_passifs'))return R([]);
  assert.fail('Unexpected service: '+p);
 });
 const options={headers:{cookie:'__Host-mecascope-particulier=audience'}};
 const info={recherche_id:src,nom:'Client',prenom:'Test',email:'mock@example.fr',telephone:'0612345678',consent:true};
 assert.equal((await run('register',{...info,duree:'0'},options)).code,400);
 assert.equal((await run('register',{...info,duree:'15'},options)).body.ok,true);
 assert.equal(inserted.recherche_id,src);assert.equal(inserted.duree_jours,15);assert.equal(marketing,0);
 assert.ok(Math.abs(Date.parse(inserted.expire_le)-now-15*86400000)<3000);
 assert.equal((await run('register',{...info,duree:'illimitee',marketing:true},options)).body.ok,true);
 assert.equal(inserted.expire_le,null);assert.equal(marketing,1);
});
test('checkout is fixed at 790 cents and source stays hidden until confirmed',async t=>{
 const token='a'.repeat(64), tokenHash=createHash('sha256').update(token).digest('hex');
 let status='offre_envoyee',paid=null, linkCount=0, checkoutCount=0;
 const run=await simulate(t,(u,o)=>{
  if(u.hostname==='api.stripe.com'){
   checkoutCount++;
   assert.equal(o.body.get('line_items[0][price_data][unit_amount]'),'790');
   assert.equal(o.body.get('line_items[0][price_data][currency]'),'eur');
   assert.equal(o.body.get('metadata[passif_id]'),id);
   assert.equal(o.body.get('invoice_creation[enabled]'),'true');
   return R({id:'cs_live_fake',url:'https://checkout.stripe.com/c/pay/fake'});
  }
  if(o.method==='PATCH'){assert.equal(u.searchParams.get('proposition_jeton_hash'),'eq.'+tokenHash);linkCount++;return R([{id}])}
  assert.equal(u.searchParams.get('proposition_jeton_hash'),'eq.'+tokenHash);
  return R([{id,statut:status,paiement_confirme_le:paid,fournisseur_url:srcURL,preuve_verifiee_le:'date',prenom:'Test',titre_piece:'Étrier avant droit',email:'mock@example.fr'}]);
 });
 assert.equal((await run('offer-status',{}, {method:'GET',query:{token}})).body.lien,undefined);
 assert.equal((await run('pay',{token})).code,400);
 assert.equal((await run('pay',{token,acceptLegal:true})).body.checkout_url,'https://checkout.stripe.com/c/pay/fake');
 assert.equal(checkoutCount,1);assert.equal(linkCount,1);
 status='paye';paid='date';
 assert.equal((await run('offer-status',{}, {method:'GET',query:{token}})).body.lien,srcURL);
 assert.equal((await run('pay',{token,acceptLegal:true})).body.paye,true);
 assert.equal(checkoutCount,1);
});
test('cron is protected and claims only a bounded daily batch',async t=>{
 let claims=0;const run=await simulate(t,(u,o)=>{assert.ok(u.pathname.endsWith('/meca_passif_claim'));assert.equal(JSON.parse(o.body).p_limit,4);claims++;return R([])});
 assert.equal((await run('cron',{}, {method:'GET'})).code,401);
 assert.equal((await run('cron',{}, {method:'GET',headers:{authorization:'Bearer never-real'}})).body.verifies,0);
 assert.equal(claims,1);
});
test('opening inline composer reads authorized source and history without creating anything',async t=>{
 let hasLinked=false, reads=0;
 const run=await simulate(t,(u,o)=>{
  const p=u.pathname;
  if(p.endsWith('/meca_admin_reporting'))return R({});
  if(p.endsWith('/meca_passif_source')){assert.deepEqual(JSON.parse(o.body),{p_id:src});reads++;return R(fakeData);}
  if(p.endsWith('/meca_passif_courriels')){assert.deepEqual(JSON.parse(o.body),{p_id:id});return R([{sujet:'Historique',contenu:'Test',type:'offre',envoye_le:'date'}]);}
  assert.equal(o.method,'GET');
  assert.match(u.searchParams.get('or'),new RegExp(src));
  return R(hasLinked?[{id,statut:'piste_a_verifier'}]:[]);
 });
 assert.equal((await run('offer-context',{dossier_id:src})).code,403);
 assert.equal(reads,0);
 const admin={headers:{authorization:'Bearer fake-admin'}};
 const first=await run('offer-context',{dossier_id:src},admin);
 assert.equal(first.body.dossier.criteres.model,'Clio');assert.equal(first.body.passif,null);assert.deepEqual(first.body.messages,[]);
 hasLinked=true;
 const second=await run('offer-context',{dossier_id:src},admin);
 assert.equal(second.body.passif.id,id);assert.equal(second.body.messages[0].sujet,'Historique');
});
test('draft hides public checkout, invalidates with updated source, and sends exact preview once explicitly confirmed',async t=>{
 let sent=null, history=0, question=null, writes=0;
 const state={id,statut:'piste_a_verifier',preuve_verifiee_le:'2026-12-03T16:00:00Z',fournisseur_url:srcURL,
  titre_piece:'Étrier avant droit',prenom:'Simulation',email:'mock@example.fr',proposition_jeton_hash:null};
 const H=s=>createHash('sha256').update(s).digest('hex');
 const admin={headers:{authorization:'Bearer fake-admin'}};
 const run=await simulate(t,(u,o)=>{
  const p=u.pathname;
  if(p.endsWith('/meca_admin_reporting'))return R({});
  if(u.hostname==='api.resend.com'){assert.equal(sent,null);sent=JSON.parse(o.body);return R({id:'msg-safe'});}
  if(p.endsWith('/meca_clients_passifs_messages')){if(o.method==='POST'){const entry=JSON.parse(o.body);if(entry.type==='question_offre')question=entry;else history++;}return R([]);}
  const hashFilter=u.searchParams.get('proposition_jeton_hash');
  if(hashFilter&&hashFilter!==(state.proposition_jeton_hash?'eq.'+state.proposition_jeton_hash:'is.null'))return R([]);
  if(o.method==='PATCH'){writes++;Object.assign(state,JSON.parse(o.body));}
  return R([state]);
 });
 const prepare=async()=> (await run('prepare-offer',{id},admin)).body;
 const first=await prepare();
 assert.equal(state.statut,'piste_a_verifier');assert.match(first.token,/^[0-9a-f]{64}$/);assert.equal(state.proposition_jeton_hash,H(first.token));
 assert.equal(new URL(first.url).searchParams.get('token'),first.token);
 assert.ok(first.text.includes(first.url));
 const replyToken=new URL(first.url).searchParams.get('token');
 assert.match(first.html,/Poser une question à Mécascope/);
 assert.equal((await run('answer-passive',{token:replyToken,message:'Ce viscocoupleur est-il neuf ?'})).code,403);
 assert.equal(question,null);assert.ok(!first.text.includes(srcURL));assert.equal(sent,null);
 assert.equal((await run('offer-status',{}, {method:'GET',query:{token:first.token}})).code,404);
 assert.equal((await run('pay',{token:first.token,acceptLegal:true})).code,409);
 assert.equal((await run('save-offer',{id,url:srcURL,titre:'Étrier <'+srcURL+'>',verifie:true},admin)).code,400);
 assert.equal((await run('save-offer',{id,url:srcURL,titre:'Étrier arrière droit',details:{message:'Voir vendeur.example.fr/piece'},verifie:true},admin)).code,400);
 assert.equal((await run('save-offer',{id,url:srcURL,titre:'Étrier arrière droit',details:{year:'plage',yearStart:'2011',yearEnd:'2003'},verifie:true},admin)).code,400);
 const details={price:'125,50',origin:'etranger',delivery:'oui',reference:'exacte',model:true,year:'plage',yearStart:'2003',yearEnd:'2011',condition:'occasion',stock:true,message:'Merci de votre patience <test>.',url:srcURL};
 assert.equal((await run('save-offer',{id,url:srcURL,titre:'Étrier arrière droit',note:'Note privée '+srcURL,details,verifie:true},admin)).code,200);
 assert.equal(state.proposition_details.url,undefined);
 assert.equal((await run('send-offer',{id,confirmation_client:true},admin)).code,409);
 assert.equal(state.proposition_jeton_hash,null);
 assert.equal((await run('send-offer',{id,draft_token:first.token,confirmation_client:true},admin)).code,409);
 const beforePreview=writes;
 const custom='Bonjour Monsieur Test,\n\nJ’ai vérifié le sens du pas. <test>';
 const live=(await run('offer-copy',{passif_id:id,titre:'Étrier arrière droit',preview:true,url:srcURL, details:{fullText:custom}},admin)).body;
 assert.match(live.html,/vérifié le sens du pas/);
 assert.match(live.html,/&lt;test&gt;/);
 assert.match(live.html,/Poser une question à Mécascope/);
 assert.match(live.html,/7,90 € TTC/);
 assert.ok(!live.html.includes(srcURL));
 assert.equal(writes,beforePreview,'live preview is read-only');
 assert.equal((await run('offer-copy',{passif_id:id,preview:true,url:srcURL,details:{fullText:'Voir '+srcURL}},admin)).code,400);
 const next=await prepare();
 assert.match(next.text,/Étrier arrière droit/);
 for(const fact of [/125,50/,/hors France/,/Livraison proposée/,/correspondance exacte/,/Modèle du véhicule/,/2003 à 2011/,/pièce d’occasion/,/Merci de votre patience/,/7,90 € TTC/])assert.match(next.text,fact);
 assert.match(next.html,/MÉCASCOPE/);
 assert.match(next.html,/&lt;test&gt;/);
 assert.ok(!next.html.includes(srcURL));assert.ok(!next.text.includes('Note privée'));
 assert.equal((await run('send-offer',{id,draft_token:next.token},admin)).code,400);
 assert.equal(sent,null);assert.equal(history,0);
 assert.equal((await run('send-offer',{id,draft_token:next.token,confirmation_client:true},admin)).code,200);
 assert.equal(sent.html,next.html);assert.equal(sent.subject,next.subject);assert.equal(sent.text,next.text);assert.deepEqual(sent.to,[next.to]);
 assert.ok(sent.html.includes('href="'+next.url+'"'));assert.ok(!sent.html.includes(srcURL));assert.equal(history,1);
 const replyUrl='https://xn--mcascope-b1a.fr/passif-repondre.html?t='+next.token;
 assert.ok(sent.html.includes('href="'+replyUrl+'"'));assert.ok(sent.text.includes(replyUrl));
 assert.equal((await run('answer-passive',{token:next.token,message:'Ce viscocoupleur est-il neuf ?'})).code,200);
 assert.equal(question.passif_id,id);assert.equal(question.type,'question_offre');
 assert.equal((await run('message',{id,sujet:'Votre demande',contenu:'Voilà le lien '+srcURL,reponse_proposition:true},admin)).code,400);

 assert.equal((await run('offer-status',{}, {method:'GET',query:{token:next.token}})).body.lien,undefined);
});

test('standalone passive composer reads its contact and own draft using admin permissions',async t=>{
 const run=await simulate(t,(u,o)=>{
  const p=u.pathname;
  if(p.endsWith('/meca_admin_reporting'))return R({});
  if(p.endsWith('/meca_passif_courriels'))return R([]);
  assert.ok(p.endsWith('/meca_clients_passifs'));assert.equal(o.method,'GET');assert.equal(u.searchParams.get('id'),'eq.'+id);
  return R([{id,...fakeData,statut:'veille',proposition_details:{price:'42.00'}}]);
 });
 const admin={headers:{authorization:'Bearer fake-admin'}};
 assert.equal((await run('offer-context',{passif_id:id})).code,403);
 assert.equal((await run('offer-context',{passif_id:id,dossier_id:src},admin)).code,400);
 const result=await run('offer-context',{passif_id:id},admin);
 assert.equal(result.body.dossier.id,id);assert.equal(result.body.passif.proposition_details.price,'42.00');
});

test('decline is a reversible admin-only marker and cannot overwrite a confirmed payment',async t=>{
 let state={id,statut:'offre_envoyee',proposition_envoyee_le:'2026-12-07T09:00:00Z',paiement_confirme_le:null};
 let writes=0;
 const run=await simulate(t,(u,o)=>{
  assert.equal(u.host,new URL(base).host,'does not call Stripe or send any email');
  if(u.pathname.endsWith('/meca_admin_reporting'))return R({});
  assert.ok(u.pathname.endsWith('/meca_clients_passifs'));
  if(o.method==='PATCH'){
   const data=JSON.parse(o.body);writes++;
   assert.deepEqual(Object.keys(data).sort(),data.offre_refusee_le?['modifie_le','offre_acceptee_le','offre_refusee_le']:['modifie_le','offre_refusee_le']);
   assert.equal(u.searchParams.get('paiement_confirme_le'),'is.null');
   state={...state,...data};
  }
  return R([state]);
 });
 assert.equal((await run('record-decline',{id,declined:true})).code,403);
 const admin={headers:{authorization:'Bearer fake-admin'}};
 assert.equal((await run('record-decline',{id,declined:true},admin)).code,200);
 assert.ok(Date.parse(state.offre_refusee_le));
 assert.equal((await run('record-decline',{id,declined:false},admin)).code,200);
 assert.equal(state.offre_refusee_le,null);
 state.paiement_confirme_le='2026-12-07T10:00:00Z';
 assert.equal((await run('record-decline',{id,declined:true},admin)).code,409);
 assert.equal(writes,2);
});

test('passive card records an acceptance and closes tracking without touching a sent checkout',async t=>{
 let state={id,statut:'offre_envoyee',stripe_session_id:'cs_live_fake',proposition_envoyee_le:'2026-12-07',paiement_confirme_le:null};
 const patches=[];
 const run=await simulate(t,(u,o)=>{
  assert.equal(u.host,new URL(base).host,'never calls Stripe or sends a message');
  if(u.pathname.endsWith('/meca_admin_reporting'))return R({});
  assert.ok(u.pathname.endsWith('/meca_clients_passifs'));
  if(o.method==='PATCH'){
   assert.equal(u.searchParams.get('paiement_confirme_le'),'is.null');
   const data=JSON.parse(o.body);patches.push(Object.keys(data).sort());
   state={...state,...data};
  }
  return R([state]);
 });
 const admin={headers:{authorization:'Bearer fake-admin'}};
 assert.equal((await run('track-offer',{id,choice:'accepted'})).code,403);
 assert.equal((await run('track-offer',{id,choice:'accepted'},admin)).code,200);
 assert.equal((await run('close',{id},admin)).code,200);
 assert.equal((await run('track-offer',{id,choice:'declined'},admin)).code,409);
 assert.equal(state.statut,'offre_envoyee');
 assert.equal(state.stripe_session_id,'cs_live_fake');
 assert.equal(state.paiement_confirme_le,null);
 assert.deepEqual(patches,[['modifie_le','offre_acceptee_le','offre_refusee_le'],['modifie_le','suivi_cloture_le']]);
 state={id,statut:'veille'};
 assert.equal((await run('close',{id},admin)).code,200);
 assert.equal(state.statut,'cloture');
 assert.equal(state.motif_cloture,'admin');
});

test('signed reply links route passive messages separately and an offer token works without paying',async t=>{
 const seen=[];
 const token='c'.repeat(64);
 const run=await simulate(t,(u,o)=>{
  assert.equal(u.host,new URL(base).host);
  if(u.pathname.endsWith('/meca_clients_passifs_messages')){
   if(o.method==='POST')seen.push(JSON.parse(o.body).type);
   return R([]);
  }
  return R([{id,statut:'offre_envoyee',proposition_envoyee_le:'2026-12-07',paiement_confirme_le:null}]);
 });
 const {createHmac}=await import('node:crypto');
 const expiry=Math.floor(Date.now()/1000)+60;
 const sig=createHmac('sha256','fake-role').update('meca-passif-reponse-v1:'+id+':echange:'+expiry).digest('hex');
 const inputs={message:'Je confirme avoir besoin de la pièce'};
 assert.equal((await run('answer-passive',{...inputs,token:id+'.echange.'+expiry+'.'+sig})).code,200);
 assert.equal((await run('answer-passive',{...inputs,token})).code,200);
 // An invalid scoped token cannot fall back to an offer token.
 assert.equal((await run('answer-passive',{...inputs,token:id+'.offre.'+expiry+'.'+sig})).code,403);
 assert.deepEqual(seen,['reponse_client','question_offre']);
});
