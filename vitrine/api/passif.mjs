import {createHash,randomBytes} from 'node:crypto';
import {computeAutoReport} from '../lib/recherche-autonome-task.mjs';

export const config={maxDuration:60};
const base=()=>String(process.env.SUPABASE_URL||'').replace(/\/$/,'');
const key=()=>process.env.SUPABASE_SERVICE_ROLE_KEY||'';
const pub=()=>process.env.SUPABASE_PUBLISHABLE_KEY||'';
const baseHeaders=()=>({apikey:key(),...(key().startsWith('eyJ')?{Authorization:'Bearer '+key()}:{}),'Content-Type':'application/json'});
const hash=v=>createHash('sha256').update(v).digest('hex');
const clean=(v,n=250)=>String(v||'').trim().slice(0,n);
const validId=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v||'');
const j=async r=>r.json().catch(()=>null);
const fail=(res,status,message)=>res.status(status).json({message});
const table='meca_clients_passifs';
async function db(path,{method='GET',body,prefer}={}){
 const r=await fetch(base()+'/rest/v1/'+path,{method,headers:{...baseHeaders(),...(prefer?{Prefer:prefer}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(14000)});
 const data=await j(r);if(!r.ok)throw Object.assign(Error(data?.message||'Accès aux données indisponible'),{status:r.status});
 return data;
}
const row=async id=>(await db(table+'?id=eq.'+encodeURIComponent(id)+'&select=*&limit=1'))?.[0]||null;
const byToken=async token=>/^[a-f0-9]{64}$/i.test(token||'')?(await db(table+'?proposition_jeton_hash=eq.'+hash(token)+'&select=*&limit=1'))?.[0]||null:null;
async function update(id,values){const rows=await db(table+'?id=eq.'+id,{method:'PATCH',body:{...values,modifie_le:new Date().toISOString()},prefer:'return=representation'});return rows?.[0]||null}
async function auth(req){
 const cookie=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-mecascope-particulier='))?.split('=').slice(1).join('=')||'';
 const token=decodeURIComponent(cookie);
 if(!token)return null;
 const r=await fetch(base()+'/auth/v1/user',{headers:{apikey:pub(),Authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)});
 return r.ok?j(r):null;
}
async function adminAuthorized(req){
 const token=String(req.headers.authorization||'').match(/^Bearer (.+)$/i)?.[1];
 if(!token)return false;
 const r=await fetch(base()+'/rest/v1/rpc/meca_admin_reporting',{
  method:'POST',headers:{apikey:pub(),Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:'{}',signal:AbortSignal.timeout(10000)});
 return r.ok;
}
const safe=v=>clean(v,5000).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function mail(to,subject,content,button){
 if(!process.env.RESEND_API_KEY||!process.env.MECASCOPE_MAIL_FROM)throw Error('E-mail Mécascope non configuré');
 const html='<div style="background:#edf1f4;padding:26px 8px;font-family:Arial,sans-serif"><div style="max-width:620px;margin:auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #d6e0e8"><div style="background:#172d40;color:#fff;padding:22px 30px"><div style="font-size:23px;font-weight:800;letter-spacing:1px;color:#ffba66">MÉCASCOPE</div><div style="font-size:12px;margin-top:8px;color:#b9d1e4">Recherche de pièces mécaniques difficiles à trouver</div></div><div style="padding:28px 30px;color:#213345;font-size:15px;line-height:1.75"><h2 style="margin-top:0;color:#173b57">'+safe(subject)+'</h2>'+safe(content).replace(/\n/g,'<br>')+(button?'<p style="margin-top:25px"><a href="'+safe(button)+'" style="background:#e8a24d;color:#162636;text-decoration:none;padding:14px 19px;border-radius:9px;font-weight:800;display:inline-block">Consulter ma proposition · 7,90 €</a></p>':'')+'<p style="color:#647b8b;font-size:13px;margin-top:24px">Vous ne payez rien tant qu’aucune pièce n’a été identifiée et que vous n’avez pas choisi de poursuivre. Le prix de 7,90 € donne accès au lien vérifié, pas à l’achat de la pièce chez le fournisseur.</p></div><div style="background:#172d40;color:#bcd0df;font-size:12px;text-align:center;padding:17px">Mécascope · Service de recherche de pièces</div></div></div>';
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.MECASCOPE_MAIL_FROM,to:[to],subject:'Mécascope — '+subject,html}),signal:AbortSignal.timeout(12000)});
 const d=await j(r);if(!r.ok||!d?.id)throw Error('E-mail non confirmé par Resend');return d.id;
}
const publicUrl='https://xn--mcascope-b1a.fr';
export default async function handler(req,res){
 res.setHeader('Cache-Control','private,no-store');
 if(!['GET','POST'].includes(req.method))return fail(res,405,'Méthode non autorisée');
 if(!base()||!key()||!pub())return fail(res,503,'Service de veille indisponible');
 const action=clean(req.body?.action||req.query?.action,40);
 if(req.method==='POST'&&!String(req.headers.authorization||'').startsWith('Bearer ')){
  try{if(new URL(req.headers.origin).host!==req.headers.host)return fail(res,403,'Origine non autorisée')}catch{return fail(res,403,'Origine non autorisée')}
 }
 try{
  if(action==='register'){
   if(req.method!=='POST')return fail(res,405,'Méthode interdite');
   const user=await auth(req);
   if(!user?.id)return fail(res,401,'Session de recherche expirée');
   const id=clean(req.body?.recherche_id,40),nom=clean(req.body?.nom,90),prenom=clean(req.body?.prenom,90),
   email=clean(req.body?.email,254).toLowerCase(),telephone=clean(req.body?.telephone,24);
   if(!validId(id)||nom.length<2||prenom.length<2||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!/^[+0-9().\s-]{9,24}$/.test(telephone)||req.body?.consent!==true)
    return fail(res,400,'Renseignez le prénom, nom, e-mail, téléphone et votre accord explicite.');
   // Le dossier de recherche est en schéma interne ; vérifier l'appartenance AVANT d'enregistrer.
   const own=await fetch(base()+'/rest/v1/rpc/meca_auto_recherche_apercu',{method:'POST',
    headers:{apikey:pub(),Authorization:'Bearer '+String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-mecascope-particulier='))?.split('=').slice(1).join('=')||'','Content-Type':'application/json'},
    body:JSON.stringify({p_id:id}),signal:AbortSignal.timeout(9000)});
   const preview=await j(own);
   if(!own.ok||!preview||preview.statut!=='terminee'||Number(preview.liens_disponibles||0)>0)return fail(res,409,'Cette recherche ne peut pas être inscrite en veille passive.');
   const original=await fetch(base()+'/rest/v1/rpc/meca_auto_reprendre_dossier',{method:'POST',headers:{apikey:pub(),Authorization:'Bearer '+String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-mecascope-particulier='))?.split('=').slice(1).join('=')||'','Content-Type':'application/json'},body:JSON.stringify({p_id:id,p_usage:'criteres'}),signal:AbortSignal.timeout(9000)});
   const criteres=await j(original);
   if(!original.ok||!criteres||typeof criteres!=='object')return fail(res,403,'Les critères ne sont pas accessibles');
   const zone=criteres.searchZone==='monde'?'monde':'france';
   const existing=(await db(table+'?recherche_id=eq.'+id+'&select=id,statut'))?.[0];
   if(existing)return res.json({ok:true,deja_inscrit:true,message:'Votre demande passive est déjà enregistrée. Mécascope vous contactera si une piste vérifiée apparaît.'});
   const saved=await db(table,{method:'POST',prefer:'return=representation',body:{recherche_id:id,utilisateur:user.id,prenom,nom,email,telephone,criteres,zone,statut:'veille'}});
   if(!saved?.[0]?.id)return fail(res,503,'Demande non enregistrée');
   return res.json({ok:true,message:'Votre demande passive est enregistrée gratuitement. Nous pourrons vous contacter si une pièce apparaît. Aucun paiement à ce stade.'});
  }
  if(action==='offer-status'){
   const token=clean(req.query?.token||req.body?.token,80),p=await byToken(token);
   if(!p||!['offre_envoyee','paye'].includes(p.statut))return fail(res,404,'Proposition indisponible');
   return res.json({ok:true,statut:p.statut,titre:p.titre_piece||'',prix_centimes:790,client:p.prenom,...(p.paiement_confirme_le?{lien:p.fournisseur_url,site:new URL(p.fournisseur_url).hostname,description:p.fournisseur_note||''}:{})});
  }
  if(action==='pay'){
   if(req.method!=='POST')return fail(res,405,'Méthode interdite');
   const token=clean(req.body?.token,80),p=await byToken(token);
   if(!p)return fail(res,404,'Proposition expirée ou inconnue');
   if(p.paiement_confirme_le)return res.json({ok:true,paye:true});
   if(p.statut!=='offre_envoyee'||!p.fournisseur_url||!p.preuve_verifiee_le)return fail(res,409,'Lien non vérifié ou offre non prête');
   if(!/^sk_live_/.test(process.env.STRIPE_SECRET_KEY||'')||process.env.MECASCOPE_ENABLE_LIVE_BILLING!=='true')return fail(res,503,'Paiement non activé');
   if(p.stripe_session_id){
    const old=await fetch('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(p.stripe_session_id),{headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY},signal:AbortSignal.timeout(10000)});
    const prior=await j(old);
    if(prior?.status==='open'&&prior?.url?.startsWith('https://checkout.stripe.com/'))return res.json({ok:true,checkout_url:prior.url});
    if(prior?.payment_status==='paid')return fail(res,409,'Paiement reçu : synchronisation en cours. Aucun nouveau paiement lancé.');
    // Ne jamais créer une seconde session si Stripe est indisponible ou si un règlement est encore en cours.
    if(!old.ok||prior?.status!=='expired')return fail(res,409,'La session précédente doit être confirmée ou expirée par Stripe avant un nouveau paiement.');
    await update(p.id,{stripe_session_id:null,checkout_revision:Number(p.checkout_revision||0)+1});
    p.checkout_revision=Number(p.checkout_revision||0)+1;
   }
   const params=new URLSearchParams({
    'invoice_creation[enabled]':'true',
    mode:'payment','line_items[0][price_data][currency]':'eur','line_items[0][price_data][unit_amount]':'790',
    'line_items[0][price_data][product_data][name]':'Mécascope — lien de pièce retrouvée (recherche passive)',
    'line_items[0][quantity]':'1','customer_email':p.email,
    'metadata[service]':'mecascope_passif_790','metadata[passif_id]':p.id,
    'payment_intent_data[metadata][service]':'mecascope_passif_790','payment_intent_data[metadata][passif_id]':p.id,
    success_url:publicUrl+'/passif-paiement.html?token='+encodeURIComponent(token)+'&retour=1',
    cancel_url:publicUrl+'/passif-paiement.html?token='+encodeURIComponent(token)+'&annule=1'
   });
   const r=await fetch('https://api.stripe.com/v1/checkout/sessions',{method:'POST',headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY,'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':'meca-passif-v1-'+p.id+'-'+(p.checkout_revision||0)+'-'+hash(token).slice(0,16)},body:params,signal:AbortSignal.timeout(14000)});
   const session=await j(r);
   if(!r.ok||!session?.id?.startsWith('cs_live_')||!session?.url?.startsWith('https://checkout.stripe.com/'))return fail(res,503,'Stripe ne confirme pas la session. Aucun débit effectué.');
   await update(p.id,{stripe_session_id:session.id});
   return res.json({ok:true,checkout_url:session.url});
  }
  if(!['list','search','save-offer','send-offer','message','close'].includes(action))return fail(res,400,'Action inconnue');
  if(!await adminAuthorized(req))return fail(res,403,'Accès administrateur refusé');
  if(action==='list'){
   const entries=await db(table+'?select=id,recherche_id,nom,prenom,email,telephone,criteres,zone,statut,titre_piece,fournisseur_url,fournisseur_note,preuve_verifiee_le,paiement_confirme_le,proposition_envoyee_le,derniere_recherche_le,dernier_message_le,cree_le&order=cree_le.desc&limit=400');
   return res.json({clients:entries||[]});
  }
  const id=clean(req.body?.id,40),p=validId(id)?await row(id):null;
  if(!p)return fail(res,404,'Client passif introuvable');
  if(action==='search'){
   if(p.paiement_confirme_le)return fail(res,409,'Recherche déjà soldée');
   const c=p.criteres||{};
   const criteria={vehicleType:clean(c.vehicleType||'automobile',20),brand:clean(c.brand,75),model:clean(c.model,90),part:clean(c.part,140),year:clean(c.year,4),ref:clean(c.ref,75),vin:clean(c.vin,17),gearbox_ref:clean(c.gearbox_ref,100),engine:clean(c.engine,120),gearbox:clean(c.gearbox,100),fuel:clean(c.fuel,40),zone:p.zone,formule_voulue:p.zone==='france'?'990':'1990',acceptCompatible:c.acceptCompatible==='oui'?'oui':'non'};
   if(!criteria.brand||!criteria.model||!criteria.part)return fail(res,400,'Critères de pièce incomplets');
   const report=await computeAutoReport(criteria);
   await update(id,{derniere_recherche_le:new Date().toISOString()});
   return res.json({ok:true,moteur:report.moteur_revision,pistes:(report.pistes||[]).filter(x=>Number(x.pertinence_etoiles)>=4).slice(0,15).map(x=>({titre:clean(x.titre||x.title,200),url:x.url,etoiles:x.pertinence_etoiles,prix:x.prix_eur||null,points_a_verifier:x.points_a_verifier||[]})),message:report.message||''});
  }
  if(action==='save-offer'){
   if(p.paiement_confirme_le)return fail(res,409,'Dossier payé, source figée');
   if(p.stripe_session_id)return fail(res,409,'Une session Stripe existe déjà : attendre son expiration ou confirmer le paiement avant de changer la source.');
   const source=clean(req.body?.url,1900),title=clean(req.body?.titre,220);
   let u;try{u=new URL(source)}catch{}
   if(u?.protocol!=='https:'||!u.hostname.includes('.')||/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname)||title.length<6||req.body?.verifie!==true)return fail(res,400,'Lien HTTPS fournisseur, titre précis et contrôle manuel obligatoires');
   const next=await update(id,{titre_piece:title,fournisseur_url:u.href,fournisseur_note:clean(req.body?.note,1200),preuve_verifiee_le:new Date().toISOString(),statut:'piste_a_verifier',stripe_session_id:null,proposition_jeton_hash:null,proposition_envoyee_le:null});
   return res.json({ok:true,statut:next.statut,message:'Piste contrôlée enregistrée. Contactez d’abord le client pour confirmer qu’il cherche toujours la pièce.'});
  }
  if(action==='message'){
   const subject=clean(req.body?.sujet,150),body=clean(req.body?.contenu,3000);
   if(subject.length<4||body.length<10)return fail(res,400,'Sujet ou message trop court');
   const resendId=await mail(p.email,subject,'Bonjour '+p.prenom+',\n\n'+body);
   await db('meca_clients_passifs_messages',{method:'POST',body:{passif_id:id,sujet:subject,contenu:body,type:'information',resend_id:resendId}});
   await update(id,{dernier_message_le:new Date().toISOString(),statut:p.statut==='veille'?'contacte':p.statut});
   return res.json({ok:true,message:'Message envoyé via Resend.'});
  }
  if(action==='send-offer'){
   if(!p.preuve_verifiee_le||!p.fournisseur_url||p.paiement_confirme_le)return fail(res,409,'Une piste vérifiée et non facturée est nécessaire');
   if(req.body?.confirmation_client!==true)return fail(res,400,'Confirmez que le client recherche toujours la pièce avant de facturer.');
   const token=randomBytes(32).toString('hex'),paymentUrl=publicUrl+'/passif-paiement.html?token='+token;
   const subject='Votre pièce est peut-être disponible — proposition à 7,90 €';
   const body='Bonjour '+p.prenom+',\n\nSuite à notre échange, nous avons identifié une piste correspondant à votre recherche de '+(p.titre_piece||'pièce')+'.\n\nLa prestation de transmission du lien vérifié est facturée 7,90 € TTC, uniquement si vous choisissez de payer. Le lien du fournisseur n’est communiqué qu’après confirmation de votre paiement par Stripe. Le stock, le prix de la pièce et le montage doivent être confirmés auprès du vendeur.';
   await update(id,{proposition_jeton_hash:hash(token),statut:'offre_envoyee',proposition_envoyee_le:new Date().toISOString(),stripe_session_id:null});
   const resendId=await mail(p.email,subject,body,paymentUrl);
   await db('meca_clients_passifs_messages',{method:'POST',body:{passif_id:id,sujet:subject,contenu:body,type:'offre',resend_id:resendId}});
   return res.json({ok:true,message:'Proposition à 7,90 € envoyée au client par e-mail. Aucun débit effectué.'});
  }
  if(action==='close'){
   if(p.paiement_confirme_le)return fail(res,409,'Dossier déjà payé');
   await update(id,{statut:'cloture'});return res.json({ok:true});
  }
 }catch(e){console.error('passif API',clean(e?.message,220));return fail(res,e?.status>=400&&e.status<500?e.status:503,'Impossible de terminer cette action : '+clean(e?.message,130))}
}