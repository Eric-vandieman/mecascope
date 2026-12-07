const test=require('node:test');
const assert=require('node:assert/strict');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../administration/dossier-propositions.js'),'utf8');
const read=(env={})=>require('node:vm').runInNewContext(source+';module.exports',{module:{exports:{}},...env});
const {summary}=read();
test('the financial summary keeps prices, service types and payment tabs separate',()=>{
 assert.match(summary({type:'devis',formule:'expert',version:2,montant_centimes:14900}).detail,/Investigation Expert.*version 2/);
 assert.equal(summary({type:'passif',montant_centimes:790}).amount.replace(/\s/g,''),'7,90€');
 assert.equal(summary({type:'passif'}).target,'quote');
 assert.equal(summary({type:'facture',montant_centimes:3990,statut:'paid'}).target,'payments');
 assert.equal(summary({type:'facture',statut:'paid'}).status,'Réglée');
 assert.match(summary({type:'devis',montant_centimes:null}).amount,/non retrouvé/);
});
test('only the current dossier is shown and the card belongs to Recherche', async t=>{
 function node(){return {children:[],style:{},textContent:'',append(...a){this.children.push(...a)},replaceChildren(...a){this.children=a},setAttribute(){}}}
 const {create}=read({document:{createElement:node},window:{mecaInteractionClock:{time(x){return {...node(),textContent:x}}}}});
 let current='research',watch,tab;
 const calls=[];
 const workspace={onChange(f){watch=f},active:()=>current,select(f){tab=f}};
 const brief=create(workspace,payload=>new Promise(resolve=>calls.push({payload,resolve})));
 const id='00000000-0000-0000-0000-000000000001',id2='00000000-0000-0000-0000-000000000002';
 brief.setDossier({id});brief.setDossier({id:id2},'passif');
 assert.equal(calls[0].payload.type,'unitaire');assert.equal(calls[1].payload.type,'passif');
 calls[1].resolve({propositions:[{type:'facture',libelle:'Facture récente',montant_centimes:2000,envoye_le:'2026-12-07T17:00:00Z'}]});
 calls[0].resolve({propositions:[]});await new Promise(r=>setImmediate(r));
 const row=brief.element.children[2].children[0];
 assert.match(row.children[0].children[0].textContent,/Facture directe/);
 assert.equal(row.children[0].children[1].children[0].textContent,'2026-12-07T17:00:00Z');
 row.children[1].onclick();assert.equal(tab,'payments');
 current='messages';watch();assert.equal(brief.element.hidden,true);
});
