import {isParticular,isOwner,ownerCookies} from './owner-session.mjs';
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {vehicleQuote} from './ordre-mission.mjs';
const web='https://xn--mcascope-b1a.fr';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const hex=/^[a-f0-9]{64}$/i;
const tokenPattern=/^([0-9a-f-]{36})\.([0-9a-f]{64})$/i;
const privatePath='meca_vehicle_access_tickets';
const h=s=>createHash('sha256').update(s).digest('hex');
const eligible=d=>vehicleQuote(d)&&d.mode_paiement==='paiement_direct'&&d.devis_decision==='accepte'&&d.devis_total_personnalise_centimes===7900&&
 !!d.initial_paid_at&&/^cs_live_[a-z0-9_]+$/i.test(d.initial_session||'')&&!d.supprime_admin_le&&!d.details?._meca_devis_rembourse_le&&
 /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(d.email||'');
const claimToString=(d,t,secret)=>createHmac('sha256',secret).update(JSON.stringify(['meca-vehicle-access-v1',t.nonce,d.id,d.initial_session,d.email.toLowerCase(),t.expires_at])).digest('hex');
const settings=()=>({base:String(process.env.SUPABASE_URL||'').replace(/\/$/,''),admin:process.env.SUPABASE_SERVICE_ROLE_KEY,pub:process.env.SUPABASE_PUBLISHABLE_KEY,secret:process.env.STRIPE_WEBHOOK_SECRET});
const headers=(key,token)=>({apikey:key,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'});
async function request(url,opts){
 const r=await fetch(url,{...opts,signal:AbortSignal.timeout(10500),redirect:'error'});
 const data=await r.json().catch(()=>null);
 if(!r.ok)throw Object.assign(Error('Requête d’accès indisponible'),{status:r.status,payload:data});
 return data;
}
const service=c=>headers(c.admin,c.admin.startsWith('eyJ')?c.admin:'');
const db=(c,path,opts={})=>request(c.base+'/rest/v1/'+path,{...opts,headers:{...service(c),...opts.headers}});
const q=(c,path,body)=>db(c,path,{method:'POST',body:JSON.stringify(body)});
const modify=(c,path,body)=>db(c,path,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(body)});
const dossierFields='id,reference,email,telephone,details,initial_paid_at,initial_session,particulier_id,devis_decision,devis_total_personnalise_centimes,mode_paiement,supprime_admin_le';
const dossierBy=async(c,field,val)=>(await db(c,'meca_demandes_unitaires?'+field+'=eq.'+encodeURIComponent(val)+'&select='+dossierFields+'&limit=1'))?.[0];
export const vehicleReturnPath=token=>'/acces-vehicule.html#paiement='+encodeURIComponent(token);
const refreshName='__Host-meca-vehicule-refresh';
const buildCookie=(name,token,age)=>name+'='+encodeURIComponent(token||'')+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const accessName='__Host-mecascope-particulier';
export const vehicleRefreshCookie=(token,age)=>buildCookie(refreshName,token,age);
const readCookie=(req,name)=>{try{return decodeURIComponent(String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||'')}catch{return ''}};
const infoCookies=data=>[buildCookie(accessName,data.access_token,Math.max(1,Math.min(Number(data.expires_in)||3600,3600))),vehicleRefreshCookie(data.refresh_token,2592000)];
const readUser=(c,token)=>token?request(c.base+'/auth/v1/user',{headers:headers(c.pub,token)}).catch(()=>null):null;
const sameUser=(d,u)=>u?.id&&u.email_confirmed_at&&isParticular(u)&&u.email?.toLowerCase()===d.email?.toLowerCase()&&(!d.particulier_id||d.particulier_id===u.id);

export async function refreshVehicleLogin(req,res){
 const c=settings(), refresh=readCookie(req,refreshName);
 if(!refresh||refresh.length>4096||!c.base||!c.pub)return null;
 try{
  const verified=await request(c.base+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:headers(c.pub),body:JSON.stringify({refresh_token:refresh})});
  const u=await readUser(c,verified.access_token);
  if(!u?.email_confirmed_at||!isParticular(u)||!verified.refresh_token)return null;
  res.setHeader('Set-Cookie',isOwner(u)?ownerCookies(verified):infoCookies(verified));return {token:verified.access_token,user:u};
 }catch{return null;}
}

