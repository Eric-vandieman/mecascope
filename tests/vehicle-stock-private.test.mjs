import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import handler,{normalize} from '../administration/api/vehicle-stock.mjs';
const request=(origin='https://admin.example.com',cookie)=>({
 method:'POST',headers:{host:'admin.example.com',origin,cookie},body:{action:'overview'}
});
const response=()=>({code:null,data:null,headers:{},setHeader(k,v){this.headers[k]=v;},status(c){this.code=c;return this;},json(x){this.data=x;return this;}});
test('Rejects unknown origin and unauthenticated calls without upstream requests',async()=>{
 const x=response();await handler(request('https://outside.example.com'),x);assert.equal(x.code,403);
 const y=response();await handler(request(),y);assert.equal(y.code,401);assert.equal(y.headers['Cache-Control'],'private, no-store');
 const z=response();await handler({...request(),method:'GET'},z);assert.equal(z.code,405);
});
test('Filters cannot supply coordinates or an arbitrary sort',()=>{
 assert.deepEqual(normalize('search',{filters:{model:' Clio ',price_min:'2000.25',postal_code:'72000',radius:'50',sort:'unsupported',lat:99,lon:-99}}),
  {model:'Clio',price_min:2000.25,postal_code:'72000',radius:50,favorite:false});
 assert.throws(()=>normalize('search',{filters:{radius:100}}));
 assert.throws(()=>normalize('search',{filters:{year_min:2024,year_max:2019}}));
 assert.throws(()=>normalize('search',{filters:{price_max:'1e2'}}));
});
test('Adding a garage cannot enable an external feed or photo rights',()=>{
 const source={name:'Nouveau garage',brand:'Renault',city:'Le Mans',postal_code:'72000',website:'https://test.example.com/',
  catalog_url:'https://test.example.com/vo',authorized_url:'https://other.example.com/inventory',allow_photo:true};
 const x=normalize('source_add',{source});assert.equal(x.catalog_url,source.catalog_url);
 assert(!Object.hasOwn(x,'authorized_url')&&!Object.hasOwn(x,'allow_photo'));
 assert.throws(()=>normalize('source_add',{source:{...source,website:'https://user:pass@test.example.com'}}));
});
test('The pilot contains catalog references, never imports unauthorized Renault feeds',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261211212116_moteur_vehicules_prive.sql',import.meta.url),'utf8');
 assert.match(sql,/where authorized_url is not null and request_id is null/i);
 assert.match(sql,/revoke all on schema meca_vehicle_stock from public, anon, authenticated/i);
 assert.match(sql,/if actor is null or not public\.meca_push_is_admin\(\)|if v_actor is null or not public\.meca_push_is_admin\(\)/);
 assert.match(sql,/Europe\/Paris/);
 assert.doesNotMatch(sql.slice(sql.indexOf('with pilot(')),/insert into vehicle_listings/i);
});

test('Car & Classic opens verified public listings without sending data or importing stock', async()=>{
 const {runInNewContext}=await import('node:vm');
 const asset=(name)=>readFileSync(new URL('../administration/'+name,import.meta.url),'utf8');
 const state={window:{},URL,document:{createElement:(tag)=>({tag,children:[],append(...children){this.children.push(...children);},setAttribute(){}})}};
 runInNewContext(asset('vehicle-brand-catalogs.js'),state);
 const panel=state.window.mecaVehicleCarClassic();
 assert.equal(panel.children[0].children[0].textContent,'Car & Classic');
 const links=panel.children[2].children;
 assert.equal(links.length,3);
 assert.deepEqual(links.map(a=>[a.href,a.target,a.rel]),[
  ['https://www.carandclassic.com/fr/recherche','_blank','noopener noreferrer'],
  ['https://www.carandclassic.com/country/france/','_blank','noopener noreferrer'],
  ['https://www.carandclassic.com/fr/encheres','_blank','noopener noreferrer']
 ]);
 assert.match(panel.children[1].textContent,/ne sont pas importées/);
 assert.match(asset('vehicle-stock.js'),/mecaVehicleCarClassic/);
 assert.match(asset('formulaire.js'),/if\(!part\)\{\s+const marketplace=window\.mecaVehicleCarClassic/);
});
