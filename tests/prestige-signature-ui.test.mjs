import test from 'node:test';
import assert from 'node:assert/strict';
import {renderSignature} from '../vitrine/prestige/signature-ui.mjs';
import {signaturePlans,signatureTerms} from '../vitrine/lib/prestige-signature.mjs';

class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.value='';this.textContent='';this.className='';}
 append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
 replaceChildren(...children){this.children=[];this.append(...children);}
 setAttribute(){}
 remove(){this.parent.children=this.parent.children.filter(x=>x!==this);}
}
const all=(x,match)=>[...(match(x)?[x]:[]),...x.children.flatMap(c=>all(c,match))];
const content=x=>[x.textContent,...x.children.map(content)].join(' ');
const locate=(x,cls)=>all(x,y=>y.className===cls)[0];
test('Signature shows complete annual breakdown, inclusions, exclusions and conditions before the request button',async()=>{
 const original=globalThis.document;globalThis.document={createElement:tag=>new Element(tag)};
 try {
  const root=new Element('main'),catalog=[{id:'p',brand:'Porsche',model:'911 Carrera S',tier:'gt'},{id:'f',brand:'Ford',model:'Mustang GT',tier:'sport'}];
  await renderSignature(root,{call:async()=>({catalog,plans:signaturePlans,terms:signatureTerms})});
  const form=locate(root,'signature-configurator'),total=locate(form,'signature-total');
  let vehicle=all(form,x=>x.tagName==='fieldset')[0],selects=all(vehicle,x=>x.tagName==='select');
  selects[1].value='Porsche';selects[1].onchange();selects[2].value='p';selects[2].onchange();
  assert.match(content(total),/911 Carrera S/);
  assert.match(content(total),/Signature Grand Tourisme/);
  assert.match(content(total),/10\s000\s€/);
  assert.match(content(total),/révision 1\s500\s€/);assert.match(content(total),/pneumatiques 1\s800\s€/);
  for(const entry of signatureTerms.included)assert.ok(content(locate(total,'signature-quote-included')).includes(entry));
  for(const entry of signatureTerms.excluded)assert.ok(content(locate(total,'signature-quote-excluded')).includes(entry));
  assert.ok(content(locate(total,'signature-quote-conditions')).includes(signatureTerms.conditions));
  const add=all(form,x=>x.textContent==='Ajouter un véhicule')[0];add.onclick();
  vehicle=all(form,x=>x.tagName==='fieldset')[1];selects=all(vehicle,x=>x.tagName==='select');
  selects[1].value='Ford';selects[1].onchange();selects[2].value='f';selects[2].onchange();
  assert.match(content(total),/17\s500\s€/);
  assert.match(content(total),/Mustang GT/);
  assert.ok(form.children.indexOf(total)<form.children.findIndex(x=>x.textContent==='Demander mon devis annuel Signature'));
  assert.equal(all(total,x=>x.tagName==='details').length,0);
 }finally{globalThis.document=original;}
});
