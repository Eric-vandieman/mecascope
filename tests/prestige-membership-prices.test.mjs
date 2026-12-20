import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeHandler} from '../vitrine/lib/prestige.mjs';

const uid='12345678-1234-1234-1234-123456789abc';
const config={
 black:{founderMonthly:111,standardMonthly:222,founderAnnual:333,standardAnnual:444},
 gold:{founderMonthly:555,standardMonthly:666,founderAnnual:777,standardAnnual:888},
 vip:{founderMonthly:999,standardMonthly:1111}
};

test('membership prices require both actual authentication and approved membership',async t=>{
 const names=['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','SUPABASE_PUBLISHABLE_KEY','PRESTIGE_ENABLED','PRESTIGE_MEMBER_DISPLAY_PRICES'];
 const previous=Object.fromEntries(names.map(k=>[k,process.env[k]]));
 const originalFetch=globalThis.fetch;
 t.after(()=>{globalThis.fetch=originalFetch;for(const k of names)if(previous[k]===undefined)delete process.env[k];else process.env[k]=previous[k];});
 Object.assign(process.env,{SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture',SUPABASE_PUBLISHABLE_KEY:'fixture',PRESTIGE_ENABLED:'true',PRESTIGE_MEMBER_DISPLAY_PRICES:JSON.stringify(config)});
 let membership=null;
 globalThis.fetch=async input=>{
  const {pathname}=new URL(input);
  if(pathname==='/auth/v1/user')return Response.json({id:uid,email_confirmed_at:'confirmed'});
  if(pathname==='/rest/v1/meca_prestige_members')return Response.json(membership?[{user_id:uid,status:membership}]:[]);
  if(pathname==='/rest/v1/meca_prestige_profiles')return Response.json([{buyer:!membership}]);
  assert.fail('Unexpected upstream path: '+pathname);
 };
 async function get(cookie){
  let result={headers:{}};
  const res={setHeader(k,v){result.headers[k]=v},status(n){result.status=n;return this},json(body){result.body=body;return this}};
  await makeHandler()({method:'GET',headers:{host:'fixture.invalid',...(cookie?{cookie:'__Host-mecascope-particulier=fixture'}:{})},query:{prestige:'member',action:'membership-prices'}},res);
  assert.equal(result.headers['Cache-Control'],'private, no-store');
  return result;
 }
 let r=await get(false);assert.equal(r.status,401);assert.equal(r.body.prices,undefined);
 for(const role of [null,'pending','suspended','rejected']){
  membership=role;r=await get(true);assert.equal(r.status,403);assert.equal(r.body.prices,undefined);
 }
 membership='approved';r=await get(true);assert.equal(r.status,200);assert.deepEqual(r.body.prices,config);
 process.env.PRESTIGE_MEMBER_DISPLAY_PRICES='{}';
 r=await get(true);assert.equal(r.status,503);assert.equal(r.body.prices,undefined);
});

test('public client bundle fetches rather than embeds the subscription prices',async()=>{
 const club=await readFile(new URL('../vitrine/prestige/club.js',import.meta.url),'utf8');
 const block=club.slice(club.indexOf('async function showPrivilege'),club.indexOf('function showObservatory'));
 assert.match(block,/call\('membership-prices'\)/);
 assert.match(block,/call\('membership-monthly',\{tier:key,amount:monthly,vehicleIds,confirm:true\}\)/);
 assert.match(block,/call\('membership-quote',\{tier:key,amount:annual,confirm:true\}\)/);
 assert.doesNotMatch(block,/\b\d{4,}\b|\d+\s*€/);
});
