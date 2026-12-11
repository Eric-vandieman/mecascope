const actions=new Set(['overview','search','source_add','favorite','dossiers','match','matches','sync']);
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
const text=(x,max=150)=>typeof x==='string'?x.trim().slice(0,max):'';
const sorts=new Set(['checked_desc','price_asc','price_desc','mileage_asc','mileage_desc','year_asc','year_desc','listed_desc']);
const statuses=new Set(['available','review','removed']);
const invalid=()=>{throw new Error('Données invalides');};
const numeric=(v,min,max,integral=true)=>{
 if(v===undefined||v===null||v==='')return undefined;
 if(!['number','string'].includes(typeof v)||!/^\d+(?:\.\d{1,2})?$/.test(String(v)))invalid();
 const x=Number(v);
 if(!Number.isFinite(x)||x<min||x>max||(integral&&!Number.isSafeInteger(x)))invalid();
 return x;
};
function url(x){
 const r=new URL(text(x,1000));
 if(r.protocol!=='https:'||r.username||r.password||!r.hostname.includes('.')||r.href.length>1000) invalid();
 r.hash='';return r.href;
}
async function coordinates(postal,city, required=false){
 if(!postal)return {};
 let data;
 try{
  const r=await fetch('https://geo.api.gouv.fr/communes?codePostal='+encodeURIComponent(postal)+'&fields=nom,centre',{
   redirect:'error',signal:AbortSignal.timeout(3500),headers:{Accept:'application/json'}});
  if(!r.ok)throw Error('Indisponible');
  data=await r.json();
 }catch{throw Error('Localisation temporairement indisponible. Réessayez ou recherchez sans rayon.');}
 if(!Array.isArray(data))invalid();
 const normalize=x=>String(x).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const selected=(city?data.find(d=>normalize(d.nom)===normalize(city)):null);
 if(city&&!selected&&data.length!==1)return {};
 const points=(selected?[selected]:data).map(c=>c.centre?.coordinates).filter(c=>Array.isArray(c)&&c.length===2&&c.every(Number.isFinite));
 if(!points.length){if(required)throw Error('Code postal introuvable pour ce rayon.');return {};}
 return {lon:points.reduce((s,c)=>s+c[0],0)/points.length,lat:points.reduce((s,c)=>s+c[1],0)/points.length};
}
export function normalize(action,b){
 if(action==='search'){
  const f=b.filters;
  if(!f||typeof f!=='object'||Array.isArray(f))invalid();
  const out={};
  for(const k of ['make','model','trim','engine','fuel','transmission','region','department','postal_code']){
   const v=text(f[k]);if(v)out[k]=v;
  }
  for(const [k,min,max,integral] of [
   ['year_min',1886,2100],['year_max',1886,2100],['price_min',0,10000000,false],['price_max',0,10000000,false],
   ['mileage_max',0,9000000],['power_min',1,2000],['radius',50,500],['page',1,10000]]){
   const v=numeric(f[k],min,max,integral);if(v!==undefined)out[k]=v;
  }
  if(out.year_min>out.year_max||out.price_min>out.price_max)invalid();
  if(out.postal_code&&!/^\d{5}$/.test(out.postal_code))invalid();
  if(out.radius&&(!out.postal_code||![50,100,200,500].includes(out.radius)))throw Error('Indiquez un code postal à 5 chiffres et un rayon valide.');
  for(const k of ['dealer_id','source_id'])if(f[k]){if(!uuid(f[k]))invalid();out[k]=f[k];}
  if(sorts.has(f.sort))out.sort=f.sort;
  if(statuses.has(f.status))out.status=f.status;
  out.favorite=f.favorite===true;
  return out;
 }
 if(action==='source_add'){
  const s=b.source;if(!s||typeof s!=='object'||Array.isArray(s))invalid();
  const out=Object.fromEntries(['name','brand','city','region','department','postal_code'].map(k=>[k,text(s[k],k==='name'?180:120)]));
  if(out.name.length<2||out.city.length<2||!out.brand||(out.postal_code&&!/^\d{5}$/.test(out.postal_code))
    ||(out.department&&!/^(?:\d{2,3}|2[AB])$/i.test(out.department)))invalid();
  try{return {...out,website:url(s.website),catalog_url:url(s.catalog_url)};}catch{throw Error('Indiquez deux liens HTTPS valides.');}
 }
 if(action==='dossiers')return {query:text(b.query,120)};
 if(action==='favorite'||action==='match'){
  if(!uuid(b.id))invalid();
  if(action==='favorite'){if(typeof b.enabled!=='boolean')invalid();return {id:b.id,enabled:b.enabled};}
 }
 if(action==='match'||action==='matches'){
  if(!uuid(b.dossier_id))invalid();return {id:b.id,dossier_id:b.dossier_id};
 }
 return {};
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('X-Robots-Tag','noindex');
 if(req.method!=='POST')return res.status(405).json({message:'Méthode interdite.'});
 try{
  const o=new URL(String(req.headers.origin||''));
  if(o.host!==req.headers.host||o.protocol!=='https:')return res.status(403).json({message:'Origine interdite.'});
 }catch{return res.status(403).json({message:'Origine interdite.'});}
 const token=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-admin='))?.slice(13);
 if(!token)return res.status(401).json({message:'Session administrateur requise.'});
 const b=req.body;
 if(!b||typeof b!=='object'||Array.isArray(b)||JSON.stringify(b).length>8000||!actions.has(b.action))return res.status(400).json({message:'Demande invalide.'});
 const env=process.env,url=env.SUPABASE_URL,key=env.SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)return res.status(503).json({message:'Base automobile momentanément indisponible.'});
 const rpc=async (a,p)=>fetch(url.replace(/\/$/,'')+'/rest/v1/rpc/meca_admin_vehicle_stock',{
  method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:JSON.stringify({a,p}),redirect:'error',signal:AbortSignal.timeout(9000)});
 try{
  let p;
  try{p=normalize(b.action,b);}catch(e){return res.status(400).json({message:e.message});}
  if((b.action==='search'&&p.radius)||(b.action==='source_add'&&p.postal_code)){
   // Revalidate the actual database admin before any request to the fixed official geocoding service.
   const auth=await rpc('authorize',{});
   if(!auth.ok)return res.status(auth.status===401?401:auth.status===403?403:503).json({message:'Administration réservée.'});
   try{
    p={...p,...await coordinates(p.postal_code,b.action==='source_add'?p.city:null,b.action==='search')};
   }catch(e){if(b.action==='search')return res.status(422).json({message:e.message});}
  }
  const r=await rpc(b.action,p);
  if(!r.ok){
   const code=r.status;
   return res.status(code===401||code===403?code:code===409?409:code>=500||code===404?503:400).json({
    message:code===401?'Session expirée.':code===403?'Administration réservée.':code===409?'Cette source est déjà référencée.':
     code===404||code>=500?'Base automobile momentanément indisponible.':'Vérifiez les critères ou le dossier sélectionné.'});
  }
  return res.status(200).json({result:await r.json()});
 }catch{return res.status(503).json({message:'Service automobile momentanément indisponible.'});}
}