// Runs after Stripe's paid state is verified. DB provides a stable nonce for
// retries and bounds resends; this token is never returned to the buyer page.
export async function sendVehicleAccountInvite(dossierId,{resend=false}={}){
 const c=settings();
 if(!c.base||!c.admin||!c.secret||!process.env.RESEND_API_KEY)throw Error('Accès véhicule indisponible');
 const d=await dossierBy(c,'id',dossierId);
 if(!eligible(d))return {ready:false};
 const t=await q(c,'rpc/meca_service_vehicle_access_ticket',{p_dossier:d.id,p_resend:resend});
 if(!t?.nonce||t.sent_at||t.consumed_at)return {ready:true,sent:Boolean(t?.sent_at)};
 const token=t.nonce+'.'+claimToString(d,t,c.secret);
 const link=web+'/acces-vehicule.html#ouvrir='+token;
 const key='meca-vehicle-access-'+t.nonce;
 await request('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':key},
  body:JSON.stringify({from:'Mécascope <contact@xn--mcascope-b1a.fr>',to:[d.email],subject:'Mécascope · Ouvrez votre espace client',
   text:'Votre paiement a été confirmé. Retrouvez votre recherche, vos échanges et vos documents dans votre espace Mécascope. Ce lien personnel est valable 24 heures et utilisable une seule fois : '+link,
   html:'<div style="font:16px Arial;max-width:560px;margin:20px auto;color:#222"><h2>Mécascope · Votre espace client</h2><p>Votre paiement de démarrage a été confirmé. Retrouvez votre recherche et les échanges du dossier en ouvrant votre espace.</p><p><a style="display:inline-block;background:#ed932d;color:#181818;padding:12px 16px;border-radius:7px;text-decoration:none;font-weight:bold" href="'+link+'">Ouvrir mon espace Mécascope</a></p><p>Ce lien personnel est à usage unique et valable 24 heures. Ne le transférez pas.</p></div>'})});
 await modify(c,privatePath+'?nonce=eq.'+t.nonce+'&sent_at=is.null',{sent_at:new Date().toISOString()});
 return {ready:true,sent:true};
}

async function authForDossier(c,d){
 // The signed mailbox-only ticket, not the quote or Stripe redirect, is the
 // entitlement to authenticate. No address or dossier can be supplied here by the browser.
 const m=d.details||{};
 const info=await request(c.base+'/auth/v1/admin/generate_link',{method:'POST',headers:service(c),body:JSON.stringify({
  type:'magiclink',email:d.email,redirect_to:web+'/mon-espace.html',
  data:{profil:'particulier',prenom:String(m.firstName||'').slice(0,80),nom:String(m.lastName||'').slice(0,80),telephone:String(d.telephone||'').slice(0,25)}})});
 const meta=info?.user?.user_metadata??info?.user_metadata;
 const accountId=info?.user?.id??info?.id;
 if(meta?.profil&&meta.profil!=='particulier'||(d.particulier_id&&accountId&&accountId!==d.particulier_id))throw Error('Compte non admissible');
 const hash=info?.properties?.hashed_token??info?.hashed_token;
 if(typeof hash!=='string'||!/^[a-zA-Z0-9_-]{20,256}$/.test(hash))throw Error('Jeton non disponible');
 const data=await request(c.base+'/auth/v1/verify',{method:'POST',headers:headers(c.pub),body:JSON.stringify({type:'magiclink',token_hash:hash})});
 const user=await readUser(c,data?.access_token);
 if(!sameUser(d,user)||!data.refresh_token)throw Error('Le type de compte ne permet pas l’ouverture de cet espace.');
 return {data,user};
}

