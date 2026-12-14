import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const script=readFileSync(new URL('../administration/factures-directes.js',import.meta.url),'utf8');
const uuid='22000000-0000-0000-0000-000000000022';
function node(tag=''){
 return {tag,children:[],get options(){return this.children},get selectedOptions(){return this.children.filter(n=>n.value===this.value)},textContent:'',value:'',style:{},isConnected:true,addEventListener(event,fn){this['on'+event]=fn},setAttribute(){},focus(){},reset(){},append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes}};
}
const walk=(n,fn)=>fn(n)?n:n.children.map(x=>walk(x,fn)).find(Boolean);
function run(conflict,invoices=[]){
 const calls=[], window={};
 vm.runInNewContext(script,{window,Intl,URL,Blob,atob,crypto:{randomUUID:()=>uuid},document:{createElement:node,createTextNode:node},fetch:async(url,init)=>{
  const body=JSON.parse(init.body);calls.push({url,body});
  if(body.operation==='preview_pdf')return {ok:true,json:async()=>({pdf:'JVBERi0xLjQ=',emails:{payment:{subject:'Demande de paiement',body:'Bonjour',html:'<p>Bonjour</p>'},receipt:{subject:'Confirmation',body:'Merci',html:'<p>Merci</p>'}}})};
  return {ok:true,json:async()=>({recipient:'client@example.invalid',name:'Dossier ancien',invoices,conflict})};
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
 assert.ok(walk(ui.element,n=>n.textContent.includes('Tarif et libellé libres')));
 assert.equal(calls.length,2);
 assert.equal(calls[1].body.operation,'list');
 assert.equal(calls[1].body.id,uuid);
});
test('protection explained rather than hiding or allowing a second payment',async()=>{
 const {ui,calls}=run({code:'devis_actif',message:'Un devis est déjà actif.'});
 ui.setDossier({id:uuid});await ui.load();
 assert.equal(ui.element.hidden,false);
 assert.equal(walk(ui.element,n=>n.tag==='fieldset').disabled,false);
 assert.equal(walk(ui.element,n=>n.value==='france'&&n.tag==='option').disabled,false);
 assert.equal(walk(ui.element,n=>n.value==='inspection_acompte'&&n.tag==='option').disabled,false);
 assert.equal(walk(ui.element,n=>n.textContent.startsWith('Un devis est déjà actif.')).hidden,false);
 await walk(ui.element,n=>n.tag==='form').onsubmit({preventDefault(){}});
 const agree=walk(ui.element,n=>n.type==='checkbox');
 assert.equal(agree.disabled,true);
 assert.match(walk(ui.element,n=>n.tag==='p'&&n.textContent.startsWith('À compléter')).textContent,/devis est déjà actif/);
 await walk(ui.element,n=>n.textContent==='Envoyer le lien de paiement Stripe').onclick();
 assert.equal(calls.filter(x=>x.body.operation==='send').length,0);
});

test('vehicle quote gates complement and sends explicit purchase confirmation (stub Stripe only)',async()=>{
 const status={vehicleStage:'vehicule_depart',status:'open',label:'Recherche véhicule',amount:7900};
 const {ui,calls}=run(null,[status]);
 ui.setDossier({id:uuid,details:{_meca_intake_kind:'vehicle'}});
 const get=f=>walk(ui.element,f);
 assert.equal(get(n=>n.value==='vehicule_solde').disabled,true);
 assert.equal(get(n=>n.value==='france'),undefined);
 await ui.load();
 assert.equal(get(n=>n.value==='vehicule_solde').disabled,true);
 status.status='paid';await ui.load();
 assert.equal(get(n=>n.value==='vehicule_solde').disabled,false);
 const plan=get(n=>n.tag==='select');plan.value='vehicule_solde';plan.onchange();
 get(n=>n.name==='prix_vehicule').value='9000,50';
 for(const [key,value] of Object.entries({line1:'10 rue Exemple',postal:'72000',city:'Le Mans',country:'FR',serviceDate:'2026-01-03'}))get(n=>n.name===key).value=value;
 get(n=>n.tag==='form').onsubmit({preventDefault(){}});
 await new Promise(resolve=>setImmediate(resolve));
 const agree=get(n=>n.type==='checkbox');agree.checked=true;agree.onchange();
 await get(n=>n.textContent==='Envoyer le lien de paiement Stripe').onclick();
 const send=calls.find(x=>x.body.operation==='send').body;
 assert.equal(send.plan,'vehicule_solde');assert.equal(send.prix_vehicule,'9000,50');
 assert.equal(send.amount,19102);assert.equal(send.vehicleRate,3);assert.equal(send.achat_vehicule,true);assert.equal(send.accord_vehicule,undefined);
});
