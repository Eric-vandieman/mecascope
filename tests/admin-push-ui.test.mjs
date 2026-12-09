import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {test} from 'node:test';

const app=readFileSync(new URL('../administration/admin-push.js',import.meta.url),'utf8');
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.style={};this.events={};this.hidden=false;this.disabled=false;this.checked=false;this.isConnected=true;}
 append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
 prepend(node){node.parent=this;this.children.unshift(node);}
 after(node){node.parent=this.parent;this.parent.children.splice(this.parent.children.indexOf(this)+1,0,node);}
 replaceChildren(){this.children=[];}
 setAttribute(key,value){this.attrs[key]=value;}
 addEventListener(key,cb){this.events[key]=cb;}
 contains(node){return find(this,x=>x===node)!==undefined;}
 focus(){this.focused=true;}
 querySelector(q){return find(this,x=>match(x,q));}
 get firstElementChild(){return this.children[0];}
}
function find(root,fn){if(fn(root))return root;for(const child of root.children){const found=find(child,fn);if(found)return found;}}
const match=(el,q)=>q.startsWith('#')?el.id===q.slice(1):q.startsWith('.')?String(el.className||'').split(' ').includes(q.slice(1)):el.tag===q;
const flush=()=>new Promise(r=>setImmediate(r));
const fixture=(support=true)=>{
 const root=new Element('root'),head=new Element('head'),top=new Element('header'),main=new Element('main'),title=new Element('h1');
 top.className='admin-top';title.className='pagehead';main.append(title);root.append(head,top,main);
 const document={head,querySelector:q=>root.querySelector(q),createElement:k=>new Element(k),addEventListener(){},removeEventListener(){}};
 const id='12345678-9abc-4def-abcd-0123456789ab';
 const eventTypes=['passif_correspondance','passif_paiement','web_paiement','humaine_empreinte','humaine_capture','humaine_annulation'];
 const notifications=[{id:'v',titre:'Mécascope — nouvelle alerte',event_type:'nouvelle_demande_vehicule',dossier_id:id,cree_le:'2026-12-03T22:00:00Z'},{id:'p',titre:'Passif',event_type:eventTypes[0],dossier_id:id,cree_le:'2026-12-03T22:00:00Z'},{id:'w',titre:'Web',event_type:eventTypes[2],dossier_id:id,cree_le:'2026-12-03T22:00:00Z'},{id:'d',titre:'Devis Pro',source_type:'professionnel',event_type:'devis_accepte',dossier_id:id,cree_le:'2026-12-03T22:00:00Z'}];
 const preferences=[{event_type:'nouvelle_demande_vehicule',push_enabled:true,center_enabled:true},...eventTypes.filter(x=>x!=='humaine_annulation').map(event_type=>({event_type,push_enabled:false,center_enabled:true}))];
 let rejectSave=false,failTest=false,actions=[],location={hash:'',assign(v){location.assigned=v}},window={dispatchEvent(e){window.event=e},addEventListener(){},removeEventListener(){}};
 const subOf=id=>({endpoint:'https://fcm.googleapis.com/'+id,toJSON(){return {endpoint:this.endpoint}},async unsubscribe(){subscription=null;}});
 let subscription=support?subOf('old'):null;
 if(support){window.Notification={};window.PushManager={};}
 const Notification={permission:support?'granted':'default',requestPermission:async()=>Notification.permission};
 const serviceWorker={async register(){return {async update(){},pushManager:{async getSubscription(){return subscription},async subscribe(){subscription=subOf('new');return subscription}}}}};
 const fetch=async(url,opt)=>{
  const body=JSON.parse(opt.body);if(url==='/api/admin')return {ok:true};
  actions.push(body);
  const reply=(payload,ok=true)=>({ok,async json(){return payload}});
  if(body.action==='center')return reply({notifications,unread:3});
  if(body.action==='preferences')return reply({preferences});
  if(body.action==='save-preference')return rejectSave?reply({message:'Non confirmé'},false):reply({saved:body});
  if(body.action==='config')return reply({ready:true,publicKey:'dGVzdA'});
  if(body.action==='test'&&failTest)return reply({message:'Test simulé en erreur'},false);
  return reply({});
 };
 vm.runInNewContext(app,{window,document,fetch,location,Notification,navigator:support?{serviceWorker}:{},console,
  setInterval:()=>1,clearInterval(){},atob,URLSearchParams,HashChangeEvent:class {constructor(type){this.type=type}}});
 const setup=()=>window.mecaPushSetup(main,'/admin/notifications');
 return {root,setup,location,window,actions,document,id,eventTypes,setReject:x=>rejectSave=x,setFailTest:x=>failTest=x,setSubscription:x=>subscription=x};
};

