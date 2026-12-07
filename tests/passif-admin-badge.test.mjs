import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const admin=readFileSync(new URL('../administration/admin.js',import.meta.url),'utf8');
const clock=readFileSync(new URL('../administration/interaction-clock.js',import.meta.url),'utf8');
const passifs=readFileSync(new URL('../administration/clients-passifs.js',import.meta.url),'utf8');
function node(tag='',text=''){
  return {
    tag,textContent:text,children:[],attr:{},dataset:{},style:{},value:'',isConnected:true,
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
 const calls=[],redirects=[],stored=new Map();
 const location={hash:'#/admin/clients-passifs?vue=nouvelles&passif='+id,replace:x=>redirects.push(x)};
 const ctx=vm.createContext({
  URL,URLSearchParams,Option:class{},location, sessionStorage:{setItem:(k,v)=>stored.set(k,v),getItem:k=>stored.get(k),removeItem:k=>stored.delete(k)},
  document:{createElement:node,createTextNode:t=>node('#text',t)},window:{},
  fetch:async(_,init)=>{calls.push(JSON.parse(init.body));return {ok:true,json:async()=>({ok:true,clients:[
   {...make,id,prenom:'Cible'},{...make,id:'a',prenom:'Expiré',expire:true},{...make,id:'b',prenom:'Déjà lu',correspondance_non_lue:false}
  ]})}}
 });
 vm.runInContext(clock,ctx);
 vm.runInContext(passifs,ctx);
 await ctx.window.mecaAdminPassifs({querySelector:()=>root});
 const expected='#/admin/clients-passifs?dossier='+source+'&vue=nouvelles';
 const get=s=>walk(root,x=>x.tag==='a'&&x.textContent.startsWith(s));
 assert.equal(get('Cible').href,expected);assert.equal(get('Paiements'),undefined);assert.equal(get('Expiré'),undefined);assert.equal(get('Déjà lu'),undefined);
 assert.equal(ctx.window.mecaConsumePassiveSearch(expected),false);
 await walk(root,x=>x.tag==='button'&&x.textContent==='Lancer la recherche').onclick();
 assert.equal(location.hash,expected);
 assert.equal(ctx.window.mecaConsumePassiveSearch(expected),true);
 assert.equal(ctx.window.mecaConsumePassiveSearch(expected),false);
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
   if(q.action==='offer-context')return {ok:true,json:async()=>({ok:true,passif:p,messages:[{sujet:'Ancien suivi',contenu:'Brouillon déjà envoyé',envoye_le:'2026-12-06T23:05:00Z',courriel_accepte_le:'2026-12-06T23:05:00Z',evenements:{'email.delivered':'2026-12-06T23:06:00Z'}},{sujet:'Proposition distincte',contenu:'Test devis',type:'offre',envoye_le:'2026-12-06T23:07:00Z'}]})};
   if(q.action==='ack-match'&&!stale)p.correspondance_non_lue=false;
   return stale?{ok:false,json:async()=>({message:'Correspondance plus récente'})}:{ok:true,json:async()=>({ok:true})};
  }
 });
 vm.runInContext(clock,ctx);
 vm.runInContext(passifs,ctx);
 const quote=node('div');await ctx.window.mecaMountPassiveDossierTools(root,source,{selectCandidate(){}},null,null,quote);
 const get=s=>walk(root,x=>x.tag==='button'&&x.textContent.startsWith(s));
 assert.equal(root.hidden,false);assert.ok(walk(root,x=>x.textContent==='Ancien suivi'));assert.ok(walk(root,x=>x.textContent.includes('Livré au serveur')));assert.ok(walk(quote,x=>x.textContent==='Proposition distincte'));assert.ok(!walk(root,x=>x.textContent==='Proposition distincte'));
 assert.ok(walk(root,x=>x.tag==='time'&&x.textContent.endsWith('07/12/2026 00:05')));
 assert.deepEqual(calls,[{action:'offer-context',dossier_id:source}]);
 await get('Marquer ces').onclick();
 assert.deepEqual(calls[1],{action:'ack-match',id,revision:19});assert.ok(get('Marquer ces'));assert.equal(refreshed,0);
 stale=false;await get('Marquer ces').onclick();assert.equal(get('Marquer ces'),undefined);assert.equal(refreshed,1);
});

