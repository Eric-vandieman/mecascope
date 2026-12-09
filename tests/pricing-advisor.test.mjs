import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const script=readFileSync(new URL('../vitrine/pricing-advisor.js',import.meta.url),'utf8');
const read=name=>readFileSync(new URL('../vitrine/'+name,import.meta.url),'utf8');
function page({path='/',search='',hash='#demande',context='accueil'}={}){
 const location={pathname:path,search,hash,origin:'https://example.test',href:'https://example.test'+path+search+hash};
 const listen={},docListen={},formListen={},linkListen={},events=[];
 const details={hidden:true,open:true,scrollIntoView:()=>events.push('advisor')};
 const form={reportValidity:()=>true,addEventListener:(key,handler)=>formListen[key]=handler};
 const result={hidden:true,scrollIntoView:()=>events.push('result')};
 const link={addEventListener:(key,handler)=>linkListen[key]=handler};
 const title={},price={},why={},limit={};
 const headings=[title,price,why,limit];
 const selectors={'#meca-pricing-advisor-form':form,'#meca-advisor-result':result,'#meca-advisor-result-cta':link,
  '#meca-advisor-result-title':title,'#meca-advisor-result-price':price,'#meca-advisor-result-why':why,'#meca-advisor-result-limit':limit};
 const root={dataset:{mecaAdvisor:context},closest:()=>details,querySelector:key=>selectors[key]};
 const intake={
  fields:{part:'Radiateur'},focus(){events.push('focus')},
  querySelector(){return {scrollIntoView(){events.push('intake')}};},
  dispatchEvent(event){events.push(event.detail.plan);return false;}
 };
 const document={readyState:'complete',querySelector:()=>root,getElementById:()=>intake,addEventListener:(key,handler)=>docListen[key]=handler};
 const window={matchMedia:()=>({matches:true}),addEventListener:(key,handler)=>listen[key]=handler};
 vm.runInNewContext(script,{window,document,location,URL,URLSearchParams,
  CustomEvent:class {constructor(type,fields){Object.assign(this,fields)}},
  FormData:class {constructor(el){return Object.entries(el.fields)}}
 });
 return {details,form,result,link,headings,events,formListen,linkListen,listen,docListen,intake,
  submit(fields){form.fields=fields;formListen.submit({preventDefault(){}});}
 };
}
const simple={identity:'exact',rarity:'common',web:'none',calls:'none',international:'no'};
test('new home and Tarifs point to free part and vehicle intake instead of an automated offer questionnaire',()=>{
 const home=read('index.html'),prices=read('tarifs.html'),intake=read('demande-recherche.html');
 for(const page of [home,prices]){
  assert.match(page,/href="\/demande-recherche\.html\?type=piece"/);
  assert.match(page,/href="\/demande-recherche\.html\?type=vehicule"/);
  assert.doesNotMatch(page,/id="meca-pricing-advisor-form"|\b4,90 €|\b9,90 €|Débloquer mes liens/);
 }
 assert.match(home,/id="demande"/);
 assert.match(intake,/<form[^>]*id="intake-form"/);
 assert.match(intake,/Envoyer ma demande gratuite/);
 assert.doesNotMatch(read('mission.html'),/id="meca-pricing-advisor-form"/);
});
test('old decision logic still recommends the four plans, without confounding France and Monde',()=>{
 const p=page({path:'/tarifs.html',hash:'',context:'tarifs'});
 const cases=[
  [simple,'4,90 €'],
  [{...simple,international:'yes',rarity:'unsure'},'9,90 €'],
  [{...simple,identity:'unknown'},'39,90 €'],
  [{...simple,rarity:'rare',web:'failed',calls:'many',international:'yes'},'69,90 €'],
  [{...simple,rarity:'rare',web:'failed',calls:'many'},'39,90 €']
 ];
 for(const [answers,expected] of cases){
  p.submit(answers);
  assert.equal(p.headings[1].textContent,expected);
  assert.equal(p.result.hidden,false);
 }
 p.formListen.reset();
 assert.equal(p.result.hidden,true);
});
test('home hash focuses optional advice; explicit CTA uses existing intake without submitting or clearing fields',()=>{
 const p=page();
 assert.equal(p.details.hidden,false);
 assert.deepEqual(p.events,['advisor']);
 p.submit({...simple,rarity:'rare',web:'failed',calls:'many',international:'yes'});
 assert.deepEqual(p.events,['advisor','result']);
 let prevented=false;
 p.linkListen.click({preventDefault(){prevented=true;}});
 assert.equal(prevented,true);
 assert.equal(p.details.open,false);
 assert.equal(p.intake.fields.part,'Radiateur');
 assert.deepEqual(p.events,['advisor','result','expert','focus','intake']);
 p.listen.hashchange();assert.equal(p.events.at(-1),'advisor');
});
test('direct human, criteria editing, payment and passive resume are left alone',()=>{
 for(const search of ['?humain=direct&formule=expert','?modifier=1','?paiement=retour','?passif_humain='+('a'.repeat(64))]){
  const p=page({search});
  assert.equal(p.details.hidden,true);
  assert.deepEqual(p.events,[]);
  assert.equal(p.listen.hashchange,undefined);
 }
});
