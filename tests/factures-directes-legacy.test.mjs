import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const script=readFileSync(new URL('../administration/factures-directes.js',import.meta.url),'utf8');
const uuid='22000000-0000-0000-0000-000000000022';
function node(tag=''){
 return {tag,children:[],textContent:'',value:'',style:{},isConnected:true,addEventListener(){},setAttribute(){},focus(){},reset(){},append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes}};
}
const walk=(n,fn)=>fn(n)?n:n.children.map(x=>walk(x,fn)).find(Boolean);
function run(conflict){
 const calls=[], window={};
 vm.runInNewContext(script,{window,Intl,document:{createElement:node,createTextNode:node},fetch:async(url,init)=>{
  const body=JSON.parse(init.body);calls.push({url,body});
  return {ok:true,json:async()=>({recipient:'client@example.invalid',name:'Dossier ancien',invoices:[],conflict})};
 }});
 return {calls,ui:window.mecaDirectInvoices()};
}
test('legacy closed dossier opens payment form with presets without sending anything',async()=>{
 const {ui,calls}=run(null);
 ui.setDossier({id:uuid,cloture_admin_le:'2026-12-01'});
 assert.equal(ui.element.hidden,false);
 assert.equal(walk(ui.element,n=>n.tag==='details').open,true);
 await ui.load();
 assert.equal(walk(ui.element,n=>n.tag==='fieldset').disabled,false);
 assert.ok(walk(ui.element,n=>n.textContent.includes('39,90 €')));
 assert.ok(walk(ui.element,n=>n.textContent.includes('69,90 €')));
 assert.ok(walk(ui.element,n=>n.textContent.includes('Montant libre')));
 assert.equal(calls.length,2);
 assert.equal(calls[1].body.operation,'list');
 assert.equal(calls[1].body.id,uuid);
});
test('protection explained rather than hiding or allowing a second payment',async()=>{
 const {ui,calls}=run({code:'devis_actif',message:'Un devis est déjà actif.'});
 ui.setDossier({id:uuid});await ui.load();
 assert.equal(ui.element.hidden,false);
 assert.equal(walk(ui.element,n=>n.tag==='fieldset').disabled,true);
 assert.equal(walk(ui.element,n=>n.textContent==='Un devis est déjà actif.').hidden,false);
 await walk(ui.element,n=>n.tag==='form').onsubmit({preventDefault(){}});
 assert.equal(calls.length,2);
});
