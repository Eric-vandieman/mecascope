import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readyRadar,parseRadar,safeListing,radarView,radarRequest,sendInbox,careAlerts,gazetteSweep} from '../vitrine/lib/prestige-engagement.mjs';
const details={priority:'future',brand:'Porsche',model:'911',budget:'100000',yearFrom:'2015',yearTo:'2019',mileage:'60000',exterior:'Noir',match_eligible_since:'2026-12-19T10:00:00Z'};
const q={id:'11111111-1111-1111-1111-111111111111',owner_id:'11111111-1111-1111-1111-111111111112',status:'pending',details};
const criteria=Object.fromEntries(Object.entries(details).filter(([k])=>!['priority','match_eligible_since'].includes(k)));
function response(candidate,cited=true){return {output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({candidate}),annotations:cited?[{type:'url_citation',url:candidate.url}]:[]}]}]}}
const good={url:'https://example.com/stock/911-123',active:true,auction:false,listing:true,brand:'Porsche',model:'911',price:80000,mileage:45000,year:2017,exterior:'Noir',checks:Object.fromEntries(Object.keys(criteria).map(k=>[k,'Evidence '+k]))};
test('Radar only accepts opted-in mid/long term criteria with budget and cited matching active listing',()=>{
 assert.ok(readyRadar(q));assert.equal(readyRadar({...q,details:{...details,priority:'active'}}),false);assert.equal(readyRadar({...q,details:{...details,budget:''}}),false);
 assert.ok(parseRadar(response(good),criteria));assert.equal(parseRadar(response(good,false),criteria),null);
 for(const patch of [{active:false},{auction:true},{price:120000},{mileage:61000},{year:2010},{exterior:'Rouge'},{checks:{}},{url:'https://www.leboncoin.fr/ad/voitures/123'}])assert.equal(parseRadar(response({...good,...patch}),criteria),null);
 assert.equal(safeListing('javascript:alert(1)'),'');
});
test('member projection never includes listing URL, evidence, external contact or other owner',async()=>{
 const secret={id:'match',search_id:q.id,revision:details.match_eligible_since,source_url:'https://secret.example/ad/123',evidence:{seller:'secret seller'},status:'detected',checked_at:new Date().toISOString()};
 const db=async(t,query)=>{assert.match(query,/owner_id=eq\./);return t==='searches'?[q]:t==='radar_watch'?[{search_id:q.id,enabled:true}]:[secret]};
 const d=await radarView(db,q.owner_id);assert.equal(d.projects[0].matches[0].id,'match');assert.ok(!JSON.stringify(d).includes('secret'));assert.ok(!JSON.stringify(d).includes('source_url'));
});
test('radar request is tied to session owner, messages reject links and care is deduplicable',async()=>{
 const id='22222222-2222-2222-2222-222222222222';
 await radarRequest(async(t,query,method,b)=>{assert.equal(b.p_owner,q.owner_id);assert.equal(b.p_match,id);return true},q.owner_id,{id,owner_id:'evil'});
 await assert.rejects(sendInbox(()=>{},q.owner_id,'https://seller.example/ad'),{status:400});
 const alerts=careAlerts({care:{oil:{next:'2026-12-25'},current_mileage:10000}},new Date('2026-12-19T10:00:00Z'));assert.equal(alerts[0].key,'oil');assert.equal(alerts[0].signature,'2026-12-25:');
});
test('Gazette never auto-publishes and skips non-Friday',async()=>{
 const result=await gazetteSweep(()=>{throw Error('must not query')},{now:new Date('2026-12-19T10:00Z')});assert.equal(result.skipped,true);
 const calls=[];const db=async(t,q,method,b)=>{calls.push({t,method,b});if(method==='POST')return [{id:'draft'}];return []};const result2=await gazetteSweep(db,{now:new Date('2026-12-25T10:00Z'),research:async()=>({output:[]})});assert.equal(result2.draft,true);assert.equal(calls.find(x=>x.method==='POST').b.status,'draft');
});
