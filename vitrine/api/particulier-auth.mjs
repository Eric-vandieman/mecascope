import {isOwner,isParticular,ownerCookies,clearOwnerCookies,hasOwnerSession,refreshOwner} from '../lib/owner-session.mjs';
import {makeHandler as makePrestigeHandler,prestigeCron,prestigeDemoCron,prestigeDiscoveryCron,prestigePublicMarket} from '../lib/prestige.mjs';
import prestigeAdminAuth from '../lib/prestige-admin-auth.mjs';
const prestigeManage=makePrestigeHandler(true),prestigeMember=makePrestigeHandler(false);
import {vehicleAccessHandler,refreshVehicleLogin,vehicleRefreshCookie} from '../lib/vehicle-account.mjs';
import {measureAuto} from '../lib/auto-measurement.mjs';
import openAIProbe from '../lib/openai-web-probe.mjs';
import pieceAlertsHandler from '../lib/piece-alerts.mjs';
import {validateAutoContact} from '../lib/auto-contact.mjs';
import {createHash,createHmac,randomBytes} from 'node:crypto';
import rechercheAutonomeHandler from '../lib/recherche-autonome-task.mjs';
import passiveHandler from '../lib/passif-api.mjs';
// API d'authentification pour les comptes particuliers Mécascope.
// Utilise uniquement la clé publiable Supabase côté serveur ; aucun secret n'est exposé.
const cookieName='__Host-mecascope-particulier';
const cookie=(token,maxAge)=>cookieName+'='+encodeURIComponent(token||'')+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+maxAge;
const readCookie=(header)=>{const name=cookieName+'=';const part=String(header||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(name));if(!part)return null;try{return decodeURIComponent(part.slice(name.length))}catch{return null}};
const norm=(v,max)=>typeof v==='string'&&v.length<=max?v.trim():null;

