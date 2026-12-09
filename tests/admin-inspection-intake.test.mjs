import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../administration/dossier-saisie.js',import.meta.url),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function el(tag){return {tag,children:[],textContent:'',open:false,append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},addEventListener(e,fn){this['on'+e]=fn},setAttribute(){},removeAttribute(k){delete this[k]},focus(){this.focused=true;}}}
function setup(fetch){
 const module={exports:{}};
 vm.runInNewContext(src,{module,URL,document:{createElement:el},fetch});
 return module.exports;
}
test('inspection label and operational criteria render without assuming this is a part order',()=>{
 const ui=setup(),details={_meca_intake_kind:'inspection',first_name:'Camille',last_name:'Martin',preferred_date:'2026-12-10',time_slot:'matin',listing_url:'https://example.test/annonce',postal:'01000',seller_type:'professionnel',mileage:80000,criteria:'Vérifier la corrosion'};
 const row={details};const fields=ui.searchInfo(row);
 const map=new Map(fields.map(f=>[f.label,f]));
 assert.match(ui.requestLabel(row),/Inspection sur place/);
 assert.equal(ui.contactInfo(row).name,'Camille Martin');
 assert.equal(map.get('Date souhaitée').value,'10/12/2026');
 assert.equal(map.get('Vendeur').value,'Professionnel');
 assert.equal(map.get('Créneau souhaité').value,'Matin');
 assert.equal(map.get('Code postal').value,'01000');
 assert.equal(map.get('Annonce').href,'https://example.test/annonce');
 assert.equal(ui.safeHttps('javascript:alert(1)'),'');
 assert.equal(ui.safeHttps('https://user:pass@example.test/'),'');
 assert.equal(map.has('Pièce recherchée'),false);
});
test('private file list is lazy; signed file URL appears only after requesting a specific dossier/file',async()=>{
 const calls=[];const ui=setup(async(path,options)=>{
  const payload=JSON.parse(options.body);calls.push({path,credentials:options.credentials,payload});
  return {ok:true,json:async()=>payload.action==='inspection_files'?{files:[{id:'one-file',name:'test.pdf',size:2048}]}:{url:'https://private.example.test/file?token=simulated'}};
 });
 const files=ui.inspectionFiles();
 files.setDossier({id:'inspection-id',details:{_meca_intake_kind:'inspection'}});
 assert.equal(files.element.hidden,false);assert.equal(calls.length,0);
 files.element.open=true;files.element.ontoggle();await tick();
 const [,button,link]=files.element.children[2].children[0].children;
 assert.equal(link.href,undefined);
 await button.onclick();
 assert.deepEqual(calls.map(x=>x.payload),[{action:'inspection_files',id:'inspection-id'},{action:'inspection_file',id:'inspection-id',fileId:'one-file'}]);
 assert.equal(calls.every(x=>x.path==='/api/reporting'&&x.credentials==='same-origin'),true);
 assert.equal(link.referrerPolicy,'no-referrer');assert.equal(link.hidden,false);assert.match(link.href,/token=simulated/);
 files.setDossier({id:'part-id',details:{_meca_intake_kind:'part'}});
 assert.equal(files.element.hidden,true);assert.equal(files.element.children[2].children.length,0);
});
