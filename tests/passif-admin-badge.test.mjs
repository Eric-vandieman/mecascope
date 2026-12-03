import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const admin=readFileSync(new URL('../administration/admin.js',import.meta.url),'utf8');
const passifs=readFileSync(new URL('../administration/clients-passifs.js',import.meta.url),'utf8');
function node(tag='',text=''){
  return {
    tag,textContent:text,children:[],attr:{},style:{},value:'',
    append(...children){for(const c of children){c.parent=this;this.children.push(c)}},
    replaceChildren(...children){this.children=[];this.textContent='';this.append(...children)},
    add(){}, remove(){this.parent.children=this.parent.children.filter(x=>x!==this)},
    setAttribute(k,v){this.attr[k]=v},removeAttribute(k){delete this.attr[k]},
    querySelector(selector){return this.children.find(x=>'.'+x.className===selector)}
  };
}
const walk=(n,fn)=>fn(n)?n:n.children.map(x=>walk(x,fn)).find(Boolean);
test('real badge logic: filtered click, accessible count, error persistence, zero removes indicator',async()=>{
  const link=node('a');let result={ok:true,count:2};
  const ctx=vm.createContext({
    document:{querySelector:()=>link,createElement:node,addEventListener(){}},
    fetch:async(_,init)=>{assert.deepEqual(JSON.parse(init.body),{action:'badge'});return {ok:true,json:async()=>result}},
    setInterval(){},window:{}
  });
  const start=admin.indexOf('    const passiveLink='),end=admin.indexOf('    let renderSequence');
  vm.runInContext(admin.slice(start,end),ctx);
  await ctx.window.mecaUpdatePassiveBadge();
  assert.equal(link.href,'#/admin/clients-passifs?vue=nouvelles');
  assert.match(link.attr['aria-label'],/2 dossiers/);
  assert.equal(link.children[0].textContent,'2');
  result={ok:false};await ctx.window.mecaUpdatePassiveBadge();
  assert.equal(link.children[0].textContent,'2');
  result={ok:true,count:0};await ctx.window.mecaUpdatePassiveBadge();
  assert.equal(link.href,'#/admin/clients-passifs');assert.equal(link.children.length,0);
});
test('new matches route excludes expired/seen rows; opening does not ack, explicit review carries revision and removes the row',async()=>{
  const root=node('div'), id='12345678-1234-1234-1234-123456789012';
  const base={statut:'veille',criteres:{},nom:'Test',correspondance_non_lue:true,correspondance_revision:19};
  const calls=[];let stale=true;let refreshed=0;
  const ctx=vm.createContext({
    URL,URLSearchParams,Option:class{},location:{hash:'#/admin/clients-passifs?vue=nouvelles'},
    document:{createElement:node,createTextNode:t=>node('#text',t)},
    window:{mecaUpdatePassiveBadge(){refreshed++}},
    fetch:async(_,init)=>{
      const p=JSON.parse(init.body);calls.push(p);
      if(p.action==='list')return {ok:true,json:async()=>({ok:true,clients:[
        {...base,id,prenom:'Cible'},
        {...base,id:'a',prenom:'Expiré',expire:true},
        {...base,id:'b',prenom:'Déjà lu',correspondance_non_lue:false}
      ]})};
      return stale?{ok:false,json:async()=>({message:'Correspondance plus récente'})}:{ok:true,json:async()=>({ok:true})};
    }
  });
  vm.runInContext(passifs,ctx);
  await ctx.window.mecaAdminPassifs({querySelector:()=>root});
  const get=(s)=>walk(root,x=>x.tag==='button'&&x.textContent.startsWith(s));
  assert.ok(get('Cible'));assert.equal(get('Expiré'),undefined);assert.equal(get('Déjà lu'),undefined);
  get('Cible').onclick();
  assert.deepEqual(calls,[{action:'list'}]);
  await get('Marquer ces').onclick();
  assert.deepEqual(calls[1],{action:'ack-match',id,revision:19});
  assert.ok(get('Cible'));assert.equal(refreshed,0);
  stale=false;await get('Marquer ces').onclick();
  assert.equal(get('Cible'),undefined);assert.equal(refreshed,1);
});
