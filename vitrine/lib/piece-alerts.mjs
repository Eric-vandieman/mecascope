import {randomBytes} from 'node:crypto';
import {computeAutoReport} from './recherche-autonome-task.mjs';
import {alertCandidate,createLinkToken,criteriaFrom,emailAddress,equal,stableHash,verifyLinkToken} from './piece-alert-rules.mjs';

const path='/api/particulier-auth?action=piece-alert';
const site='https://xn--mcascope-b1a.fr';
const esc=x=>String(x??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const text=(res,status,message)=>res.status(status).json({message});
function responsePage(res,status,title,extra='',script=''){
 const nonce=randomBytes(18).toString('base64');
 res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'nonce-"+nonce+"'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
 res.setHeader('Content-Type','text/html; charset=utf-8');
 res.setHeader('X-Robots-Tag','noindex, nofollow');
 return res.status(status).end('<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(title)+' | Mécascope</title><body><main><h1>'+esc(title)+'</h1>'+extra+'</main>'+(script?'<script nonce="'+nonce+'">'+script+'</script>':'')+'</body></html>');
}
const link=(env,kind,id)=>site+path+'&lien='+kind+'&t='+createLinkToken(env.MECASCOPE_ALERT_SECRET,kind,id);
function form(kind,token,label){
 return '<form method="post" action="'+esc(path)+'"><input type="hidden" name="action" value="'+esc(kind)+'"><input type="hidden" name="t" value="'+esc(token)+'"><button>'+esc(label)+'</button></form>';
}
function originOk(req){
 try{return new URL(req.headers.origin).host===req.headers.host;}catch{return false;}
}
function bodyOf(req){
 if(req.body&&typeof req.body==='object'&&!Array.isArray(req.body))return req.body;
 return Object.fromEntries(new URLSearchParams(String(req.body||'').slice(0,2000)));
}
function services(env,fetcher){
 const k=env.SUPABASE_SERVICE_ROLE_KEY;
 const root=env.SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/';
 const headers={apikey:k,...(k.startsWith('eyJ')?{Authorization:'Bearer '+k}:{}),'Content-Type':'application/json'};
 const db=async(path,{method='GET',body}={})=>{
  const r=await fetcher(root+path,{method,headers:{...headers,Prefer:'return=representation'},
   ...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(6000)});
  if(!r.ok)throw Error('db unavailable');
  return r.status===204?null:await r.json();
 };
 const rowPath=(id,filter='')=>'meca_alertes_pieces?id=eq.'+encodeURIComponent(id)+filter;
 const alive='&expire_le=gt.'+encodeURIComponent(new Date().toISOString());
 const lookup=async(id,status='')=>(await db(rowPath(id,alive+(status?'&statut=eq.'+status:''))))?.[0]??null;
 const patch=async(id,status,next)=>db(rowPath(id,alive+'&statut=eq.'+status),{method:'PATCH',body:next});
 const send=async(to,subject,value,key)=>{
  try{
   const r=await fetcher('https://api.resend.com/emails',{
    method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':key},
    body:JSON.stringify({from:env.MECASCOPE_MAIL_FROM,to:[to],subject,text:value}),signal:AbortSignal.timeout(6500)
   });
   return r.ok?'accepted':[429].includes(r.status)?'retry':'uncertain';
  }catch{return 'uncertain';}
 };
 return {db,lookup,patch,send,rowPath};
}
export function makePieceAlerts({env=process.env,fetcher=fetch,compute=computeAutoReport}={}){
 async function register(req,res,svc,input){
  const email=emailAddress(input.email),c=criteriaFrom(input.criteres);
  if(!email||!c||input.consent!==true)return text(res,400,'Indiquez un e-mail valide, une référence exacte et confirmez votre alerte.');
  // Pseudonymisation du réseau. Les adresses ne figurent pas dans les logs.
  const source=String(req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
  const key=env.MECASCOPE_ALERT_SECRET;
  const previous=await svc.db('rpc/meca_piece_alert_register',{method:'POST',body:{p_email:email,
   p_hash:stableHash(key,'fingerprint',email+'\0'+JSON.stringify(c)),
   p_network:stableHash(key,'network',source),p_criteria:c}});
  if(previous?.capacity)return text(res,429,'Le nombre maximal d’alertes est atteint. Réessayez plus tard.');
  if(previous?.id){
   const sent=await svc.send(email,'Confirmez votre alerte pièce Mécascope',
    ('Vous avez demandé une alerte gratuite pour une recherche de pièce '+(c.searchZone==='monde'?'dans le monde entier':'en France')+'. Confirmez sous 24 h :\n')+link(env,'confirmer',previous.id)+
    '\n\nSi vous n’êtes pas à l’origine de cette demande, ignorez ce message. Aucun paiement ne sera lancé.',
    'meca-piece-alert-confirm/'+previous.id+'/'+previous.sent);
   if(sent!=='accepted')return text(res,503,'Envoi momentanément indisponible. Réessayez dans quelques heures.');
  }
  return res.status(202).json({ok:true,message:'Si aucune alerte identique n’est déjà active, vous recevrez un lien de confirmation par e-mail.'});
 }
 async function cron(req,res,svc){
  if(req.method!=='GET'||!env.CRON_SECRET||!equal(req.headers.authorization,'Bearer '+env.CRON_SECRET))return res.status(401).end();
  if(!env.TAVILY_API_KEY)return text(res,503,'Moteur de veille non configuré.');
  const rows=await svc.db('rpc/meca_piece_alert_claim',{method:'POST',body:{}});
  const candidates=await Promise.all((Array.isArray(rows)?rows:[]).slice(0,6).map(async row=>{
   try{
    // No DB research job, payment object, client file, marketing, or statistics.
    const c=row.criteres,zone=c?.searchZone;
    if(!['france','monde'].includes(zone))return {row,failed:true};
    const r=await compute({...c,zone,formule_voulue:zone==='monde'?'1990':'990',acceptCompatible:'non'});
    return {row,found:!!alertCandidate(r,c)};
   }catch{return {row,failed:true};}
  }));
  let sent=0,failed=candidates.filter(x=>x.failed).length;
  for(const [i,{row}] of candidates.filter(x=>x.found).entries()){
   if(i)await delay(600);
   try{
    // Claim exactly one delivery. Uncertain sends are not blindly repeated.
    const claimed=await svc.patch(row.id,'active',{statut:'envoi',envoi_le:new Date().toISOString()});
    if(!claimed?.length||!(await svc.lookup(row.id,'envoi')))continue;
    const outcome=await svc.send(row.email,'Une piste pour votre recherche Mécascope',
     (row.criteres.searchZone==='monde'
      ?'Une annonce a été repérée dans votre recherche Monde et indique la référence exacte demandée. Vérifiez le stock, le prix, la compatibilité, le transport et la douane auprès du vendeur.'
      :'Une annonce en France indique la référence exacte demandée et une expédition depuis la France. Le stock, le prix et la compatibilité restent à vérifier auprès du vendeur.')+
     '\n\nReprenez vos critères sans compte :\n'+link(env,'reprendre',row.id)+
     '\n\nL’alerte et l’aperçu sont gratuits. Le forfait '+(row.criteres.searchZone==='monde'?'Monde à 9,90 €':'France à 4,90 €')+' ne s’applique que si vous choisissez de débloquer les résultats disponibles.'+
     '\n\nAucun paiement automatique. La veille s’arrête après cette alerte.\nArrêter et supprimer cette alerte :\n'+link(env,'arreter',row.id),
     'meca-piece-alert-match/'+row.id);
    if(outcome==='accepted'){sent++;await svc.patch(row.id,'envoi',{statut:'notifiee'});}
    else if(outcome==='retry'){failed++;await svc.patch(row.id,'envoi',{statut:'active',envoi_le:null});}
    else failed++;
   }catch{failed++;}
  }
  return res.status(200).json({checked:candidates.length,sent,failed});
 }
 return async function pieceAlerts(req,res){
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  const scheduled=req.query?.action==='piece-alert-cron';
  if(scheduled&&(!env.CRON_SECRET||!equal(req.headers.authorization,'Bearer '+env.CRON_SECRET)))return res.status(401).end();
  if(env.MECASCOPE_PIECE_ALERTS_ENABLED!=='true'||String(env.MECASCOPE_ALERT_SECRET||'').length<32||
     !env.SUPABASE_SERVICE_ROLE_KEY||!env.SUPABASE_URL||!env.RESEND_API_KEY||!env.MECASCOPE_MAIL_FROM||!env.CRON_SECRET||!env.TAVILY_API_KEY)
   return text(res,503,'Les alertes de pièces ne sont pas encore disponibles.');
  if(!scheduled&&req.method==='GET'&&req.query?.lien==='statut')return res.status(200).json({enabled:true,scopes:['france','monde']});
  const svc=services(env,fetcher);
  try{
   if(scheduled)return await cron(req,res,svc);
   if(!['GET','POST'].includes(req.method))return res.status(405).end();
   if(req.method==='POST'&&req.headers['sec-fetch-site']==='cross-site')return text(res,403,'Origine non autorisée.');
   const fields=req.method==='POST'?bodyOf(req):{action:req.query?.lien,t:req.query?.t};
   if(req.method==='POST'&&fields.action==='inscription')return originOk(req)?await register(req,res,svc,fields):text(res,403,'Origine non autorisée.');
   const id=verifyLinkToken(env.MECASCOPE_ALERT_SECRET,fields.action,fields.t);
   if(!id)return responsePage(res,400,'Lien d’alerte invalide ou expiré');
   // GET only shows a form; link scanners do not subscribe/unsubscribe.
   if(req.method==='GET'){
    const labels={confirmer:'Confirmer mon alerte gratuite',arreter:'Arrêter et supprimer mon alerte',reprendre:'Reprendre ma recherche'};
    return responsePage(res,200,labels[fields.action],form(fields.action,fields.t,labels[fields.action]));
   }
   if(fields.action==='arreter'){
    await svc.db(svc.rowPath(id),{method:'DELETE'});
    return responsePage(res,200,'Alerte arrêtée et supprimée');
   }
   if(fields.action==='confirmer'){
    const result=await svc.db('rpc/meca_piece_alert_confirm',{method:'POST',body:{p_id:id}});
    if(result==='capacity')return responsePage(res,429,'La veille est complète pour le moment','<p>Réessayez avant l’expiration de votre lien.</p>');
    if(result!=='ok')return responsePage(res,410,'Ce lien n’est plus actif');
    return responsePage(res,200,'Alerte confirmée','<p>Veille quotidienne pendant 30 jours, sur une référence exacte, dans la zone choisie. Aucun paiement automatique.</p>'+form('arreter',createLinkToken(env.MECASCOPE_ALERT_SECRET,'arreter',id),'Arrêter cette alerte'));
   }
   const row=await svc.lookup(id);
   if(!row||!['envoi','notifiee'].includes(row.statut))return responsePage(res,410,'Ce lien n’est plus actif');
   const json=JSON.stringify(row.criteres).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
   const restore='try{sessionStorage.setItem("meca2_home_prefill_v1",JSON.stringify({createdAt:Date.now(),fromAlert:true,fields:'+json+'}));}catch{} location.replace("/recherche-automatique.html?origine=alerte");';
   return responsePage(res,200,'Reprise de la recherche','<a href="/recherche-automatique.html">Ouvrir Mécascope</a>',restore);
  }catch{return text(res,503,'Service d’alertes indisponible. Réessayez plus tard.');}
 };
}
export default makePieceAlerts();
