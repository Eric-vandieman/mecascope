import {passiveReviewInvitation} from './avis-lien-regle.mjs';
import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {computeAutoReport} from './recherche-autonome-task.mjs';
import {safePassiveProviderUrl} from './passif-payment-webhook.mjs';
import {exactListedOem} from './auto-exact-reference.mjs';
import {gearboxEvidence} from './auto-search-fitment.mjs';
import {isPrivateOfferText,normalizeOfferDetails,proposalFacts} from './passif-offer-content.mjs';
import {shipsFromFrance} from './piece-alert-rules.mjs';
import {PASSIF_LOGO,renderPassivePaidMail,passiveClaimProof,passiveMailHeader,passiveMailFooter} from './passif-paid-email.mjs';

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
const byPaidProof=async (id,proof)=>{
 if(!validId(id)||!/^[a-f0-9]{64}$/i.test(proof||''))return null;
 const p=await row(id);
 if(!p||p.statut!=='paye'||!p.paiement_confirme_le||!p.stripe_session_id)return null;
 const expected=passiveClaimProof(p.id,p.stripe_session_id,process.env.STRIPE_WEBHOOK_SECRET);
 if(!expected)return null;
 const received=Buffer.from(proof,'hex'),valid=Buffer.from(expected,'hex');
 return received.length===valid.length&&timingSafeEqual(received,valid)?p:null;
};
async function update(id,values,guard=''){const rows=await db(table+'?id=eq.'+id+guard,{method:'PATCH',body:{...values,modifie_le:new Date().toISOString()},prefer:'return=representation'});return rows?.[0]||null}
const cookieToken=req=>{
 const encoded=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-mecascope-particulier='))?.slice('__Host-mecascope-particulier='.length)||'';
 try{return decodeURIComponent(encoded)}catch{return ''}
};
const tokenHeaders=t=>({apikey:pub(),Authorization:'Bearer '+t,'Content-Type':'application/json'});
async function auth(req){
 const token=cookieToken(req);if(!token)return null;
 const r=await fetch(base()+'/auth/v1/user',{headers:tokenHeaders(token),signal:AbortSignal.timeout(8000)});
 return r.ok?j(r):null;
}
const isEmail=x=>/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(x)&&!/@(?:sessions\.mecascope\.fr|invalid\.local)$/i.test(x);
const isPhone=x=>/^\+?[0-9().\s-]{8,23}$/.test(x)&&x.replace(/\D/g,'').length>=9&&x.replace(/\D/g,'').length<=15;
const dateRange=(raw,now=new Date())=>{
 const choice=String(raw??'');
 if(!['7','15','30','illimitee'].includes(choice))return null;
 const duree_jours=choice==='illimitee'?null:Number(choice);
 return {duree_jours,expire_le:duree_jours?new Date(now.getTime()+duree_jours*86400000).toISOString():null,consentement_veille_le:now.toISOString()};
};
const waiting=p=>['veille','piste_a_verifier','contacte'].includes(p.statut);
const expired=p=>p.motif_cloture==='expiration'||(waiting(p)&&p.expire_le&&Date.parse(p.expire_le)<=Date.now());
const effectiveZone=c=>((c?.searchZone||c?.zone)==='monde'?'monde':'france');
function normalCriteria(input){
 const c=input&&typeof input==='object'&&!Array.isArray(input)?input:{};
 const normalized={};
 for(const [k,n] of Object.entries({vehicleType:20,brand:75,model:90,part:140,year:4,ref:75,vin:17,gearbox_ref:75,engine:120,gearbox:100,fuel:40,trim:150,colourCode:40,registration:20,notes:1000,searchZone:10,zone:10})){
  const value=c[k];if(typeof value==='string'||typeof value==='number')normalized[k]=clean(value,n);
 }
 normalized.vehicleType=normalized.vehicleType||'automobile';
 normalized.brand=normalized.brand||clean(c.marque,75);
 normalized.model=normalized.model||clean(c.modele,90);
 normalized.part=normalized.part||clean(c.piece||c.description,140);
 normalized.ref=normalized.ref||clean(c.oem||c.reference_piece,75);
 normalized.notes=normalized.notes||clean(c.description_precise||c.problem||c.informations,1000);
 normalized.acceptCompatible=c.acceptCompatible==='oui'?'oui':'non';
 normalized.searchZone=effectiveZone(normalized);delete normalized.zone;
 return normalized;
}
const validCriteria=c=>c.brand?.length>=2&&c.model&&c.part?.length>=3;
async function rememberContact(p,marketing){
 // Insert only if missing. A passive signup must never overwrite a verified contact or withdraw an earlier opt-in.
 await db('meca_contacts_manuels?on_conflict=email',{method:'POST',prefer:'resolution=ignore-duplicates,return=minimal',body:{nom:p.nom,prenom:p.prenom,email:p.email,telephone:p.telephone}});
 if(marketing===true)await db('meca_auto_consentements_marketing?on_conflict=email',{method:'POST',prefer:'resolution=merge-duplicates,return=minimal',body:{email:p.email,consentement_email_sms:true,origine:'recherche_passive',preuve_consentement_texte:'J’accepte de recevoir par e-mail les actualités et promotions Mécascope. Aucun consentement SMS présumé.',consentement_le:new Date().toISOString(),modifie_le:new Date().toISOString()}});
}
const LOOKUP_PREFIX='?select=id,recherche_id,dossier_id,origine_dossier,nom,prenom,civilite,email,telephone,criteres,zone,statut,titre_piece,fournisseur_url,fournisseur_note,preuve_verifiee_le,paiement_confirme_le,proposition_envoyee_le,suivi_cloture_le,offre_signalee_envoyee_le,offre_acceptee_le,offre_refusee_le,derniere_recherche_le,dernier_message_le,cree_le,duree_jours,expire_le,motif_cloture,pistes,lien_envoye_le,consentement_veille_le,correspondance_revision,correspondance_lue_revision,contestation_recue_le,contestation_lue_le';
const noCheckout='&paiement_confirme_le=is.null&stripe_session_id=is.null';
const editable=noCheckout+'&statut=in.(veille,piste_a_verifier,contacte)';
const checkCron=req=>{
 const key=process.env.CRON_SECRET;
 if(!key)return false;
 const a=Buffer.from('Bearer '+key),b=Buffer.from(String(req.headers.authorization||''));
 return a.length===b.length&&timingSafeEqual(a,b);
};
async function runSearch(p){
 const c=normalCriteria(p.criteres);
 if(!validCriteria(c))return [];
 const criteria={...c,zone:p.zone,formule_voulue:p.zone==='france'?'990':'1990',acceptCompatible:'non'};
 const report=await computeAutoReport(criteria);
 const pistes=(report.pistes||[]).filter(x=>{
  if(!safePassiveProviderUrl(x.url)||Number(x.pertinence_etoiles)<4||x.composant_seul||x.variantes_a_confirmer||x.preuves?.erreurs?.length||x.preuves_page?.erreurs?.length)return false;
  if(criteria.ref&&!exactListedOem(criteria,x))return false;
  if(criteria.gearbox_ref&&gearboxEvidence(criteria,x.titre,x.extrait)!=='code_exact')return false;
  if(!criteria.ref&&!criteria.gearbox_ref&&(Number(x.pertinence_etoiles)<5||x.annee_coherente!==true))return false;
  if(p.zone==='france'&&(x.pays_annonce!=='France'||!(x.preuves?.port?.dispatchFrance===true||shipsFromFrance(x.extrait))))return false;
  return ['stock_declare_par_la_page','stock_declare_par_page_fournisseur'].includes(x.stock_declare);
 }).slice(0,12).map(x=>({titre:clean(x.titre||x.title,200),url:x.url,etoiles:x.pertinence_etoiles,prix:x.prix_eur||null,points_a_verifier:x.points_a_verifier||[]}));
 await update(p.id,{derniere_recherche_le:new Date().toISOString(),moteur_revision:report.moteur_revision||null,pistes},editable);
 return pistes;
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
function renderMail(subject,content,button,replyUrl){
 const blocks=String(content||'').split(/\n{2,}/).filter(Boolean).map(block=>{
  const lines=block.split('\n'),header=lines[0],section=/^(PIÈCE RECHERCHÉE|ANNONCE IDENTIFIÉE|PRÉCISIONS DE MÉCASCOPE)$/.test(header);
  if(section){
   const details=lines.slice(1).map(l=>'<div style="padding:6px 0;border-bottom:1px solid #e8edf1">'+safe(l.replace(/^• /,''))+'</div>').join('');
   return '<div style="background:#f2f6f9;border:1px solid #d5e0e9;border-radius:10px;padding:17px 19px;margin:17px 0"><div style="font-size:12px;letter-spacing:1px;font-weight:800;color:#275875;margin-bottom:8px">'+safe(header)+'</div>'+details+'</div>';
  }
  return '<p style="margin:15px 0;line-height:1.75">'+lines.map(safe).join('<br>')+'</p>';
 }).join('');
 const cta=button?'<div style="text-align:center;margin:26px 0"><a href="'+safe(button)+'" style="background:#e8a24d;color:#162636;text-decoration:none;padding:16px 21px;border-radius:9px;font-weight:800;display:inline-block">Débloquer le lien · 7,90 € TTC</a><p style="font-size:12px;color:#687d8c;margin-top:12px">Paiement sécurisé par carte bancaire avec Stripe</p></div>':'';
 return '<div style="background:#edf1f4;padding:26px 8px;font-family:Arial,sans-serif"><div style="max-width:620px;margin:auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #d6e0e8">'+passiveMailHeader()+'<div style="padding:28px 30px;color:#213345;font-size:15px;line-height:1.65"><div style="display:inline-block;background:#e8f4ec;color:#246040;font-size:12px;font-weight:800;padding:6px 11px;border-radius:30px;margin-bottom:12px">NOUVELLE PISTE IDENTIFIÉE</div><h2 style="margin:0 0 15px;color:#173b57;font-size:22px">'+safe(subject)+'</h2>'+blocks+cta+(replyUrl?'<div style="text-align:center;margin:18px 0 24px"><a href="'+safe(replyUrl)+'" style="border:1px solid #456782;color:#173b57;text-decoration:none;padding:13px 18px;border-radius:9px;font-weight:800;display:inline-block">'+(button?'Poser une question à Mécascope':'Répondre à Mécascope')+'</a>'+(button?'<p style="font-size:12px;color:#526b7c;margin:8px 0 0">Vous pouvez nous écrire avant de payer, sans engagement.</p>':'')+'</div>':'')+'<p style="color:#647b8b;font-size:12px;margin-top:25px;border-top:1px solid #e2e8ed;padding-top:16px">Le montant de 7,90 € couvre la transmission d’un lien fournisseur vérifié. Il ne comprend pas l’achat de la pièce. Le stock, la compatibilité définitive et les conditions du fournisseur restent à confirmer.</p></div>'+passiveMailFooter()+'</div></div>';
}
async function mail(to,subject,content,button,idempotencyKey,text,replyUrl){
 if(!process.env.RESEND_API_KEY||!process.env.MECASCOPE_MAIL_FROM)throw Error('E-mail Mécascope non configuré');
 const html=renderMail(subject,content,button,replyUrl);
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json',...(idempotencyKey?{'Idempotency-Key':idempotencyKey}:{})},body:JSON.stringify({from:process.env.MECASCOPE_MAIL_FROM,to:[to],subject:'Mécascope — '+subject,html,...(text?{text}:{})}),signal:AbortSignal.timeout(12000)});
 const d=await j(r);if(!r.ok||!d?.id)throw Error('E-mail non confirmé par Resend');return d.id;
}
const publicUrl='https://xn--mcascope-b1a.fr';
const mailReplySignature=(id,channel,expiry)=>createHmac('sha256',key()).update('meca-passif-reponse-v1:'+id+':'+channel+':'+expiry).digest('hex');
function mailReplyUrl(id,commercial){
 const channel=commercial?'offre':'echange',expiry=Math.floor(Date.now()/1000)+30*86400;
 return publicUrl+'/passif-repondre.html?t='+encodeURIComponent([id,channel,expiry,mailReplySignature(id,channel,expiry)].join('.'));
}
function readMailReply(token){
 const [id,channel,expiration,signature,...extra]=String(token||'').split('.');
 if(extra.length||!validId(id)||!['offre','echange'].includes(channel)||!/^\d{10}$/.test(expiration||'')||Number(expiration)<Date.now()/1000||!/^[a-f0-9]{64}$/.test(signature||''))return null;
 return timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(mailReplySignature(id,channel,expiration),'hex'))?{id,channel}:null;
}
const offerTemplate=(p,token)=>{
 const paymentUrl=publicUrl+'/passif-paiement.html?token='+token;
 const d=p.proposition_details||{};
 const c=normalCriteria(p.criteres);
 const requested=clean(c.part||p.titre_piece||'pièce mécanique',140);
 const brand=clean(c.brand,75),model=clean(c.model,90),year=clean(c.year,4);
 const oem=clean(c.ref||c.gearbox_ref,75);
 const vehicle=[brand,model,year].filter(Boolean).join(' · ');
 const form=d.civilite||p.civilite||'neutre';
 const salutation=form==='madame'&&p.nom?'Bonjour Madame '+p.nom+',':form==='monsieur'&&p.nom?'Bonjour Monsieur '+p.nom+',':('Bonjour '+([p.prenom,p.nom].filter(Boolean).join(' ')||'Madame, Monsieur')+',');
 const verifiedExact=d.reference==='exacte'&&d.model===true&&d.year==='exacte';
 const subject='Bonne nouvelle : une annonce pour votre '+requested;
 const introduction=verifiedExact
  ?'Bonne nouvelle ! À la suite de votre recherche, Mécascope 2.0 a identifié une annonce dont les critères vérifiés correspondent exactement à votre demande.'
  :'Bonne nouvelle ! À la suite de votre recherche, Mécascope 2.0 a identifié une annonce pouvant correspondre à la pièce recherchée. Les critères vérifiés sont détaillés ci-dessous.';
 const body=d.fullText||[
  salutation,
  introduction,
  'PIÈCE RECHERCHÉE\n• '+requested+(brand?' — '+brand:'')+(model?' '+model:'')+(year?' ('+year+')':'')+(oem?'\n• Référence OEM demandée : '+oem:''),
  'ANNONCE IDENTIFIÉE\n'+proposalFacts(d).map(line=>'• '+line).join('\n'),
  d.message?'PRÉCISIONS DE MÉCASCOPE\n'+d.message:'',
  'Pour recevoir le lien de l’annonce correspondant à votre recherche, cliquez sur le bouton « Débloquer le lien · 7,90 € » ci-dessous et effectuez votre règlement sécurisé par carte bancaire.',
  'La prestation de transmission du lien est facturée 7,90 € TTC. Ce montant ne comprend pas l’achat de la pièce chez le fournisseur ni les éventuels frais de livraison.',
  'Une fois le paiement confirmé par Stripe, le lien du fournisseur vous sera communiqué automatiquement par e-mail et accessible depuis la page de confirmation.',
  'Le prix, le stock et la compatibilité définitive restent à confirmer auprès du vendeur avant commande.',
  'Cordialement,\nL’équipe Mécascope'
 ].filter(Boolean).join('\n\n');
 const replyUrl=publicUrl+'/passif-repondre.html?t='+token;
 return {subject,body,paymentUrl,replyUrl,text:body+'\n\nDébloquer le lien · 7,90 € TTC : '+paymentUrl+'\n\nPoser une question à Mécascope (sans paiement) : '+replyUrl};
};
const canOffer=p=>p.statut==='piste_a_verifier'&&!expired(p)&&p.preuve_verifiee_le&&safePassiveProviderUrl(p.fournisseur_url)&&!p.paiement_confirme_le&&!p.stripe_session_id&&isEmail(p.email);
const offerGuard=p=>noCheckout+'&statut=eq.piste_a_verifier&preuve_verifiee_le=eq.'+encodeURIComponent(p.preuve_verifiee_le)+
 '&proposition_jeton_hash='+(p.proposition_jeton_hash?'eq.'+encodeURIComponent(p.proposition_jeton_hash):'is.null');

