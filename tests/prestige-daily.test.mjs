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
