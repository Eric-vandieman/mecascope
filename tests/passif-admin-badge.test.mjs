import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const admin=readFileSync(new URL('../administration/admin.js',import.meta.url),'utf8');
const clock=readFileSync(new URL('../administration/interaction-clock.js',import.meta.url),'utf8');
const passifs=readFileSync(new URL('../administration/clients-passifs.js',import.meta.url),'utf8');
function node(tag='',text=''){
  return {
    tag,textContent:text,children:[],attr:{},style:{},value:'',isConnected:true,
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
test('passive list links to the real dossier and keeps the originating filter',async()=>{
 const root=node('div'), id='12345678-1234-1234-1234-123456789012',source='22000000-0000-0000-0000-000000000022';
 const make={statut:'veille',criteres:{},nom:'Test',correspondance_non_lue:true,correspondance_revision:19,dossier_id:source,origine_dossier:'unitaire'};
 const calls=[],redirects=[];
 const ctx=vm.createContext({
  URL,URLSearchParams,Option:class{},location:{hash:'#/admin/clients-passifs?vue=nouvelles&passif='+id,replace:x=>redirects.push(x)},
  document:{createElement:node,createTextNode:t=>node('#text',t)},window:{},
  fetch:async(_,init)=>{calls.push(JSON.parse(init.body));return {ok:true,json:async()=>({ok:true,clients:[
   {...make,id,prenom:'Cible'},{...make,id:'a',prenom:'Expiré',expire:true},{...make,id:'b',prenom:'Déjà lu',correspondance_non_lue:false}
  ]})}}
 });
 vm.runInContext(clock,ctx);
 vm.runInContext(passifs,ctx);
 await ctx.window.mecaAdminPassifs({querySelector:()=>root});
 const expected='#/admin/demandes?dossier='+source+'&retour=passifs&vue=nouvelles';
 const get=s=>walk(root,x=>x.tag==='a'&&x.textContent.startsWith(s));
 assert.equal(get('Cible').href,expected);assert.equal(get('Paiements').href,expected+'&onglet=paiements');assert.equal(get('Expiré'),undefined);assert.equal(get('Déjà lu'),undefined);
 assert.deepEqual(redirects,[expected]);assert.deepEqual(calls,[{action:'list'}]);
});

test('common dossier mounts authorized passive tools without sending or acknowledging automatically',async()=>{
 const root=node('div'), id='12345678-1234-1234-1234-123456789012',source='22000000-0000-0000-0000-000000000022';
 const p={id,statut:'veille',pistes:[],criteres:{},correspondance_non_lue:true,correspondance_revision:19};
 const calls=[];let stale=true;let refreshed=0;
 const ctx=vm.createContext({
  URL,URLSearchParams,Option:class{},location:{hash:'#/admin/demandes?dossier='+source},document:{createElement:node,createTextNode:t=>node('#text',t)},
  window:{mecaUpdatePassiveBadge(){refreshed++}},
  fetch:async(_,init)=>{
   const q=JSON.parse(init.body);calls.push(q);
   if(q.action==='offer-context')return {ok:true,json:async()=>({ok:true,passif:p,messages:[{sujet:'Ancien suivi',contenu:'Brouillon déjà envoyé',envoye_le:'2026-12-06T23:05:00Z'}]})};
   if(q.action==='ack-match'&&!stale)p.correspondance_non_lue=false;
   return stale?{ok:false,json:async()=>({message:'Correspondance plus récente'})}:{ok:true,json:async()=>({ok:true})};
  }
 });
 vm.runInContext(clock,ctx);
 vm.runInContext(passifs,ctx);
 await ctx.window.mecaMountPassiveDossierTools(root,source,{selectCandidate(){}});
 const get=s=>walk(root,x=>x.tag==='button'&&x.textContent.startsWith(s));
 assert.equal(root.hidden,false);assert.ok(walk(root,x=>x.textContent==='Ancien suivi'));
 assert.ok(walk(root,x=>x.tag==='time'&&x.textContent==='07/12/2026 00:05'));
 assert.deepEqual(calls,[{action:'offer-context',dossier_id:source}]);
 await get('Marquer ces').onclick();
 assert.deepEqual(calls[1],{action:'ack-match',id,revision:19});assert.ok(get('Marquer ces'));assert.equal(refreshed,0);
 stale=false;await get('Marquer ces').onclick();assert.equal(get('Marquer ces'),undefined);assert.equal(refreshed,1);
});
