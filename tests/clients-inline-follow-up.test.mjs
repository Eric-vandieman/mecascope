import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const script=readFileSync(new URL('../administration/clients-live.js',import.meta.url),'utf8');

function dom(tag,textContent='',value=''){
 return {
  tag,textContent,value,children:[],attr:{},style:{},hidden:false,
  append(...children){for(const c of children){c.remove();c.parentNode=this;this.children.push(c)}},
  remove(){if(this.parentNode){this.parentNode.children=this.parentNode.children.filter(c=>c!==this);this.parentNode=null}},
  replaceChildren(...children){for(const c of [...this.children])c.remove();this.append(...children)},
  setAttribute(k,v){this.attr[k]=v;if(k==='value')this.value=v},
  addEventListener(k,f){this['on'+k]=f},
  focus(){},
  dispatchEvent(e){return this['on'+e.type]?.(e)},
  querySelector(s){return walk(this,x=>s.startsWith('.')&&x.className?.split(' ').includes(s.slice(1)))},
  get selectedOptions(){return this.children.filter(x=>x.tag==='option'&&x.value===this.value)}
 };
}
function walk(n,fn){return fn(n)?n:n.children.map(x=>walk(x,fn)).find(Boolean)}
const legacyId='11111111-2222-3333-4444-555555555555',proId='66666666-7777-8888-9999-aaaaaaaaaaaa';
async function setup(email=''){
 const calls=[],root=dom('main'),location={},window={mecaPassiveDossierButton(){throw Error('Not allowed in previews')}};
 const data={
  clients:{dossiers:[{id:legacyId,email:'camille@example.com',contact:'Camille',reference:'L-001',details:{part:'Radiateur'}}],garages:[{id:'garage',nom:'Garage Victor'}],recherches_pro:[{id:proId,garage_id:'garage',statut:'nouvelle'}]},
  manual_contacts:[],auto_contacts:[],vehicle_catalog:{items:[]},create_phone_request:{ok:true,id:legacyId,reference:'L-001'}
 };
 vm.runInNewContext(script,{
  window,location,Event:class{constructor(type){this.type=type}},Option:function(text,value){return dom('option',text,value)},
  sessionStorage:{getItem:()=>email,removeItem(){},setItem(){}},
  document:{createElement:dom,createTextNode:t=>dom('#text',t)},
  fetch:async(_,init)=>{const body=JSON.parse(init.body);calls.push(body);return {ok:true,json:async()=>data[body.action]}}
 });
 await window.mecaAdminClients({querySelector:()=>root});
 return {root,location,calls};
}

test('mouse/keyboard click expands under its own card, switches, collapses and exposes only dossier links',async()=>{
 const {root,location}=await setup(),list=root.querySelector('.mc-list');
 const row=name=>list.children.find(r=>walk(r,n=>n.className==='mc-name'&&n.textContent===name));
 const [legacy,pro]=['Camille','Garage Victor'].map(row);
 const toggle=r=>walk(r.children[0],x=>x.tag==='button');
 const [a,b]=[legacy,pro].map(toggle);
 assert.equal(a.attr['aria-expanded'],'false');assert.equal(a.attr['aria-controls'],legacy.children[1].attr.id);
 a.onclick();assert.equal(a.attr['aria-expanded'],'true');assert.equal(legacy.children[1].hidden,false);
 assert.equal(legacy.children[1].children[0].children[0].textContent,'Suivi client — Camille');
 assert.equal(walk(legacy.children[1],x=>x.textContent==='Voir le dossier').attr.href,'#/admin/demandes?dossier='+legacyId);
 walk(legacy.children[1],x=>x.textContent==='Afficher l’historique du dossier').onclick();
 assert.ok(walk(legacy.children[1],x=>x.textContent.startsWith('Référence : L-001')));
 b.onclick();assert.equal(a.attr['aria-expanded'],'false');assert.equal(legacy.children[1].hidden,true);
 assert.equal(pro.children[1].children[0].children[0].textContent,'Suivi client — Garage Victor');
 walk(pro.children[1],x=>x.textContent==='Voir la recherche').onclick();
 assert.equal(location.hash,'#/admin/demandes?source=professionnel&dossier='+proId);
 b.onclick();assert.equal(pro.children[1].hidden,true);assert.equal(b.attr['aria-expanded'],'false');
});

test('autoshow opens inline; filtering closes a hidden selection without reopening it on reset',async()=>{
 const {root}=await setup('camille@example.com'),list=root.querySelector('.mc-list');
 assert.ok(walk(list,n=>n.textContent==='Suivi client — Camille'));
 const search=walk(root,x=>x.attr.placeholder==='Nom, e-mail, téléphone, référence…');
 search.value='Victor';search.oninput();
 assert.equal(list.children.length,1);assert.equal(walk(list,n=>n.textContent==='Suivi client — Camille'),undefined);
 search.value='';search.oninput();
 assert.equal(list.children.length,2);assert.equal(walk(list,n=>n.textContent==='Suivi client — Camille'),undefined);
});

test('new individual contact opens the prefixed request form and keeps supplied search criteria',async()=>{
 const {root,location,calls}=await setup('camille@example.com');
 const list=root.querySelector('.mc-list');
 const form=walk(list,n=>n.tag==='form'&&n.children[0]?.textContent==='Nouvelle demande reçue en direct');
 assert.ok(form&&!form.hidden);
 await new Promise(setImmediate);
 const field=k=>walk(form,n=>n.tag!=='label'&&n.attr.name===k);
 assert.equal(field('email').value,'camille@example.com');
 assert.equal(field('email').readOnly,true);
 assert.equal(field('telephone').required,false);
 assert.equal(field('year').required,false);
 const custom=k=>walk(form,n=>n.placeholder==='Saisissez '+k+' si absent du catalogue');
 custom('la marque').value='Audi';custom('le modèle').value='A3';
 field('part').value='Boîte de vitesses';
 field('gearboxType').value='Manuelle';field('gearboxGears').value='6';
 field('gearbox_ref').value='BP333';field('acceptCompatible').value='oui';
 field('registration').value='ab-123-cd';field('notes').value='Recherche avec commande externe.';
 const zone=walk(form,n=>n.tag==='select'&&n.children.some(o=>o.value==='france'));
 zone.value='france';
 walk(form,n=>n.tag==='input'&&n.attr.type==='file').files=[];
 await form.onsubmit({preventDefault(){}});
 const saved=calls.find(x=>x.action==='create_phone_request');
 assert.ok(saved,form.children.at(-1).textContent);
 assert.equal(saved.contact,'Camille');
 assert.equal(saved.telephone,'');
 assert.equal(saved.details.brand,'Audi');
 assert.equal(saved.details.model,'A3');
 assert.equal(saved.details.gearbox,'Manuelle · 6 rapports');
 assert.equal(saved.details.gearbox_ref,'BP333');
 assert.equal(saved.details.registration,'AB-123-CD');
 assert.equal(saved.details.acceptCompatible,'oui');
 assert.equal(saved.details.searchZone,'france');
 assert.equal(location.hash,'#/admin/demandes?dossier='+legacyId+'&ordre=1');
});
