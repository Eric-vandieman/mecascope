import test from 'node:test';
import assert from 'node:assert/strict';
import {offerVisible,marketVisible,publicOfferVisible,isExternal,externalDetails,contactReason,validPrice,validCountry} from '../vitrine/lib/prestige-offmarket.mjs';
const now=Date.parse('2026-12-20T12:00:00Z'),owner='seller',classic={user_id:'buyer',status:'approved',privilege_tier:'classic'},black={...classic,privilege_tier:'black',privilege_until:'2027-01-01'},president={user_id:'09eef6c5-c9c9-4dad-93ba-11b9185cb1a7',status:'approved'},offer=(intent,hours,status='published')=>({intent,owner_id:owner,status,published_at:new Date(now-hours*3600000).toISOString()});
test('Selection Prestige is immediate, only verified Off Market has 48 hour privilege priority',()=>{
 for(const intent of ['sale','considering']){
  const selection=offer(intent,0);
  assert.equal(offerVisible(selection,classic,{},'buyer',now),true);
  assert.equal(offerVisible(selection,null,{buyer:true},'guest',now),true);
  assert.equal(offerVisible(selection,null,null,null,now),true);
  assert.equal(publicOfferVisible(selection),true);
  const exclusive={...selection,details:{market_distribution:'exclusive',market_exclusive_verified_at:'2026-12-19'}};
  assert.equal(publicOfferVisible(exclusive),false);
  assert.equal(offerVisible(exclusive,classic,{},'buyer',now),false);
  assert.equal(offerVisible({...exclusive,published_at:new Date(now-48*3600000).toISOString()},classic,{},'buyer',now),true);
  assert.equal(offerVisible(exclusive,black,{},'buyer',now),true);
  assert.equal(offerVisible(exclusive,{...black,privilege_tier:'gold'}, {},'buyer',now),true);
  assert.equal(offerVisible(exclusive,{...black,privilege_tier:'vip'}, {},'buyer',now),true);
  assert.equal(offerVisible(exclusive,{...black,privilege_until:'2020-01-01'}, {},'buyer',now),false);
  assert.equal(offerVisible(exclusive,president,{},president.user_id,now),true);
  assert.equal(offerVisible({...exclusive,status:'draft'},black,{},'buyer',now),false);
  assert.equal(offerVisible({...selection,status:'draft'},null,null,null,now),false);
 }
 assert.equal(offerVisible(offer('collection',200),black,{},'buyer',now),false);
 assert.equal(publicOfferVisible(offer('collection',200)),false);
 assert.equal(marketVisible(offer('collection',200),classic,{},'buyer',now),true);
 assert.equal(offerVisible(offer('sale',200),{...classic,status:'suspended'},{buyer:true},'buyer',now),false);
});
test('external inventory is marked explicitly, requires owner role server-side, hosted source not projected by public fields',()=>{
 const d=externalDetails({brand:'Porsche',private_source:'https://private.example'});assert.equal(isExternal({details:d}),true);assert.equal(isExternal({details:{brand:'Porsche'}}),false);assert.equal(validPrice('100000'),true);assert.equal(validPrice('0'),false);assert.equal(validCountry('France'),true);assert.equal(validCountry(''),false);
});
test('off-market inquiry types are explicit for the administrator',()=>{
 assert.match(contactReason({kind:'negotiation',reason:'Offre 85000 EUR'}),/^Négociation du prix/);
 assert.match(contactReason({kind:'information',reason:'historique'}),/^Demande de renseignements/);
 assert.match(contactReason({kind:'interest'}),/^Intérêt pour le véhicule/);
});

test('legacy published Porsche goes to Selection Prestige; unverified exclusivity is never shown or discounted',async()=>{
 const {marketSection,distributionDetails,exclusivityVerified,sellerCommission}=await import('../vitrine/lib/prestige-offmarket.mjs');
 const legacy={...offer('sale',200),details:{brand:'Porsche',model:'911',market_origin:'external'}};
 assert.equal(marketSection(legacy),'selection');
 const pending={...legacy,details:distributionDetails({...legacy.details,market_exclusive_verified_at:'2026-12-19'},'exclusive')};
 assert.equal(marketSection(pending),null);assert.equal(offerVisible(pending,president,{},president.user_id,now),false);assert.equal(sellerCommission(pending,'classic','outside'),6);
 const confirmed={...pending,details:{...pending.details,market_exclusive_verified_at:'2026-12-20'}};
 assert.equal(exclusivityVerified(confirmed),true);assert.equal(marketSection(confirmed),'exclusive');assert.equal(sellerCommission(confirmed,'gold','network'),1);
 assert.equal(offerVisible(confirmed,classic,{},'buyer',now),true);
 assert.equal(marketSection({...confirmed,details:distributionDetails(confirmed.details,'selection',{preserve:true})}),'selection');
 assert.equal(distributionDetails(confirmed.details,'selection').market_exclusive_verified_at,undefined);
 assert.ok(distributionDetails(confirmed.details,'exclusive',{preserve:true}).market_exclusive_verified_at);
});
test('buyers never see verified exclusive inventory regardless of publication age',()=>{
 const c={...offer('sale',1000),details:{market_distribution:'exclusive',market_exclusive_verified_at:'2026-12-19'}};
 for(const m of [null,{status:'pending'},{status:'rejected'},{status:'suspended'}]){assert.equal(offerVisible(c,m,{buyer:true},'guest',now),false);assert.equal(marketVisible(c,m,{buyer:true},'guest',now),false);}
 assert.equal(offerVisible(c,classic,{},'buyer',now),true);
 assert.equal(offerVisible({...c,details:{market_distribution:'selection'}},null,{buyer:true},'guest',now),true);
});