export default async function handler(req,res){
 res.setHeader('Cache-Control','private,no-store');
 if(!['GET','POST'].includes(req.method))return fail(res,405,'Méthode non autorisée');
 if(!base()||!key()||!pub())return fail(res,503,'Service de veille indisponible');
 const action=clean(req.body?.action||req.query?.operation||req.query?.action,40);
 if(req.method==='POST'&&!String(req.headers.authorization||'').startsWith('Bearer ')){
  try{if(new URL(req.headers.origin).host!==req.headers.host)return fail(res,403,'Origine non autorisée')}catch{return fail(res,403,'Origine non autorisée')}
 }
 try{
  if(action==='cron'){
   if(req.method!=='GET'||!checkCron(req))return fail(res,401,'Accès planificateur refusé');
   const jobs=await db('rpc/meca_passif_claim',{method:'POST',body:{p_limit:4}});
   const results=await Promise.allSettled(jobs.map(async p=>{
    try{return (await runSearch(p)).length}
    catch(e){await update(p.id,{prochaine_recherche_le:new Date(Date.now()+45*60000).toISOString()},editable).catch(()=>{});throw e}
   }));
   return res.json({ok:true,verifies:results.filter(x=>x.status==='fulfilled').length,pistes:results.reduce((a,x)=>a+(x.status==='fulfilled'?x.value:0),0),a_reprendre:results.filter(x=>x.status==='rejected').length});
  }
  if(action==='register'){
   if(req.method!=='POST')return fail(res,405,'Méthode interdite');
   const user=await auth(req);
   if(!user?.id)return fail(res,401,'Session de recherche expirée');
   const id=clean(req.body?.recherche_id,40),nom=clean(req.body?.nom,90),prenom=clean(req.body?.prenom,90),
   email=clean(req.body?.email,254).toLowerCase(),telephone=clean(req.body?.telephone,24), duration=dateRange(req.body?.duree);
   if(!validId(id)||nom.length<2||!isEmail(email)||!isPhone(telephone)||!duration||req.body?.consent!==true)
    return fail(res,400,'Renseignez le prénom, nom, e-mail, téléphone, la durée et votre accord explicite.');
   const userHeaders=tokenHeaders(cookieToken(req));
   const own=await fetch(base()+'/rest/v1/rpc/meca_auto_recherche_apercu',{method:'POST',headers:userHeaders,body:JSON.stringify({p_id:id}),signal:AbortSignal.timeout(9000)});
   const preview=await j(own);
   if(!own.ok||!preview||preview.statut!=='terminee'||Number(preview.liens_disponibles||0)>0)return fail(res,409,'Cette recherche ne peut pas être inscrite en veille passive.');
   const original=await fetch(base()+'/rest/v1/rpc/meca_auto_reprendre_dossier',{method:'POST',headers:userHeaders,body:JSON.stringify({p_id:id,p_usage:'criteres'}),signal:AbortSignal.timeout(9000)});
   const criteres=normalCriteria(await j(original));
   if(!original.ok||!validCriteria(criteres))return fail(res,403,'Les critères ne sont pas accessibles');
   const existing=(await db(table+'?recherche_id=eq.'+id+'&select=id,statut,expire_le,motif_cloture'))?.[0];
   if(existing){
    if(existing.statut==='cloture'||expired(existing))return fail(res,409,'Cette veille est terminée. Relancez une recherche pour vous inscrire à nouveau.');
    return res.json({ok:true,deja_inscrit:true,message:'Votre recherche est déjà inscrite en veille. Aucun paiement à ce stade.'});
   }
   const data={recherche_id:id,utilisateur:user.id,prenom,nom,email,telephone,criteres,zone:effectiveZone(criteres),statut:'veille',origine_dossier:'web',...duration};
   await rememberContact(data,req.body?.marketing===true);
   await db(table+'?on_conflict=recherche_id',{method:'POST',prefer:'resolution=ignore-duplicates,return=minimal',body:data});
   return res.json({ok:true,message:'Votre veille est enregistrée gratuitement. Nous vous appellerons si une correspondance est vérifiée pendant le délai choisi.'});
  }
  if(action==='human-criteria'){
   if(req.method!=='GET')return fail(res,405,'Méthode interdite');
   const token=clean(req.query?.token,80);
   if(!/^[a-f0-9]{64}$/.test(token))return fail(res,404,'Lien de reprise indisponible');
   const p=(await db(table+'?humain_jeton_hash=eq.'+hash(token)+'&humain_expire_le=gt.'+encodeURIComponent(new Date().toISOString())+'&select=nom,prenom,email,telephone,criteres&limit=1'))?.[0];
   if(!p)return fail(res,404,'Lien de reprise indisponible ou expiré');
   return res.json({ok:true,criteres:normalCriteria(p.criteres),contact:{nom:p.nom,prenom:p.prenom,email:p.email,telephone:p.telephone}});
  }
  if(action==='offer-status'){
   const token=clean(req.query?.token||req.body?.token,80);
   const p=token?await byToken(token):await byPaidProof(clean(req.query?.dossier||req.body?.dossier,40),clean(req.query?.preuve||req.body?.preuve,80));
   if(!p||!['offre_envoyee','paye'].includes(p.statut))return fail(res,404,'Proposition indisponible');
   const supplier=p.statut==='paye'&&p.paiement_confirme_le?safePassiveProviderUrl(p.fournisseur_url):null;
   const reviewUrl=supplier?await passiveReviewInvitation(p,db):null;
   return res.json({ok:true,statut:p.statut,titre:p.titre_piece||'',prix_centimes:790,client:p.prenom,...(supplier?{lien:supplier.href,site:supplier.hostname,description:p.fournisseur_note||''}:{}),...(reviewUrl?{reviewUrl}:{})});
  }
  if(action==='answer-passive'){
   if(req.method!=='POST')return fail(res,405,'Méthode interdite');
   const token=clean(req.body?.token,180);
   const scoped=readMailReply(token);
   const p=scoped?await row(scoped.id):await byToken(token);
   if(!p||(!scoped&&(!p.proposition_envoyee_le||!['offre_envoyee','paye'].includes(p.statut))))return fail(res,403,'Lien de réponse invalide ou expiré.');
   const content=clean(req.body?.message,2200);
   if(content.length<12)return fail(res,400,'Décrivez votre demande en au moins 12 caractères.');
   if(/(?:https?:\/\/|www\.)/i.test(content))return fail(res,400,'Merci de retirer les liens de votre message.');
   const commercial=!scoped||scoped.channel==='offre';
   const existing=await db('meca_clients_passifs_messages?passif_id=eq.'+p.id+'&type=in.(question_offre,reponse_client)&select=envoye_le&order=envoye_le.desc&limit=1');
   if(existing?.[0]&&Date.now()-Date.parse(existing[0].envoye_le)<60*1000)return fail(res,429,'Votre précédent message est déjà enregistré. Réessayez dans une minute.');
   await db('meca_clients_passifs_messages',{method:'POST',body:{passif_id:p.id,sujet:commercial?'Question du client sur la proposition':'Réponse du client',contenu:content,type:commercial?'question_offre':'reponse_client'}});
   await update(p.id,{dernier_message_le:new Date().toISOString(),...(commercial?{contestation_recue_le:new Date().toISOString()}:{})});
   return res.json({ok:true,message:'Votre réponse a été ajoutée à votre dossier Mécascope.'});
  }
  // Réclamation après paiement : le jeton de proposition donne accès à son propre dossier uniquement.
  if(action==='contest'){
   if(req.method!=='POST')return fail(res,405,'Méthode interdite');
   const token=clean(req.body?.token,80),p=token?await byToken(token):await byPaidProof(clean(req.body?.dossier,40),clean(req.body?.preuve,80));
   if(!p||p.statut!=='paye'||!p.paiement_confirme_le)return fail(res,403,'Un paiement confirmé est nécessaire.');
   const content=clean(req.body?.message,2200);
   if(content.length<12)return fail(res,400,'Décrivez votre demande en au moins 12 caractères.');
   if(/(?:https?:\/\/|www\.)/i.test(content))return fail(res,400,'Merci de retirer les liens de votre message.');
   const existing=await db('meca_clients_passifs_messages?passif_id=eq.'+p.id+'&type=eq.contestation&select=envoye_le&order=envoye_le.desc&limit=1');
   if(existing?.[0]&&Date.now()-Date.parse(existing[0].envoye_le)<5*60*1000)return fail(res,429,'Votre précédent message est déjà enregistré. Réessayez dans quelques minutes.');
   await db('meca_clients_passifs_messages',{method:'POST',body:{passif_id:p.id,sujet:'Contestation / question du client après paiement',contenu:content,type:'contestation'}});
   await update(p.id,{dernier_message_le:new Date().toISOString(),contestation_recue_le:new Date().toISOString()});
   return res.json({ok:true,message:'Votre message a été transmis à Mécascope et ajouté à votre dossier. Nous vous répondrons par e-mail.'});
  }
  if(action==='pay'){
   if(req.method!=='POST')return fail(res,405,'Méthode interdite');
   if(req.body?.acceptLegal!==true)return fail(res,400,'Acceptez les CGV avant de régler la prestation.');
   const token=clean(req.body?.token,80),p=await byToken(token);
   if(!p)return fail(res,404,'Proposition expirée ou inconnue');
   if(p.paiement_confirme_le)return res.json({ok:true,paye:true});
   if(p.statut!=='offre_envoyee'||!safePassiveProviderUrl(p.fournisseur_url)||!p.preuve_verifiee_le)return fail(res,409,'Lien non vérifié ou offre non prête');
   if(!/^(?:sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY||'')||process.env.MECASCOPE_ENABLE_LIVE_BILLING!=='true')return fail(res,503,'Paiement non activé');
   if(p.stripe_session_id){
    const old=await fetch('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(p.stripe_session_id),{headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY},signal:AbortSignal.timeout(10000)});
    const prior=await j(old);
    if(prior?.status==='open'&&prior?.url?.startsWith('https://checkout.stripe.com/'))return res.json({ok:true,checkout_url:prior.url});
    if(prior?.payment_status==='paid')return fail(res,409,'Paiement reçu : synchronisation en cours. Aucun nouveau paiement lancé.');
    // Ne jamais créer une seconde session si Stripe est indisponible ou si un règlement est encore en cours.
    if(!old.ok||prior?.status!=='expired')return fail(res,409,'La session précédente doit être confirmée ou expirée par Stripe avant un nouveau paiement.');
    const reset=await update(p.id,{stripe_session_id:null,checkout_revision:Number(p.checkout_revision||0)+1},'&statut=eq.offre_envoyee&paiement_confirme_le=is.null&stripe_session_id=eq.'+encodeURIComponent(p.stripe_session_id));
    if(!reset)return fail(res,409,'La session a changé. Rechargez la proposition.');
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
   const linked=await update(p.id,{stripe_session_id:session.id},'&statut=eq.offre_envoyee&paiement_confirme_le=is.null&proposition_jeton_hash=eq.'+hash(token)+'&checkout_revision=eq.'+(p.checkout_revision||0)+'&or=(stripe_session_id.is.null,stripe_session_id.eq.'+encodeURIComponent(session.id)+')');
   if(!linked)return fail(res,409,'Session non reliée. Rechargez la proposition avant de payer.');
   return res.json({ok:true,checkout_url:session.url});
  }
  if(!['list','search','save-offer','send-offer','message','close','from-dossier','human-link','badge','ack-match','offer-context','prepare-offer','preview-after-payment','preview-sent-offer','ack-contestation','offer-copy','record-decline','track-offer'].includes(action))return fail(res,400,'Action inconnue');
  if(req.method!=='POST')return fail(res,405,'Méthode interdite');
  if(!await adminAuthorized(req))return fail(res,403,'Accès administrateur refusé');
  if(action==='badge')return res.json(await db('rpc/meca_passif_badge',{method:'POST',body:{p_id:null,p_revision:null}}));
  if(action==='ack-match'){
   const id=clean(req.body?.id,40),wanted=req.body?.revision??null;
   if(!validId(id)||wanted!==null&&(!Number.isInteger(wanted)||wanted<0||wanted>2147483647))return fail(res,400,'Correspondance invalide');
   const result=await db('rpc/meca_passif_badge',{method:'POST',body:{p_id:id,p_revision:wanted}});
   if(!result?.ok)return fail(res,404,'Dossier introuvable');
   if(result.stale)return fail(res,409,'Une nouvelle correspondance est arrivée. Actualisez le dossier.');
   return res.json({ok:true});
  }
  if(action==='list'){
   const entries=await db(table+LOOKUP_PREFIX+'&order=cree_le.desc&limit=400');
   const closedFolders=new Set(entries?.length?await db('rpc/meca_passif_dossiers_clotures',{method:'POST',body:{p_ids:entries.map(p=>p.id)}}):[]);
   return res.json({clients:(entries||[]).map(p=>({...p,dossier_cloture:closedFolders.has(p.id),expire:Boolean(expired(p)),offre_directe:!p.consentement_veille_le&&Boolean(p.dossier_id),correspondance_non_lue:['veille','contacte'].includes(p.statut)&&!expired(p)&&Array.isArray(p.pistes)&&p.pistes.length>0&&Number(p.correspondance_revision)>Number(p.correspondance_lue_revision),contestation_non_lue:!!p.contestation_recue_le&&(!p.contestation_lue_le||Date.parse(p.contestation_recue_le)>Date.parse(p.contestation_lue_le))}))});
  }
  if(action==='ack-contestation'){
   const id=clean(req.body?.id,40);
   if(!validId(id))return fail(res,400,'Dossier invalide');
   const p=await row(id);
   if(!p)return fail(res,404,'Dossier introuvable');
   if(p.contestation_recue_le)await update(id,{contestation_lue_le:new Date().toISOString()});
   return res.json({ok:true});
  }
  if(action==='offer-copy'){
   const passifId=clean(req.body?.passif_id,40),dossierId=clean(req.body?.dossier_id,40);
   if(Boolean(passifId)===Boolean(dossierId)||passifId&&!validId(passifId)||dossierId&&!validId(dossierId))return fail(res,400,'Dossier invalide');
   const p=passifId?await row(passifId):await db('rpc/meca_passif_source',{method:'POST',body:{p_id:dossierId}});
   if(!p)return fail(res,404,'Dossier introuvable');
   const livePreview=req.body?.preview===true;
   const provider=livePreview?safePassiveProviderUrl(clean(req.body?.url,1900)):null;
   if(livePreview&&!provider)return fail(res,400,'Renseignez le lien HTTPS du fournisseur dans le champ réservé.');
   let details;
   try{details=normalizeOfferDetails(req.body?.details||{},provider)}catch(error){return fail(res,400,error.message)}
   if(livePreview&&isPrivateOfferText(clean(req.body?.titre,220),provider))return fail(res,400,'Retirez le lien de la désignation de la pièce.');
   const previewP={
    ...p,nom:clean(p.nom,90)||'Client',prenom:clean(p.prenom,90),
    criteres:normalCriteria(p.criteres),titre_piece:clean(req.body?.titre,220)||clean(p.titre_piece,220),
    proposition_details:livePreview?details:{...details,fullText:undefined}
   };
   const model=offerTemplate(previewP,'0'.repeat(64));
   if(livePreview)return res.json({ok:true,subject:'Mécascope — '+model.subject,text:model.body,html:renderMail(model.subject,model.body,model.paymentUrl,model.replyUrl)});
   return res.json({ok:true,subject:model.subject,text:model.body});
  }
  if(action==='preview-after-payment'||action==='preview-sent-offer'){
   const id=clean(req.body?.id,40);
   if(!validId(id))return fail(res,400,'Dossier invalide');
   const p=await row(id);
   if(!p?.fournisseur_url||!p?.titre_piece||!p.preuve_verifiee_le)return fail(res,409,'Une pièce et un lien vérifiés sont nécessaires à cet aperçu.');
   if(action==='preview-sent-offer'&&!['offre_envoyee','paye'].includes(p.statut))return fail(res,409,'L’offre n’a pas encore été envoyée.');
   if(action==='preview-after-payment'){
    const proof=p.paiement_confirme_le&&p.stripe_session_id?passiveClaimProof(p.id,p.stripe_session_id,process.env.STRIPE_WEBHOOK_SECRET):'';
    const claimUrl=proof?'https://xn--mcascope-b1a.fr/passif-paiement.html?dossier='+p.id+'&preuve='+proof:'https://xn--mcascope-b1a.fr/passif-paiement.html';
    const reviewUrl=p.paiement_confirme_le?await passiveReviewInvitation(p,db):'/avis-client.html?apercu=1';
    return res.json({ok:true,subject:'Merci pour votre paiement Mécascope · 7,90 €',text:'Merci pour votre paiement de 7,90 € TTC.\n\nBonjour '+(p.civilite==='madame'?'Madame '+p.nom:p.civilite==='monsieur'?'Monsieur '+p.nom:p.prenom)+',\n\nVotre prestation Mécascope est réglée. Voici le lien de la pièce '+p.titre_piece+' :\n'+p.fournisseur_url+'\n\nPour nous contacter ou contester la prestation, utilisez le bouton ci-dessous.'+(reviewUrl?'\n\nLaisser un avis sur Mécascope : formulaire facultatif.':'')+'\n\nCordialement,\nL’équipe Mécascope',html:renderPassivePaidMail(p,{claimUrl,reviewUrl})});
   }
   const sample=offerTemplate(p,'0'.repeat(64));
   return res.json({ok:true,subject:sample.subject,text:sample.body,html:renderMail(sample.subject,sample.body,sample.paymentUrl)});
  }
  if(action==='offer-context'){
   if(req.method!=='POST')return fail(res,405,'Méthode interdite');
   const dossier=clean(req.body?.dossier_id,40), passiveId=clean(req.body?.passif_id,40);
   if((dossier&&!validId(dossier))||(passiveId&&!validId(passiveId))||Boolean(dossier)===Boolean(passiveId))return fail(res,400,'Dossier invalide');
   const fields='id,statut,fournisseur_url,titre_piece,fournisseur_note,preuve_verifiee_le,proposition_envoyee_le,suivi_cloture_le,offre_signalee_envoyee_le,offre_acceptee_le,offre_refusee_le,paiement_confirme_le,pistes,proposition_details,civilite,zone,expire_le,duree_jours,motif_cloture,consentement_veille_le,dossier_id,derniere_recherche_le,cree_le,correspondance_revision,correspondance_lue_revision,contestation_recue_le,contestation_lue_le';
   const source=passiveId
    ?(await db(table+'?id=eq.'+passiveId+'&select='+fields+',nom,prenom,email,telephone,criteres&limit=1'))?.[0]
    :await db('rpc/meca_passif_source',{method:'POST',body:{p_id:dossier}});
   if(!source)return fail(res,404,'Dossier introuvable');
   const passif=passiveId?source:(await db(table+'?or=(dossier_id.eq.'+dossier+',recherche_id.eq.'+dossier+')&select='+fields+'&limit=1'))?.[0]||null;
   const messages=passif?(await db('rpc/meca_passif_courriels',{method:'POST',body:{p_id:passif.id}}))||[]:[];
   return res.json({ok:true,dossier:{id:dossier||passiveId,nom:clean(source.nom,90),prenom:clean(source.prenom,90),email:clean(source.email,254).toLowerCase(),telephone:clean(source.telephone,24),criteres:normalCriteria(source.criteres)},passif:passif?{...passif,expire:Boolean(expired(passif)),offre_directe:!passif.consentement_veille_le&&Boolean(passif.dossier_id),
    correspondance_non_lue:['veille','contacte'].includes(passif.statut)&&!expired(passif)&&Array.isArray(passif.pistes)&&passif.pistes.length>0&&Number(passif.correspondance_revision)>Number(passif.correspondance_lue_revision),
    contestation_non_lue:!!passif.contestation_recue_le&&(!passif.contestation_lue_le||Date.parse(passif.contestation_recue_le)>Date.parse(passif.contestation_lue_le))}:null,
    messages,expire:Boolean(passiveId&&expired(source))});
  }
  if(action==='from-dossier'){
   const dossier=clean(req.body?.dossier_id,40),direct=req.body?.offre_directe===true;
   if(!validId(dossier))return fail(res,400,'Dossier invalide');
   const prior=(await db(table+'?or=(dossier_id.eq.'+dossier+',recherche_id.eq.'+dossier+')&select=id,statut,expire_le,motif_cloture,consentement_veille_le&limit=1'))?.[0];
   const priorActive=prior&&!expired(prior)&&prior.statut!=='cloture';
   if(priorActive&&(direct||prior.consentement_veille_le||!waiting(prior)))return res.json({ok:true,id:prior.id});
   const duration=direct?{}:dateRange(req.body?.duree);
   if(!direct&&(!duration||req.body?.consent!==true))return fail(res,400,'Confirmez l’accord téléphonique du client et choisissez la durée.');
   const source=await db('rpc/meca_passif_source',{method:'POST',body:{p_id:dossier}});
   if(!source)return fail(res,404,'Dossier introuvable');
   const nom=clean(source.nom,90)||'Client Mécascope',prenom=clean(source.prenom,90),email=clean(source.email,254).toLowerCase();
   const existingPhone=clean(source.telephone,24),telephone=isPhone(existingPhone)?existingPhone:clean(req.body?.telephone,24);
   const criteres=normalCriteria(source.criteres);
   if(!isEmail(email))return fail(res,409,'Une adresse e-mail valide doit être renseignée dans le dossier avant de proposer le paiement.');
   if(!direct&&(!isPhone(telephone)||!validCriteria(criteres)))return fail(res,409,'La veille nécessite un téléphone valide ainsi que la marque, le modèle et la pièce du dossier.');
   const data={dossier_id:dossier,origine_dossier:source.origine,utilisateur:source.utilisateur||null,recherche_id:source.origine==='web'?dossier:null,
    nom,prenom,email,telephone,criteres,zone:effectiveZone(criteres),statut:direct?'contacte':'veille',...duration};
   if(priorActive){
    const transitioned=await update(prior.id,{telephone,...duration,prochaine_recherche_le:new Date().toISOString(),...(prior.statut==='contacte'?{statut:'veille'}:{})},editable+'&consentement_veille_le=is.null');
    if(!transitioned)return fail(res,409,'Le dossier a évolué. Rechargez-le avant de le reprendre.');
    return res.json({ok:true,id:transitioned.id});
   }
   if(prior){
    const reset=await update(prior.id,{...data,expire_le:duration.expire_le||null,duree_jours:duration.duree_jours||null,consentement_veille_le:duration.consentement_veille_le||null,motif_cloture:null,suivi_cloture_le:null,offre_signalee_envoyee_le:null,offre_acceptee_le:null,offre_refusee_le:null,pistes:[],correspondance_urls:[],fournisseur_url:null,titre_piece:null,preuve_verifiee_le:null,fournisseur_note:null,proposition_details:null,proposition_jeton_hash:null,proposition_envoyee_le:null,derniere_recherche_le:null,prochaine_recherche_le:new Date().toISOString()},noCheckout+'&statut=in.(veille,piste_a_verifier,contacte,cloture)');
    if(!reset)return fail(res,409,'Le dossier a évolué. Rechargez-le avant de le reprendre.');
    return res.json({ok:true,id:reset.id});
   }
   const saved=await db(table,{method:'POST',prefer:'return=representation',body:data});
   return res.json({ok:true,id:saved[0].id});
  }
  const id=clean(req.body?.id,40),p=validId(id)?await row(id):null;
  if(!p)return fail(res,404,'Client passif introuvable');
  if(action==='track-offer'||action==='record-decline'){
   const choice=action==='record-decline'
    ?(typeof req.body?.declined==='boolean'?(req.body.declined?'declined':'undo-decline'):'')
    :req.body?.choice;
   const now=new Date().toISOString();
   const values={
    sent:{offre_signalee_envoyee_le:p.offre_signalee_envoyee_le||now},
    declined:{offre_refusee_le:p.offre_refusee_le||now,offre_acceptee_le:null},
    accepted:{offre_acceptee_le:p.offre_acceptee_le||now,offre_refusee_le:null},
    'undo-decline':{offre_refusee_le:null},
    'undo-accept':{offre_acceptee_le:null}
   };
   if(typeof choice!=='string'||!Object.hasOwn(values,choice))return fail(res,400,'Statut de suivi invalide.');
   if(p.paiement_confirme_le||p.suivi_cloture_le||p.statut==='cloture'||expired(p))return fail(res,409,'Cette recherche passive est terminée ou déjà payée.');
   const updated=await update(id,values[choice],'&paiement_confirme_le=is.null&suivi_cloture_le=is.null&statut=neq.cloture');
   if(!updated)return fail(res,409,'Le dossier a changé : actualisez-le.');
   return res.json({ok:true,offre_refusee_le:updated.offre_refusee_le});
  }
  if(action==='human-link'){
   if(!validCriteria(normalCriteria(p.criteres)))return fail(res,409,'Critères incomplets : complétez la recherche du dossier avant de préparer la reprise.');
   const token=randomBytes(32).toString('hex');
   await update(id,{humain_jeton_hash:hash(token),humain_expire_le:new Date(Date.now()+7*86400000).toISOString()});
   return res.json({ok:true,url:publicUrl+'/recherche-automatique.html?passif_humain='+token});
  }
  if(action==='search'){
   if(!waiting(p)||expired(p))return fail(res,409,'La veille n’est plus active.');
   if(!validCriteria(normalCriteria(p.criteres)))return fail(res,400,'Critères de pièce incomplets');
   const pistes=await runSearch(p);
   return res.json({ok:true,pistes});
  }
  if(action==='save-offer'){
   if(!waiting(p)||expired(p))return fail(res,409,'La veille est terminée ou l’offre déjà envoyée.');
   const u=safePassiveProviderUrl(clean(req.body?.url,1900)),title=clean(req.body?.titre,220);
   if(!u||title.length<6||req.body?.verifie!==true)return fail(res,400,'Lien HTTPS fournisseur, titre précis et contrôle manuel obligatoires');
   if(isPrivateOfferText(title,u))return fail(res,400,'Indiquez uniquement la désignation de la pièce, sans lien ni nom de domaine.');
   let details=null;
   if(req.body?.details!==undefined){
    try{details=normalizeOfferDetails(req.body.details,u)}catch(e){return fail(res,400,e.message)}
   }
   const next=await update(id,{proposition_details:details,titre_piece:title,fournisseur_url:u.href,fournisseur_note:clean(req.body?.note,1200),preuve_verifiee_le:new Date().toISOString(),statut:'piste_a_verifier',proposition_jeton_hash:null,proposition_envoyee_le:null},editable);
   if(!next)return fail(res,409,'Le dossier a changé. Rechargez-le.');
   return res.json({ok:true,statut:next.statut,message:'Piste contrôlée enregistrée. Vérifiez que le client cherche toujours la pièce.'});
  }
  if(action==='message'){
   const subject=clean(req.body?.sujet,150),body=clean(req.body?.contenu,3000);
   if(subject.length<4||body.length<10)return fail(res,400,'Sujet ou message trop court');
   if(req.body?.reponse_proposition===true){
    if(!['offre_envoyee','paye'].includes(p.statut))return fail(res,409,'La proposition doit avoir été envoyée.');
    if(p.statut!=='paye'&&isPrivateOfferText(body,safePassiveProviderUrl(p.fournisseur_url)))return fail(res,400,'Ne communiquez pas le lien fournisseur ni une adresse web avant le règlement.');
   }
   const commercial=req.body?.commercial===true||req.body?.reponse_contestation===true||req.body?.reponse_proposition===true;
   const replyUrl=mailReplyUrl(p.id,commercial);
   const resendId=await mail(p.email,subject,'Bonjour '+p.prenom+',\n\n'+body,undefined,undefined,body+'\n\nRépondre à Mécascope : '+replyUrl,replyUrl);
   await db('meca_clients_passifs_messages',{method:'POST',body:{passif_id:id,sujet:subject,contenu:body,type:req.body?.reponse_contestation===true?'reponse_contestation':commercial?'reponse_offre':'information',resend_id:resendId}});
   await update(id,{dernier_message_le:new Date().toISOString(),...(req.body?.reponse_contestation===true?{contestation_lue_le:new Date().toISOString()}:{})});
   return res.json({ok:true,message:'Message envoyé via Resend et enregistré dans la conversation du dossier.'});
  }
  if(action==='prepare-offer'){
   if(req.method!=='POST')return fail(res,405,'Méthode interdite');
   if(!canOffer(p))return fail(res,409,'Une piste vérifiée et une adresse e-mail valide sont nécessaires.');
   const token=randomBytes(32).toString('hex');
   const draft=await update(id,{proposition_jeton_hash:hash(token)},offerGuard(p));
   if(!draft)return fail(res,409,'Le dossier a changé. Rechargez-le avant de préparer la proposition.');
   const {subject,body,paymentUrl,replyUrl,text}=offerTemplate(draft,token);
   return res.json({ok:true,token,url:paymentUrl,subject:'Mécascope — '+subject,text,html:renderMail(subject,body,paymentUrl,replyUrl),to:draft.email});
  }
  if(action==='send-offer'){
   if(!canOffer(p))return fail(res,409,'Une piste vérifiée et non facturée est nécessaire');
   if(req.body?.confirmation_client!==true)return fail(res,400,'Confirmez que le client recherche toujours la pièce avant de facturer.');
   const supplied=req.body?.draft_token;
   if(p.proposition_details&&supplied===undefined)return fail(res,409,'Prévisualisez la proposition avant de l’envoyer.');
   if(supplied!==undefined&&(typeof supplied!=='string'||!/^[a-f0-9]{64}$/.test(supplied)||hash(supplied)!==p.proposition_jeton_hash))
    return fail(res,409,'Le brouillon a changé. Préparez une nouvelle proposition avant de l’envoyer.');
   const token=supplied||randomBytes(32).toString('hex');
   const {subject,body,paymentUrl,replyUrl,text}=offerTemplate(p,token);
   const offered=await update(id,{proposition_jeton_hash:hash(token),statut:'offre_envoyee',proposition_envoyee_le:null},offerGuard(p));
   if(!offered)return fail(res,409,'La proposition a déjà été ouverte ou le dossier a changé.');
   let resendId;
   try{resendId=await mail(p.email,subject,body,paymentUrl,'meca-passif-offre-'+id+'-'+hash(token).slice(0,16),text,replyUrl)}
   catch(error){
    await update(id,{proposition_jeton_hash:supplied?hash(token):null,statut:'piste_a_verifier'},noCheckout+'&statut=eq.offre_envoyee&proposition_jeton_hash=eq.'+hash(token)).catch(()=>{});
    throw error;
   }
   const sent=new Date().toISOString();
   await update(id,{proposition_envoyee_le:sent},'&proposition_jeton_hash=eq.'+hash(token));
   await db('meca_clients_passifs_messages',{method:'POST',body:{passif_id:id,sujet:subject,contenu:body,type:'offre',resend_id:resendId}});
   return res.json({ok:true,message:'Proposition à 7,90 € envoyée au client par e-mail. Aucun débit effectué.'});
  }
  if(action==='close'){
   if(p.suivi_cloture_le||p.statut==='cloture')return res.json({ok:true});
   const now=new Date().toISOString();
   // An offer already sent stays payable. Only its admin follow-up is closed.
   const closed=waiting(p)
    ?await update(id,{statut:'cloture',motif_cloture:'admin',suivi_cloture_le:now},editable+'&suivi_cloture_le=is.null')
    :p.statut==='offre_envoyee'&&!p.paiement_confirme_le
     ?await update(id,{suivi_cloture_le:now},'&statut=eq.offre_envoyee&paiement_confirme_le=is.null&suivi_cloture_le=is.null')
     :null;
   if(!closed)return fail(res,409,'Le dossier a changé ou un paiement est déjà confirmé.');
   return res.json({ok:true});
  }
 }catch(e){console.error('passif API',clean(e?.message,220));return fail(res,e?.status===409?409:503,'Impossible de terminer cette action. Veuillez réessayer ou vérifier le dossier.')}
}