import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {randomUUID} from 'node:crypto';
import handler from '../api/unitaire.mjs';
const source=readFileSync(new URL('../presence-live.js',import.meta.url),'utf8');

function newBrowser(){
 return {storage:new Map(),cookie:'',queue:Promise.resolve()};
}
async function tab(browser,{url='https://xn--mcascope-b1a.fr/tarifs.html?secret=hidden',webdriver=false,visibility='visible',twice=false,referrer=''}={}){
 const sends=[],listeners={},notes=[];
 const document={referrer,visibilityState:visibility,addEventListener:(k,fn)=>listeners[k]=fn,
  get cookie(){return browser.cookie},set cookie(value){browser.cookie=value.split(';')[0]},
  body:{append:node=>notes.push(node.textContent)},createElement:()=>({style:{},setAttribute(){},remove(){}})};
 const ctx={window:{addEventListener:(k,fn)=>listeners[k]=fn},document,URL,location:new URL(url),
  navigator:{webdriver,onLine:true,locks:{request:(key,fn)=>browser.queue=browser.queue.then(fn)}},
  localStorage:{getItem:key=>browser.storage.get(key),setItem:(key,v)=>browser.storage.set(key,v)},
  fetch:async(_,opts)=>{sends.push(JSON.parse(opts.body));return {ok:true}},
  history:{replaceState(...args){notes.push(args[2])}},crypto:{randomUUID},setInterval:()=>{},setTimeout:()=>{}};
 runInNewContext(source,ctx);
 if(twice)runInNewContext(source,ctx);
 await new Promise(setImmediate);
 return {sends,document,listeners,notes};
}

test('même navigateur entre onglets et pages ; un seul événement par chargement',async()=>{
 const b=newBrowser();
 const [first,second]=await Promise.all([tab(b,{twice:true}),tab(b,{url:'https://xn--mcascope-b1a.fr/'})]);
 const third=await tab(newBrowser());
 assert.equal(first.sends.length,2);
 assert.equal(first.sends[0].action,'visit');
 assert.equal(first.sends[0].path,'/tarifs.html');
 assert.equal(first.sends[0].measurement,2);
 assert.equal(first.sends[0].visitor,second.sends[0].visitor);
 assert.notEqual(first.sends[0].visitor,third.sends[0].visitor);
});

test('attribution : domaine seul, lien SMS marqué et identifiant de vue distinct',async()=>{
 const b=newBrowser();
 const first=await tab(b,{url:'https://xn--mcascope-b1a.fr/?utm_source=sms&utm_medium=sms&telephone=secret',referrer:'https://forum.example/message?email=secret'});
 const next=await tab(b,{url:'https://xn--mcascope-b1a.fr/tarifs.html'});
 const v=first.sends[0];
 assert.equal(v.source,'sms');assert.equal(v.referrerHost,'forum.example');assert.equal(v.path,'/');
 assert.equal(v.visitor,next.sends[0].visitor);assert.notEqual(v.viewId,next.sends[0].viewId);
 assert.ok(!JSON.stringify(v).includes('secret'));
});
test('exclusion du propriétaire dans tous les onglets, tests automatiques et onglets masqués',async()=>{
 const b=newBrowser(),open=await tab(b);
 const opt=await tab(b,{url:'https://xn--mcascope-b1a.fr/?meca_exclure_mes_visites=1'});
 assert.equal(opt.sends.length,0);
 assert.equal(opt.notes[0],'Visites exclues des statistiques sur ce navigateur.');
 open.listeners.visibilitychange();
 await new Promise(setImmediate);
 assert.equal(open.sends.length,2);
 assert.equal((await tab(b)).sends.length,0);
 assert.equal((await tab(newBrowser(),{webdriver:true})).sends.length,0);
 assert.equal((await tab(newBrowser(),{visibility:'hidden'})).sends.length,0);
});

test('serveur : nouvelles visites seulement et refus de compter un navigateur exclu ou un robot connu',async()=>{
 const fetchOrig=globalThis.fetch, savedEnv=[process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY],rows=[];
 process.env.SUPABASE_URL='https://db.example';
 process.env.SUPABASE_SERVICE_ROLE_KEY='fake-test-token';
 globalThis.fetch=async(url,options)=>{rows.push({url,...JSON.parse(options.body)});return new Response(null,{status:204})};
 const vid=randomUUID();
 const call=async(body={},headers={})=>{
  const res={code:200,setHeader(){},status(code){this.code=code;return this},end(){return this},json(){return this}};
  await handler({method:'POST',headers:{host:'meca.example',origin:'https://meca.example',...headers},body:{action:'visit',visitor:vid,path:'/',measurement:2,...body}},res);
  return res.code;
 };
 try{
  assert.equal(await call({measurement:undefined}),204);
  assert.equal(await call({},{cookie:'__Host-meca-sans-stats=1'}),204);
  assert.equal(await call({action:'presence'},{cookie:'__Host-meca-sans-stats=1'}),204);
  assert.equal(await call({},{'user-agent':'HeadlessChrome'}),204);
  assert.equal(rows.length,0);
  assert.equal(await call({path:'/recherche-automatique.html'}),204);
  assert.equal(await call({path:'/tarifs.html'}),204);
  assert.equal(rows.length,2);
  assert.equal(rows[0].visiteur_hash,rows[1].visiteur_hash);
  assert.equal(rows[0].revision_mesure,2);
 }finally{
  globalThis.fetch=fetchOrig;
  ['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'].forEach((key,i)=>savedEnv[i]===undefined?delete process.env[key]:process.env[key]=savedEnv[i]);
 }
});
