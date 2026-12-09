import {createHmac,randomUUID} from 'node:crypto';

const bucket='meca-inspection-prive';
const MAX_BYTES=3*1024*1024;
const MAX_REQUEST=MAX_BYTES+48*1024;
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const formats={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',pdf:'application/pdf'};
const typeExt={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'};
const limits=new Map;
const paris=new Intl.DateTimeFormat('fr-CA',{timeZone:'Europe/Paris',day:'2-digit',month:'2-digit',year:'numeric'});
const clean=(value,max=120)=>typeof value==='string'?value.trim().normalize('NFC').replace(/[\x00-\x1f\x7f]+/g,' ').slice(0,max):'';
const stop=(status,message)=>Object.assign(Error(message),{status,publicMessage:message});
const sameOrigin=req=>{try{return new URL(req.headers.origin).host===req.headers.host}catch{return false}};
const first=x=>Array.isArray(x)?x[0]:null;
const required={first_name:70,last_name:70,email:254,vehicle_type:60,brand:120,model:120,city:100,country:100,preferred_date:10,phone:30};
const other={trim:120,engine:120,year:4,mileage:8,vin:32,listing_url:1500,seller_type:60,postal:18,alternate_date:10,time_slot:120,criteria:2200,notes:2400};
const isoDate=s=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s);return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s};
export function inspectionRecord(form,key,now=new Date()){
 if(form.get('website')||form.get('consent')!=='1'||!UUID.test(String(form.get('submission_id')||'')))throw stop(400,'Vérifiez le formulaire et confirmez la transmission de votre demande.');
 const fields={};
 for(const [name,max] of Object.entries({...required,...other})){
  const value=form.get(name);
  if(form.getAll(name).length>1||value!==null&&(typeof value!=='string'||value.trim().length>max))throw stop(400,'Vérifiez la longueur des champs du formulaire.');
  fields[name]=clean(value,max);
 }
 if(Object.keys(required).some(n=>!fields[n]))throw stop(400,'Renseignez vos coordonnées (dont le téléphone), le véhicule, le lieu et la date souhaitée.');
 const email=fields.email.toLowerCase(),phone=fields.phone.replace(/[ ().-]/g,'');
 if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)||!/^\+?[0-9]{8,15}$/.test(phone))
  throw stop(400,'Vérifiez votre adresse e-mail et votre numéro de téléphone.');
 if(/^(france|fr)$/i.test(fields.country)&&!/^\d{5}$/.test(fields.postal))throw stop(400,'Indiquez le code postal français à cinq chiffres.');
 const today=paris.format(now);
 const latest=paris.format(new Date(+now+365*86400000));
 if(![fields.preferred_date,...(fields.alternate_date?[fields.alternate_date]:[])].every(d=>isoDate(d)&&today<=d&&d<=latest))
  throw stop(400,'Choisissez une date à partir d’aujourd’hui et dans l’année à venir.');
 if(fields.year&&(!/^\d{4}$/.test(fields.year)||Number(fields.year)<1880||Number(fields.year)>now.getUTCFullYear()+1)||
    fields.mileage&&!/^\d{1,8}$/.test(fields.mileage))throw stop(400,'Vérifiez l’année et le kilométrage.');
 if(fields.vin){
  fields.vin=fields.vin.toUpperCase().replace(/[- ]/g,'');
  if(!/^[A-Z0-9]{4,24}$/.test(fields.vin))throw stop(400,'Vérifiez le VIN ou le numéro de châssis.');
 }
 if(fields.listing_url){
  try{const u=new URL(fields.listing_url);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error();fields.listing_url=u.href}
  catch{throw stop(400,'Indiquez un lien HTTP ou HTTPS valide vers l’annonce.')}
 }
 const nonce=String(form.get('submission_id')).toLowerCase();
 const digest=createHmac('sha256',key).update(JSON.stringify(['inspection-preachat-v1',nonce,email])).digest('hex');
 const id=digest.slice(0,8)+'-'+digest.slice(8,12)+'-4'+digest.slice(13,16)+'-a'+digest.slice(17,20)+'-'+digest.slice(20,32);
 delete fields.email;delete fields.phone;
 return {id,reference:'INSP-'+digest.slice(0,12).toUpperCase(),email,contact:fields.first_name+' '+fields.last_name,telephone:phone,
  details:{...fields,_meca_intake_kind:'inspection',part:'Inspection de pré-achat',vehicleType:fields.vehicle_type,_meca_inspection_notice_at:now.toISOString()}};
}
const jpg=Buffer.from([255,216,255]),png=Buffer.from([137,80,78,71,13,10,26,10]);
export async function inspectionFiles(form){
 const files=form.getAll('files');
 if(files.length>8)throw stop(413,'Vous pouvez ajouter jusqu’à 8 pièces jointes.');
 let size=0;
 return Promise.all(files.map(async file=>{
  if(typeof file==='string'||!file?.size)throw stop(400,'Un fichier joint est vide ou invalide.');
  size+=file.size;if(size>MAX_BYTES)throw stop(413,'Les fichiers doivent peser 3 Mo au total maximum.');
  const name=String(file.name||'').normalize('NFC').replace(/[^\p{L}\p{M}\p{N} _.,()\-]/gu,'_').trim();
  const ext=name.split('.').pop().toLowerCase();
  const type=Object.hasOwn(formats,ext)?formats[ext]:null;
  if(!name||name.length>120||!type||file.type&&file.type!=='application/octet-stream'&&file.type!==type)throw stop(400,'Joignez uniquement des fichiers JPG, PNG, WebP ou PDF.');
  const data=Buffer.from(await file.arrayBuffer());
  const valid=type==='application/pdf'?data.subarray(0,5).toString()==='%PDF-'&&data.subarray(-1024).includes('%%EOF'):
   type==='image/jpeg'?data.length>4&&data.subarray(0,3).equals(jpg)&&data.readUInt16BE(data.length-2)===0xffd9:
   type==='image/png'?data.length>=45&&data.subarray(0,8).equals(png)&&data.subarray(-8,-4).toString()==='IEND':
   data.length>=16&&data.subarray(0,4).toString()==='RIFF'&&data.subarray(8,12).toString()==='WEBP'&&data.readUInt32LE(4)===data.length-8;
  if(!valid)throw stop(400,'Le contenu du fichier « '+name+' » ne correspond pas à son format.');
  return {id:randomUUID(),name,type,size:data.length,data};
 }));
}

