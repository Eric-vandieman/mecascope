import {makePieceAlerts} from '../lib/piece-alerts.mjs';

import assert from 'node:assert/strict';
const id='bb999444-1234-5678-ab90-1234567890ab';
const base='https://mock-db.supabase.local/rest/v1/';
const env={MECASCOPE_PIECE_ALERTS_ENABLED:'true',MECASCOPE_ALERT_SECRET:'test-key-at-least-thirty-two-characters',
 SUPABASE_SERVICE_ROLE_KEY:'fake-role',SUPABASE_URL:'https://mock-db.supabase.local',RESEND_API_KEY:'fake-mail',MECASCOPE_MAIL_FROM:'Mecascop <fake@example.org>',CRON_SECRET:'mock-cron',TAVILY_API_KEY:'fake-tavily'};
for(const scope of ['france','monde']){
const world=scope==='monde';
const part={vehicleType:'automobile',brand:'Seat',model:'Leon',part:'Aile avant droite',ref:'1P0821022A',zone:scope};
const offer={pays_annonce:world?'Canada':'France',url:'https://example.fr/piece/223',pertinence_etoiles:4,annee_coherente:true,stock_declare:'stock_declare_par_la_page',titre:'Aile Seat Leon 1P0821022A',extrait:world?'In stock; shipped from Canada.':'Produit en stock, expédié depuis la France.'};
let row=null,sent=[],updates=[],calls=0,searches=0;
const json=x=>new Response(JSON.stringify(x),{status:200,headers:{'Content-Type':'application/json'}});
const mockFetch=async(url,opt)=>{
 const data=opt.body?JSON.parse(opt.body):undefined;
 calls++;
 if(url==='https://api.resend.com/emails'){sent.push({data,headers:opt.headers});return json({id:'msg'});}
 if(url===base+'rpc/meca_piece_alert_register'){
  assert.notEqual(data.p_email,data.p_network);
  assert.equal(data.p_email,'client@example.org');
  if(row)return json({});
  row={id,email:data.p_email,statut:'attente',criteres:data.p_criteria};
  return json({id,sent:1});
 }
 if(url===base+'rpc/meca_piece_alert_confirm'){if(!row)return json('invalid');row.statut='active';return json('ok');}
 if(url===base+'rpc/meca_piece_alert_claim')return json(row?.statut==='active'?[row]:[]);
 if(url.startsWith(base+'meca_alertes_pieces?')){
  if(opt.method==='DELETE'){row=null;return json([]);}
  if(opt.method==='PATCH'){row={...row,...data};updates.push(data);return json([row]);}
  return json(row?[row]:[]);
 }
 throw Error(url);
};
const handler=makePieceAlerts({env,fetcher:mockFetch,compute:async criteria=>{
 searches++;assert.equal(criteria.zone,scope);assert.equal(criteria.formule_voulue,world?'1990':'990');assert.ok(!criteria.email);return {pistes:[offer]};
}});
const disabled=makePieceAlerts({env:{},fetcher:()=>{throw Error('feature not gated');}});
const origin={origin:'https://xn--mcascope-b1a.fr',host:'xn--mcascope-b1a.fr'};
const api=(handler,request={})=>{
 let headers={},value,status=200;
 const res={setHeader(k,v){headers[k]=v;},status(v){status=v;return this;},json(x){value=x;return this;},end(x){value=x;return this;}};
 return handler({method:'GET',headers:{},query:{},...request},res).then(()=>({status,value,headers}));
};
const reg={method:'POST',headers:origin,query:{action:'piece-alert'},body:{action:'inscription',email:'Client@example.org',consent:true,criteres:part}};
assert.equal((await api(disabled,reg)).status,503);
assert.equal((await api(handler,{...reg,headers:{...origin,origin:'https://bad.example'}})).status,403);
assert.equal((await api(handler,{...reg,body:{...reg.body,consent:false}})).status,400);
assert.equal(calls,0);
assert.equal((await api(handler,reg)).status,202);
assert.equal((await api(handler,reg)).status,202);
assert.equal(sent.length,1);
const conf=sent[0].data.text.match(/&t=([^\s]+)/)[1].split('\n')[0];
const endpoint={action:'piece-alert'};
assert.match((await api(handler,{query:{...endpoint,lien:'confirmer',t:conf}})).value,/Confirmer mon alerte/);
assert.equal(row.statut,'attente');
assert.match((await api(handler,{method:'POST',headers:{origin:'null'},query:endpoint,body:new URLSearchParams({action:'confirmer',t:conf}).toString()})).value,/Alerte confirmée/);
assert.equal(row.statut,'active');
const cron={query:{action:'piece-alert-cron'}};
assert.equal((await api(handler,cron)).status,401);
assert.equal(searches,0);
assert.deepEqual((await api(handler,{...cron,headers:{authorization:'Bearer mock-cron'}})).value,{checked:1,sent:1,failed:0});
assert.equal(row.statut,'notifiee');
assert.equal((await api(handler,{...cron,headers:{authorization:'Bearer mock-cron'}})).value.sent,0);
const found=sent[1].data.text;
assert.ok(found.includes(world?'Monde à 9,90 €':'France à 4,90 €'));
assert.match(found,/Aucun paiement automatique/);
assert.ok(!found.includes(offer.url));
const resume=found.match(/lien=reprendre&t=([a-f0-9.-]{101})/)[1];
const stop=found.match(/lien=arreter&t=([a-f0-9.-]{101})/)[1];
assert.equal((await api(handler,{query:{...endpoint,lien:'arreter',t:resume}})).status,400);
const resumePage=await api(handler,{method:'POST',query:endpoint,body:{action:'reprendre',t:resume}});
assert.match(resumePage.value,/meca2_home_prefill_v1/);
assert.ok(resumePage.value.includes(JSON.stringify('searchZone')+':'+JSON.stringify(scope)));
assert.match(resumePage.value,/fromAlert:true/);
assert.ok(!resumePage.value.includes('client@example.org'));
assert.match(resumePage.value,/recherche-automatique.html\?origine=alerte/);
assert.equal(resumePage.headers['Referrer-Policy'],'no-referrer');
assert.equal((await api(handler,{query:{...endpoint,lien:'arreter',t:stop}})).status,200);
assert.ok(row);
assert.equal((await api(handler,{method:'POST',query:endpoint,body:{action:'arreter',t:stop}})).status,200);
assert.equal(row,null);
assert.equal((await api(handler,{method:'POST',query:endpoint,body:{action:'reprendre',t:resume}})).status,410);
console.log('Opt-in, veille, e-mail, prix et reprise testés pour '+scope+' (services simulés).');
}