const clientPushCookieName='__Host-mecascope-particulier';
const clientPushGetCookie=header=>{const p=String(header||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(clientPushCookieName+'='));if(!p)return '';try{return decodeURIComponent(p.slice(clientPushCookieName.length+1))}catch{return ''}};
const clientPushValidOrigin=req=>{try{return new URL(req.headers.origin).host===req.headers.host}catch{return false}};
const clientPushEndpointAllowed=endpoint=>{try{const url=new URL(endpoint);return url.protocol==='https:'&&(/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com)$/.test(url.hostname)||/\.push\.apple\.com$/.test(url.hostname))}catch{return false}};
async function clientPush(req,res){
 res.setHeader('Cache-Control','private,no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({message:'Méthode non autorisée'});
 if(req.method==='POST'&&!clientPushValidOrigin(req))return res.status(403).json({message:'Origine non autorisée'});
 const base=String(process.env.SUPABASE_URL||'').replace(/\/$/,'');
 const pub=process.env.SUPABASE_PUBLISHABLE_KEY,admin=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!base||!pub||!admin)return res.status(503).json({message:'Notifications indisponibles'});
 const access=clientPushGetCookie(req.headers.cookie);
 if(!access)return res.status(401).json({message:'Connectez-vous à votre compte Mécascope'});
 try{
  const response=await fetch(base+'/auth/v1/user',{headers:{apikey:pub,Authorization:'Bearer '+access},signal:AbortSignal.timeout(10000)});
  if(!response.ok)return res.status(401).json({message:'Session expirée'});
  const user=await response.json();
  if(!user.id||!user.email_confirmed_at||!isParticular(user))return res.status(403).json({message:'Compte particulier confirmé requis'});
  const headers={apikey:admin,...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{}),'Content-Type':'application/json'};
  const action=req.method==='GET'?'config':req.body?.action==='push-subscribe'?'subscribe':req.body?.action==='push-unsubscribe'?'unsubscribe':req.body?.action==='push-status'?'status':null;
  const path=base+'/rest/v1/meca_client_push_subscriptions';
  if(action==='config'){
   const r=await fetch(path+'?utilisateur=eq.'+encodeURIComponent(user.id)+'&prestige=eq.false&actif=eq.true&select=id&limit=10',{headers,signal:AbortSignal.timeout(9000)});
   if(!r.ok)throw Error('Abonnement indisponible');
   const rows=await r.json();
   return res.status(200).json({publicKey:process.env.MECA_CLIENT_VAPID_PUBLIC||null,subscriptions:rows.length});
  }
  if(action==='status'){
   const endpoint=req.body?.endpoint;
   if(typeof endpoint!=='string'||endpoint.length>1900||!clientPushEndpointAllowed(endpoint))
    return res.status(400).json({message:'Abonnement invalide'});
   const r=await fetch(path+'?utilisateur=eq.'+encodeURIComponent(user.id)+'&endpoint=eq.'+encodeURIComponent(endpoint)+'&prestige=eq.false&actif=eq.true&select=id&limit=1',
    {headers,signal:AbortSignal.timeout(9000)});
   if(!r.ok)throw Error('Abonnement indisponible');
   return res.status(200).json({active:(await r.json()).length===1});
  }
  if(action==='subscribe'){
   const s=req.body?.subscription||{},keys=s.keys||{};
   if(typeof s.endpoint!=='string'||s.endpoint.length>1900||!clientPushEndpointAllowed(s.endpoint)||
     typeof keys.p256dh!=='string'||!/^[A-Za-z0-9_-]{50,200}$/.test(keys.p256dh)||
     typeof keys.auth!=='string'||!/^[A-Za-z0-9_-]{12,200}$/.test(keys.auth))
     return res.status(400).json({message:'Abonnement Push invalide'});
   // Evite qu'un ancien appareil attribué à un autre compte reçoive ses notifications.
   const body={utilisateur:user.id,endpoint:s.endpoint,p256dh:keys.p256dh,auth_secret:keys.auth,actif:true,prestige:false,actualise_le:new Date().toISOString()};
   const r=await fetch(path+'?on_conflict=endpoint',{method:'POST',headers:{...headers,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
   if(!r.ok)throw Error('Abonnement impossible');
   return res.status(200).json({active:true});
  }
  if(action==='unsubscribe'){
   const endpoint=req.body?.endpoint;
   if(typeof endpoint!=='string'||endpoint.length>1900||!clientPushEndpointAllowed(endpoint))return res.status(400).json({message:'Abonnement invalide'});
   const r=await fetch(path+'?utilisateur=eq.'+encodeURIComponent(user.id)+'&endpoint=eq.'+encodeURIComponent(endpoint)+'&prestige=eq.false',{method:'PATCH',headers:{...headers,Prefer:'return=minimal'},body:JSON.stringify({actif:false,actualise_le:new Date().toISOString()}),signal:AbortSignal.timeout(10000)});
   if(!r.ok)throw Error('Désactivation impossible');
   return res.status(200).json({active:false});
  }
  return res.status(400).json({message:'Action inconnue'});
 }catch(e){return res.status(503).json({message:'Service de notifications indisponible'})}
}


const guestRefreshCookieName='__Host-meca-auto-refresh';
const guestRefreshCookie=(token,maxAge)=>guestRefreshCookieName+'='+encodeURIComponent(token||'')+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+maxAge;
const guestRefreshRead=header=>{const p=String(header||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(guestRefreshCookieName+'='));if(!p)return '';try{return decodeURIComponent(p.slice(guestRefreshCookieName.length+1))}catch{return ''}};
const guestValidPhone=s=>typeof s==='string'&&s.length<=22&&/^[+0-9 ()-]{8,22}$/.test(s)&&s.replace(/\D/g,'').length>=9;
const guestCache=new Map();
async function ensureGuestToken(req,res,allowCreate){
 const base=String(process.env.SUPABASE_URL||'').replace(/\/$/,'');
 const key=process.env.SUPABASE_PUBLISHABLE_KEY;
 if(!base||!key)throw Error('Authentification visiteurs momentanément indisponible');
 const headers={apikey:key,'Content-Type':'application/json'};
 const token=readCookie(req.headers.cookie);
 if(token){
  const check=await fetch(base+'/auth/v1/user',{headers:{...headers,Authorization:'Bearer '+token},signal:AbortSignal.timeout(7000)}).catch(()=>null);
  if(check?.ok){const user=await check.json();return {user,token};}
 }
 const refresh=guestRefreshRead(req.headers.cookie);
 if(refresh){
  const call=await fetch(base+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers,body:JSON.stringify({refresh_token:refresh}),signal:AbortSignal.timeout(9000)}).catch(()=>null);
  const updated=call?.ok?await call.json().catch(()=>null):null;
  if(updated?.access_token&&updated?.refresh_token){
   res.setHeader('Set-Cookie',[cookie(updated.access_token,Math.max(300,Number(updated.expires_in||3600))),guestRefreshCookie(updated.refresh_token,60*60*24*30)]);
   return {user:updated.user,token:updated.access_token};
  }
 }
 if(!allowCreate)return null;
 const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
 const now=Date.now();const rec=guestCache.get(ip)||{start:now,count:0};
 if(now-rec.start>3600000){rec.start=now;rec.count=0}
 rec.count++;guestCache.set(ip,rec);
 if(guestCache.size>3500)for(const [key,value] of guestCache){if(now-value.start>3600000)guestCache.delete(key)}
 if(rec.count>8)throw Object.assign(Error('Trop de sessions de recherche créées depuis cette connexion. Réessayez ultérieurement.'),{status:429});
 const call=await fetch(base+'/auth/v1/signup',{method:'POST',headers,body:'{}',signal:AbortSignal.timeout(12000)}).catch(()=>null);
 const created=call?await call.json().catch(()=>({})):{};
 let signed=(call?.ok&&created.access_token&&created.refresh_token&&created.user?.is_anonymous)?created:null;
 // Repli sécurisé si Anonymous sign-ins n'est pas activé dans Supabase :
 // identité purement technique côté serveur, jamais de compte client public, pas d'e-mail envoyé.
 if(!signed){
  const admin=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!admin)throw Object.assign(Error('Session visiteur indisponible. Aucun paiement effectué.'),{status:503});
  const email='visiteur-'+randomBytes(18).toString('hex')+'@sessions.mecascope.fr';
  const password=randomBytes(48).toString('base64url');
  const adminHeaders={apikey:admin,Authorization:'Bearer '+admin,'Content-Type':'application/json'};
  const create=await fetch(base+'/auth/v1/admin/users',{
    method:'POST',headers:adminHeaders,
    body:JSON.stringify({email,password,email_confirm:true,app_metadata:{meca_auto_guest:true}}),
    signal:AbortSignal.timeout(11000)
  }).catch(()=>null);
  const technical=create?.ok?await create.json().catch(()=>null):null;
  if(!technical?.id)throw Object.assign(Error('Session visiteur indisponible. Aucun paiement effectué.'),{status:503});
  const login=await fetch(base+'/auth/v1/token?grant_type=password',{
   method:'POST',headers,
   body:JSON.stringify({email,password}),signal:AbortSignal.timeout(11000)
  }).catch(()=>null);
  const authenticated=login?.ok?await login.json().catch(()=>null):null;
  if(!authenticated?.access_token||!authenticated?.refresh_token){
   await fetch(base+'/auth/v1/admin/users/'+encodeURIComponent(technical.id),{method:'DELETE',headers:adminHeaders,signal:AbortSignal.timeout(5000)}).catch(()=>null);
   throw Object.assign(Error('Session visiteur indisponible. Aucun paiement effectué.'),{status:503});
  }
  signed=authenticated;
 }
 res.setHeader('Set-Cookie',[cookie(signed.access_token,Math.max(300,Number(signed.expires_in||3600))),guestRefreshCookie(signed.refresh_token,60*60*24*30)]);
 return {user:signed.user,token:signed.access_token};
}
async function guestAutoInit(req,res){
 if(req.body?.apercuSansCoordonnees===true){
  try{
   const session=await ensureGuestToken(req,res,true);
   if(!session?.user?.id)throw Error('Session indisponible');
   await measureAuto(req,'session_prete');
   return res.status(200).json({session_visiteur:true,compte_requis:false,coordonnees_enregistrees:false});
  }catch(e){
   await measureAuto(req,'session_echec');
   return res.status(e.status||503).json({message:e.status===429?e.message:'Impossible de préparer l’aperçu gratuit. Aucun paiement lancé.'});
  }
 }
 const contact=validateAutoContact(req.body||{});
 if(contact.error)return res.status(400).json({message:contact.error});
 const {nom:name,email,telephone:phone}=contact;
 const marketing=req.body?.marketingConsent===true;
 let guest;
 try{guest=await ensureGuestToken(req,res,true)}catch(e){return res.status(e.status||503).json({message:e.message})}
 if(!guest?.user?.id)return res.status(503).json({message:'Session visiteur indisponible'});
 const base=String(process.env.SUPABASE_URL||'').replace(/\/$/,'');
 const admin=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!admin)return res.status(503).json({message:'Enregistrement des coordonnées temporairement indisponible'});
 const headers={apikey:admin,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal',...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})};
 const upsert=async(table,body,onConflict)=>{
  const response=await fetch(base+'/rest/v1/'+table+'?on_conflict='+encodeURIComponent(onConflict),{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(9000)});
  return response.ok;
 };
 // Les contacts sont conservés pour le suivi du service, indépendamment de l'opt-in facultatif.
 const contactEmail=email;
 const saved=await upsert('meca_contacts_manuels',{email:contactEmail,nom:name,prenom:'',telephone:phone,modifie_le:new Date().toISOString()},'email');
 if(!saved)return res.status(503).json({message:'Impossible d’enregistrer les coordonnées de suivi. Aucun lancement effectué.'});
 const visitorSaved=await upsert('meca_auto_visiteurs',{utilisateur:guest.user.id,email:contactEmail,nom:name,telephone:phone,consentement_marketing:marketing,modifie_le:new Date().toISOString()},'utilisateur');
 if(!visitorSaved)return res.status(503).json({message:'Impossible de relier cette recherche au contact. Aucun lancement effectué.'});
 if(marketing){
  const consent=await upsert('meca_auto_consentements_marketing',{email,consentement_email_sms:true,preuve_consentement_texte:'J’accepte de recevoir par e-mail les informations, nouveautés et offres promotionnelles de Mécascope (case facultative non précochée). Aucun consentement SMS présumé.',origine:'demande_humaine_mecascope_2_0',consentement_le:new Date().toISOString(),modifie_le:new Date().toISOString()},'email');
  if(!consent)return res.status(503).json({message:'Impossible d’enregistrer le choix marketing, veuillez réessayer.'});
 }
 return res.status(200).json({session_visiteur:true,compte_requis:false,coordonnees_enregistrees:true});
}

