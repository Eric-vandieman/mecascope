import {validateMessageFiles,uuidPattern} from '../lib/message-files.mjs';
import {sendProposalSms} from '../lib/ovh-sms.mjs';
import {prospecting} from '../lib/prospecting.mjs';

const siteApi='https://xn--mcascope-b1a.fr/api/unitaire';
async function sendResultSmsOnce(token,id){
 const action=async payload=>{
  const response=await fetch(siteApi,{
   method:'POST',headers:{Authorization:'Bearer '+token,Origin:'https://xn--mcascope-b1a.fr','Content-Type':'application/json'},
   body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});
  const info=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(info.message||'Suivi SMS indisponible ('+response.status+')');
  return info;
 };
 try{
  const claim=await action({action:'admin-sms-claim',id,smsType:'piece_trouvee'});
  if(!claim.claimed)return claim.status||'deja_traite';
  let status='echec',jobId='',error='';
  try{
   const result=await sendProposalSms(claim.telephone,'piece_trouvee',claim.message);
   status='envoye';jobId=result.jobId;
  }catch(e){
   error=String(e?.message||'Envoi SMS non confirmé').slice(0,250);
   if(/portable absent|portable.*invalide/.test(error))status='non_envoye';
  }
  try{await action({action:'admin-sms-complete',id,smsType:'piece_trouvee',status,jobId,error})}
  catch(e){console.error('Mécascope: suivi SMS résultat non confirmé',String(e?.message||e))}
  return status;
 }catch(e){console.error('Mécascope SMS résultat:',String(e?.message||e));return 'suivi_indisponible'}
}
const resultSmsMessage=status=>({
 envoye:' SMS pièce trouvée transmis à OVHcloud.',
 echec:' Attention : SMS pièce trouvée non confirmé.',
 non_envoye:' Aucun portable valide pour envoyer le SMS pièce trouvée.',
 en_attente:' SMS pièce trouvée déjà en cours.',
 suivi_indisponible:' Attention : suivi SMS pièce trouvée indisponible.',
 deja_traite:' SMS pièce trouvée déjà traité.'
}[status]||' SMS pièce trouvée déjà traité ('+status+').');

