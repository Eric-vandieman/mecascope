import {memberLink} from './member-link.mjs?v=20270101';
export const SPEED=34, HOUR=3600000;
export const families={member:'blue',founder:'blue',vehicle:'purple',garage:'purple',purchase:'orange',sale:'green',member_sale:'green',offmarket_sale:'green',passport:'gold',research:'orange',parts:'orange',market:'purple',exclusive:'purple',partner:'champagne',directory:'champagne',champion:'turquoise',weekly_car:'turquoise'};
export class Rotation {
 constructor(){this.events=new Map();this.seen=new Map();this.last=null;this.retired=new Set();}
 replace(rows){this.events=new Map(rows.map(e=>[e.id,e]));for(const id of this.seen.keys())if(!this.events.has(id))this.seen.delete(id);}
 next(now=Date.now()){
  const rows=[...this.events.values()].filter(e=>!this.retired.has(e.id)).sort((a,b)=>a.id-b.id),pending=rows.filter(e=>!this.seen.has(e.id));
  if(pending.length){const e=pending[0];const old=rows.filter(x=>this.seen.has(x.id)&&now-this.seen.get(x.id).first>=HOUR).sort((a,b)=>a.id-b.id)[0];if(old)this.retired.add(old.id);this.seen.set(e.id,{first:now,last:now});this.last=e.id;return e;}
  // Hold already-shown events for at least one hour; once the queue has more recent entries, oldest events may retire.
  const pool=rows;
  const e=pool.sort((a,b)=>this.seen.get(a.id).last-this.seen.get(b.id).last||a.id-b.id)[0];
  if(e){this.seen.get(e.id).last=now;this.last=e.id;}return e||null;
 }
}
export function mountTicker(host,call,openMemberProfile){
 const rotation=new Rotation();let stopped=false;let current=null;let raf=0,timer=0,previous=0,x=0,paused=false;const viewport=host.querySelector('.ticker-window'),rail=host.querySelector('.ticker-rail'),pause=host.querySelector('button');const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const fallback={id:0,kind:'',text:'MS Prestige · L’actualité du cercle vous accompagne.'};
 function setItem(n,e){n.replaceChildren();const text='◆ '+e.text,at=e.pseudo&&e.member_id?text.indexOf(e.pseudo):-1;if(at>=0){n.append(document.createTextNode(text.slice(0,at)),memberLink(e,document.createTextNode(e.pseudo),openMemberProfile),document.createTextNode(text.slice(at+e.pseudo.length)))}else n.textContent=text;n.dataset.profile=e.member_id||'';}
 function add(e){const n=document.createElement('span');n.className='ticker-item ticker-'+(families[e.kind]||'gold');setItem(n,e);return n;}
 function fill(){while(rail.children.length<2||rail.scrollWidth<viewport.clientWidth+100){const e=rotation.next()||fallback;const n=add(e);n.dataset.id=String(e.id);rail.append(n);if(rail.children.length>50)break;}}
 function reset(){rail.replaceChildren();x=0;fill();rail.style.transform='translateX(0px)';}
 function frame(t){if(stopped)return;if(previous&&t-previous<1000&&!paused&&!document.hidden&&!reduced.matches){x+=(t-previous)*SPEED/1000;while(rail.firstElementChild&&x>=rail.firstElementChild.getBoundingClientRect().width){x-=rail.firstElementChild.getBoundingClientRect().width;rail.firstElementChild.remove();fill();}rail.style.transform=`translateX(${-x}px)`;}previous=t;raf=requestAnimationFrame(frame);}
 async function refresh(){try{const d=await call('ticker-live');if(stopped)return;rotation.replace(d.events||[]);for(const n of [...rail.children]){if(n.dataset.id!=='0'&&!rotation.events.has(Number(n.dataset.id)))n.remove();else if(n.dataset.id!=='0'){const e=rotation.events.get(Number(n.dataset.id));if(e&&(n.textContent!=='◆ '+e.text||n.dataset.profile!==(e.member_id||'')))setItem(n,e);}}if(!rail.children.length||rail.firstElementChild.dataset.id==='0'&&rotation.events.size)reset();else fill();}catch{if(!stopped){rotation.replace([]);reset();}}finally{if(!stopped)timer=setTimeout(refresh,10000)}}
 pause.onclick=()=>{paused=!paused;pause.textContent=paused?'Reprendre':'Pause';pause.setAttribute('aria-pressed',String(paused))};viewport.addEventListener('mouseenter',()=>{paused=true});viewport.addEventListener('mouseleave',()=>{paused=pause.getAttribute('aria-pressed')==='true'});
 reset();refresh();raf=requestAnimationFrame(frame);return ()=>{stopped=true;clearTimeout(timer);cancelAnimationFrame(raf);rail.replaceChildren()};
}
