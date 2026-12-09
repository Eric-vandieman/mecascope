import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {inspectionRecord,inspectionFiles,parseInspectionForm,saveInspection,adminInspectionFiles} from '../lib/inspection-intake.mjs';
function sample(overrides={},now=new Date()){
 const today=new Intl.DateTimeFormat('fr-CA',{timeZone:'Europe/Paris',day:'2-digit',month:'2-digit',year:'numeric'}).format(now);
 const f=new FormData;
 for(const [k,v] of Object.entries({submission_id:'22000000-0000-0000-0000-000000000022',first_name:'Jean',last_name:'Exemple',email:'exemple@example.invalid',phone:'+33 6 12 34 56 78',brand:'Porsche',vehicle_type:'collection',model:'911',city:'Le Mans',postal:'72000',country:'France',preferred_date:today,consent:'1',...overrides}))f.set(k,v);
 return f;
}
const pdf=()=>new Blob(['%PDF-1.4\n%%EOF'],{type:'application/pdf'});
const reply=(x,code=200)=>new Response(JSON.stringify(x),{status:code});
test('date from Paris, required phone and optional foreign postal, no extra untrusted properties',()=>{
 const now=new Date('2026-12-09T23:30:00Z');
 const form=sample({postal:'',country:'Allemagne',draft_role:'admin'},now);
 const r=inspectionRecord(form,'mock',now);
 assert.equal(r.details.preferred_date,'2026-12-10');
 assert.equal(r.telephone,'+33612345678');
 assert.equal(r.details.draft_role,undefined);
 assert.ok(r.reference.startsWith('INSP-'));assert.equal(r.details._meca_intake_kind,'inspection');
 assert.equal(inspectionRecord(form,'mock',now).id,r.id);
 for(const wrong of [{phone:''},{phone:'abc'},{preferred_date:'2026-12-09'},{postal:'ab'},{consent:'0'},{listing_url:'javascript:alert(1)'},{preferred_date:'2027-02-30'}])
  assert.throws(()=>inspectionRecord(sample(wrong,now),'mock',now),{status:400});
});
test('parses actual multipart stream, validates MIME and max count',async()=>{
 const initially=sample();initially.append('files',pdf(),'contrôle.pdf');
 const r=new Response(initially);
 const req=Readable.from([Buffer.from(await r.arrayBuffer())]);req.headers={'content-type':r.headers.get('content-type')};
 const form=await parseInspectionForm(req);const [file]=await inspectionFiles(form);
 assert.equal(file.name,'contrôle.pdf');assert.equal(file.type,'application/pdf');assert.ok(file.size);
 const bad=sample();bad.append('files',new Blob(['pas un pdf'],{type:'application/pdf'}),'document.pdf');
 await assert.rejects(inspectionFiles(bad),{status:400});
 for(let i=0;i<8;i++)initially.append('files',pdf(),i+'.pdf');
 await assert.rejects(inspectionFiles(initially),{status:413});
});
test('uploads privately, atomically links metadata, returns only a ref and dedupes retries',async()=>{
 const f=sample();f.append('files',pdf(),'ct.pdf');
 let saved=[],n=0;
 const cfg={base:'https://test-db.invalid',key:'mock',fetcher:async(input,opts)=>{
  const u=new URL(input);
  if(u.pathname.endsWith('meca_demandes_unitaires'))return reply(saved);
  if(u.pathname.includes('/storage/v1/object/')){
   assert.equal(opts.headers['x-upsert'],'false');assert.match(u.pathname,/\/meca-inspection-prive\//);assert.equal(opts.headers['Content-Type'],'application/pdf');n++;
   return reply({});
  }
  assert.ok(u.pathname.endsWith('meca_service_recevoir_inspection'));
  const b=JSON.parse(opts.body);assert.equal(b.p_files[0].name,'ct.pdf');assert.equal(b.p_files[0].data,undefined);
  saved=[{reference:b.p_dossier.reference}];return reply({ok:true,created:true,reference:b.p_dossier.reference});
 }};
 const first=await saveInspection(f,cfg);assert.deepEqual(first,await saveInspection(f,cfg));assert.equal(n,1);
});
test('on-demand signed attachment scoped to admin dossier and opaque file ID',async()=>{
 const id='22000000-0000-0000-0000-000000000022',fileId='22000000-0000-0000-0000-000000000023';
 let sign=0;
 const cfg={base:'https://test-db.invalid',key:'mock',fetcher:async(input,opts)=>{
  const u=new URL(input);
  if(u.pathname.endsWith('meca_service_fichiers_inspection')){
   const b=JSON.parse(opts.body);assert.equal(b.p_dossier,id);
   return reply([{id:fileId,name:'un contrôle.pdf',type:'application/pdf',size:30}]);
  }
  assert.equal(JSON.parse(opts.body).expiresIn,120);sign++;
  return reply({signedURL:'/object/sign/meca-inspection-prive/'+id+'/'+fileId+'.pdf?token=simule'});
 }};
 assert.equal((await adminInspectionFiles({id,action:'admin-inspection-files'},cfg)).files.length,1);assert.equal(sign,0);
 const d=await adminInspectionFiles({id,fileId,action:'admin-inspection-file'},cfg);
 assert.equal(new URL(d.url).searchParams.get('download'),'un contrôle.pdf');assert.equal(sign,1);
});