export default async function handler(req,res){
res.setHeader('Cache-Control','no-store');
if(req.method!=='POST')return res.status(405).end();
if(req.body?.action==='prospecting_cron')return prospecting(req,res);
try{if(new URL(req.headers.origin).host!==req.headers.host)return res.status(403).end()}catch{return res.status(403).end()}
const token=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-admin='))?.slice(13);
if(!token)return res.status(401).json({message:'Connexion requise'});
if(['prospecting_list','prospecting_status','prospecting_scan'].includes(req.body?.action))return prospecting(req,res,token);
if(['touran_watch_list','touran_watch_status','touran_watch_toggle'].includes(req.body?.action)){
 const b=req.body;
 const action={touran_watch_list:'list',touran_watch_status:'status',touran_watch_toggle:'toggle'}[b.action];
 if(action==='status'&&(!uuidPattern.test(String(b.id||''))||!['new','seen','ignored'].includes(b.status)))return res.status(400).json({message:'Annonce ou statut invalide.'});
 if(action==='toggle'&&!['active','paused'].includes(b.status))return res.status(400).json({message:'État de veille invalide.'});
 try{
  const result=await fetch(String(process.env.SUPABASE_URL||'').replace(/\/$/,'')+'/rest/v1/rpc/meca_touran_watch_admin',{method:'POST',headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({p_action:action,p_id:action==='status'?b.id:null,p_status:action==='list'?null:b.status}),signal:AbortSignal.timeout(10000)});
  if(!result.ok)return res.status([401,403].includes(result.status)?result.status:503).json({message:'Veille Touran indisponible ou accès refusé.'});
  return res.json(await result.json());
 }catch{return res.status(503).json({message:'Veille Touran temporairement indisponible.'});}
}
if(req.body?.action==='invoice_registry'){
 const b=req.body;
 if(!['list','count','seen'].includes(b.operation)||(b.id!=null&&!uuidPattern.test(String(b.id)))
  ||(b.operation==='seen'&&!b.id))return res.status(400).json({message:'Demande de facturation invalide.'});
 try{
  const args={p_operation:b.operation,p_id:b.id||null,p_page:Math.min(100000,Math.max(1,Math.trunc(Number(b.page)||1))),
   p_recherche:String(b.search||'').trim().slice(0,120),p_statut:['paid','open'].includes(b.status)?b.status:'tous'};
  const r=await fetch(process.env.SUPABASE_URL+'/rest/v1/rpc/meca_admin_registre_factures',{
   method:'POST',headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
  if(r.status===401||r.status===403)return res.status(r.status).json({message:'Accès à la facturation réservé à l’administration.'});
  if(!r.ok)return res.status(503).json({message:'Registre des factures momentanément indisponible.'});
  return res.json(await r.json());
 }catch{return res.status(503).json({message:'Registre des factures momentanément indisponible.'});}
}
if(req.body?.action==='review_publication'){
 const {id,operation}=req.body;
 if(!uuidPattern.test(String(id||''))||!['preview','publish','unpublish'].includes(operation))return res.status(400).json({message:'Action d’avis non valide.'});
 try{
  const result=await fetch(process.env.SUPABASE_URL+'/rest/v1/rpc/meca_admin_publication_avis',{
   method:'POST',headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({p_id:id,p_operation:operation}),signal:AbortSignal.timeout(8000)});
  if(!result.ok)return res.status([401,403].includes(result.status)?403:503).json({message:'Publication de l’avis indisponible.'});
  return res.status(200).json(await result.json());
 }catch{return res.status(503).json({message:'Publication de l’avis indisponible.'});}
}

if(['dossier_criteria','dossier_contact_preferences'].includes(req.body?.action)){
 const b=req.body;
 const saving=Object.hasOwn(b,'data');
 if(!uuidPattern.test(String(b.id||''))||!['unit','pro','passive'].includes(b.scope)||
    (saving&&(!b.data||typeof b.data!=='object'||Array.isArray(b.data)||!Number.isSafeInteger(b.version)||b.version<0||b.version>=2147483647||Buffer.byteLength(JSON.stringify(b.data))>24000)))
  return res.status(400).json({message:'Dossier ou compléments invalides.'});
 try{
  const rpc=b.action==='dossier_contact_preferences'?'meca_admin_preferences_dossier':'meca_admin_complements_criteres';
  const result=await fetch(process.env.SUPABASE_URL+'/rest/v1/rpc/'+rpc,{
   method:'POST',headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({p_id:b.id,p_scope:b.scope,p_data:saving?b.data:null,p_version:saving?b.version:null}),signal:AbortSignal.timeout(12000)
  });
  const reply=await result.json().catch(()=>({}));
  if(result.ok)return res.status(200).json(reply);
  if(reply.code==='40001')return res.status(409).json({message:'Compléments modifiés ailleurs. Copie tes changements, puis actualise la page.'});
  if(reply.code==='P0002')return res.status(404).json({message:'Dossier introuvable.'});
  if(reply.code==='22023')return res.status(400).json({message:
   b.action==='dossier_contact_preferences'&&typeof reply.message==='string'&&reply.message.length<180?reply.message:'Un champ est invalide ou trop long.'});
  return res.status(result.status===401||result.status===403?result.status:503).json({message:'Impossible de charger ou d’enregistrer les compléments.'});
 }catch{return res.status(503).json({message:'Service indisponible. Réessaie sans fermer le formulaire.'});}
}
if(req.body?.action==='google_search'){
 // Mesures réelles GSC uniquement, accès réservé aux administrateurs validés par Supabase.
 try{
  const permission=await fetch(process.env.SUPABASE_URL+'/rest/v1/rpc/meca_admin_reporting',{
   method:'POST',headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:'{}',signal:AbortSignal.timeout(10000)
  });
  if(!permission.ok)return res.status(403).json({message:'Session administrateur expirée ou accès refusé.'});
 }catch{return res.status(503).json({message:'Impossible de vérifier la session administrateur.'})}
 const clientId=String(process.env.GSC_CLIENT_ID||'').trim(),clientSecret=String(process.env.GSC_CLIENT_SECRET||'').trim(),refreshToken=String(process.env.GSC_REFRESH_TOKEN||'').trim();
 const property=process.env.GSC_SITE_URL||'sc-domain:xn--mcascope-b1a.fr';
 if(!clientId||!clientSecret||!refreshToken)return res.status(200).json({configured:false,property,periods:{},diagnostic:'Les identifiants OAuth Google sont absents de l’environnement de production Vercel.'});
 if(!clientId.endsWith('.apps.googleusercontent.com'))return res.status(200).json({configured:false,property,periods:{},diagnostic:'GSC_CLIENT_ID n’a pas le format d’un identifiant client OAuth Google. Vérifiez le champ Vercel.'});
 try{
  const auth=await fetch('https://oauth2.googleapis.com/token',{
   method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
   body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,refresh_token:refreshToken,grant_type:'refresh_token'}),
   signal:AbortSignal.timeout(10000)
  });
  const authData=await auth.json().catch(()=>({}));
  if(!auth.ok||!authData.access_token){
   const code=String(authData.error||'').slice(0,60);
   const detail=code==='invalid_grant'?'Le jeton Google est expiré ou révoqué. Il faut renouveler l’autorisation OAuth (attention au mode Test de Google Cloud).':
    code==='invalid_client'?'Identifiants client OAuth Google incorrects ou non reconnus.':
    'Google a refusé la connexion OAuth'+(code?' ('+code+')':'')+'.';
   return res.status(502).json({stage:'oauth',message:detail});
  }
  // Vérifier explicitement les propriétés visibles pour distinguer site sans impressions et mauvais accès.
  const sitesResponse=await fetch('https://www.googleapis.com/webmasters/v3/sites',{
   headers:{Authorization:'Bearer '+authData.access_token},signal:AbortSignal.timeout(10000)
  });
  if(!sitesResponse.ok)return res.status(502).json({stage:'property',message:'Connexion Google obtenue, mais la liste des propriétés Search Console a été refusée (HTTP '+sitesResponse.status+').'});
  const sitesData=await sitesResponse.json().catch(()=>({}));
  const sites=Array.isArray(sitesData.siteEntry)?sitesData.siteEntry:[];
  // Google peut retourner un domaine internationalisé en Unicode ou en punycode.
  const normalizeSite=value=>{
   const raw=String(value||'').trim();
   if(raw.startsWith('sc-domain:')){
    try{return 'sc-domain:'+new URL('https://'+raw.slice(10)).hostname.replace(/\.$/,'').toLowerCase()}catch{return raw.toLowerCase()}
   }
   try{const u=new URL(raw);return u.protocol+'//'+u.hostname.toLowerCase()+u.pathname.replace(/\/$/,'')+'/'}catch{return raw.toLowerCase()}
  };
  const entry=sites.find(x=>normalizeSite(x.siteUrl)===normalizeSite(property)&&x.permissionLevel!=='siteUnverifiedUser');
  const matched=!!entry;
  const googleProperty=entry?.siteUrl||property;
  if(!matched){
   return res.status(200).json({configured:true,property,authorized:false,periods:{},
    diagnostic:'Le compte Google connecté ne possède pas l’accès vérifié à cette propriété Search Console. Vérifiez le compte OAuth et la propriété Domaine.'});
  }
  const dateStr=d=>{const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d);const val=type=>parts.find(p=>p.type===type)?.value;return val('year')+'-'+val('month')+'-'+val('day')};
  const localToday=dateStr(new Date());
  const shift=days=>{const [y,m,d]=localToday.split('-').map(Number);return dateStr(new Date(Date.UTC(y,m-1,d+days,12)))};
  const periods={today:[localToday,localToday],30:[shift(-29),localToday],60:[shift(-59),localToday],90:[shift(-89),localToday],all:['2026-11-25',localToday]};
  const entries=await Promise.all(Object.entries(periods).map(async([key,[startDate,endDate]])=>{
   try{
    const query=await fetch('https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(googleProperty)+'/searchAnalytics/query',{
     method:'POST',headers:{Authorization:'Bearer '+authData.access_token,'Content-Type':'application/json'},
     body:JSON.stringify({startDate,endDate,dimensions:[],type:'web',aggregationType:'byProperty',dataState:'all',rowLimit:1}),
     signal:AbortSignal.timeout(12000)
    });
    if(!query.ok)return [key,{available:false,error:'Requête Google refusée (HTTP '+query.status+')',startDate,endDate}];
    const data=await query.json();
    const row=Array.isArray(data.rows)?data.rows[0]:null;
    return [key,{available:true,hasRows:!!row,startDate,endDate,clicks:row?.clicks||0,impressions:row?.impressions||0,ctr:row?.ctr||0,position:row?.position||0}];
   }catch(error){return [key,{available:false,error:String(error?.name==='TimeoutError'?'Délai dépassé':'Connexion Google indisponible'),startDate,endDate}]}
  }));
  const mapped=Object.fromEntries(entries);
  const ok=Object.values(mapped).filter(x=>x.available).length;
  return res.status(200).json({configured:true,authorized:true,property:googleProperty,periods:mapped,
   diagnostic:ok===0?'Les requêtes de performance ont toutes échoué. Vérifiez leurs messages dans les périodes.':
    Object.values(mapped).some(x=>x.hasRows)?'Données Google récupérées.':'Connexion Google vérifiée : aucune impression ni aucun clic renvoyé pour les périodes interrogées.',
   checkedAt:new Date().toISOString()});
 }catch(error){return res.status(502).json({stage:'connection',message:'Google Search Console indisponible : '+String(error?.name==='TimeoutError'?'délai dépassé':error?.message||'connexion impossible').slice(0,150)})}
}