export async function parseInspectionForm(req){
 const contentType=String(req.headers['content-type']||'');
 if(!/^multipart\/form-data\s*;/i.test(contentType)||contentType.length>255)throw stop(415,'Utilisez le formulaire d’inspection pour transmettre la demande.');
 if(Number(req.headers['content-length']||0)>MAX_REQUEST)throw stop(413,'Les fichiers doivent peser 3 Mo au total maximum.');
 const chunks=[];let total=0;
 // Vercel can provide the raw body or an IncomingMessage that has not been read.
 if(Buffer.isBuffer(req.rawBody)){chunks.push(req.rawBody);total=req.rawBody.length;}
 else for await(const chunk of req){const bytes=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);total+=bytes.length;if(total>MAX_REQUEST)throw stop(413,'Demande trop volumineuse.');chunks.push(bytes);}
 if(total>MAX_REQUEST)throw stop(413,'Demande trop volumineuse.');
 try{return await new Response(Buffer.concat(chunks,total),{headers:{'Content-Type':contentType}}).formData()}
 catch{throw stop(400,'Demande illisible. Rechargez le formulaire et réessayez.')}
}
function service(base,key,fetcher){
 const root=base.replace(/\/$/,'');
 return async(path,{method='GET',body,type='application/json',headers={}}={})=>{
  const r=await fetcher(root+path,{method,headers:{apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{}),'Content-Type':type,...headers},
   body,signal:AbortSignal.timeout(9000)});
  if(!r.ok)throw Object.assign(Error('Inspection storage/database status '+r.status),{code:r.status});
  return r;
 };
}
const makePath=(id,file)=>id+'/'+file.id+'.'+typeExt[file.type];
export async function saveInspection(form,{base,key,fetcher=fetch}){
 const row=inspectionRecord(form,key);
 const api=service(base,key,fetcher);
 const find=async()=>first(await (await api('/rest/v1/meca_demandes_unitaires?select=reference&id=eq.'+row.id+'&limit=1')).json());
 const existing=await find();
 if(existing)return {ok:true,reference:existing.reference};
 const files=await inspectionFiles(form);
 const objectPath='/storage/v1/object/'+bucket;
 const uploaded=[];
 let receipt,attempted=false;
 try{
  const uploads=await Promise.allSettled(files.map(async file=>{
   const path=makePath(row.id,file);
   uploaded.push(path);
   await api(objectPath+'/'+path,{method:'POST',type:file.type,body:file.data,headers:{'x-upsert':'false','cache-control':'private, max-age=0'}});
  }));
  const failed=uploads.find(result=>result.status==='rejected');
  if(failed)throw failed.reason;
  attempted=true;
  const r=await api('/rest/v1/rpc/meca_service_recevoir_inspection',{method:'POST',body:JSON.stringify({p_dossier:row,
   p_files:files.map(({id,name,type,size})=>({id,name,type,size}))})});
  receipt=await r.json();
 }catch(error){
  if(attempted){
   // Verify the record before removing files if the commit response was lost.
   const saved=await find().catch(()=>undefined);
   if(saved)return {ok:true,reference:saved.reference};
   if(saved===undefined)throw error;
  }
  if(uploaded.length)await api(objectPath,{method:'DELETE',body:JSON.stringify({prefixes:uploaded})}).catch(()=>{});
  throw error;
 }
 if(!receipt?.ok)throw Error('Inspection receipt missing');
 if(receipt.created===false&&uploaded.length)await api(objectPath,{method:'DELETE',body:JSON.stringify({prefixes:uploaded})}).catch(()=>{});
 return {ok:true,reference:receipt.reference};
}
export async function adminInspectionFiles(body,{base,key,fetcher=fetch}){
 const id=String(body.id||''),fileId=String(body.fileId||'');
 const download=body.action==='admin-inspection-file';
 if(!UUID.test(id)||download&&!UUID.test(fileId))throw stop(400,'Dossier ou document invalide.');
 const api=service(base,key,fetcher);
 const rows=await (await api('/rest/v1/rpc/meca_service_fichiers_inspection',{method:'POST',body:JSON.stringify({p_dossier:id,p_file:download?fileId:null})})).json();
 if(!download)return {files:rows.map(({id,name,type,size})=>({id,name,type,size}))};
 const file=first(rows);
 if(!file||!typeExt[file.type])throw stop(404,'Document introuvable.');
 const root=new URL(base);
 const path='/object/sign/'+bucket+'/'+makePath(id,file);
 const result=await (await api('/storage/v1'+path,{method:'POST',body:JSON.stringify({expiresIn:120})})).json();
 if(!result.signedURL?.startsWith(path+'?token='))throw Error('Inspection download link unavailable');
 const url=new URL('/storage/v1'+result.signedURL,root);
 if(url.origin!==root.origin||url.protocol!=='https:')throw Error('Inspection download origin mismatch');
 url.searchParams.set('download',file.name);
 return {url:url.href};
}
export default async function handleInspection(req,res){
 res.setHeader('Cache-Control','private, no-store');
 if(req.method!=='POST')return res.status(405).json({message:'Méthode non autorisée.'});
 if(!sameOrigin(req))return res.status(403).json({message:'Origine non autorisée.'});
 const base=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!base||!key)return res.status(503).json({message:'Formulaire momentanément indisponible.'});
 const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim().slice(0,80);
 const now=Date.now();
 for(const [k,v] of limits)if(now-v.start>600000)limits.delete(k);
 const entry=limits.get(ip)||{start:now,count:0};
 if(entry.count>=6||limits.size>=5000)return res.status(429).json({message:'Trop de tentatives. Réessayez dans quelques minutes.'});
 entry.count++;limits.set(ip,entry);
 try{return res.status(201).json(await saveInspection(await parseInspectionForm(req),{base,key}));}
 catch(error){
  if(error.publicMessage)return res.status(error.status).json({message:error.publicMessage});
  console.error('Inspection intake: réception non confirmée',error.code||error.name);
  return res.status(503).json({message:'La réception n’a pas pu être confirmée. Réessayez sans quitter le formulaire.'});
 }
}
