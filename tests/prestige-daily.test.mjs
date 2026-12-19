import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {parisDay,dailyContent,dailyGames,dailyPlay} from '../vitrine/lib/prestige-daily.mjs';
import {cycle} from '../vitrine/lib/prestige-social.mjs';
const date=n=>new Date(Date.UTC(2026,11,19+n,12)),key=n=>parisDay(date(n));
test('Paris midnight winter and summer; weekly cycle unchanged',()=>{
 assert.equal(parisDay(new Date('2026-12-19T22:59:59Z')),'2026-12-19');
 assert.equal(parisDay(new Date('2026-12-19T23:00:00Z')),'2026-12-20');
 assert.equal(parisDay(new Date('2027-07-01T22:00:00Z')),'2027-07-02');
 assert.equal(cycle(new Date('2026-12-20T17:00:00Z')).phase,'results');
 assert.equal(cycle(new Date('2026-12-20T19:00:00Z')).week,'2026-12-20');
});
test('45 consecutive different duels and 20 images and quizzes',()=>{
 const pairs=new Set(),mysteries=new Set(),mechanics=new Set(),chronology=new Set();
 for(let n=0;n<45;n++){const {pair,games}=dailyContent(key(n));pairs.add(pair.map(c=>c.name).sort().join('|'));
  for(const g of Object.values(games)){assert.equal(new Set(g.choices).size,3);assert.ok(g.choices[g.correct]);assert.ok(g.explanation)}
  if(n<20){mysteries.add(games.mystery.asset);mechanics.add(games.mechanics.question);chronology.add(games.chronology.choices.slice().sort().join('|'));}
  assert.ok(existsSync(new URL('../vitrine/prestige/assets/'+games.mystery.asset+'.webp',import.meta.url)));
 }
 assert.equal(pairs.size,45);assert.equal(mysteries.size,20);assert.equal(mechanics.size,20);assert.equal(chronology.size,20);
});
test('answers are private until saved; duplicate and stale votes rejected',async()=>{
 const rows=[];const db=async(t,q='',method='GET',b)=>{assert.equal(t,'daily_games');if(method==='POST'){rows.push(b);return [b]}const p=new URLSearchParams(q);return rows.filter(r=>['day','kind','owner_id'].every(k=>!p.has(k)||p.get(k)==='eq.'+r[k]))};
 const day=key(0),uid='a',before=await dailyGames(db,uid,date(0));
 assert.equal(before.games.mechanics.correct,undefined);assert.equal(before.games.mechanics.explanation,undefined);
 await dailyPlay(db,uid,{day,kind:'mechanics',choice:dailyContent(day).games.mechanics.correct},date(0));
 await dailyPlay(db,uid,{day,kind:'duel',choice:1},date(0));
 const after=await dailyGames(db,uid,date(0));assert.equal(after.score,1);assert.equal(after.completed,2);assert.deepEqual(after.duelCounts,[0,1]);assert.ok(after.games.mechanics.explanation);assert.equal(after.games.detective.correct,undefined);
 const other=await dailyGames(db,'b',date(0));assert.equal(other.completed,0);assert.equal(other.games.mechanics.correct,undefined);
 await assert.rejects(dailyPlay(db,uid,{day,kind:'mechanics',choice:0},date(0)),{status:409});
 await assert.rejects(dailyPlay(db,uid,{day,kind:'duel',choice:0},date(1)),{status:409});
 await assert.rejects(dailyPlay(db,uid,{day,kind:'duel',choice:2},date(0)),{status:400});
 assert.deepEqual((await dailyGames(db,uid,date(1))).yesterday.counts,[0,1]);
});
test('ten daily games, nine scored, additional games rotate and answers earn server-side points',async()=>{
 const rows=[],db=async(t,q='',method='GET',b)=>{if(method==='POST'){rows.push(b);return [b]}return []};
 const first=dailyContent(key(0)),next=dailyContent(key(1));assert.equal(Object.keys(first.games).length,9);
 for(const kind of ['engines','brands','circuit','lexique','design'])assert.notEqual(first.games[kind].question+first.games[kind].choices.join('|'),next.games[kind].question+next.games[kind].choices.join('|'));
 await dailyPlay(db,'member',{day:key(0),kind:'engines',choice:first.games.engines.correct,points:999},date(0));
 await dailyPlay(db,'member',{day:key(0),kind:'brands',choice:(first.games.brands.correct+1)%3,points:999},date(0));
 await dailyPlay(db,'member',{day:key(0),kind:'duel',choice:0,points:999},date(0));
 assert.deepEqual(rows.map(x=>x.points),[10,0,0]);
});
test('ranking exposes pseudonyms only, and claim binds current authenticated member',async()=>{
 const {monthlyRanking,claimGameAward}=await import('../vitrine/lib/prestige-daily.mjs');
 const db=async(t,q,method,b)=>{
  if(t==='rpc/meca_prestige_game_ranking')return [{owner_id:'alpha',points:90,days:2,rank:1}];
  if(t==='rpc/meca_prestige_game_close')return [{month:'2026-11-01',owner_id:'alpha',points:100,claimed:false}];
  if(t==='members')return [{user_id:'alpha',pseudo:'Turbo',full_name:'Private Person',email:'private@example.com',status:'approved'}];
  if(t==='rpc/meca_prestige_game_claim'){assert.equal(b.p_owner,'alpha');return [{request_id:'request'}]}
  throw Error(t);
 };
 const d=await monthlyRanking(db,'alpha',date(0));assert.equal(d.me.points,90);assert.equal(d.leaders[0].pseudo,'Turbo');assert.equal(d.awards[0].mine,true);assert.ok(!JSON.stringify(d).includes('Private Person'));assert.ok(!JSON.stringify(d).includes('private@example.com'));
 assert.deepEqual(await claimGameAward(db,'alpha','2026-11-01'),{ok:true});
 await assert.rejects(claimGameAward(db,'alpha','wrong'),{status:400});
});
test('calendar periods use Paris midnight and correct calendar month length including leap years',async()=>{
 const {monthlyRanking}=await import('../vitrine/lib/prestige-daily.mjs');
 const db=async(t)=>t==='members'?[]:[];
 for(const [stamp,month,end,previous] of [
 ['2026-12-31T22:59:59Z','2026-12-01','2026-12-31','2026-11-01'],
 ['2026-12-31T23:00:00Z','2027-01-01','2027-01-31','2026-12-01'],
 ['2027-02-28T22:59:59Z','2027-02-01','2027-02-28','2027-01-01'],
 ['2028-02-29T22:59:59Z','2028-02-01','2028-02-29','2028-01-01'],
 ['2027-06-30T21:59:59Z','2027-06-01','2027-06-30','2027-05-01'],
 ['2027-06-30T22:00:00Z','2027-07-01','2027-07-31','2027-06-01']
 ]){const r=await monthlyRanking(db,'member',new Date(stamp));assert.equal(r.month,month);assert.equal(r.end,end);assert.equal(r.previousMonth,previous);assert.equal(r.previousChampion,null)}
});
test('only the immediately preceding calendar champion is featured, not a stale title',async()=>{
 const {monthlyRanking}=await import('../vitrine/lib/prestige-daily.mjs');
 const db=async(t)=>t==='rpc/meca_prestige_game_close'?[{month:'2026-10-01',owner_id:'alpha',points:100,claimed:false}]:t==='members'?[{user_id:'alpha',pseudo:'Turbo',full_name:'Private Person',status:'approved'}]:[];
 const data=await monthlyRanking(db,'alpha',date(0));assert.equal(data.previousChampion,null);assert.equal(data.awards[0].mine,true);
});
