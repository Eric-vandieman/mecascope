import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {measureAuto,ownerCookie} from '../vitrine/lib/auto-measurement.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('measurement carries only a one-attempt identifier and status; browser opt-out wins',async t=>{
 const oldFetch=globalThis.fetch,ob=process.env.SUPABASE_URL,ok=process.env.SUPABASE_SERVICE_ROLE_KEY;
 process.env.SUPABASE_URL='https://mock-db.invalid';
 process.env.SUPABASE_SERVICE_ROLE_KEY='fake-test-key';
 t.after(()=>{
  globalThis.fetch=oldFetch;
  if(ob===undefined)delete process.env.SUPABASE_URL;else process.env.SUPABASE_URL=ob;
  if(ok===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=ok;
 });
 const calls=[];
 globalThis.fetch=async (url,args)=>{calls.push({url,body:JSON.parse(args.body)});return {ok:true}};
 const id='12345678-4321-4123-a423-123456789012';
 const req={body:{tentative_mesure:id,email:'ignored@example.invalid',vin:'ignored'},headers:{cookie:'some-cookie=hello'}};
 await measureAuto(req,'session_prete');await measureAuto(req,'reutilisee');
 await measureAuto({...req,headers:{cookie:'other=x; __Host-meca-sans-stats=1'}},'nouvelle');
 await measureAuto({...req,body:{tentative_mesure:'not-a-uuid'}},'nouvelle');
 assert.equal(calls.length,2);
 assert.deepEqual(calls.map(x=>x.body),[{p_tentative:id,p_etape:'session_prete'},{p_tentative:id,p_etape:'reutilisee'}]);
 assert.equal(ownerCookie('__Host-meca-sans-stats=10'),false);
});
test('owner opt-out is transactional for new searches, without excluding existing or cached rows',()=>{
 const sql=read('supabase/migrations/20261207172500_mesure_tentatives_web.sql');
 assert.match(sql,/reservation:=public\.meca_auto_recherche_reserver\(p_criteres,p_empreinte\);\s+--[^\n]+\n\s+if reservation->>'nouvelle'='true' then\s+insert into mecascope_interne\.auto_recherches_exclues_stats/);
 assert.doesNotMatch(sql,/delete\s+from\s+(mecascope_interne\.recherches_autonomes|public\.meca_visites_site)/i);
 assert.match(sql,/on conflict\(id\) do update set etape=excluded\.etape/);
 assert.match(read('vitrine/lib/recherche-autonome-task.mjs'),/ownerCookie\(req.headers.cookie\)\?'meca_auto_recherche_reserver_interne'/);
});
test('Evolution does not interpret missing historical telemetry as zero',()=>{
 const charts=read('administration/stats-charts.js');
 assert.match(charts,/usable\(r\)&&r\[m.id\]!=null/);
 assert.match(charts,/Non mesuré sur cette période/);
 assert.match(charts,/Dernière recherche Web enregistrée sur la période/);
 assert.match(read('administration/api/reporting.mjs'),/auto_tentatives:measured.auto_tentatives.*:row/);
});
