import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL('../administration/'+file,import.meta.url),'utf8');

function node(tag){
 return {tag,children:[],textContent:'',style:{},dataset:{},isConnected:true,addEventListener(){},setAttribute(){},
 querySelector(){return null},querySelectorAll(){return []},
 append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes}};
}
function all(node,predicate){
 if(!node||typeof node!=='object')return [];
 return [...(predicate(node)?[node]:[]),...node.children.flatMap(n=>all(n,predicate))];
}
function environment(overrides={}){
 const window={};
 const document={createElement:node,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}};
 const context=vm.createContext({window,document,Intl,URLSearchParams,console,setInterval:()=>1,...overrides});
 vm.runInContext(read('interaction-clock.js'),context);
 return {context,window,clock:window.mecaInteractionClock};
}
test('Paris date crosses midnight, handles summer offset, and never fabricates a missing date',()=>{
 const {clock}=environment();
 assert.equal(clock.format('2026-12-06T23:05:00+00:00'),'07/12/2026 00:05');
 assert.equal(clock.format('2026-07-07T06:24:15.41Z'),'07/07/2026 08:24');
 for(const bad of [null,'','2026-12-07','invalid','2026-12-07T10:15:00']){
  assert.equal(clock.format(bad),'Date non renseignée');
  assert.equal(clock.time(bad,'Envoyé le ').tag,'span');
 }
});

test('historic questions and replies are dated above their text in the closed dossier inbox',async()=>{
 const id='22000000-0000-0000-0000-000000000022';
 const fixture={dossier:{contact:'Client fictif',reference:'DEMO',cloture_admin_le:'2026-12-07T07:00:00Z'},messages:[
  {auteur:'admin',contenu:'Avez-vous la référence OEM ?',cree_le:'2026-12-06T23:05:00+00:00'},
  {auteur:'client',contenu:'Voici la référence.',cree_le:'2026-12-07T09:18:00+00:00'}
 ]};
 const calls=[];
 const byAction={session:{},reporting:{},initial_offer_memos:[],conversations:[{
  dossier_id:id,contact:'Client fictif',reference:'DEMO',cloture_admin_le:fixture.dossier.cloture_admin_le,dernier_message:fixture.messages[1].cree_le,non_lus:1
 }],messages:fixture,mark_read:{},pro_conversations:[]};
 const {context,window}=environment({
  location:{hash:'#/admin/messages?dossier='+id},fetch:async(url,{body})=>{
   const args=JSON.parse(body);
   calls.push(args);
   assert.ok(Object.hasOwn(byAction,args.action),args.action);
   return {ok:true,json:async()=>byAction[args.action]};
  }
 });
 vm.runInContext(read('admin-live.js'),context);
 const main=node('main');
 await window.mecaAdminLive(main,'/admin/messages');
 await new Promise(resolve=>setImmediate(resolve));
 const bubbles=all(main,n=>n.tag==='article');
 assert.equal(bubbles.length,2);
 assert.equal(bubbles[0].children[0].children[1].textContent,'Envoyé le 07/12/2026 00:05');
 assert.equal(bubbles[0].children[0].children[1].dateTime,'2026-12-06T23:05:00.000Z');
 assert.match(bubbles[0].children[1].textContent,/référence OEM/);
 assert.equal(bubbles[1].children[0].children[1].textContent,'Reçu le 07/12/2026 10:18');
 assert.equal(calls.find(c=>c.action==='messages').id,id);
 assert.equal(calls.some(c=>['chat','reply','pro_reply'].includes(c.action)),false);
});
test('dossier and passive views use the same visible timestamp, with conversation before the form',()=>{
 const html=read('index.html');
 const scriptPosition=html.indexOf('/interaction-clock.js');
 for(const file of ['admin-live.js','passif-dossier.js','dossier-saisie.js','clients-passifs.js']){
  assert.ok(scriptPosition>=0&&scriptPosition<html.indexOf('/'+file));
 }
 const admin=read('admin-live.js');
 assert.match(admin,/const head=clock\.header\(.*m\.cree_le/);
 assert.match(admin,/workspace\.panes\.messages\.append\(conversationTitle,history,questionTracking,chatPanel/);
 assert.match(read('passif-dossier.js'),/mecaInteractionClock\.header\(.*m\.envoye_le/);
 assert.match(read('clients-passifs.js'),/mecaInteractionClock\.header\(.*entry\.envoye_le/);
});

test('Questions au client shows historical recording and email acceptance before the compose form',async()=>{
 const {context,clock}=environment();
 const source=read('admin-live.js');
 const start=source.indexOf('   function paintQuestionDates(');
 const end=source.indexOf('   trackingReload.onclick=',start);
 const data={
  enregistreLe:'2026-11-30T18:27:11.840Z',accepteLe:'2026-11-30T18:27:12.391Z',
  livraisonConfirmee:false
 };
 const dates=node('div'), content=node('p'), select={value:'existing'};
 Object.assign(context,{clock,questionDates:dates,trackingContent:content,select,dossiers:[{id:'existing'}],call:async()=>data});
 const load=vm.runInContext(source.slice(start,end)+'\nloadQuestionTracking',context);
 await load();
 assert.equal(dates.children[0].textContent,'Dernières questions enregistrées le 30/11/2026 19:27');
 assert.equal(dates.children[1].textContent,'E-mail accepté le 30/11/2026 19:27');
 assert.match(content.textContent,/Livraison non confirmée/);
 data.enregistreLe=data.accepteLe=null;
 await load();
 assert.equal(dates.children.length,0);
 assert.match(content.textContent,/Aucune trace d’envoi/);
});

test('acceptance stays visible if refreshing the dashboard fails, without pretending delivery',async()=>{
 const {context,clock}=environment();
 const source=read('admin-live.js');
 const start=source.indexOf('   chatButton.onclick=async()=>{');
 const end=source.indexOf('   form.insertAdjacentHTML',start);
 const button=node('button'),status=node('p'),stamp='2026-12-01T10:17:00Z';
 let attempted=0;
 Object.assign(context,{clock,chatButton:button,chatStatus:status,chatInput:{value:'Merci de préciser la référence OEM.'},
  dossierFiles:{lock:()=>{},encode:async()=>[],clear:()=>{}},main:{isConnected:true},select:{value:'case1'},dossiers:[{id:'case1'}],confirm:()=>true,refreshHistory:async()=>[{id:'known-message',cree_le:stamp}],
  loadQuestionTracking:async()=>{},syncDemandesAfterAction:async()=>{throw Error('Refresh failed')},
  call:async payload=>{attempted++;assert.equal(payload.messageType,'questions');return {id:'known-message',message:'Question enregistrée ; e-mail non confirmé.'}}
 });
 vm.runInContext(source.slice(start,end),context);
 await button.onclick();
 assert.equal(attempted,1);
 assert.equal(button.disabled,false);
 assert.equal(status.textContent,'Question enregistrée ; e-mail non confirmé.');
 assert.equal(status.children[1].textContent,'Enregistré le 01/12/2026 11:17');
});