test('public projection contains no owner, private source, documents, contact, or unapproved photo',async()=>{
 const {publicMarketProjection}=await import('../vitrine/lib/prestige.mjs');
 const c={...offer('sale',0),id:'car1',owner_id:'private-user',details:{private_source:'https://private.example',market_distribution:'selection'},public_details:{brand:'Porsche',model:'911',price:'90000',description:'Nom du vendeur',vin:'private',private_contact:'secret'}};
 const actual=publicMarketProjection(c,[{id:'p1',car_id:'car1',kind:'photo',mime:'image/jpeg',approved_photo:true},{id:'private',car_id:'car1',kind:'registration',mime:'application/pdf',approved_photo:true},{id:'p2',car_id:'car1',kind:'photo',mime:'image/jpeg',approved_photo:false},{id:'p3',car_id:'other',kind:'photo',mime:'image/jpeg',approved_photo:true}]);
 assert.deepEqual(actual.photos,['p1']);assert.equal(actual.details.brand,'Porsche');assert.equal(actual.details.price,'90000');assert.equal(actual.details.description,undefined);assert.equal(actual.details.vin,undefined);assert.equal(actual.owner_id,undefined);assert.equal(actual.details.private_contact,undefined);assert.equal(actual.details.private_source,undefined);
});
test('anonymous public market endpoint rejects exclusive inventory and private photos',async()=>{
 const {prestigePublicMarket}=await import('../vitrine/lib/prestige.mjs');
 const oldFetch=globalThis.fetch,env=Object.fromEntries(['PRESTIGE_ENABLED','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','SUPABASE_PUBLISHABLE_KEY'].map(k=>[k,process.env[k]]));
 Object.assign(process.env,{PRESTIGE_ENABLED:'true',SUPABASE_URL:'https://test.invalid',SUPABASE_SERVICE_ROLE_KEY:'server-test',SUPABASE_PUBLISHABLE_KEY:'test'});
 const id='00000000-0000-4000-8000-000000000001',fid='00000000-0000-4000-8000-000000000002',seller='00000000-0000-4000-8000-000000000003';
 const selection={id,owner_id:seller,...offer('sale',0),owner_id:seller,public_details:{brand:'Porsche',model:'911',price:'90000'}};
 const exclusive={...selection,id:'00000000-0000-4000-8000-000000000004',details:{market_distribution:'exclusive',market_exclusive_verified_at:'2026-12-19'}};
 let file={id:fid,owner_id:seller,car_id:exclusive.id,kind:'photo',mime:'image/jpeg',approved_photo:true,object_path:'private.jpg'};
 let calls=[];
 globalThis.fetch=async url=>{
  calls.push(url);
  if(url.includes('meca_prestige_cars'))return Response.json(url.includes('id=eq.')?[url.includes(exclusive.id)?exclusive:selection]:[selection,exclusive]);
  if(url.includes('meca_prestige_members'))return Response.json([{user_id:seller}]);
  if(url.includes('meca_prestige_files'))return Response.json([file]);
  throw Error('Unexpected public storage call '+url);
 };
 function res(){return {code:0,body:null,setHeader(){},status(n){this.code=n;return this},json(b){this.body=b;return this},send(b){this.body=b;return this}}}
 try{
  let r=res();await prestigePublicMarket({method:'GET',query:{action:'list'}},r);assert.equal(r.code,200);assert.deepEqual(r.body.cars.map(c=>c.id),[id]);assert.deepEqual(r.body.cars[0].photos,[]);assert.ok(!calls.some(u=>u.includes('/auth/v1/user')));
  r=res();await prestigePublicMarket({method:'GET',query:{action:'photo',id:fid}},r);assert.equal(r.code,404);
  file={...file,car_id:id,kind:'registration',mime:'application/pdf'};
  r=res();await prestigePublicMarket({method:'GET',query:{action:'photo',id:fid}},r);assert.equal(r.code,404);
  file={...file,kind:'photo',mime:'image/jpeg',approved_photo:false};
  r=res();await prestigePublicMarket({method:'GET',query:{action:'photo',id:fid}},r);assert.equal(r.code,404);
  r=res();await prestigePublicMarket({method:'POST',query:{}},r);assert.equal(r.code,405);assert.ok(!calls.some(u=>u.includes('/storage/')));
 }finally{globalThis.fetch=oldFetch;for(const [k,v] of Object.entries(env)){if(v===undefined)delete process.env[k];else process.env[k]=v}}
});
