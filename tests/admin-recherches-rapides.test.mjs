import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html=readFileSync(new URL('../administration/recherches-autonomes.html',import.meta.url),'utf8');
class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.style={};this.textContent='';}
 append(...nodes){this.children.push(...nodes)}
 prepend(...nodes){this.children.unshift(...nodes)}
 setAttribute(){}
}
const flatten=(x)=>[x,...x.children.flatMap(flatten)];
const render=(item)=>{
 const entries=new Element('entries');
 const ctx={entries,document:{createElement:t=>new Element(t),createTextNode:t=>Object.assign(new Element('#text'),{textContent:t})},
  label:(t,v,c)=>Object.assign(new Element(t),{textContent:v,className:c}),
  addEngine:()=>{},Option:class extends Element {constructor(t,v){super('option');this.textContent=t;this.value=v;}}, item};
 const script=html.slice(html.indexOf('function searchPaymentLabel'),html.indexOf('daySelect.onchange='));
 runInNewContext(script+'\nrenderSearches([item])',ctx);
 return flatten(entries);
};
const fixture={criteres:{brand:'Renault',model:'Safrane',part:'Kit embrayage'},statut:'terminee',liens_client:0,commande_statut:null,date_recherche:'2026-12-06T08:46:00Z'};
const candidate={url:'https://example.test/annonce',titre:'Kit embrayage',annee_coherente:true,pertinence_etoiles:3,stock_declare:'inconnue'};

test('Safrane : 13 pistes internes, zéro lien client et aucune commande restent distincts',()=>{
 const nodes=render({...fixture,pistes:Array.from({length:13},()=>candidate)});
 const list=nodes.find(x=>x.tagName==='dl');
 assert.deepEqual(flatten(list).filter(x=>x.tagName==='dd').map(x=>x.textContent),[
  '13 pistes · admin uniquement','0 · aucun lien retenu','Aucune commande']);
 const optional=nodes.find(x=>x.tagName==='details'&&x.className==='internal-check');
 assert.ok(optional&&!optional.open);
 assert.match(flatten(optional).map(x=>x.textContent).join(' '),/Contrôle interne facultatif/);
 assert.doesNotMatch(html,/Validation obligatoire avant vente|Pour autoriser sa vente/);
});

test('Les états de paiement ne sont pas confondus avec une validation humaine',()=>{
 for(const [status,session,label,client] of [
  ['en_attente',false,'Commande préparée · aucun paiement confirmé','1 annonce dans l’aperçu · liens masqués'],
  ['en_attente',true,'Session Stripe créée · paiement non confirmé','1 annonce dans l’aperçu · liens masqués'],
  ['payee',true,'Paiement confirmé','1 lien débloqué'],
  ['remboursee',true,'Paiement remboursé','1 annonce dans l’aperçu · liens masqués'],
 ]){
  const nodes=render({...fixture,pistes:[candidate],liens_client:1,commande_statut:status,
    session_stripe_enregistree:session,validation_interne_verrouillee:session});
  assert.deepEqual(nodes.filter(x=>x.tagName==='dd').map(x=>x.textContent),['1 piste · admin uniquement',client,label]);
  assert.equal(nodes.some(x=>x.className==='internal-check'),!session);
 }
});