export async function vehicleAccessHandler(req,res){
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Robots-Tag','noindex');
 if(req.method!=='POST')return res.status(405).json({message:'Méthode refusée.'});
 try{const o=new URL(req.headers.origin);if(o.protocol!=='https:'||o.host!==req.headers.host)throw Error();}catch{return res.status(403).json({message:'Origine refusée.'});}
 const c=settings(),b=req.body||{};
 if(!c.base||!c.secret||!c.admin||!c.pub)return res.status(503).json({message:'Espace client indisponible.'});
 try{
  if(b.action==='vehicle-return'||b.action==='vehicle-resend'){
   if(!hex.test(b.quote||''))return res.status(404).json({message:'Lien d’accès incorrect.'});
   const d=await dossierBy(c,'jeton_hash',h(b.quote));
   if(!d||!vehicleQuote(d))return res.status(404).json({message:'Lien d’accès incorrect.'});
   if(!eligible(d))return res.json({ready:false});
   const user=await readUser(c,readCookie(req,accessName));
   if(sameUser(d,user))return res.json({ready:true,authenticated:true});
   const ticket=(await db(c,privatePath+'?dossier_id=eq.'+d.id+'&select=sent_at&limit=1'))?.[0];
   if(b.action==='vehicle-resend'){const result=await sendVehicleAccountInvite(d.id,{resend:true});return res.json(result);}
   return res.json({ready:true,sent:Boolean(ticket?.sent_at)});
  }
  if(b.action!=='vehicle-redeem')return res.status(400).json({message:'Demande invalide.'});
  const parsed=tokenPattern.exec(b.ticket||'');
  if(!parsed||!uuid.test(parsed[1]))return res.status(400).json({message:'Lien incorrect ou expiré.'});
  const [nonce,digest]=parsed.slice(1);
  const t=(await db(c,privatePath+'?nonce=eq.'+nonce+'&select=*&limit=1'))?.[0];
  const bad=()=>res.status(400).json({message:'Lien expiré ou déjà utilisé. Rouvrez l’e-mail du devis pour demander un nouveau lien.'});
  if(!t||t.consumed_at||Date.parse(t.expires_at)<=Date.now())return bad();
  const d=await dossierBy(c,'id',t.dossier_id);
  if(!eligible(d)||!timingSafeEqual(Buffer.from(digest,'hex'),Buffer.from(claimToString(d,t,c.secret),'hex')))return bad();
  const lease=new Date().toISOString();
  const path=privatePath+'?nonce=eq.'+nonce+'&consumed_at=is.null';
  const lock=await modify(c,path+'&or=(redeem_lock.is.null,redeem_lock.lt.'+new Date(Date.now()-60000).toISOString()+')',{redeem_lock:lease});
  if(lock?.length!==1)return res.status(409).json({message:'Ce lien est déjà en cours d’ouverture.'});
  const held=path+'&redeem_lock=eq.'+encodeURIComponent(lease);
  try{
   const {data,user}=await authForDossier(c,d);
   if(!d.particulier_id){
    const changed=await modify(c,'meca_demandes_unitaires?id=eq.'+d.id+'&particulier_id=is.null&email=eq.'+encodeURIComponent(d.email)+'&initial_session=eq.'+encodeURIComponent(d.initial_session),{particulier_id:user.id});
    if(!changed?.length&&!sameUser(await dossierBy(c,'id',d.id),user))throw Error('Rattachement non confirmé');
   }
   const spent=await modify(c,held,{consumed_at:new Date().toISOString(),redeem_lock:null});
   if(spent?.length!==1)throw Error('Ouverture non confirmée');
   res.setHeader('Set-Cookie',infoCookies(data));
   return res.json({authenticated:true});
  }catch(e){await modify(c,held,{redeem_lock:null}).catch(()=>{});throw e;}
 }catch{return res.status(503).json({message:'L’accès est momentanément indisponible. Réessayez ou contactez Mécascope.'});}
}
