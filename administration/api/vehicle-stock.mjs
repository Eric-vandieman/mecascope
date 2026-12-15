export const config={maxDuration:30};
const actions=new Set(['overview','search','source_add','favorite','dossiers','match','matches','sync','marketplace_search']);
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
 if(action==='marketplace_search'){
  const f=b.filters;
  if(!f||typeof f!=='object'||Array.isArray(f))invalid();
  const query=[text(f.make,70),text(f.model,80)].filter(Boolean).join(' ');
  const postal_code=text(f.postal_code,5);
  const radius=numeric(f.radius,50,500);
  const price_min=numeric(f.price_min,0,10000000,false);
  const price_max=numeric(f.price_max,0,10000000,false);
  const year_min=numeric(f.year_min,1886,2100);
  const year_max=numeric(f.year_max,1886,2100);
  if(year_min>year_max)invalid();
  const cursor=b.cursor===undefined?'':b.cursor;
  if(typeof cursor!=='string'||cursor.length>3000)invalid();
  if(!query||!/^\d{5}$/.test(postal_code)||![50,100,200,500].includes(radius)||price_min>price_max)
   throw Error('Indiquez une marque ou un modèle, un code postal et un rayon valide.');
  return {query,postal_code,radius,price_min,price_max,year_min,year_max,cursor};
 }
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
  if(b.action==='marketplace_search'){
   const auth=await rpc('authorize',{});
   if(!auth.ok)return res.status(auth.status===401?401:auth.status===403?403:503).json({message:'Administration réservée.'});
   const apiKey=env.SOCIALAPIS_API_KEY;
   if(!apiKey)return res.status(503).json({message:'Clé SocialAPIs absente de cet environnement.'});
   if(env.MECASCOPE_MARKETPLACE_ENABLED!=='true')return res.status(503).json({message:'Connecteur en attente de validation et activation.'});
   let point;
   try{point=await coordinates(p.postal_code,null,true);}catch(e){return res.status(422).json({message:e.message});}
   const upstream=new URL('https://api.socialapis.io/facebook/marketplace/search');
   const params={query:p.query,filter_location_latitude:point.lat,filter_location_longitude:point.lon,filter_radius_km:p.radius,filter_price_lower_bound:p.price_min===undefined?undefined:Math.ceil(p.price_min),filter_price_upper_bound:p.price_max===undefined?undefined:Math.floor(p.price_max),end_cursor:p.cursor||undefined};
   for(const [k,v] of Object.entries(params))if(v!==undefined)upstream.searchParams.set(k,String(v));
   let response;
   try{response=await fetch(upstream,{headers:{'x-api-token':apiKey,Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(14000)});}
   catch{return res.status(502).json({message:'SocialAPIs ne répond pas.'});}
   if(!response.ok)return res.status(response.status===429?429:502).json({message:response.status===429?'Quota ou limite SocialAPIs atteint.':response.status===401||response.status===403?'Clé refusée ou accès non autorisé par SocialAPIs.':'Recherche SocialAPIs indisponible ('+response.status+').'});
   let payload;
   try{payload=await response.json();}catch{return res.status(502).json({message:'Réponse SocialAPIs illisible.'});}
   const items=payload?.data?.items??payload?.data?.listings;
   if(payload?.success===false||!Array.isArray(items))return res.status(502).json({message:'Format de réponse SocialAPIs non reconnu.'});
   const seen=new Set(),rows=[];
   for(const item of items.slice(0,100)){
    if(!item||item.is_sold===true||item.is_pending===true||item.is_live===false||item.is_available===false)continue;
    const rawId=item.id??item.listing_id;
    if(typeof rawId!=='string'&&!Number.isSafeInteger(rawId))continue;
    const listingId=String(rawId??'');
    if(!/^\d{5,30}$/.test(listingId)||seen.has(listingId))continue;
    const title=text(item.marketplace_listing_title??item.title,200);
    if(!title)continue;
    const priceText=text(item.listing_price?.formatted_amount,80);
    const rawPrice=item.listing_price?.amount;
    const priceValue=typeof rawPrice==='string'||typeof rawPrice==='number'?Number(rawPrice):NaN;
    const price=Number.isFinite(priceValue)&&String(rawPrice).trim()!==''&&priceValue>0?priceValue:null;
    const currency=text(item.listing_price?.currency??item.listing_price?.currency_code,10).toUpperCase();
    if(currency&&currency!=='EUR'||/[$£]/.test(priceText))continue;
    if(price!==null&&(p.price_min!==undefined&&price<p.price_min||p.price_max!==undefined&&price>p.price_max))continue;
    const city=text(item.location?.reverse_geocode?.city??item.location,120);
    const country=text(item.location?.reverse_geocode?.country_code,10).toUpperCase();
    if(country&&!['FR','FRA'].includes(country))continue;
    const normalized=title.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
    const tokens=p.query.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().split(/\s+/).filter(Boolean);
    const modelMatch=tokens.length===1?normalized.includes(tokens[0]):tokens.slice(1).every(t=>normalized.includes(t));
    // Keep model matches even if the title omits the make; ambiguous results stay unverified.
    if(!modelMatch)continue;
    const titleYear=title.match(/^\s*((?:19|20)\d{2})\b/)?.[1];
    if(titleYear&&(p.year_min!==undefined&&Number(titleYear)<p.year_min||p.year_max!==undefined&&Number(titleYear)>p.year_max))continue;
    seen.add(listingId);
    rows.push({id:listingId,title,price:priceText||(price===null?'':String(price)),city,listing_url:'https://www.facebook.com/marketplace/item/'+listingId,source:'Facebook Marketplace',status:'review'});
   }
   const pi=payload.data?.page_info;
   const next=pi?.end_cursor??payload.data?.next_cursor??payload.next_cursor;
   const next_cursor=typeof next==='string'&&next.length<=3000&&next!==p.cursor&&pi?.has_next!==false?next:'';
   const rawCredits=payload.meta?.creditsRemaining;
   const credits_remaining=typeof rawCredits==='number'&&Number.isSafeInteger(rawCredits)&&rawCredits>=0?rawCredits:null;
   return res.status(200).json({result:{rows,next_cursor,has_more:!!next_cursor,credits_remaining,checked_at:new Date().toISOString()}});
  }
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
