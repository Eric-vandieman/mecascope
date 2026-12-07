import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../lib/recherche-autonome-task.mjs';

const id='443f9c51-3031-49a6-adbd-253a02baa143';
const res=()=>({code:200,body:null,setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}});

test('the direct dossier uses the public France engine without OpenAI and keeps technical fields',async t=>{
 const env={SUPABASE_URL:'https://mock.example.invalid',SUPABASE_PUBLISHABLE_KEY:'stub',SUPABASE_SERVICE_ROLE_KEY:'stub',TAVILY_API_KEY:'stub',OPENAI_API_KEY:''};
 const prior=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));
 Object.assign(process.env,env);
 t.after(()=>{for(const [k,v] of Object.entries(prior))v===undefined?delete process.env[k]:process.env[k]=v;});
 const fetches=[];
 t.mock.method(globalThis,'fetch',async (target,init={})=>{
  const u=new URL(target), sent=JSON.parse(init.body||'{}');
  fetches.push([u.hostname,u.pathname,sent]);
  if(u.pathname.endsWith('/meca_admin_base_recherche')){
   assert.equal(init.headers.Authorization,'Bearer admin-token');
   assert.equal(sent.p_dossier,id);
   return Response.json({details:{vehicleType:'automobile',brand:'Audi',model:'A3',searchZone:'france',part:'Boîte de vitesses',engine:'TDI 150',trim:'Business',gearbox_ref:'BP333',ref:'123ABCD',acceptCompatible:'oui',registration:'AB-123-CD',vin:'WAUZZZ8P09A000001',colourCode:'RAL 9001',notes:'Commande externe',email:'direct@example.invalid'}});
  }
  assert.equal(u.hostname,'api.tavily.com');
  return Response.json({results:[]});
 });
 const out=res();
 await handler({method:'POST',headers:{authorization:'Bearer admin-token'},body:{action:'admin-engine-search',id}},out);
 assert.equal(out.code,200);
 assert.equal(out.body.criteres.zone,'france');
 assert.equal(out.body.criteres.formule_voulue,'990');
 assert.equal(out.body.criteres.acceptCompatible,'oui');
 assert.equal(out.body.criteres.description_precise,'Commande externe');
 assert.equal(out.body.criteres.trim,'Business');
 assert.equal(out.body.resultats.expedition_france_revision,'port-fr-v4');
 assert.equal(out.body.resultats.appels_api.openai_web,undefined);
 const providers=JSON.stringify(fetches.slice(1));
 assert.doesNotMatch(providers,/WAUZZZ|AB-123-CD|direct@example/);
 const unauth=res();
 await handler({method:'POST',headers:{},body:{action:'admin-engine-search',id}},unauth);
 assert.equal(unauth.code,401);
});
