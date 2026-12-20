import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prestigeProxy} from '../administration/lib/prestige-proxy.mjs';
import {pilotSummary} from '../vitrine/lib/prestige-pilot-summary.mjs';
const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(b){this.body=b;return this},send(b){this.body=b;return this}});
test('proxy rejects missing cookie and cross-origin mutations',async()=>{
 for(const [req,code] of [[{method:'GET',headers:{}},401],[{method:'POST',headers:{host:'admin.example',origin:'https://evil.example',cookie:'__Host-admin=abc'}},403]]){
  const res=response();await prestigeProxy(req,res,()=>assert.fail('unexpected upstream'));assert.equal(res.code,code);
 }
});
test('proxy uses fixed origin and forwards only short admin token',async()=>{
 const res=response();
 await prestigeProxy({method:'POST',headers:{host:'admin.example',origin:'https://admin.example',cookie:'__Host-admin=abc; __Host-admin-refresh=secret; other=private'},query:{prestige:'manage',action:'https://evil.example'},body:{action:'event-save'}},res,async(url,opts)=>{
  assert.equal(url.origin,'https://xn--mcascope-b1a.fr');assert.equal(url.pathname,'/api/particulier-auth');assert.equal(opts.headers.Cookie,'__Host-admin=abc');assert.equal(opts.headers.Origin,url.origin);assert.equal(opts.redirect,'error');assert.equal(JSON.parse(opts.body).action,'event-save');return new Response('{"ok":true}',{headers:{'content-type':'application/json'}});
 });assert.equal(res.code,200);assert.equal(res.body.toString(),'{"ok":true}');
});
test('summary reports partial failure instead of invented zero; Paris month boundary',async()=>{
 const s=await pilotSummary(async(table)=>{if(table==='inbox')throw Error('offline');if(table==='daily_games')return [{kind:'quiz',owner_id:'a',points:10},{kind:'duel',owner_id:'a',points:0}];if(table==='radar_matches')return [{status:'requested'}];return []},new Date('2026-12-31T23:00:00Z'));
 assert.equal(s.month,'2027-01-01');assert.equal(s.previous,'2026-12-01');assert.equal(s.unread,null);assert.equal(s.radar.requested,1);assert.deepEqual(s.daily,{answers:2,players:1,scored:1});
});
test('same-origin dashboard and canonical assets remain synchronized',()=>{
 const html=readFileSync(new URL('../administration/prestige.html',import.meta.url),'utf8');assert.match(html,/data-prestige-api="\/api\/admin\?prestige=manage"/);assert.match(html,/data-session-api="\/api\/admin"/);assert.match(html,/Mécascope normal/);
 for(const f of ['admin.js','admin-gazette.mjs','admin-pilot.mjs','pilot-model.mjs','concierge-catalog.mjs','prestige-matching.mjs','admin-pilot.css'])assert.equal(readFileSync(new URL('../administration/prestige-ui/'+f,import.meta.url),'utf8'),readFileSync(new URL('../vitrine/prestige/'+f,import.meta.url),'utf8'));
});