test('status tiles filter only matching clients and distinguish pending, refused and confirmed payments',async()=>{
 const root=node('div'), id='12345678-1234-1234-1234-123456789012',source='22000000-0000-0000-0000-000000000022';
 const make={id,dossier_id:source,origine_dossier:'unitaire',criteres:{part:'Radiateur'},statut:'contacte'};
 let hash='';
 const ctx=vm.createContext({
  URL,URLSearchParams,Option:class{},location:{hash:'#/admin/clients-passifs'},
  history:{replaceState(a,b,x){hash=x}},
  document:{createElement:node},window:{},
  fetch:async()=>({ok:true,json:async()=>({clients:[
   {...make,nom:'En cours'},
   {...make,nom:'Offerte',statut:'offre_envoyee',proposition_envoyee_le:'2026-12-01'},
   {...make,nom:'Rouge',statut:'offre_envoyee',proposition_envoyee_le:'2026-12-01',offre_refusee_le:'2026-12-02'},
   {...make,nom:'Vert',statut:'paye',paiement_confirme_le:'2026-12-03',offre_refusee_le:'2026-12-02',contestation_recue_le:'2026-12-06'},
   {...make,nom:'À lire',contestation_non_lue:true}
  ]})})
 });
 vm.runInContext(clock,ctx);vm.runInContext(passifs,ctx);
 await ctx.window.mecaAdminPassifs({querySelector:()=>root});
 const find=s=>walk(root,x=>x.tag==='a'&&x.textContent===s);
 const metric=s=>walk(root,x=>x.tag==='button'&&x.textContent.startsWith(s));
 assert.match(find('Offerte').parent.parent.className,/--offered/);
 assert.match(find('Rouge').parent.parent.className,/--declined/);
 assert.match(find('Vert').parent.parent.className,/--paid/);
 metric('Offres envoyées').onclick();
 assert.equal(hash,'#/admin/clients-passifs?vue=offres-envoyees');
 assert.equal(find('En cours'),undefined);assert.ok(find('Rouge'));assert.ok(find('Vert'));assert.ok(find('Offerte'));
 assert.match(find('Offerte').href,/vue=offres-envoyees/);
 metric('Contestations non lues').onclick();
 assert.ok(find('À lire'));assert.equal(find('Vert'),undefined);
 metric('Contestations lues').onclick();
 assert.ok(find('Vert'));assert.equal(find('À lire'),undefined);
});

test('linked passive routes reuse the canonical dossier within Clients passifs and launch only on explicit intent',()=>{
 const live=readFileSync(new URL('../administration/admin-live.js',import.meta.url),'utf8');
 assert.match(admin,/layout\.pages\[passiveDossier\?'\/admin\/demandes':path\]/);
 assert.match(admin,/mecaAdminLive\?\.\(main,'\/admin\/demandes',\{passiveDossier:true\}\)/);
 assert.match(live,/remembered===deep&&window\.mecaConsumePassiveSearch\?\.\(location\.hash\)/);
 assert.match(live,/if\(forceSearch\)autoSearchDossier='';\s+estimateCurrentPrice\(forceSearch\)/);
 assert.match(live,/refresh:force/);
 assert.match(live,/window\.mecaPassiveListUrl\?\.\(params\.get\('vue'\)\)/);
});

test('card actions record communication without implicitly sending an offer or marking a payment',async()=>{
 const root=node('div'),id='12345678-1234-1234-1234-123456789012';
 const row={id,nom:'Exemple',statut:'contacte',dossier_cloture:true};
 const calls=[];
 const ctx=vm.createContext({
  URLSearchParams,Option:class{},location:{hash:'#/admin/clients-passifs'},confirm:()=>true,
  document:{createElement:(...args)=>{const n=node(...args);n.dataset={};n.querySelectorAll=()=>n.children.filter(c=>c.tag==='button');return n}},
  window:{},fetch:async(_,init)=>{
   const q=JSON.parse(init.body);calls.push(q);
   if(q.choice==='accepted'){row.offre_acceptee_le='2026-12-07';row.offre_refusee_le=null}
   if(q.choice==='declined'){row.offre_refusee_le='2026-12-07';row.offre_acceptee_le=null}
   if(q.choice==='sent')row.offre_signalee_envoyee_le='2026-12-07';
   if(q.action==='close')row.suivi_cloture_le='2026-12-07';
   return {ok:true,json:async()=>({ok:true,clients:[row]})};
  }
 });
 vm.runInContext(passifs,ctx);
 const mount=()=>ctx.window.mecaAdminPassifs({querySelector:()=>root});
 await mount();
 const press=label=>walk(root,n=>n.tag==='button'&&n.textContent===label).onclick();
 const color=()=>walk(root,n=>n.tag==='article').className;
 await press('Demande envoyée');assert.match(color(),/--offered/);
 await press('Demande acceptée');assert.match(color(),/--paid/);
 assert.ok(walk(root,n=>String(n.textContent).includes('paiement non confirmé')));
 await press('Refus client');assert.match(color(),/--declined/);
 assert.equal(walk(root,n=>String(n.textContent).startsWith('Recherche perdue :')),undefined);
 await press('Clôturer la demande passive');assert.match(color(),/--declined/);
 assert.ok(walk(root,n=>String(n.textContent).startsWith('Recherche perdue :')));
 row.paiement_confirme_le='2026-12-07';await mount();assert.match(color(),/--paid/);
 assert.deepEqual(calls.filter(c=>c.action!=='list'),[
  {action:'track-offer',choice:'sent',id},{action:'track-offer',choice:'accepted',id},{action:'track-offer',choice:'declined',id},{action:'close',id}
 ]);
});