export default async function handler(req,res){
  if(req.query?.prestige==='public-market')return prestigePublicMarket(req,res);
  if(req.query?.prestige==='discovery-cron')return prestigeDiscoveryCron(req,res);
  if(req.query?.prestige==='demo-cron')return prestigeDemoCron(req,res);
  if(req.query?.prestige==='cron')return prestigeCron(req,res);
  if(req.query?.prestige==='admin-auth')return prestigeAdminAuth(req,res);
  if(req.query?.prestige==='manage')return prestigeManage(req,res);
  if(['member','member-admin'].includes(req.query?.prestige))return prestigeMember(req,res);
  if(['piece-alert','piece-alert-cron'].includes(req.query?.action))return pieceAlertsHandler(req,res);
  if(req.query?.action==='passif')return passiveHandler(req,res);
  if(req.query?.action==='openai-probe')return openAIProbe(req,res);
  if(req.query?.action==='vehicle-access')return vehicleAccessHandler(req,res);
  res.setHeader('Cache-Control','no-store, max-age=0');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  if(!['GET','POST'].includes(req.method))return res.status(405).json({message:'Méthode non autorisée.'});
  // Les requêtes serveur admin portent un JWT validé par la RPC du dossier dans le moteur.
  const internalAdminEngine=req.method==='POST'&&req.query?.action==='recherche-auto'&&['admin-engine-search','admin-form-search'].includes(req.body?.action)&&/^Bearer \S+$/i.test(String(req.headers.authorization||''));
  if(req.method==='POST'&&!internalAdminEngine){
    const origin=req.headers.origin,host=req.headers.host;
    if(!origin||!host){return res.status(403).json({message:'Origine non autorisée.'})}
    try{if(new URL(origin).host!==host)return res.status(403).json({message:'Origine non autorisée.'})}
    catch{return res.status(403).json({message:'Origine non autorisée.'})}
  }
  if(req.method==='POST'&&req.query?.action==='invite-auto')return guestAutoInit(req,res);
  if(req.method==='POST'&&req.query?.action==='recherche-auto'){
   if(['admin-engine-search','admin-form-search'].includes(req.body?.action))return rechercheAutonomeHandler(req,res);
   try{
    const session=await ensureGuestToken(req,res,false);
    if(session?.token&&session.token!==readCookie(req.headers.cookie)){
      req.headers.cookie=String(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>!x.startsWith(cookieName+'=')).join('; ')+'; '+cookieName+'='+encodeURIComponent(session.token);
    }
   }catch{}
   return rechercheAutonomeHandler(req,res);
  }
  if((req.method==='GET'&&req.query?.action==='push-config')||(req.method==='POST'&&['push-subscribe','push-unsubscribe','push-status'].includes(req.body?.action)))return clientPush(req,res);
  const url=process.env.SUPABASE_URL, key=process.env.SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key)return res.status(503).json({message:'Le service de comptes est momentanément indisponible.'});
  const base=url.replace(/\/$/,'')+'/auth/v1/';
  const headers={apikey:key,'Content-Type':'application/json'};
  try{
    if(req.method==='GET'){
      const token=readCookie(req.headers.cookie);
      const result=token?await fetch(base+'user',{headers:{...headers,Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)}):null;
      const user=result?.ok?await result.json():(await refreshOwner(req,res))?.user||(await refreshVehicleLogin(req,res))?.user;
      if(!user){if(token)res.setHeader('Set-Cookie',cookie('',0));return res.status(401).json({message:token?'Session expirée.':'Non connecté.'});}
      const m=user.user_metadata||{};
      if(!isParticular(user))return res.status(403).json({message:'Ce compte ne correspond pas à un espace particulier.'});
      // Les demandes payées déposées sans compte sont automatiquement rattachées
      // UNIQUEMENT après confirmation de la propriété de la même adresse e-mail.
      if(user.id&&user.email&&user.email_confirmed_at&&process.env.SUPABASE_SERVICE_ROLE_KEY){
        const adminKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
        const adminHeaders={apikey:adminKey,...(adminKey.startsWith('eyJ')?{Authorization:'Bearer '+adminKey}:{}),'Content-Type':'application/json',Prefer:'return=minimal'};
        const paidMatch='&initial_paid_at=not.is.null&particulier_id=is.null&email=eq.'+encodeURIComponent(String(user.email).toLowerCase());
        const attach=await fetch(url+'/rest/v1/meca_demandes_unitaires?'+paidMatch.slice(1),{
          method:'PATCH',headers:adminHeaders,body:JSON.stringify({particulier_id:user.id}),signal:AbortSignal.timeout(12000)
        }).catch(()=>null);
        if(!attach?.ok && req.query?.action==='dossiers')
          return res.status(503).json({message:'Rattachement de votre mission payée momentanément indisponible. Réessayez.'});
      }
      if(req.query?.action==='factures'){
        if(!user.email_confirmed_at)return res.status(403).json({message:'Confirmez votre adresse e-mail.'});
        const admin=process.env.SUPABASE_SERVICE_ROLE_KEY,stripeKey=process.env.STRIPE_SECRET_KEY;
        if(!admin||!stripeKey)return res.status(503).json({message:'Service de facturation indisponible.'});
        const list=await fetch(url+'/rest/v1/meca_demandes_unitaires?particulier_id=eq.'+encodeURIComponent(user.id)+'&select=reference,offre,initial_session,solde_session,initial_paid_at,solde_paid_at&order=cree_le.desc&limit=100',{headers:{apikey:admin,...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})},signal:AbortSignal.timeout(10000)});
        if(!list.ok)return res.status(503).json({message:'Historique indisponible.'});
        const dossiers=await list.json();const entries=[];
        for(const d of dossiers){
         for(const [stage,sid,paidAt] of [['initial',d.initial_session,d.initial_paid_at],['solde',d.solde_session,d.solde_paid_at]]){
          if(!paidAt||!/^cs_live_[a-zA-Z0-9_]+$/.test(String(sid||'')))continue;
          entries.push({dossier:d.reference,stage,session:sid,date:paidAt});
         }
        }
        const invoices=(await Promise.all(entries.slice(0,20).map(async entry=>{
         try{
          const response=await fetch('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(entry.session)+'?expand%5B%5D=invoice',{headers:{Authorization:'Bearer '+stripeKey},signal:AbortSignal.timeout(6000)});
          if(!response.ok)return null;
          const session=await response.json();
          if(!session.livemode||session.payment_status!=='paid'||session.status!=='complete'||session.metadata?.service!=='mecascope_unitaire'||session.metadata?.stage!==entry.stage)return null;
          const invoice=session.invoice&&typeof session.invoice==='object'?session.invoice:null;
          return {reference:entry.dossier,etape:entry.stage,date:entry.date,montant_centimes:session.amount_total||0,numero:invoice?.number||null,pdf:invoice?.invoice_pdf||null,lien:invoice?.hosted_invoice_url||null};
         }catch{return null}
        }))).filter(Boolean);
        return res.status(200).json({factures:invoices,limite:entries.length>20});
      }
      if(req.query?.action==='dossiers'){
        if(!user.email_confirmed_at)return res.status(403).json({message:'Validez votre adresse e-mail pour consulter vos dossiers.'});
        const admin=process.env.SUPABASE_SERVICE_ROLE_KEY,secret=process.env.STRIPE_WEBHOOK_SECRET;
        if(!admin)return res.status(503).json({message:'Suivi des dossiers indisponible'});
        const records=await fetch(url+'/rest/v1/meca_demandes_unitaires?particulier_id=eq.'+encodeURIComponent(user.id)+'&select=id,reference,statut,offre,details,cree_le,initial_paid_at,solde_paid_at,jeton_hash,devis_version,devis_decision&order=cree_le.desc&limit=100',{
          headers:{apikey:admin,...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})},signal:AbortSignal.timeout(12000)});
        if(!records.ok)return res.status(503).json({message:'Impossible de récupérer vos demandes.'});
        const rows=await records.json();
        const dossiers=rows.map(d=>{
          let missionUrl=null;
          const stage=['devis_envoye','acompte_paye','echec'].includes(d.statut)?'devis_envoye':['reussite','solde_paye'].includes(d.statut)?'reussite':null;
          if(stage&&secret&&d.jeton_hash){
            const t=createHmac('sha256',secret).update('meca-unitaire-v1:'+d.id+':'+stage+((d.devis_version||1)>1?':revision:'+d.devis_version:'')).digest('hex');
            if(createHash('sha256').update(t).digest('hex')===d.jeton_hash)missionUrl='/mission.html?t='+t;
          }
          return {reference:d.reference,statut:d.statut,offre:d.offre,details:d.details,cree_le:d.cree_le,paiement_initial_confirme:!!d.initial_paid_at,solde_confirme:!!d.solde_paid_at,missionUrl,vehicleQuotePdf:d.initial_paid_at&&d.details?._meca_intake_kind==='vehicle'&&d.details?._meca_devis_interactif===true&&d.devis_decision==='accepte'?'/api/unitaire?action=vehicle-accepted-quote&dossier='+encodeURIComponent(d.id):null,retractationVehicule:!!missionUrl&&d.details?._meca_intake_kind==='vehicle'&&d.details?._meca_devis_interactif===true&&d.devis_decision==='accepte'};
        });
        return res.status(200).json({dossiers});
      }
      return res.status(200).json({email:user.email||null,prenom:m.prenom||(isOwner(user)?'Eric':''),nom:m.nom||'',telephone:m.telephone||'',authenticated:true});
    }
    const {action}=req.body||{};
    if(action==='logout'){res.setHeader('Set-Cookie',hasOwnerSession(req)?clearOwnerCookies():[cookie('',0),vehicleRefreshCookie('',0)]);return res.status(200).json({message:'Déconnexion effectuée.'})}
    if(action==='claim'){
      const accessToken=readCookie(req.headers.cookie),missionToken=String(req.body?.missionToken||'').trim();
      if(!accessToken)return res.status(401).json({message:'Connectez-vous à votre compte particulier.'});
      if(!/^[a-f0-9]{64}$/i.test(missionToken))return res.status(400).json({message:'Saisissez le lien personnel de mission reçu par e-mail.'});
      const vr=await fetch(base+'user',{headers:{...headers,Authorization:'Bearer '+accessToken},signal:AbortSignal.timeout(10000)});
      if(!vr.ok)return res.status(401).json({message:'Session expirée.'});
      const user=await vr.json();
      if(!user.email_confirmed_at||!isParticular(user))return res.status(403).json({message:'Compte particulier confirmé requis.'});
      const admin=process.env.SUPABASE_SERVICE_ROLE_KEY;
      if(!admin)return res.status(503).json({message:'Rattachement indisponible'});
      const dbHeaders={apikey:admin,...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{}),'Content-Type':'application/json'};
      const digest=createHash('sha256').update(missionToken).digest('hex');
      const found=await fetch(url+'/rest/v1/meca_demandes_unitaires?jeton_hash=eq.'+digest+'&select=id,email,particulier_id&limit=1',{headers:dbHeaders,signal:AbortSignal.timeout(10000)});
      if(!found.ok)return res.status(503).json({message:'Recherche du dossier indisponible'});
      const d=(await found.json())[0];
      if(!d||String(d.email||'').toLowerCase()!==String(user.email||'').toLowerCase())return res.status(403).json({message:'Ce dossier ne correspond pas à votre compte.'});
      if(d.particulier_id&&d.particulier_id!==user.id)return res.status(409).json({message:'Ce dossier est déjà rattaché à un autre compte.'});
      if(!d.particulier_id){
        const update=await fetch(url+'/rest/v1/meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&particulier_id=is.null',{
          method:'PATCH',headers:{...dbHeaders,Prefer:'return=representation'},body:JSON.stringify({particulier_id:user.id}),signal:AbortSignal.timeout(10000)});
        if(!update.ok||(await update.json()).length!==1)return res.status(409).json({message:'Dossier déjà rattaché, actualisez la page.'});
      }
      return res.status(200).json({message:'Votre dossier est maintenant visible dans Mes demandes.'});
    }

    if(action==='verify-email-token'){
      const hash=typeof req.body.token_hash==='string'?req.body.token_hash:'';
      if(!/^[a-zA-Z0-9_-]{20,256}$/.test(hash))return res.status(400).json({message:'Lien de confirmation invalide.'});
      const verification=await fetch(base+'verify',{method:'POST',headers,body:JSON.stringify({token_hash:hash,type:'email'}),signal:AbortSignal.timeout(12000)});
      const data=await verification.json().catch(()=>({}));
      if(!verification.ok||!data.access_token)return res.status(400).json({message:'Lien expiré ou déjà utilisé. Demandez un nouveau lien de confirmation.'});
      const authenticated=await fetch(base+'user',{headers:{...headers,Authorization:'Bearer '+data.access_token},signal:AbortSignal.timeout(10000)});
      if(!authenticated.ok)return res.status(401).json({message:'Impossible de confirmer la session.'});
      const user=await authenticated.json();
      if(!isParticular(user)||!user.email_confirmed_at)
        return res.status(403).json({message:'Cette confirmation ne concerne pas un compte particulier.'});
      res.setHeader('Set-Cookie',[cookie(data.access_token,Math.max(1,Math.min(Number(data.expires_in)||3600,3600))),vehicleRefreshCookie(data.refresh_token||'',data.refresh_token?2592000:0)]);
      return res.status(200).json({authenticated:true,prestigeProject:user.user_metadata?.prestige_project||null,message:'Adresse confirmée. Votre tableau de bord s’ouvre.'});
    }
    if(action==='resume-confirmed'){
      const token=typeof req.body.access_token==='string'&&req.body.access_token.length<4096?req.body.access_token:'';
      if(!token)return res.status(400).json({message:'Jeton de confirmation manquant.'});
      const verification=await fetch(base+'user',{headers:{...headers,Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
      if(!verification.ok)return res.status(401).json({message:'Lien de confirmation invalide ou expiré.'});
      const user=await verification.json();
      if(!isParticular(user)||!user.email_confirmed_at)
        return res.status(403).json({message:'Ce lien ne correspond pas à un compte particulier confirmé.'});
      const age=Math.max(1,Math.min(Number(req.body.expires_in)||3600,3600));
      res.setHeader('Set-Cookie',cookie(token,age));
      return res.status(200).json({authenticated:true,prestigeProject:user.user_metadata?.prestige_project||null,message:'Adresse confirmée et compte particulier connecté.'});
    }
    if(action==='resend'){
      const address=norm(req.body.email,254)?.toLowerCase();
      if(!address||!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(address))
        return res.status(400).json({message:'Renseignez une adresse e-mail valide.'});
      const redirect='https://xn--mcascope-b1a.fr/confirmation.html?espace=particulier';
      const result=await fetch(base+'resend?redirect_to='+encodeURIComponent(redirect),{method:'POST',headers,body:JSON.stringify({type:'signup',email:address}),signal:AbortSignal.timeout(12000)});
      if(result.status===429)return res.status(429).json({message:'Le service d’envoi limite actuellement les confirmations. Réessayez plus tard. Le domaine doit être connecté au SMTP Mécascope pour lever cette limite.'});
      if(!result.ok){
        const problem=await result.json().catch(()=>({}));
        const code=String(problem.code||'');
        return res.status(503).json({message:code==='email_address_not_authorized'?'L’expéditeur Supabase ne permet pas d’envoyer vers cette adresse. Activez le SMTP Mécascope.':'Impossible de renvoyer la confirmation pour le moment. Vérifiez l’envoi SMTP Supabase.'});
      }
      return res.status(200).json({message:'Si cette adresse possède un compte en attente de validation, un nouveau lien de confirmation a été demandé. Vérifiez aussi vos courriers indésirables.'});
    }
    if(!['login','signup'].includes(action))return res.status(400).json({message:'Demande invalide.'});
    const email=norm(req.body.email,254)?.toLowerCase();
    const password=req.body.password;
    if(!email||!email.includes('@')||typeof password!=='string'||password.length<8||password.length>256)
      return res.status(400).json({message:'Vérifiez votre adresse e-mail et votre mot de passe (8 caractères minimum).'});
    if(action==='signup'){
      const prenom=norm(req.body.prenom,80),nom=norm(req.body.nom,80),telephone=norm(req.body.telephone,22);
      if(!prenom||!nom||!telephone||!/^[+0-9 ()-]{8,22}$/.test(telephone)||telephone.replace(/\D/g,'').length<9||req.body.legalAccepted!==true||req.body.legalVersion!=='2026-11-24')
        return res.status(400).json({message:'Complétez vos informations et acceptez les conditions applicables.'});
      const payload={email,password,data:{prenom,nom,telephone,profil:'particulier',prestige_project:['home','achat','vente','privilege','concierge','recherche','offmarket'].includes(req.body.prestigeProject)?req.body.prestigeProject:null,mecascope_legal_version:'2026-11-24',mecascope_legal_accepted_at:new Date().toISOString(),mecascope_marketing_opt_in:req.body.marketingOptIn===true,mecascope_push_opt_in:req.body.pushOptIn===true}};
      const response=await fetch(base+'signup?redirect_to='+encodeURIComponent('https://xn--mcascope-b1a.fr/confirmation.html?espace=particulier'),{method:'POST',headers,body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)});
      if(!response.ok){
        const error=await response.json().catch(()=>({}));
        if(response.status===429)return res.status(429).json({message:'Le service de confirmation a atteint sa limite d’e-mails. L’inscription n’a pas pu être finalisée : réessayez plus tard.'});
        if(error.code==='email_address_not_authorized')return res.status(503).json({message:'Supabase refuse d’envoyer à cette adresse. Le SMTP personnalisé Mécascope doit être activé.'});
        return res.status(400).json({message:'Inscription impossible pour le moment. Vérifiez votre adresse ou réessayez.'});
      }
      const result=await response.json();
      if(result.access_token){res.setHeader('Set-Cookie',[cookie(result.access_token,Math.min(Number(result.expires_in)||3600,3600)),vehicleRefreshCookie(result.refresh_token||'',result.refresh_token?2592000:0)]);return res.status(200).json({authenticated:true,message:'Votre compte particulier a été créé.'})}
      return res.status(200).json({authenticated:false,message:'Si un e-mail de confirmation peut être envoyé à cette adresse, vous le recevrez pour activer votre compte. Si rien n’arrive, utilisez « Renvoyer la confirmation » ci-dessous.',canResend:true});
    }
    const response=await fetch(base+'token?grant_type=password',{method:'POST',headers,body:JSON.stringify({email,password}),signal:AbortSignal.timeout(12000)});
    if(!response.ok)return res.status(401).json({message:'Identifiants incorrects ou adresse e-mail non confirmée.'});
    const result=await response.json();
    if(!result.access_token)return res.status(401).json({message:'Connexion impossible.'});
    const ur=await fetch(base+'user',{headers:{...headers,Authorization:'Bearer '+result.access_token},signal:AbortSignal.timeout(10000)});
    if(!ur.ok)return res.status(401).json({message:'Session non vérifiée.'});
    const user=await ur.json();
    if(!isParticular(user))return res.status(403).json({message:'Ce compte est professionnel. Utilisez l’Espace Pro.'});
    res.setHeader('Set-Cookie',isOwner(user)&&result.refresh_token?ownerCookies(result):[...(hasOwnerSession(req)?clearOwnerCookies():[]),cookie(result.access_token,Math.min(Number(result.expires_in)||3600,3600)),vehicleRefreshCookie(result.refresh_token||'',result.refresh_token?2592000:0)]);
    return res.status(200).json({authenticated:true,message:'Connexion réussie.'});
  }catch{return res.status(503).json({message:'Le service est momentanément indisponible. Réessayez.'})}
}

