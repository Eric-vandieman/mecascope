import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const app=readFileSync(new URL('../administration/dossier-workspace.js',import.meta.url),'utf8');

class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.handlers={};this.hidden=false;}
 append(...nodes){this.children.push(...nodes);}
 setAttribute(key,value){this.attributes[key]=value;}
 addEventListener(key,handler){this.handlers[key]=handler;}
 focus(){this.focused=true;}
}
function page(){
 const head=new Element('head'),window={};
 const document={head,createElement:n=>new Element(n),getElementById:name=>head.children.find(x=>x.id===name)};
 vm.runInNewContext(app,{window,document});
 return {head,create:window.mecaCreateDossierWorkspace};
}
const tree=(element,fn)=>fn(element)?element:element.children.map(x=>tree(x,fn)).find(Boolean);
const attr=(element,key)=>element.attributes[key];
const tab=(workspace,name)=>tree(workspace.element,n=>n.attributes.role==='tab'&&n.dataset.tab===name);
const countVisible=workspace=>Object.values(workspace.panes).filter(p=>!p.hidden).length;

test('workspace owns six accessible tabs and one visible pane, without replacing injected controls',()=>{
 const {head,create}=page(), first=create(),second=create();
 assert.equal(head.children.length,1);
 assert.equal(first.active(),'research');
 assert.deepEqual(Object.keys(first.panes),['research','messages','quote','invoice','payments','tools']);
 assert.equal(countVisible(first),1);
 for(const key of Object.keys(first.panes)){
  const a=tab(first,key),b=first.panes[key];
  assert.notEqual(a.id,tab(second,key).id);
  assert.equal(attr(a,'aria-controls'),b.id);
  assert.equal(attr(b,'aria-labelledby'),a.id);
  assert.equal(attr(b,'role'),'tabpanel');
  assert.equal(a.tabIndex,key==='research'?0:-1);
 }
 const nativeForm=new Element('form');
 first.panes.quote.append(nativeForm);
 first.select('quote');assert.equal(countVisible(first),1);
 first.select('tools');first.select('quote');
 assert.equal(first.panes.quote.children[0],nativeForm);
 assert.equal(first.select('__proto__'),false);
 assert.equal(first.active(),'quote');
});
test('click, arrow navigation and Home/End manage selection and focus',()=>{
 const {create}=page(), w=create();
 const changes=[],unsubscribe=w.onChange((next,before)=>changes.push([next,before]));
 const keydown=(target,key)=>{
  let prevented=false;
  tab(w,target).handlers.keydown({key,preventDefault(){prevented=true;}});
  return prevented;
 };
 assert.equal(keydown('research','ArrowLeft'),true);
 assert.equal(w.active(),'tools');assert.equal(tab(w,'tools').focused,true);
 assert.equal(keydown('tools','Home'),true);assert.equal(w.active(),'research');
 assert.equal(keydown('research','ArrowRight'),true);assert.equal(w.active(),'messages');
 assert.equal(keydown('messages','End'),true);assert.equal(w.active(),'tools');
 assert.equal(keydown('tools','Escape'),false);
 tab(w,'payments').handlers.click();assert.equal(w.active(),'payments');
 assert.equal(attr(tab(w,'payments'),'aria-selected'),'true');
 assert.equal(attr(tab(w,'tools'),'aria-selected'),'false');
 assert.deepEqual(changes,[['tools','research'],['research','tools'],['messages','research'],['tools','messages'],['payments','tools']]);
 unsubscribe();w.select('research');assert.equal(changes.length,5);
});
test('summary uses dossier data as text and resets only on dossier changes',()=>{
 const {create}=page(),w=create();
 const row={id:'a',contact:'Jeanne <exemple>',reference:'M-123',statut:'devis_envoye',urgent:true,details:{brand:'Seat',model:'Leon',year:'2019',part:'Boîte',ref:'ABC123'}};
 w.setDossier(row);
 const summary=className=>tree(w.element,node=>String(node.className||'').split(' ').includes('meca-dossier-workspace__'+className));
 assert.equal(summary('reference').textContent,'Dossier M-123');
 assert.equal(tree(w.element,n=>n.tagName==='h2').textContent,'Jeanne <exemple>');
 assert.equal(summary('vehicle').textContent,'Seat Leon 2019');
 assert.match(summary('part').textContent,/Boîte.*ABC123/);
 assert.equal(summary('badge--urgent').textContent,'Priorité urgente');
 w.select('quote');
 w.setDossier({...row,statut:'devis_accepte',urgent:false});
 assert.equal(w.active(),'quote');
 assert.equal(summary('badge--urgent'),undefined);
 assert.ok(tree(w.element,n=>n.textContent==='Devis accepté'));
 w.setDossier({...row,id:'b',cloture_admin_le:'2026-12-03'});
 assert.equal(w.active(),'research');
 assert.ok(tree(w.element,n=>n.textContent==='Clôturé'));
});

test('the full-width yellow tab tile is above every dossier header, with legible dark labels',()=>{
 const {head,create}=page(), regular=create(), passive=create();
 regular.setDossier({id:'historic',cloture_admin_le:'2026-12-01'});
 passive.setDossier({id:'watch',statut:'veille'});
 for(const w of [regular,passive]){
  const [tile,client]=w.element.children;
  assert.equal(attr(tile,'role'),'tablist');
  assert.equal(client.tagName,'header');
  assert.deepEqual(tile.children.map(x=>x.textContent),['Recherche','Échanges','Devis','Facture','Paiements','Notes et outils']);
  for(const key of Object.keys(w.panes)){
   tab(w,key).handlers.click();
   assert.equal(w.active(),key);
   assert.equal(w.panes[key].hidden,false);
  }
 }
 const css=head.children[0].textContent;
 assert.match(css,/__tablist\{[^}]*width:100%[^}]*background:#ffda46/);
 assert.match(css,/__tab\{[^}]*color:#111/);
 assert.match(css,/__tab\[aria-selected="true"\]\{[^}]*color:#111/);
});
