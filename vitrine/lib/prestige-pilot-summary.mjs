import {parisDay} from './prestige-daily.mjs';
import {cycle} from './prestige-social.mjs';
export async function pilotSummary(db,now=new Date()){
 const day=parisDay(now),month=day.slice(0,7)+'-01',previous=new Date(Date.parse(month)-86400000).toISOString().slice(0,7)+'-01',week=cycle(now);
 const requests={
  ranking:()=>db('rpc/meca_prestige_game_ranking','','POST',{p_month:month}),
  awards:()=>db('game_awards','?select=month,owner_id,points,claimed_at&order=month.desc&limit=100'),
  daily:()=>db('daily_games','?day=eq.'+day+'&select=kind,owner_id,points&limit=10000'),
  ballots:()=>db('ballots','?week=eq.'+week.week+'&select=kind,choice&limit=10000'),
  rounds:()=>db('rounds','?week=eq.'+week.week+'&select=week,content'),
  watches:()=>db('radar_watch','?enabled=eq.true&select=last_scan&limit=1000'),
  matches:()=>db('radar_matches','?status=in.(detected,requested,contacted)&select=status&limit=1000'),
  messages:()=>db('inbox','?direction=eq.to_admin&read_at=is.null&select=id&limit=1000&or=(event_key.is.null,event_key.not.like.vdr:*)'),
  editorial:()=>db('editorial','?select=kind,status,expires_at&limit=1000'),
 };
 const values=await Promise.allSettled(Object.values(requests).map(f=>Promise.resolve().then(f)));
 const r=Object.fromEntries(Object.keys(requests).map((key,i)=>[key,values[i].status==='fulfilled'&&Array.isArray(values[i].value)?values[i].value:null]));
 const count=(arr,test)=>arr===null?null:arr.filter(test).length;
 return {day,month,previous,week:week.week,phase:week.phase,ranking:r.ranking,awards:r.awards,
  daily:r.daily===null?null:{answers:r.daily.length,players:new Set(r.daily.map(x=>x.owner_id)).size,scored:r.daily.filter(x=>x.points>0).length},
  weekly:r.ballots===null?null:Object.fromEntries(['collection','photo','duel','quiz'].map(k=>[k,count(r.ballots,x=>x.kind===k)])),
  weeklyReady:r.rounds===null?null:!!r.rounds[0]?.content?.pair,
  radar:{watch:r.watches?.length??null,waiting:count(r.watches,x=>!x.last_scan||now-Date.parse(x.last_scan)>6*86400000),detected:count(r.matches,x=>x.status==='detected'),requested:count(r.matches,x=>x.status==='requested'),contacted:count(r.matches,x=>x.status==='contacted')},
  unread:r.messages?.length??null,editorial:{draft:count(r.editorial,x=>x.status==='draft'),gazette:count(r.editorial,x=>x.status==='published'&&x.kind==='gazette'),offer:count(r.editorial,x=>x.status==='published'&&x.kind==='offer'&&(!x.expires_at||x.expires_at>=day))}};
}