if(req.body?.action==='vehicle_catalog'){
 const type=String(req.body.type||''),catalogAction=String(req.body.catalogAction||''),make=String(req.body.make||'');
 if(!['automobile','moto','scooter','quad','agricole','collection'].includes(type)||!['makes','models'].includes(catalogAction)||make.length>150)
  return res.status(400).json({message:'Choix de véhicule invalide'});
 const qs=new URLSearchParams({type,action:catalogAction,catalogue:'global-20261127-vehiclesdb-v3'});
 if(catalogAction==='models')qs.set('make',make);
 try{
   const r=await fetch('https://xn--mcascope-b1a.fr/api/vehicle-catalog?'+qs.toString(),{signal:AbortSignal.timeout(16000)});
   const result=await r.json().catch(()=>({items:[]}));
   if(!r.ok)return res.status(r.status).json({items:[],message:'Catalogue momentanément indisponible, utilisez la saisie libre'});
   return res.status(200).json({items:Array.isArray(result.items)?result.items.slice(0,15000):[],manualEntryAllowed:true});
 }catch{return res.status(503).json({items:[],message:'Catalogue momentanément indisponible, utilisez la saisie libre'})}
}
if(req.body?.action==='sms_templates'){
 const b=req.body||{},payload={action:'admin-sms-templates',mode:b.mode||'list'};
 if(payload.mode==='save'){
  payload.smsType=b.smsType;
  payload.message=b.message;
 }
 try{
  const response=await fetch('https://xn--mcascope-b1a.fr/api/unitaire',{
   method:'POST',headers:{Authorization:'Bearer '+token,Origin:'https://xn--mcascope-b1a.fr','Content-Type':'application/json'},
   body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)
  });
  return res.status(response.status).json(await response.json().catch(()=>({message:'Réponse SMS indisponible'})));
 }catch{return res.status(503).json({message:'Impossible de charger ou enregistrer les modèles SMS.'})}
}
if(req.body?.action==='finance_stripe'){
 try{
  const response=await fetch('https://xn--mcascope-b1a.fr/api/unitaire',{
   method:'POST',headers:{Authorization:'Bearer '+token,Origin:'https://xn--mcascope-b1a.fr','Content-Type':'application/json'},
   body:JSON.stringify({action:'admin-finances'}),signal:AbortSignal.timeout(25000)
  });
  return res.status(response.status).json(await response.json().catch(()=>({message:'Statistiques Stripe indisponibles'})));
 }catch{return res.status(503).json({message:'Rapprochement Stripe impossible'})}
}
if(req.body?.action==='email_tracking'){
 const id=String(req.body?.id||'');
 if(!/^[0-9a-f-]{36}$/i.test(id))return res.status(400).json({message:'Dossier invalide'});
 try{
  const response=await fetch(siteApi,{method:'POST',headers:{Authorization:'Bearer '+token,Origin:'https://xn--mcascope-b1a.fr','Content-Type':'application/json'},body:JSON.stringify({action:'admin-email-tracking',id}),signal:AbortSignal.timeout(12000)});
  return res.status(response.status).json(await response.json().catch(()=>({message:'Suivi e-mail momentanément indisponible'})));
 }catch{return res.status(503).json({message:'Impossible de vérifier la livraison auprès de Resend'})}
}
if(req.body?.action==='question_tracking'){
 const id=String(req.body?.id||'');
 if(!/^[a-f0-9-]{36}$/i.test(id))return res.status(400).json({message:'Dossier invalide'});
 try{
  const result=await fetch('https://xn--mcascope-b1a.fr/api/unitaire',{
   method:'POST',headers:{Authorization:'Bearer '+token,Origin:'https://xn--mcascope-b1a.fr','Content-Type':'application/json'},
   body:JSON.stringify({action:'admin-question-tracking',id}),signal:AbortSignal.timeout(16000)});
  return res.status(result.status).json(await result.json().catch(()=>({message:'Suivi de question indisponible'})));
 }catch{return res.status(503).json({message:'Impossible de récupérer le suivi du message'})}
}
if(req.body?.action==='question_photos'){
 const id=String(req.body?.id||'');
 if(!/^[a-f0-9-]{36}$/i.test(id))return res.status(400).json({message:'Dossier invalide'});
 try{
  const result=await fetch('https://xn--mcascope-b1a.fr/api/unitaire',{
   method:'POST',headers:{Authorization:'Bearer '+token,Origin:'https://xn--mcascope-b1a.fr','Content-Type':'application/json'},
   body:JSON.stringify({action:'admin-question-photos',id}),signal:AbortSignal.timeout(20000)});
  return res.status(result.status).json(await result.json().catch(()=>({message:'Photos indisponibles'})));
 }catch{return res.status(503).json({message:'Impossible de récupérer les photos du dossier'})}
}
if(['inspection_files','inspection_file'].includes(req.body?.action)){
 const {action,id,fileId}=req.body;
 if(!uuidPattern.test(String(id||''))||action==='inspection_file'&&!uuidPattern.test(String(fileId||'')))return res.status(400).json({message:'Dossier ou document invalide.'});
 try{
  const result=await fetch(siteApi,{method:'POST',
   headers:{Authorization:'Bearer '+token,Origin:'https://xn--mcascope-b1a.fr','Content-Type':'application/json'},
   body:JSON.stringify({action:action==='inspection_file'?'admin-inspection-file':'admin-inspection-files',id,fileId}),signal:AbortSignal.timeout(21000)});
  return res.status(result.status).json(await result.json().catch(()=>({message:'Documents indisponibles.'})));
 }catch{return res.status(503).json({message:'Documents temporairement indisponibles.'})}
}
if(req.body?.action==='save_client_intake'){
 const input=req.body.input,prospectId=req.body.prospectId;
 if(prospectId!==undefined&&!uuidPattern.test(String(prospectId||'')))return res.status(400).json({message:'Dossier prospect invalide.'});
 if(!input||typeof input!=='object'||Array.isArray(input)||JSON.stringify(input).length>13500)
  return res.status(400).json({message:'Formulaire non valide.'});
 try{
  const result=await fetch('https://xn--mcascope-b1a.fr/api/unitaire',{method:'POST',
   headers:{Authorization:'Bearer '+token,Origin:'https://xn--mcascope-b1a.fr','Content-Type':'application/json'},
   body:JSON.stringify({action:'admin-client-intake',input,...(prospectId?{prospectId}:{})}),signal:AbortSignal.timeout(19000)});
  return res.status(result.status).json(await result.json().catch(()=>({message:'Enregistrement indisponible.'})));
 }catch{return res.status(503).json({message:'Enregistrement non confirmé. Vous pouvez réessayer.'})}
}
const quoteAction={devis_telephone:'admin-devis-telephone',preview_mission:'admin-preview-mission',send_mission:'admin-send-mission',preview_quote:'admin-preview-quote',preview_questions:'admin-preview-questions',quote:'admin-quote',revise_quote:'admin-revise-quote',success:'admin-success',fail:'admin-fail'}[req.body?.action];
if(quoteAction){
 const b=req.body||{};
 if(!/^[0-9a-f-]{36}$/i.test(String(b.id||'')))return res.status(400).json({message:'Dossier invalide'});
 try{const r=await fetch('https://xn--mcascope-b1a.fr/api/unitaire',{
  method:'POST',headers:{Authorization:'Bearer '+token,Origin:'https://xn--mcascope-b1a.fr','Content-Type':'application/json'},
  body:JSON.stringify({action:quoteAction,id:b.id,decision:b.decision,quoteVersion:b.quoteVersion,montant:b.montant,custom:b.custom,notes:b.notes,vehicleMessage:b.vehicleMessage,vehicleOptions:b.vehicleOptions,confirmed:b.confirmed,previewToken:b.previewToken,message:b.message,offre:b.offre,express:b.express,reservation:b.reservation,proposal:b.proposal,totalCentimes:b.totalCentimes,depositCentimes:b.depositCentimes,pricingMode:b.pricingMode,expressEligible:b.expressEligible,reservationConfirmed:b.reservationConfirmed}),
  signal:AbortSignal.timeout(15000)});
  const answer=await r.json().catch(()=>({message:'Réponse indisponible'}));
  if(r.ok&&['admin-quote','admin-revise-quote'].includes(quoteAction)){
   const sendAction=async(payload)=>{
    const response=await fetch('https://xn--mcascope-b1a.fr/api/unitaire',{
     method:'POST',headers:{Authorization:'Bearer '+token,Origin:'https://xn--mcascope-b1a.fr','Content-Type':'application/json'},
     body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error('Suivi SMS indisponible ('+response.status+')');
    return response.json();
   };
   try{
    const claim=await sendAction({action:'admin-sms-claim',id:b.id});
    if(claim.claimed){
     let status='echec',jobId='',error='';
     try{const info=await sendProposalSms(claim.telephone,'proposition',claim.message);status='envoye';jobId=info.jobId}
     catch(e){error=String(e?.message||'SMS non confirmé').slice(0,250);if(/portable absent|portable.*invalide/.test(error))status='non_envoye'}
     await sendAction({action:'admin-sms-complete',id:b.id,status,jobId,error});
     answer.smsStatus=status;
    }else answer.smsStatus=claim.status||'deja_traite';
   }catch(e){answer.smsStatus='suivi_indisponible';console.error('Mécascope SMS:',String(e?.message||'erreur de suivi'))}
   const label={envoye:' SMS transmis à OVHcloud.',echec:' Attention : SMS refusé ou non confirmé.',non_envoye:' Attention : aucun portable valide pour ce client.',en_attente:' SMS déjà en cours de traitement.',suivi_indisponible:' Attention : suivi SMS indisponible.',deja_traite:' SMS déjà traité.'}[answer.smsStatus]||' SMS déjà traité ('+answer.smsStatus+').';
   answer.message=(answer.message||'Proposition transmise au client.')+label;
  }
  if(r.ok&&quoteAction==='admin-success'){
   answer.smsResultatStatus=await sendResultSmsOnce(token,b.id);
   answer.message=(answer.message||'Résultat communiqué.')+resultSmsMessage(answer.smsResultatStatus);
  }
  return res.status(r.status).json(answer);
 }catch{return res.status(503).json({message:'La proposition n’a pas pu être transmise.'})}
}
if(req.body?.action==='message_file'){
 const b=req.body;
 if(!uuidPattern.test(b.id||'')||!uuidPattern.test(b.fileId||''))return res.status(400).json({message:'Pièce jointe invalide.'});
 try{
  const result=await fetch(process.env.SUPABASE_URL+'/rest/v1/rpc/meca_admin_telecharger_piece_jointe',{
   method:'POST',headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({p_dossier:b.id,p_fichier:b.fileId}),signal:AbortSignal.timeout(12000)});
  if(!result.ok)return res.status(403).json({message:'Accès à la pièce jointe refusé.'});
  const rows=await result.json(),file=rows?.[0];
  if(!file)return res.status(404).json({message:'Pièce jointe introuvable dans ce dossier.'});
  const bytes=Buffer.from(file.contenu,'base64');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Type','application/octet-stream');
  res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(file.nom).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16)));
  return res.status(200).send(bytes);
 }catch{return res.status(503).json({message:'Téléchargement indisponible.'});}
}
const b=req.body||{},names={prospect_stage:'meca_admin_etat_prospect',prospect_followup:'meca_admin_suivi_prospect',propositions_dossier:'meca_admin_propositions_dossier',pro_credit_transition:'meca_admin_transition_credit_pro',pro_garage_verification:'meca_admin_statut_garage_pro',close_dossier:'meca_admin_cloturer_dossier',demandes_page:'meca_admin_liste_encaissements',pro_conversations:'meca_admin_conversations_pro',pro_messages:'meca_admin_messages_pro',pro_read:'meca_admin_pro_marquer_lus',pro_reply:'meca_admin_repondre_pro',client_delete:'meca_admin_supprimer_fiche_client',clients:'meca_admin_clients_encaissements',pieces_stats:'meca_admin_stats_pieces',auto_contacts:'meca_admin_contacts_auto',manual_contacts:'meca_admin_lister_contacts_manuels',initial_offer_memos:'meca_admin_lister_memos_offres_initiales',create_contact:'meca_admin_creer_contact',create_phone_request:'meca_admin_creer_demande_telephone',reporting:'meca_admin_reporting_encaissements',stats_completes:'meca_admin_stats_encaissements',stats_journalieres:'meca_admin_journal_encaissements',stats_demandes_types:'meca_admin_stats_demandes_types',audience_sources:'meca_admin_audience_sources',pages_stats:'meca_admin_stats_pages',messages:'meca_admin_messages_avec_fichiers',conversations:'meca_admin_liste_conversations',mark_read:'meca_admin_marquer_messages_lus',reply:'meca_admin_repondre',chat:'meca_admin_message_qualification',dossier_note:'meca_admin_note_dossier',archived_dossier:'meca_admin_archive_encaissements',reopen_dossier:'meca_admin_rouvrir_dossier'},action=b.action;
if(!names[action])return res.status(400).end();
if(!['demandes_page','pro_conversations','client_delete','clients','pieces_stats','auto_contacts','manual_contacts','initial_offer_memos','create_contact','create_phone_request','reporting','stats_completes','stats_journalieres','stats_demandes_types','pages_stats','audience_sources','conversations'].includes(action)&&!/^[0-9a-f-]{36}$/i.test(String(b.id||'')))return res.status(400).end();
if(action==='prospect_followup'&&(!['date','convertir','cloturer'].includes(b.operation)||(b.followupDate&&(!/^\d{4}-\d{2}-\d{2}$/.test(String(b.followupDate))))))return res.status(400).json({message:'Demande de suivi invalide.'});
if(action==='prospect_stage'&&(
 (b.interest!=null&&(!Number.isInteger(b.interest)||b.interest<1||b.interest>5))||
 !['','vente','recherche','reflexion','rappel','sans_reponse','criteres','budget','piste','pause','pret','autre'].includes(b.stage)||
 [b.observedDate,b.followupDate].some(v=>v!=null&&(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+'T12:00:00Z'))||new Date(v+'T12:00:00Z').toISOString().slice(0,10)!==v))||
 (b.revision!=null&&(typeof b.revision!=='string'||!/^\d{4}-\d{2}-\d{2}T[\d:.+Z-]+$/.test(b.revision)||!Number.isFinite(Date.parse(b.revision))))
))return res.status(400).json({message:'Situation, dates ou note d’intérêt invalides.'});
const args=action==='prospect_stage'?{p_dossier:b.id,p_etat:b.stage||null,p_info_le:b.observedDate??null,p_relance:b.followupDate??null,p_revision:b.revision??null,...(Object.hasOwn(b,'interest')?{p_interet:b.interest??null}:{})}:action==='prospect_followup'?{p_dossier:b.id,p_operation:b.operation,p_relance:b.operation==='date'&&b.followupDate?String(b.followupDate):null}:action==='pro_credit_transition'?{p_id:b.id,p_transition:String(b.transition||''),p_motif:String(b.reason||'').trim().slice(0,500)}:
 action==='pro_garage_verification'?{p_id:b.id,p_siret:b.siret?String(b.siret).trim():null}:action==='create_contact'?{p_prenom:String(b.prenom||'').trim().slice(0,80),p_nom:String(b.nom||'').trim().slice(0,120),p_email:String(b.email||'').trim().toLowerCase().slice(0,254),p_telephone:String(b.telephone||'').trim().slice(0,22)}:
 action==='create_phone_request'?{p_email:String(b.email||'').trim().toLowerCase().slice(0,254),p_contact:String(b.contact||'').trim().slice(0,120),p_telephone:String(b.telephone||'').trim().slice(0,22),p_details:b.details&&typeof b.details==='object'&&!Array.isArray(b.details)?b.details:{}}:
 action==='propositions_dossier'?{p_id:b.id,p_type:String(b.type||'unitaire')}:action==='archived_dossier'?{p_id:b.id}:action==='reopen_dossier'?{p_id:b.id,p_type:b.type==='professionnel'?'professionnel':'unitaire'}:
 action==='dossier_note'?{p_dossier:b.id,p_operation:b.operation==='enregistrer'?'enregistrer':'lire',p_contenu:b.operation==='enregistrer'?String(b.content??''):null,p_version:b.version||null}:
 action==='close_dossier'?{p_id:b.id,p_type:b.type==='professionnel'?'professionnel':'unitaire',p_motif:String(b.reason||'Sans réponse du client').trim().slice(0,500)}:['stats_journalieres','stats_demandes_types','audience_sources'].includes(action)?{p_jours:(action==='audience_sources'?[1,2,7,30,90]:[7,15,30,60,90,180,365]).includes(Number(b.jours))?Number(b.jours):30}:action==='demandes_page'?{p_page:Math.max(1,Math.min(100000,Number(b.page)||1)),p_taille:Math.max(1,Math.min(100,Number(b.size)||20)),p_recherche:String(b.search||'').slice(0,120),p_statut:String(b.status||'tous').slice(0,50),p_type:String(b.type||'tous').slice(0,30),p_kind:['vehicle','part','inspection'].includes(b.kind)?b.kind:'tous'}:['pro_messages','pro_read'].includes(action)?{p_garage:b.id}:action==='pro_reply'?{p_garage:b.id,p_contenu:String(b.message||'').trim().slice(0,3000)}:action==='client_delete'?{p_type:String(b.clientType||''),p_cle:String(b.clientKey||''),p_portee:String(b.scope||''),p_confirmation:String(b.confirmation||'')}:['messages','mark_read'].includes(action)?{p_dossier:b.id}:action==='chat'?{p_dossier:b.id,p_contenu:String(b.message||'').trim().slice(0,3000)}:action==='reply'?{p_dossier:b.id,p_contenu:String(b.message||'').trim().slice(0,3000),p_pays:b.found?String(b.country||'').trim():null,p_prix_centimes:b.found?Math.round(Number(b.price)*100):null,p_delai:b.found?String(b.delay||'').trim():null,p_etat:b.found?String(b.condition||'').trim():null,p_compatibilite:b.found?String(b.fit||'').trim():null,p_fournisseur:b.found?String(b.supplier||'').trim():null,p_precisions:String(b.details||'').trim().slice(0,3000)}:{};
