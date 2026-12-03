import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const script=readFileSync(new URL('../administration/admin-knowledge.js',import.meta.url),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function el(tag){return {tag,style:{},attrs:{},children:[],textContent:'',isConnected:true,append(...x){this.children.push(...x)},replaceChildren(){this.children=[]},setAttribute(k,v){this.attrs[k]=v}}}
function setup(reply){
 const calls=[];let panel;
 const select={value:'first',closest:()=>({after:p=>panel=p}),addEventListener(_,fn){this.change=fn}};
 const window={};
 vm.runInNewContext(script,{window,document:{createElement:el},URLSearchParams,AbortController,location:{hash:'#/admin/demandes'},
  fetch:async(_,init)=>{const payload=JSON.parse(init.body);calls.push({payload,signal:init.signal});return {ok:true,json:async()=>reply(payload)}}
 });
 window.mecaPieceHistory({querySelector:()=>null},select,[{id:'first'},{id:'second',type_dossier:'professionnel'}]);
 return {calls,select,panel,toggle:panel.children[0],body:panel.children[1]};
}
const history=label=>({historique:{contenu:{resume_simple:label}}});
test('existing dossier starts collapsed, fetches only on click; switching resets and requires a new click',async()=>{
 const {calls,select,toggle,body}=setup(p=>history(p.id));
 assert.equal(body.hidden,true);assert.equal(toggle.attrs['aria-expanded'],'false');assert.equal(calls.length,0);
 toggle.onclick();await flush();
 assert.equal(body.hidden,false);assert.equal(toggle.attrs['aria-expanded'],'true');
 assert.deepEqual(calls.map(x=>x.payload.action),['read']);
 toggle.onclick();toggle.onclick();await flush();assert.equal(calls.length,1);
 select.value='second';select.change();
 assert.equal(body.hidden,true);assert.equal(calls.length,1);
 toggle.onclick();await flush();
 assert.deepEqual(calls[1].payload,{action:'read',id:'second',type:'professionnel',force:false});
});
test('switch aborts the old read and does not trigger generation after a late response',async()=>{
 let resolve;
 const {calls,select,toggle,body}=setup(()=>new Promise(r=>resolve=r));
 toggle.onclick();await flush();
 select.value='second';select.change();
 assert.equal(calls[0].signal.aborted,true);
 resolve({});await flush();
 assert.equal(calls.length,1);assert.equal(body.hidden,true);
});
test('a missing fiche is generated, and manual regeneration remains available',async()=>{
 const {calls,toggle,body}=setup(p=>p.action==='read'?{}:history('generated'));
 toggle.onclick();await flush();
 assert.deepEqual(calls.map(x=>x.payload.action),['read','generate']);
 assert.equal(calls[1].payload.force,false);
 const refresh=body.children[3];assert.equal(refresh.hidden,false);
 await refresh.onclick();assert.equal(calls[2].payload.force,true);
});