test('bell has direct settings and routes passive, web and legacy Pro correctly',async()=>{
 const x=fixture();await x.setup();await flush();
 const get=q=>x.document.querySelector(q),bell=get('#meca-push-bell'),center=get('#meca-push-center');
 assert.equal(center.hidden,true);assert.match(bell.attrs['aria-label'],/3/);
 bell.onclick();await flush();assert.equal(center.hidden,false);assert.equal(bell.attrs['aria-expanded'],'true');
 const settings=find(center,n=>n.tag==='a'&&n.textContent==='Paramètres');
 assert.equal(settings.href,'#/admin/notifications');settings.onclick({preventDefault(){}});
 assert.equal(x.location.hash,'#/admin/notifications');assert.equal(center.hidden,true);
 for(const [text,route] of [['Nouvelle demande véhicule','#/admin/demandes?dossier='+x.id],['Passif','#/admin/clients-passifs?passif='+x.id],['Web','/recherches-autonomes.html'],['Devis Pro','#/admin/demandes?dossier='+x.id+'&source=professionnel']]){
  bell.onclick();await flush();
  const entry=find(center,n=>n.tag==='button'&&n.className?.startsWith('meca-push-item')&&n.textContent.includes(text));
  assert.ok(entry,text);await entry.onclick();
  assert.equal(route.startsWith('#')?x.location.hash:x.location.assigned,route);
 }
});

test('settings use only server-confirmed keys and reject unconfirmed saves',async()=>{
 const x=fixture(false);await x.setup();await flush();
 const get=q=>x.document.querySelector(q),prefs=get('#meca-notification-preferences');
 const row=find(prefs,el=>el.className==='meca-push-prefs-row'&&el.children[0].textContent.includes('Correspondance'));
 const phone=row.children[1].children[0],bell=row.children[2].children[0];
 assert.equal(phone.checked,false);assert.equal(bell.checked,true);
 const vehicle=find(prefs,el=>el.tag==='input'&&el.attrs['aria-label']?.includes('Téléphone : Nouvelle demande de recherche de véhicule'));
 assert.equal(vehicle.checked,true);
 const unsupported=find(prefs,el=>el.tag==='li'&&el.textContent.includes('annulée, expirée'));
 assert.ok(unsupported);
 assert.equal(find(prefs,el=>el.tag==='input'&&el.attrs['aria-label']?.includes('annulée, expirée')),undefined);
 phone.checked=true;x.setReject(true);await phone.onchange();assert.equal(phone.checked,false);
 x.setReject(false);phone.checked=true;await phone.onchange();
 assert.equal(phone.checked,true);assert.equal(bell.checked,true);
 assert.equal(x.actions.filter(a=>a.action==='save-preference'&&a.event_type==='passif_correspondance').length,2);
 const device=get('#meca-push-install');
 assert.equal(find(device,n=>n.tag==='button'&&n.textContent.includes('Activer les notifications')).disabled,true);
});

test('push test targets the local device, repair rotates its endpoint and preserves the active state on test failure',async()=>{
 const x=fixture();await x.setup();await flush();
 const pane=x.document.querySelector('#meca-push-install'),btn=text=>find(pane,n=>n.tag==='button'&&n.textContent.includes(text));
 const test=btn('notification de test'),repair=btn('Réparer'),enable=btn('Activer les notifications'),disable=btn('Désactiver sur ce téléphone');
 await test.onclick();assert.equal(x.actions.at(-1).endpoint,'https://fcm.googleapis.com/old');
 x.setFailTest(true);await repair.onclick();
 assert.equal(x.actions.at(-1).action,'test');assert.equal(x.actions.at(-1).endpoint,'https://fcm.googleapis.com/new');
 assert.ok(x.actions.some(a=>a.action==='unsubscribe'&&a.endpoint==='https://fcm.googleapis.com/old'));
 assert.match(pane.querySelector('.meca-push-status').textContent,/réparé et actif.+Échec du test/);
 assert.equal(enable.disabled,true);assert.equal(disable.disabled,false);assert.equal(test.disabled,false);
});