if(action==='client_delete'&&(!['particulier','professionnel'].includes(args.p_type)||!['fiche','complete'].includes(args.p_portee)||args.p_cle.length>320||args.p_cle.length<5||args.p_confirmation!==(args.p_portee==='fiche'?'SUPPRIMER':'EFFACER')))return res.status(400).json({message:'Suppression non confirmée ou paramètres invalides'});
if(action==='dossier_note'&&((args.p_contenu!==null&&args.p_contenu.length>25000)||(args.p_version!==null&&typeof args.p_version!=='string')))return res.status(400).json({message:'Bloc-notes invalide'});
if(action==='pro_reply'&&!args.p_contenu)return res.status(400).json({message:'Message vide'});
if(action==='chat'){
 if(b.files!==undefined){
  try{args.p_fichiers=validateMessageFiles(b.files)}catch(error){return res.status(400).json({message:error.message});}
  names.chat='meca_admin_message_avec_fichiers';
 }
 if(!args.p_contenu)args.p_contenu=args.p_fichiers?'Je vous transmets les pièces jointes à ce message.':'';
 if(!args.p_contenu||(b.messageType==='questions'&&args.p_contenu.length<20))return res.status(400).json({message:'Message vide ou trop court.'});
}
if(action==='reply'&&(!args.p_contenu||(b.found&&(!args.p_pays||!args.p_delai||!args.p_fournisseur||!Number.isSafeInteger(args.p_prix_centimes)||args.p_prix_centimes<0))))return res.status(400).json({message:'Champs incomplets'});
if(action==='create_phone_request'){
 const photos=Array.isArray(b.photos)?b.photos:[];
 if(photos.length>5)return res.status(413).json({message:'Cinq photos maximum.'});
 let totalSize=0;
 for(const x of photos){
   if(!x||!['image/jpeg','image/png','image/webp'].includes(x.type)||typeof x.data!=='string'||x.data.length>1350000||!/^[A-Za-z0-9+/]+={0,2}$/.test(x.data))
     return res.status(400).json({message:'Photo invalide ou trop volumineuse.'});
   totalSize+=x.data.length;
 }
 if(totalSize>3200000)return res.status(413).json({message:'Photos trop volumineuses (2,3 Mo cumulés).'});
}
if(action==='reply'&&b.found){
 try{
  const prep=await fetch(process.env.SUPABASE_URL+'/rest/v1/rpc/meca_admin_preparer_resultat',{
   method:'POST',headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({p_dossier:b.id,p_pays:args.p_pays,p_prix_centimes:args.p_prix_centimes,p_delai:args.p_delai,p_etat:args.p_etat,p_compatibilite:args.p_compatibilite,p_fournisseur:args.p_fournisseur,p_precisions:args.p_precisions}),
   signal:AbortSignal.timeout(12000)});
  if(!prep.ok)return res.status(409).json({message:'Résultat fournisseur non enregistré. Aucun solde proposé.'});
 }catch{return res.status(503).json({message:'Résultat indisponible. Aucun solde proposé.'})}
 try{const confirmation=await fetch('https://xn--mcascope-b1a.fr/api/unitaire',{
  method:'POST',headers:{Authorization:'Bearer '+token,Origin:'https://xn--mcascope-b1a.fr','Content-Type':'application/json'},
  body:JSON.stringify({action:'admin-success',id:b.id,expressEligible:b.expressEligible===true,reservationConfirmed:b.reservationConfirmed===true}),
  signal:AbortSignal.timeout(15000)});
  if(!confirmation.ok)return res.status(409).json({message:'Impossible de confirmer la source et de proposer le solde. Vérifiez les options souscrites.'});
 }catch{return res.status(503).json({message:'Le solde n’a pas pu être proposé, recommencez.'})}
}
try{const r=await fetch(process.env.SUPABASE_URL+'/rest/v1/rpc/'+names[action],{method:'POST',headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(12000)});if(!r.ok){const reason=await r.json().catch(()=>({}));return res.status(r.status===400?400:403).json({message:['create_contact','create_phone_request','manual_contacts'].includes(action)?(reason.message||'Impossible de créer ou charger la fiche.'):action==='client_delete'?(reason.message||'Suppression refusée pour protéger les données financières.'):'Accès ou opération refusé (autorisation/paiement initial).'})}const data=await r.json();
if(action==='stats_journalieres'){
 const journal=Array.isArray(data?.journal)?data.journal.map(row=>Object.fromEntries(
  Object.entries(row).filter(([key])=>!key.startsWith('auto_'))
 )):data?.journal;
 return res.status(200).json({...data,journal});
}
if(action==='create_phone_request'){
 const photos=Array.isArray(b.photos)?b.photos:[];
 if(!photos.length)return res.status(200).json(data);
 let photoEmailSent=false;
 if(process.env.RESEND_API_KEY){
  try{
   const attachments=photos.map((x,i)=>({filename:'piece-'+(i+1)+'.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[x.type]),content:x.data}));
   const rMail=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({
    from:process.env.MECASCOPE_MAIL_FROM||'Mécascope <contact@xn--mcascope-b1a.fr>',
    to:['contact@xn--mcascope-b1a.fr'],
    subject:'Photos dossier téléphonique '+String(data.reference||''),
    text:'Photos communiquées au téléphone pour le dossier '+String(data.reference||'')+'. Les pièces jointes sont réservées à la recherche interne.',
    attachments
   }),signal:AbortSignal.timeout(15000)});
   photoEmailSent=rMail.ok;
  }catch(error){console.error('Photos appel téléphonique : transmission non confirmée',String(error?.message||error))}
 }
 return res.status(200).json({...data,photoEmailSent,photosCount:photos.length});
}
if(action==='chat'){
 let emailed=false,notificationError='';
 try{
  const notify=await fetch('https://xn--mcascope-b1a.fr/api/unitaire',{
   method:'POST',headers:{Authorization:'Bearer '+token,Origin:'https://xn--mcascope-b1a.fr','Content-Type':'application/json'},
   body:JSON.stringify({action:args.p_fichiers?'admin-notify-with-files':'admin-notify',id:b.id,type:b.messageType==='questions'?'questions':null,messageId:data,message:args.p_contenu}),signal:AbortSignal.timeout(20000)});
  emailed=notify.ok;
  if(!notify.ok){const detail=await notify.json().catch(()=>({}));notificationError=String(detail.message||'Resend n’a pas confirmé le courriel').slice(0,200)}
 }catch(e){notificationError=String(e?.message||'Notification impossible').slice(0,200)}
 return res.status(200).json({saved:true,id:data,emailed,message:emailed?(b.messageType==='questions'?'Questions enregistrées et e-mail accepté par Resend (livraison non encore confirmée).':'Message enregistré et e-mail transmis à Resend.'):'Message enregistré dans le dossier ; e-mail non confirmé. '+notificationError});
}
if(action==='reply'){
 let smsResultatStatus=null;
 if(b.found)smsResultatStatus=await sendResultSmsOnce(token,b.id);
 let emailed=b.found===true;
 if(!b.found)try{const notify=await fetch('https://xn--mcascope-b1a.fr/api/unitaire',{
  method:'POST',headers:{Authorization:'Bearer '+token,Origin:'https://xn--mcascope-b1a.fr','Content-Type':'application/json'},
  body:JSON.stringify({action:'admin-notify',id:b.id,messageId:data,message:String(b.message||'').trim().slice(0,3000)}),signal:AbortSignal.timeout(12000)});emailed=notify.ok}catch{}
 return res.status(200).json({saved:true,id:data,emailed,...(smsResultatStatus?{smsResultatStatus,message:'Résultat enregistré et proposition de solde transmise.'+resultSmsMessage(smsResultatStatus)}:{})});
}
return res.status(200).json(data)}catch{return res.status(503).json({message:'Service indisponible'})}
}