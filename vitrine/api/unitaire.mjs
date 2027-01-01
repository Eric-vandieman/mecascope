import {isOwner,isParticular,isProfessional,hasOwnerSession} from '../lib/owner-session.mjs';
import {readVehicleOptions,chooseVehicleOptions,acceptedVehicleOptions,vehicleOptionCatalog,vehicleOptionsDisclosure,vehicleOptionsTotal} from '../lib/vehicle-quote-options.mjs';
import {telephoneDecision,registerTelephoneDecision} from '../lib/devis-telephone.mjs';
import {confirmerRetrait,retraitApplicable,retraitDate} from '../lib/retractation-vehicule.mjs';
import {listClientMessageFiles,downloadClientMessageFile} from '../lib/client-message-files.mjs';
import {adminInspectionFiles} from '../lib/inspection-intake.mjs';
import {adminClientIntake} from '../lib/admin-client-intake.mjs';
import {modeDirect,devisDirect,prixDevisDirect,checkoutDevisDirect,expireRetiredVehicleCheckout,remboursementDevisDirect} from '../lib/paiement-devis-humain.mjs';
import {vehicleCgvVersion,vehicleCgvHash,vehicleCgvFile,vehicleCgvUrl,vehicleCgvAttachment} from '../lib/annexe-cgv-vehicule.mjs';
import {missionSubject,missionDraft,missionPreviewToken,missionPreviewConfirmed,missionBlockReason,missionRevision,vehicleQuote,agreedVehicleRate,vehicleQuoteTextWithoutNegotiation} from '../lib/ordre-mission.mjs';
import {collectInvoiceReview,reviewSecret} from '../lib/avis-facture.mjs';
import {administerInvoice} from '../lib/factures-directes.mjs';
import {CLE_RESERVATION_DEVIS,DEVIS_RESERVATION_CENTIMES,consentementEmpreinteHumaineV2,decompteEmpreinteHumaineV2,estEmpreinteHumaineV2,expressDevisDansDelai,montantAutorisationDevis,montantCaptureDevis,resultatHumainNotifie,tarifReservationDevis} from '../lib/empreinte-montant.mjs';
import empreinteCronTask from '../lib/empreinte-cron-task.mjs';
import {marketingHandler} from '../lib/marketing.mjs';
import empreinteRelancesTask from '../lib/empreinte-relances-task.mjs';
import {measureSms,DEFAULT_SMS} from '../lib/sms-text.mjs';
import {createHash,createHmac,randomUUID} from 'node:crypto';
const cookieName='__Host-mecascope-professional';
const hash=t=>createHash('sha256').update(String(t)).digest('hex');
const offers={
 web_mondiale:{label:'Recherche Web uniquement (sans contact fournisseur)',initial:null,balance:null,deposit:0,total:19},
 ciblee:{label:'Recherche ciblée',initial:'STRIPE_PRICE_CIBLEE_INITIAL',balance:'STRIPE_PRICE_CIBLEE_SUCCESS',deposit:19,total:39},
 approfondie:{label:'Recherche approfondie',initial:'STRIPE_PRICE_APPROFONDIE_INITIAL',balance:'STRIPE_PRICE_APPROFONDIE_SUCCESS',deposit:39,total:79},
 expert:{label:'Investigation Expert',initial:'STRIPE_PRICE_EXPERT_INITIAL',balance:'STRIPE_PRICE_EXPERT_SUCCESS',deposit:69,total:149}
};
function cookies(req){const v=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='));if(!v)return '';try{return decodeURIComponent(v.slice(cookieName.length+1))}catch{return ''}}
const origin=req=>{try{return new URL(req.headers.origin).host===req.headers.host}catch{return false}};
const safe=x=>String(x||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const obj=r=>r.json().catch(()=>null);
const required=()=>['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','SUPABASE_PUBLISHABLE_KEY','STRIPE_SECRET_KEY','RESEND_API_KEY','MECASCOPE_MAIL_FROM'].every(x=>!!process.env[x])
  &&/^sk_live_|^rk_live_/.test(process.env.STRIPE_SECRET_KEY||'');
const db=()=>{const k=process.env.SUPABASE_SERVICE_ROLE_KEY;return {base:process.env.SUPABASE_URL.replace(/\/$/,''),headers:{apikey:k,...(k.startsWith('eyJ')?{Authorization:'Bearer '+k}:{}),'Content-Type':'application/json'}}};
async function query(path,opts={}){const config=db();const r=await fetch(config.base+'/rest/v1/'+path,{...opts,headers:{...config.headers,...opts.headers},signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Database HTTP '+r.status);return obj(r)}
async function getAdmin(req){
 const bearer=String(req.headers.authorization||'');
 const token=cookies(req)||(bearer.startsWith('Bearer ')?bearer.slice(7):'');if(!token)return false;
 const r=await fetch(db().base+'/auth/v1/user',{headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
 if(!r.ok)return false;
 const u=await obj(r);if(!u?.id||!u.email_confirmed_at)return false;
 const a=await query('meca_admins?user_id=eq.'+encodeURIComponent(u.id)+'&select=user_id&limit=1');
 if(Array.isArray(a)&&a.length===1)return u.id;
 // L'administration historique utilise un autre registre d'habilitation.
 const verify=await fetch(db().base+'/rest/v1/rpc/synthese_administration',{
  method:'POST',headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:'{}',signal:AbortSignal.timeout(10000)});
 return verify.ok?u.id:false;
}
function vehicleCgvFor(d){
 if(!vehicleQuote(d))return null;
 const v=d.details?._meca_devis_cgv_version,h=d.details?._meca_devis_cgv_sha256;
 if(v===vehicleCgvVersion&&h===vehicleCgvHash)return {version:v,url:vehicleCgvUrl};
 if(v==='2026-12-12'&&h==='4e39e6dd06a43b7bd36464f5d242ad2d15b3b3d4f5ca3c602cc7234840142b5f')
  return {version:v,url:'/documents/CGV-Mecascope-2026-12-12.pdf'};
 return null;
}
function minimal(d){const offer=offers[d.offre];const negotiatedTotal=Number(d.devis_total_personnalise_centimes)||null;const negotiatedDeposit=Number(d.devis_acompte_personnalise_centimes)||null;const fullAmount=negotiatedTotal!==null?negotiatedTotal/100:offer?.total;const baseDeposit=negotiatedDeposit!==null?negotiatedDeposit/100:offer?.deposit;const expressFee=d.express_option==='24h'?50:d.express_option==='48h'?20:0;const tarifReservation=tarifReservationDevis(d)/100;const reservationFee=d.reservation_option?tarifReservation:0;
 const prepaid=d.options_paiement_avance===true;const later=(prepaid?0:(d.express_validee?expressFee:0))+(d.reservation_validee?reservationFee:0);
 const initial=devisDirect(d)?(prixDevisDirect(d)||0)/100:offer?baseDeposit+(prepaid?expressFee:0):null;
 const montantResultat=d.mode_paiement==='empreinte'&&d.resultat_verifie_le?montantCaptureDevis(d):null;
 const humainV2=estEmpreinteHumaineV2(d);
 const decompte=humainV2?decompteEmpreinteHumaineV2(d):null;
 return {decisionTelephone:telephoneDecision(d)?.decision||null,retractationDisponible:retraitApplicable(d),retractationLe:retraitDate(d),humainV2,decompte,vehicleQuote:vehicleQuote(d),vehicleRate:vehicleQuote(d)?agreedVehicleRate(d):null,
  ...(vehicleQuote(d)?{vehicleOptions:readVehicleOptions(d),vehicleOptionsAccepted:acceptedVehicleOptions(d),vehicleOptionsDisclosure}:{}),vehicleCgvUrl:vehicleCgvFor(d)?.url||null,interactiveQuote:d.details?._meca_devis_interactif===true,paiementDirect:devisDirect(d),debutPrevuLe:devisDirect(d)?d.details?._meca_devis_debut_prevu_le||null:null,debutRechercheLe:devisDirect(d)?d.recherche_debut_le||null:null,remboursementConfirme:devisDirect(d)&&Boolean(d.details?._meca_devis_rembourse_le),
  criteresHumains:humainV2?[d.details.brand,d.details.model,d.details.year,d.details.part].filter(Boolean).join(' · '):null,
  budgetHumain:humainV2?d.details.budget||null:null,finAutorisation:humainV2?d.empreinte_capture_avant||null:null,
  objectionType:humainV2?d.details._meca_objection_type||null:null,resultatNotifie:humainV2&&resultatHumainNotifie(d),resultatMontant:montantResultat===null?null:montantResultat/100,resultatPropose:!!d.resultat_verifie_le,resultatResumeClient:d.resultat_verifie_le?(d.resultat_resume_client||''):null,resultatClientAccepte:!!d.resultat_accepte_client_le,resultatClientRefuse:!!d.resultat_refuse_client_le,modePaiement:d.mode_paiement||'acompte_solde',empreinteStatut:d.empreinte_statut||null,empreinteMontant:(d.empreinte_montant_centimes||(d.mode_paiement==='empreinte'&&d.devis_decision==='accepte'?montantAutorisationDevis(d):0)||0)/100||null,rechercheFinMax:d.recherche_fin_max_le||null,reference:d.reference,ordreMission:d.details?._meca_ordre_mission===true,statut:d.statut,decision:d.devis_decision||'en_attente',offre:vehicleQuote(d)?'Recherche de véhicule':d.details?._meca_ordre_mission===true?(d.offre==='expert'?'Investigation Expert':'Recherche humaine ciblée'):offer?.label||null,initial,total:offer?fullAmount:null,solde:offer?fullAmount-baseDeposit+(d.statut==='reussite'||d.statut==='solde_paye'?later:0):null,versionDevis:d.devis_version||1,expressOption:d.express_option||null,reservationOption:!!d.reservation_option,tarifReservation,optionsPayeesAvance:prepaid,conditionalMax:(prepaid?0:expressFee)+reservationFee,paid:!!d.initial_paid_at,professional:!!d.garage_id,balancePaid:!!d.solde_paid_at,proposition:vehicleQuote(d)?vehicleQuoteTextWithoutNegotiation(d.proposition_texte):d.proposition_texte||null,budgetNonRenseigne:!vehicleQuote(d)&&!String(d.details?.budget??'').trim(),sansPlafondConfirme:!!d.sans_plafond_confirme,revisionDemandee:!!d.revision_demandee_le,champsManquants:Object.fromEntries(['engine','trim','vin','fuel','gearbox','ref','budget'].map(k=>[k,!String(d.details?.[k]??'').trim()])),telephoneManquant:!String(d.telephone||'').trim()};}
// Après paiement initial, le suivi privé exige un compte particulier confirmé.
async function clientAccount(req,d){
 if(!estEmpreinteHumaineV2(d)&&!d?.initial_paid_at&&!(d?.mode_paiement==='empreinte'&&['autorisee','capturee'].includes(d.empreinte_statut)))return false;
 const fromCookie=name=>{
  const raw=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
  if(!raw)return '';try{return decodeURIComponent(raw)}catch{return ''}
 };
 const pub=process.env.SUPABASE_PUBLISHABLE_KEY,root=db().base;
 if(!pub)return false;
 if(d.garage_id){
  const pro=fromCookie('__Host-mecascope-professional');
  if(!pro)return false;
  try{
   const ur=await fetch(root+'/auth/v1/user',{headers:{apikey:pub,Authorization:'Bearer '+pro},signal:AbortSignal.timeout(8000)});
   if(!ur.ok)return false;
   const user=await obj(ur);
   if(!user?.id||!user.email_confirmed_at||!isProfessional(user))return false;
   const access=await fetch(root+'/rest/v1/rpc/meca_tableau_bord',{method:'POST',
    headers:{apikey:pub,Authorization:'Bearer '+pro,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(8500)});
   if(!access.ok)return false;
   const board=await obj(access);
   return board?.garage?.id===d.garage_id&&board.permissions?.view===true;
  }catch{return false}
 }
 const token=fromCookie('__Host-mecascope-particulier');if(!token)return false;
 try{
  const response=await fetch(root+'/auth/v1/user',{headers:{apikey:pub,Authorization:'Bearer '+token},signal:AbortSignal.timeout(9000)});
  if(!response.ok)return false;
  const u=await obj(response);
  if(estEmpreinteHumaineV2(d)&&u?.id&&u.id===d.details._meca_human_session)return true;
  return !!(u?.id&&u.email_confirmed_at&&isParticular(u)&&
   String(u.email||'').toLowerCase()===String(d.email||'').toLowerCase()&&
   (!d.particulier_id||d.particulier_id===u.id));
 }catch{return false}
}
async function dossier(t){
 if(typeof t!=='string'||!(/^[a-f0-9]{64}$/i.test(t))&&!(t.length>=36&&t.length<=80))return null;
 const rows=await query('meca_demandes_unitaires?jeton_hash=eq.'+hash(t)+'&select=*&limit=1');
 return rows?.[0]||null;
}
async function email(to,subject,html,options={}){
 const sender=options.devis?'Mécascope <contact@xn--mcascope-b1a.fr>':process.env.MECASCOPE_MAIL_FROM;
 const plain=options.plain??String(html).replace(/<[^>]*>/g,' ').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/ +/g,' ').trim();
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json',...(options.idempotencyKey?{'Idempotency-Key':options.idempotencyKey}:{})},
 body:JSON.stringify({from:sender,reply_to:'contact@xn--mcascope-b1a.fr',to:[to],subject,html,text:plain,...(options.attachments?.length?{attachments:options.attachments}:{})}),signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('Envoi du courriel impossible');
 const d=await obj(r);if(!d?.id)throw Error('Courriel non confirmé');
 return d.id;
}
async function replace(d,status,values,revisionGuard=false,interactive=false){
 const search='meca_demandes_unitaires?id=eq.'+d.id+'&statut=eq.'+status+(devisDirect(d)&&d.statut==='acompte_paye'?'&details->>_meca_devis_rembourse_verrou=is.null':'')+(revisionGuard?'&devis_decision=eq.'+encodeURIComponent(d.devis_decision)+'&initial_paid_at=is.null&initial_session=is.null':'')+
 (interactive?'&cloture_admin_le=is.null&supprime_admin_le=is.null'+(d.modifie_le?'&modifie_le=eq.'+encodeURIComponent(d.modifie_le):''):'');
 const rows=await query(search,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({...values,modifie_le:new Date().toISOString()})});
 if(!Array.isArray(rows)||rows.length!==1)throw Error('Le dossier a changé entre-temps');
 return rows[0];
}
function renderProposalEmail({d,heading,intro,text,reviseCta,questionButton,button}){
 const safeRef=safe(d.reference);
 const part=safe(d.details?.part||'Pièce recherchée');
 const vehicle=safe([d.details?.brand,d.details?.model,d.details?.year].filter(Boolean).join(' '));
 const description=[d.details?.part,d.details?.model,d.details?.ref,d.details?.brand,d.details?.year,d.details?.description,d.details?.notes,d.reference,d.proposition_texte].filter(Boolean).join(' ')+' '+JSON.stringify(d.details||{});
 const isMotoEngine=/(rhony.?x|roni.?s?c?35|stainless|st[\s-]?35|st[\s-]?50)/i.test(description);
 const photoUrl='https://cybermotorcycle.com/gallery/rhony-x/images/Rhony-x-1930c-ST35-ST50.jpg';
 const photo=isMotoEngine?'<img src="'+photoUrl+'" width="520" alt="Illustration documentaire de moteurs Stainless ST35 et ST50 de Rhony’x, vers 1930" style="display:block;width:100%;height:auto;max-height:360px;object-fit:contain;background:#e8ebed;border-radius:9px">':'<div style="font-size:14px;color:#66717d;padding:14px 0">Illustration de la pièce indisponible.</div>';
 const fullVehicle=d.details?._meca_intake_kind==='vehicle';
 const vehicleScope=d.details?.searchZone==='rayon'?'Rayon autour du code postal '+safe(d.details?.postalCode):d.details?.searchZone==='france'?'France':['international','monde'].includes(d.details?.searchZone)?'International':'';
 const pieceCard=fullVehicle?'<div style="margin:16px 0 22px;padding:17px 20px;background:#f2ecfa;border:1px solid #e1d5ed;border-radius:12px"><strong>VÉHICULE RECHERCHÉ</strong><br>'+ (vehicle||safe(d.details?.vehicleType)||'Véhicule complet')+(vehicleScope?'<br>'+vehicleScope:'')+'</div>':'<div style="margin:16px 0 22px;padding:17px 20px;background:#f2f5f8;border:1px solid #dbe3e9;border-radius:12px"><div style="font-size:11px;letter-spacing:1px;color:#98612b;font-weight:bold;margin-bottom:10px">PIÈCE RECHERCHÉE</div>'+photo+'<div style="font-size:18px;font-weight:800;color:#1b2936;margin-top:12px">'+part+'</div><div style="font-size:13px;color:#65707a">'+vehicle+'</div><div style="font-size:11px;color:#74808b;margin-top:8px">'+(isMotoEngine?'Image d’illustration non contractuelle — moteurs Stainless ST35 / ST50, archive Rhony’x vers 1930. Source : CyberMotorcycle.':'Image d’illustration non contractuelle.')+'</div></div>';
 return `<div style="background:#edf0f3;padding:26px 10px;font:16px/1.65 Arial,sans-serif;color:#25303a"><div style="max-width:620px;margin:auto;background:#fff;border-radius:18px;overflow:hidden;border:1px solid #dfe3e7"><div style="padding:26px 28px;background:#121a23;color:#fff"><table role="presentation" width="100%"><tr><td style="text-align:center"><img src="https://xn--mcascope-b1a.fr/logo-horizontal-metallic.webp" width="300" alt="Mécascope — logo officiel" style="display:block;max-width:100%;height:auto;margin:auto;object-fit:contain"></td></tr></table></div><div style="padding:26px 28px"><p style="font-size:12px;letter-spacing:1px;color:#a05c1d;font-weight:bold">DOSSIER ${safe(d.reference)}</p>${d.quoteReference?'<p style="font-size:14px;font-weight:bold">Devis n° '+safe(d.quoteReference)+'</p>':''}<h2 style="font-size:25px;line-height:1.3;margin:8px 0 18px;color:#17212c">${heading}</h2>${intro}${pieceCard}${text}${reviseCta}${questionButton}${button}<p style="font-size:13px;color:#64707b;margin-top:20px">Votre lien de dossier est personnel. Ne le partagez pas. En cas d’absence de message, pensez à vérifier vos courriers indésirables.</p></div><div style="padding:22px 28px;background:#17212c;text-align:center;color:#dfe6ec;font-size:13px"><img src="https://xn--mcascope-b1a.fr/logo-horizontal-metallic.webp" width="32" height="32" alt="" style="vertical-align:middle;margin-right:8px;border-radius:6px"><a href="https://xn--mcascope-b1a.fr/" style="color:#f0ac57;font-weight:bold;text-decoration:none">www.mécascope.fr</a><div style="margin-top:8px">L’équipe Mécascope · Votre recherche, notre mission</div></div></div></div>`;
}
// Lien de réponse préalable à un devis : signé, limité à 30 jours et distinct du lien de paiement.
const questionSecret=()=>process.env.STRIPE_WEBHOOK_SECRET||process.env.SUPABASE_SERVICE_ROLE_KEY;
function questionToken(id){
 const hex=String(id||'').replace(/-/g,'').toLowerCase();
 if(!/^[a-f0-9]{32}$/.test(hex))throw Error('Dossier invalide');
 const expiry=Math.floor(Date.now()/1000+30*86400).toString(16).padStart(8,'0');
 const signature=createHmac('sha256',questionSecret()).update('mecascope-clarification-v1:'+hex+':'+expiry).digest('hex').slice(0,24);
 return hex+expiry+signature;
}
function questionTokenId(token){
 if(!/^[a-f0-9]{64}$/.test(String(token||'')))return null;
 const hex=token.slice(0,32),expiry=token.slice(32,40),signature=token.slice(40);
 if(parseInt(expiry,16)<Date.now()/1000)return null;
 const expected=createHmac('sha256',questionSecret()).update('mecascope-clarification-v1:'+hex+':'+expiry).digest('hex').slice(0,24);
 if(signature!==expected)return null;
 return hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);
}
function questionHtml(d,message){
 const link='https://xn--mcascope-b1a.fr/repondre.html?t='+questionToken(d.id);
 const text='<div style="padding:22px 24px;border-radius:14px;background:#f5f7f9;border:1px solid #e1e5e9"><div style="font-size:12px;letter-spacing:1px;color:#a85b18;font-weight:800">NOS QUESTIONS AVANT DE VOUS PROPOSER UN DEVIS</div>'+formatClientStudy(message)+'</div><p style="font-size:14px;color:#506070">Cette prise de contact ne vous engage à rien : aucun devis à accepter, aucune empreinte bancaire et aucun paiement à cette étape.</p>';
 const button='<p style="margin:22px 0"><a href="'+safe(link)+'" style="display:inline-block;background:#ed932d;color:#171717;font-weight:700;padding:15px 22px;border-radius:7px;text-decoration:none">Répondre aux questions de Mécascope</a></p>';
 return renderProposalEmail({d,heading:d.details?._meca_intake_kind==='vehicle'?'Quelques précisions sur votre recherche de véhicule':'Quelques précisions concernant votre pièce',intro:'<p>Nous avons bien reçu votre demande. Avant de vous proposer une recherche adaptée, nous souhaitons recueillir quelques informations complémentaires.</p>',text,reviseCta:'',questionButton:'',button});
}
function formatClientStudy(value){
 const source=String(value||'').replace(/\\n/g,'\n').replace(/\r\n?/g,'\n').trim();
 const paras=source.split(/\n\s*\n|\n(?=(?:Compte tenu|Nous vérifierons|VOUS NE PAYEZ|Avant de confirmer|Si le délai|Le prix de la pièce|Cordialement|L’équipe Mécascope))/i).map(x=>x.trim()).filter(Boolean);
 return paras.map((paragraph,index)=>{
  let content=safe(paragraph).replace(/\n/g,'<br>');
  content=content.replace(/(VOUS NE PAYEZ QUE SI NOUS TROUVONS VOTRE PIÈCE)/gi,'<strong style="color:#ad5d14">$1</strong>');
  content=content.replace(/(aucun acompte ni débit immédiat)/gi,'<strong>$1</strong>');
  content=content.replace(/(empreinte bancaire)/gi,'<strong>$1</strong>');
  return '<p style="margin:'+(index?'18px':'12px')+' 0 0;line-height:1.85;color:#28313c">'+content+'</p>';
 }).join('');
}
async function quoteReference(d,mode='read'){
 const ref=await query('rpc/meca_service_numero_devis',{method:'POST',body:JSON.stringify({p_dossier:d.id,p_version:d.devis_version||1,p_mode:mode})});
 return typeof ref==='string'&&/^MS-D[0-9]{7,}$/.test(ref)?ref:null;
}
function renderMissionMail(d,draft,link){
 const heading=draft.subject||missionSubject;
 const intro='<p>Relisez la mission et le tarif convenus avant de vous engager.</p>'+
  (draft.cgvVersion?'<p>Les conditions générales de vente (CGV), avec le formulaire de rétractation, sont jointes en PDF. Conservez-les avec ce devis. <a href="https://xn--mcascope-b1a.fr'+vehicleCgvUrl+'">Ouvrir la même version des CGV</a>.</p>':'');
 const text=formatClientStudy(draft.vehicle?vehicleQuoteTextWithoutNegotiation(draft.text):draft.text)+(draft.vehicle?'<p style="font-size:14px">Après acceptation, le bouton « Me rétracter » est accessible depuis le lien personnel du devis ou votre espace client.</p>':'');
 const cta=(label,anchor,primary=false)=>'<a href="'+safe(link+anchor)+'" style="display:inline-block;margin:4px;padding:12px 15px;border-radius:6px;font-weight:700;text-decoration:none;background:'+
   (primary?'#ed932d;color:#171717':'#283b4c;color:#fff')+'">'+label+'</a>';
 const button=draft.vehicle?
  '<p style="margin:20px 0">'+cta('Accepter le devis','#accepter',true)+cta('Refuser le devis','#refuser')+cta('Poser une question','#question')+'</p>'+
  '<p style="font-size:14px;color:#52565c">Les boutons ouvrent votre espace de devis. Aucune décision ni aucun paiement n’est enregistré depuis l’e-mail.</p>':
  '<p style="margin:22px 0">'+cta('Consulter l’ordre de mission','',true)+'</p>';
 const questionButton=draft.vehicle?'':'<p><a href="'+safe(link)+'#negociation">Négocier le devis</a> · <a href="'+safe(link)+'#question">Poser une question</a></p>';
 return renderProposalEmail({d,heading,intro,text,reviseCta:'',questionButton,button});
}
function renderProposalBody({updated,action,revisionData,offer,shownTotal,shownBalance,proposal,d}){
 const isBankProposal=updated.mode_paiement==='empreinte';
 const direct=devisDirect(updated);
 return ['admin-quote','admin-revise-quote'].includes(action)?
    '<div style="padding:22px 24px;border-radius:14px;background:#f5f7f9;border:1px solid #e1e5e9"><div style="font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#a85b18;font-weight:800">Votre étude personnalisée</div><div style="line-height:1.8;margin-top:14px;color:#28313c">'+formatClientStudy(updated.proposition_texte||proposal)+'</div></div>'
    +'<div style="margin-top:18px;padding:18px 22px;border-radius:12px;background:#fff5e9;border:1px solid #f0d2ac"><div style="font-size:13px;color:#7a4a1a;font-weight:bold">PRESTATION DE RECHERCHE</div><div style="font-size:26px;font-weight:800;color:#242a32">'+safe(offer.label)+' — '+shownTotal+' €</div><p style="margin:9px 0 0;color:#454a52">'+(isBankProposal?'Aucun acompte. Une empreinte bancaire sécurisée est demandée après votre accord. Aucun débit immédiat : le paiement de la prestation intervient uniquement après résultat conforme vérifié.':direct?'Le montant affiché est réglé sur Stripe après votre acceptation. Si aucune pièce conforme n’est trouvée dans le délai convenu, les frais de recherche sont intégralement remboursés.':'Modalités de paiement précisées dans votre devis.')+'</p></div>'
    +(direct?'':'<p style="line-height:1.7"><b>Vos options facultatives :</b> Express 48 h (+20 €), Express 24 h (+50 €), réservation fournisseur 24 h (+'+tarifReservationDevis(updated)/100+' € uniquement si confirmée). Vous choisissez vos options et consultez le montant exact à autoriser dans votre espace sécurisé avant de valider.</p>')
    +'<p style="line-height:1.7">Vous pouvez accepter, refuser ou demander une révision de votre proposition. Le prix de la pièce elle-même reste distinct de la prestation.</p>':
    '<h2>Une source a été identifiée</h2><p>Pour votre dossier '+safe(d.reference)+', Mécascope a identifié une source conforme.</p><p>Le solde à régler est de <b>'+(shownBalance+((updated.options_paiement_avance?0:(updated.express_validee?(updated.express_option==='24h'?50:20):0))+(updated.reservation_validee?10:0)))+' €</b>.</p>';
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({message:'Méthode refusée'});
 const extra=req.method==='GET'?req.query?.action:req.body?.action;
 if(extra==='avis-publics'){
  const categorie=req.query?.categorie;
  if(req.method!=='GET'||!['part','vehicle'].includes(categorie))return res.status(400).json([]);
  try{
   const r=await fetch(process.env.SUPABASE_URL+'/rest/v1/rpc/meca_avis_publics',{
    method:'POST',headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({p_categorie:categorie}),signal:AbortSignal.timeout(5000)});
   if(!r.ok)return res.status(503).json([]);
   const rows=await r.json();return res.status(200).json(Array.isArray(rows)?rows:[]);
  }catch{return res.status(503).json([]);}
 }
 if(extra==='facture-avis'){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'||!origin(req))return res.status(403).json({message:'Accès refusé.'});
  try{return res.status(200).json(await collectInvoiceReview(req.body,query,reviewSecret()));}
  catch(error){return res.status(error.publicMessage?error.status:503).json({message:error.publicMessage||'Le formulaire est momentanément indisponible.'});}
 }
 if(['admin-inspection-files','admin-inspection-file'].includes(extra)){
  if(req.method!=='POST'||!origin(req))return res.status(403).json({message:'Accès refusé.'});
  try{
   if(!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement.'});
   const config=db();
   return res.status(200).json(await adminInspectionFiles(req.body,{base:config.base,key:config.headers.apikey}));
  }catch(error){
   if(error.publicMessage)return res.status(error.status).json({message:error.publicMessage});
   return res.status(503).json({message:'Documents temporairement indisponibles.'});
  }
 }
 if(extra==='admin-devis-telephone'){
  if(req.method!=='POST'||!origin(req))return res.status(403).json({message:'Accès refusé.'});
  try{
   const actor=await getAdmin(req);if(!actor)return res.status(403).json({message:'Administration uniquement.'});
   const {status,...result}=await registerTelephoneDecision(req.body,query,actor);
   return res.status(status).json(result);
  }catch{return res.status(503).json({message:'Réponse téléphonique non confirmée. Actualisez le dossier avant de réessayer.'});}
 }
 if(extra==='admin-facture-directe'){
  if(req.method!=='POST'||!origin(req))return res.status(403).json({message:'Accès refusé'});
  if(!required()||process.env.MECASCOPE_ENABLE_LIVE_BILLING!=='true')return res.status(503).json({message:'Facturation indisponible'});
  try{
   if(!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
   return res.status(200).json(await administerInvoice(req.body,{key:process.env.STRIPE_SECRET_KEY,url:process.env.SUPABASE_URL,admin:process.env.SUPABASE_SERVICE_ROLE_KEY}));
  }catch(error){
   if(error.publicMessage)return res.status(error.status).json({message:error.publicMessage});
   console.error('Facture directe : opération non confirmée',error.code||'erreur interne');
   return res.status(503).json({message:'Facture ou envoi non confirmé. Consultez le suivi de la facture avant de réessayer.'});
  }
 }

 if(extra==='admin-marketing'&&req.method==='POST')return marketingHandler(req,res);
 if(req.method==='GET'&&extra==='empreinte-cron')return empreinteCronTask(req,res);
 if(req.method==='GET'&&extra==='empreinte-relances')return empreinteRelancesTask(req,res);
 if(extra==='question-photo'){
  if(req.method!=='POST')return res.status(405).json({message:'Méthode refusée'});
  if(!origin(req))return res.status(403).json({message:'Origine non autorisée'});
  try{
   const token=String(req.body?.token||''),id=questionTokenId(token);
   if(!id)return res.status(403).json({message:'Lien de réponse invalide ou expiré.'});
   const rows=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(id)+'&select=id,reference&limit=1');
   if(!rows?.length)return res.status(404).json({message:'Dossier introuvable'});
   const mime=String(req.body?.type||''),raw=String(req.body?.data||'');
   if(!['image/jpeg','image/png','image/webp'].includes(mime)||raw.length>2000000||raw.length<100||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw))
    return res.status(400).json({message:'Photo invalide. Formats JPEG, PNG ou WebP, 1,5 Mo maximum.'});
   const bytes=Buffer.from(raw,'base64');
   if(!bytes.length||bytes.length>1500000)return res.status(413).json({message:'Photo trop volumineuse (1,5 Mo maximum).'});
   const isJpeg=bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
   const isPng=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
   const isWebp=bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
   if(!((mime==='image/jpeg'&&isJpeg)||(mime==='image/png'&&isPng)||(mime==='image/webp'&&isWebp)))
     return res.status(400).json({message:'Contenu image non conforme au format annoncé.'});
   const existing=await query('meca_photos_questions?dossier_id=eq.'+encodeURIComponent(id)+'&select=id&limit=21');
   if(existing.length>=20)return res.status(409).json({message:'Ce dossier a atteint sa limite de 20 photos. Contactez Mécascope.'});
   const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[mime],name=id+'/'+randomUUID()+'.'+ext;
   const key=process.env.SUPABASE_SERVICE_ROLE_KEY,base=process.env.SUPABASE_URL.replace(/\/$/,'');
   const upload=await fetch(base+'/storage/v1/object/mecascope-questions-privees/'+name,{
    method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':mime,'x-upsert':'false'},
    body:bytes,signal:AbortSignal.timeout(15000)});
   if(!upload.ok)throw Error('Storage upload '+upload.status);
   try{
    await query('meca_photos_questions',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({dossier_id:id,storage_path:name,mime_type:mime,taille_octets:bytes.length})});
   }catch(error){
    await fetch(base+'/storage/v1/object/mecascope-questions-privees',{method:'DELETE',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({prefixes:[name]})}).catch(()=>{});
    throw error;
   }
   return res.status(200).json({ok:true,message:'Photo ajoutée au dossier '+rows[0].reference+'.'});
  }catch(error){console.error('Photo questions:',String(error?.message||'erreur'));return res.status(503).json({message:'Photo non enregistrée. Réessayez.'})}
 }
 if(extra==='admin-question-photos'){
  if(req.method!=='POST'||!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
  const id=String(req.body?.id||'');
  if(!/^[a-f0-9-]{36}$/i.test(id))return res.status(400).json({message:'Dossier invalide'});
  try{
   const photos=await query('meca_photos_questions?dossier_id=eq.'+encodeURIComponent(id)+'&select=id,storage_path,cree_le&order=cree_le.desc&limit=100');
   const key=process.env.SUPABASE_SERVICE_ROLE_KEY,base=process.env.SUPABASE_URL.replace(/\/$/,'');
   const result=[];
   for(const p of photos){
    const signed=await fetch(base+'/storage/v1/object/sign/mecascope-questions-privees/'+p.storage_path,{
      method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({expiresIn:600}),signal:AbortSignal.timeout(8000)});
    if(!signed.ok)throw Error('Signature photo indisponible '+signed.status);
    const data=await signed.json();
    if(data.signedURL)result.push({id:p.id,cree_le:p.cree_le,url:(data.signedURL.startsWith('/storage/v1/')?base+data.signedURL:base+'/storage/v1/'+data.signedURL.replace(/^\//,''))});
   }
   return res.status(200).json({photos:result});
  }catch(error){console.error('Accès photos questions:',String(error?.message||'erreur'));return res.status(503).json({message:'Photos temporairement indisponibles'})}
 }
 if(['question-info','question-answer'].includes(extra)){
  if(extra==='question-info'&&req.method!=='GET'||extra==='question-answer'&&req.method!=='POST')return res.status(405).json({message:'Méthode refusée'});
  if(req.method==='POST'&&!origin(req))return res.status(403).json({message:'Origine non autorisée'});
  try{
   const token=String(req.method==='GET'?req.query?.t:req.body?.token||'');
   const id=questionTokenId(token);
   if(!id)return res.status(403).json({message:'Lien de réponse invalide ou expiré. Contactez Mécascope.'});
   const rows=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(id)+'&select=id,reference,statut,details&limit=1');
   const d=rows?.[0];if(!d)return res.status(404).json({message:'Dossier introuvable'});
   if(extra==='question-info'){
    await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(id)+'&questions_lien_consulte_le=is.null',{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({questions_lien_consulte_le:new Date().toISOString()})}).catch(()=>{});
    const vehicle=d.details?._meca_intake_kind==='vehicle';
    return res.status(200).json({reference:d.reference,kind:vehicle?'vehicle':'part',part:vehicle?([d.details?.brand,d.details?.model].filter(Boolean).join(' ')||'Recherche de véhicule'):d.details?.part||'la pièce recherchée'});
   }
   const message=String(req.body?.message||'').trim();
   if(message.length<3||message.length>3000)return res.status(400).json({message:'La réponse doit contenir entre 3 et 3 000 caractères.'});
   await query('meca_messages_dossiers',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({dossier_id:id,auteur:'client',contenu:message})});
   await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({questions_reponse_client_le:new Date().toISOString()})});
   try{await email('contact@xn--mcascope-b1a.fr','Mécascope — réponse aux questions pour '+safe(d.reference),
    '<div style="font:16px Arial;max-width:600px;margin:auto"><h2>Le client a répondu à vos questions</h2><p>Dossier <strong>'+safe(d.reference)+'</strong>.</p><p>Consultez la réponse dans la messagerie de votre administration Mécascope.</p></div>')}catch{}
   return res.status(200).json({ok:true,message:'Votre réponse a bien été transmise à Mécascope. Merci !'});
  }catch{return res.status(503).json({message:'Impossible d’enregistrer votre réponse pour le moment.'})}
 }
 if(extra==='prestige-public-view'){
  if(req.method!=='POST'||!origin(req))return res.status(403).end();
  const h=req.headers,ua=String(h['user-agent']||'');
  if(hasOwnerSession(req)||/(?:^|;\s*)__Host-meca-sans-stats=1(?:;|$)/.test(h.cookie||'')||/bot\b|crawler|spider|slurp|headless|lighthouse|uptimerobot|vercel-screenshot|facebookexternalhit|preview/i.test(ua))return res.status(204).end();
  const source=['facebook','instagram','linkedin','tiktok','google','mecascope','direct','other'].includes(req.body?.source)?req.body.source:'other';
  const device=/ipad|tablet|android(?!.*mobile)/i.test(ua)?'tablet':/mobile|iphone|ipod/i.test(ua)?'mobile':ua?'desktop':'unknown';
  const claimed=String(req.body?.referrerHost||'').toLowerCase().replace(/\.$/,'');
  const ref=/^(?=.{1,190}$)(?:[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(claimed)?claimed:'';
  const internal=ref&&(ref===String(h.host||'').toLowerCase().split(':')[0]||/(^|\.)(?:xn--mcascope-b1a|mecascope)\.fr$/.test(ref));
  const tag=['sms','facebook','instagram','linkedin','tiktok','google','bing','whatsapp','email','forum','qr'].includes(req.body?.tag)?req.body.tag:'';
  const originSource=tag||(internal?'internal':source==='direct'?(ref?'referral':'direct_unknown'):source==='other'?'referral':source);
  const country=String(h['x-vercel-ip-country']||'').toUpperCase();
  try{
   if(req.body?.attribution===1)await query('rpc/meca_prestige_attribution_open',{method:'POST',body:JSON.stringify({p_legacy_source:source,p_device:device,p_source:originSource,p_host:internal?'':ref,p_country:/^[A-Z]{2}$/.test(country)?country:'unknown'})});
   else await query('rpc/meca_prestige_public_open',{method:'POST',body:JSON.stringify({p_source:source,p_device:device})});
   return res.status(204).end()
  }catch{return res.status(503).end()}
 }
 if(['visit','presence','conversation','conversation-file','send-message'].includes(extra)){
  if(req.method==='POST'&&!origin(req))return res.status(403).json({message:'Origine non autorisée'});
  if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)return res.status(503).json({message:'Stockage indisponible'});
  try{
   if(extra==='visit'||extra==='presence'){
    if(req.method!=='POST')return res.status(405).end();
    // Les anciens scripts envoyaient un identifiant par onglet.
    const headers=req.headers;
    if(req.body?.measurement!==2||/(?:^|;\s*)__Host-meca-sans-stats=1(?:;|$)/.test(headers.cookie||'')||
       /bot\b|crawler|spider|slurp|headless|lighthouse|uptimerobot|vercel-screenshot|facebookexternalhit|preview|embedly|slackbot|discordbot/i.test(headers['user-agent']||''))return res.status(204).end();
    const vid=String(req.body?.visitor||'').toLowerCase(),route=String(req.body?.path||'').normalize('NFC');
    if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(vid)||
       !/^\/[\p{L}\p{N}._%/-]{0,200}$/u.test(route))return res.status(400).end();
    // La session propriétaire est créée côté serveur : exclusion aussi sur la vitrine Prestige.
    if(['/prestige','/prestige/','/prestige/index.html'].includes(route)&&hasOwnerSession(req))return res.status(204).end();
    const viewId=String(req.body?.viewId||'').toLowerCase();
    const hasView=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(viewId);
    if(extra==='visit'){
     const visitorHash=createHmac('sha256',process.env.SUPABASE_SERVICE_ROLE_KEY).update('visite-v2:'+vid).digest('hex');
     const ua=String(headers['user-agent']||'');
     const claimedHost=String(req.body?.referrerHost||'').toLowerCase().replace(/\.$/,'');
     const referrer=/^(?=.{1,190}$)(?:[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(claimedHost)?claimedHost:null;
     const ownHost=String(headers.host||'').toLowerCase().split(':')[0];
     const internal=referrer&&(referrer===ownHost||/(^|\.)(?:xn--mcascope-b1a|mecascope)\.fr$/.test(referrer));
     const tags=['sms','facebook','instagram','linkedin','tiktok','google','bing','whatsapp','email','forum','qr'];
     const tag=tags.includes(req.body?.source)?req.body.source:null;
     const domainSource=referrer&&[['facebook','facebook.com'],['instagram','instagram.com'],['linkedin','linkedin.com'],['tiktok','tiktok.com'],['google','google.com'],['google','google.fr'],['bing','bing.com'],['whatsapp','whatsapp.com']].find(([,domain])=>referrer===domain||referrer.endsWith('.'+domain))?.[0];
     const source=tag||(internal?'internal':referrer?(domainSource||'referral'):'direct_unknown');
     const country=String(headers['x-vercel-ip-country']||'').toUpperCase();
     const device=/ipad|tablet|android(?!.*mobile)/i.test(ua)?'tablet':/mobile|iphone|ipod/i.test(ua)?'mobile':/Mozilla\//i.test(ua)?'desktop':'unknown';
     const attribution=hasView?{view_id:viewId,source,referrer_host:internal?null:referrer,country_code:/^[A-Z]{2}$/.test(country)?country:null,device,active_seconds:0}:{};
     await query('meca_visites_site',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({visiteur_hash:visitorHash,chemin:route,revision_mesure:2,...attribution})});
     return res.status(204).end();
    }
    const visitorHash=createHmac('sha256',process.env.SUPABASE_SERVICE_ROLE_KEY).update('presence:'+vid).digest('hex');
    await query('meca_presence_site?on_conflict=visiteur_hash',{
     method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},
     body:JSON.stringify({visiteur_hash:visitorHash,chemin:route,dernier_signal:new Date().toISOString()})
    });
    if(hasView){
     const seconds=Math.min(1800,Math.max(0,Math.trunc(Number(req.body?.activeSeconds)||0)));
     if(seconds>=1){
      const hash=createHmac('sha256',process.env.SUPABASE_SERVICE_ROLE_KEY).update('visite-v2:'+vid).digest('hex');
      await query('meca_visites_site?view_id=eq.'+viewId+'&visiteur_hash=eq.'+hash+'&active_seconds=lt.'+seconds,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({active_seconds:seconds})}).catch(()=>{});
     }
    }
    return res.status(204).end();
   }
   if(['conversation','conversation-file'].includes(extra)&&req.method!=='GET'||extra==='send-message'&&req.method!=='POST')return res.status(405).end();
   const token=String(['conversation','conversation-file'].includes(extra)?req.query?.t||'':req.body?.token||'');
   const message=extra==='send-message'?String(req.body?.message||'').trim():null;
   if(!/^[a-f0-9]{64}$/i.test(token)||(message!==null&&(!message||message.length>3000)))return res.status(400).json({message:'Lien ou message incorrect'});
   const entry=await dossier(token);
   if(!entry)return res.status(404).json({message:'Lien de mission invalide'});
   const accountRequired=!!entry.initial_paid_at||estEmpreinteHumaineV2(entry);
   const owner=accountRequired&&await clientAccount(req,entry);
   if(accountRequired&&!owner)return res.status(403).json({message:'Après paiement, connectez-vous à votre espace Mécascope confirmé (particulier ou professionnel selon la demande) pour consulter la conversation et suivre le dossier.'});
   if(extra==='conversation-file'){
    if(!entry.initial_paid_at||!owner)return res.status(403).json({message:'Connectez-vous au compte lié à ce dossier.'});
    return await downloadClientMessageFile(query,res,entry.id,String(req.query?.fichier||''));
   }
   const result=await query('rpc/meca_client_conversation',{method:'POST',body:JSON.stringify({p_jeton:token,p_message:message})});
   if(entry.initial_paid_at&&result&&typeof result==='object'){
    try{result.fichiers=await listClientMessageFiles(query,entry.id);}catch{result.fichiers=[];}
   }
   if(extra==='send-message'){
     try{await email('contact@xn--mcascope-b1a.fr','Mécascope — réponse client '+safe(result.reference||''),
       '<div style="font:16px Arial"><h2>Réponse d’un client</h2><p>Dossier : '+safe(result.reference||'')+'</p><p>Consultez la conversation dans l’administration Mécascope.</p></div>')}catch{}
   }
   return res.status(200).json(result);
  }catch{return res.status(503).json({message:'Dossier ou service indisponible'})}
 }
 const directIntake=req.method==='POST'&&req.body?.action==='admin-client-intake';
 if(directIntake?!['SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SERVICE_ROLE_KEY'].every(k=>process.env[k]):(!required()||process.env.MECASCOPE_ENABLE_LIVE_BILLING!=='true'))
  return res.status(503).json({message:'Service temporairement indisponible'});
 if(req.method==='POST'&&!origin(req))return res.status(403).json({message:'Origine refusée'});
 const b=req.body||{},ordreMission=req.method==='POST'&&b.action==='admin-send-mission';
 let action=req.method==='GET'?(req.query?.action||'status'):ordreMission?'admin-quote':b.action;
 try{
  if(action==='admin-offer-renewal'){
   if(req.method!=='POST'||!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
   if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return res.status(400).json({message:'Dossier invalide'});
   const records=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(b.id)+'&select=*&limit=1');
   const d=records?.[0];
   if(!d||d.mode_paiement!=='empreinte'||d.devis_decision!=='accepte'||d.empreinte_statut==='capturee'||d.resultat_verifie_le)return res.status(409).json({message:'Renouvellement non autorisé'});
   if(!['annulee','expiree','renouvellement_requis'].includes(d.empreinte_statut))return res.status(409).json({message:'Annulez d’abord l’empreinte active avant de proposer un renouvellement'});
   if(d.empreinte_payment_intent){
    const {retrieveAuthorization}=await import('../lib/stripe-manual-capture.mjs');
    const pi=await retrieveAuthorization(d.empreinte_payment_intent);
    if(pi.status!=='canceled')return res.status(409).json({message:'Stripe ne confirme pas encore l’annulation de l’ancienne empreinte'});
   }
   const stamp=new Date().toISOString();
   const updated=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&empreinte_statut=in.(annulee,expiree,renouvellement_requis)',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({empreinte_payment_intent:null,empreinte_statut:'renouvellement_requis',empreinte_annulee_le:stamp,modifie_le:stamp})});
   if(updated?.length!==1)return res.status(409).json({message:'Dossier modifié entre-temps'});
   await email(d.email,'Mécascope — prolonger votre recherche '+safe(d.reference),'<p>Bonjour,</p><p>Le délai de recherche de votre dossier <b>'+safe(d.reference)+'</b> est arrivé à son terme sans résultat confirmé. Aucune prestation n’a été encaissée.</p><p>Souhaitez-vous poursuivre la recherche ? Si oui, rendez-vous dans votre espace de suivi et autorisez une nouvelle empreinte bancaire. Aucun débit immédiat. Sinon, aucune démarche n’est nécessaire et la recherche est arrêtée.</p><p>Cordialement,<br>L’équipe Mécascope</p>');
   return res.status(200).json({ok:true,message:'Ancienne autorisation annulée, prolongation proposée au client sans débit'});
  }
  if(action==='admin-client-intake'){
   if(req.method!=='POST'||!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement.'});
   const converting=b.prospectId!==undefined;
   if(converting&&!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(b.prospectId||''))return res.status(400).json({message:'Dossier prospect invalide.'});
   let params;try{params=adminClientIntake(converting?{...b.input,prospect:false}:b.input,process.env.SUPABASE_SERVICE_ROLE_KEY);}catch(e){if(e.validation)return res.status(400).json({message:e.message});throw e;}
   if(converting)params={p_dossier:b.prospectId,p_contact:params.p_contact,p_criteres:params.p_dossier?.details||null};
   const access=String(req.headers.authorization||'').match(/^Bearer (\S+)$/i)?.[1];
   if(!access)return res.status(403).json({message:'Session administrateur requise.'});
   const response=await fetch(db().base+'/rest/v1/rpc/'+(converting?'meca_admin_convertir_prospect':'meca_admin_creer_fiche_demande'),{method:'POST',
    headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+access,'Content-Type':'application/json'},
    body:JSON.stringify(params),signal:AbortSignal.timeout(9000)});
   if(!response.ok)return res.status(response.status===400?400:503).json({message:'Le dossier n’a pas pu être enregistré. Vérifiez les critères ou réessayez.'});
   const result=await obj(response);
   if(!result?.ok)return res.status(converting?409:503).json({message:result?.message||'Enregistrement non confirmé. Vous pouvez réessayer.'});
   return res.status(converting?200:201).json(result);
  }
  if(action==='admin-preview-mission'){
   if(req.method!=='POST'||!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
   if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(b.id||''))return res.status(400).json({message:'Dossier invalide'});
   const d=(await query('meca_demandes_unitaires?id=eq.'+b.id+'&select=*&limit=1'))?.[0];
   const block=missionBlockReason(d);
   if(block)return res.status(409).json({message:block});
   if((await query('meca_factures_directes?dossier_id=eq.'+d.id+'&statut=in.(preparation,open,paid,uncollectible)&select=id&limit=1'))?.length)return res.status(409).json({message:'Une facture directe existe déjà pour ce dossier. Consultez Paiements.'});
   let draft;try{draft=missionDraft(d,b)}catch(e){return res.status(400).json({message:e.message});}
   if(d.statut==='devis_envoye'&&!missionRevision(d)&&(d.proposition_texte!==draft.text||d.devis_total_personnalise_centimes!==draft.amount||d.offre!==draft.plan))return res.status(409).json({message:'Un envoi a déjà été préparé. Reprenez exactement la formule, le tarif et les précisions d’origine.'});
   return res.status(200).json({html:renderMissionMail(d,draft,'https://xn--mcascope-b1a.fr/mission.html'),subject:draft.subject||missionSubject,to:d.email,amount:draft.amount,...(draft.vehicle?{vehicleMessage:draft.vehicleMessage,vehicleMessageLocked:draft.vehicleMessageLocked,vehicleOptions:draft.vehicleOptions,vehicleOptionsCatalog:vehicleOptionCatalog,vehicleOptionsLocked:d.statut==='devis_envoye'&&!missionRevision(d)}:{}),attachments:draft.cgvVersion?[{filename:vehicleCgvFile,url:vehicleCgvUrl}]:[],previewToken:missionPreviewToken(d,draft,questionSecret())});
  }
  if(action==='admin-preview-quote'){
   if(req.method!=='POST'||!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
   if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return res.status(400).json({message:'Dossier invalide'});
   const rows=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(b.id)+'&select=*&limit=1');
   const d=rows?.[0],offer=offers[String(b.offre||'')];
   if(!d||!offer)return res.status(404).json({message:'Dossier ou formule introuvable'});
   const proposal=String(b.proposal||'').trim().slice(0,2800);
   const updated={...d,mode_paiement:d.statut==='deposee'&&String(b.offre)!=='web_mondiale'?modeDirect:d.mode_paiement,proposition_texte:proposal};
   const shownTotal=String(b.pricingMode)==='personnalise'&&Number.isSafeInteger(Number(b.totalCentimes))&&Number(b.totalCentimes)>=1900?Number(b.totalCentimes)/100:(d.offre===String(b.offre||'')&&Number.isSafeInteger(d.devis_total_personnalise_centimes)&&d.devis_total_personnalise_centimes>0?d.devis_total_personnalise_centimes/100:offer.total);
   const text=renderProposalBody({updated,action:'admin-quote',revisionData:null,offer,shownTotal,shownBalance:0,proposal,d});
   const heading='Votre proposition Mécascope est prête';
   const intro='<p>Bonjour,</p><p>Nous avons étudié votre demande concernant <strong>'+safe(d.details?.part||'la pièce recherchée')+'</strong>. La pièce concernée est présentée ci-dessous.</p><p>Votre proposition est prête. Vous pouvez la consulter, l’accepter ou la refuser sans engagement.</p>';
   const link='https://xn--mcascope-b1a.fr/mission.html';
   const button='<p style="margin:22px 0"><a href="'+link+'" style="display:inline-block;background:#ed932d;color:#171717;font-weight:700;padding:14px 20px;border-radius:6px;text-decoration:none">Choisir mes options et valider le devis</a></p>';
   const questionButton='<p style="margin:12px 0 22px"><a href="'+link+'#question" style="display:inline-block;background:#283b4c;color:#ffffff;font-weight:700;padding:14px 20px;border:1px solid #ed932d;border-radius:6px;text-decoration:none">Poser une question à Mécascope</a></p><p style="color:#52565c;font-size:14px">Une question avant de décider ? Écrivez-nous directement dans votre dossier. Notre équipe vous répondra dans votre conversation Mécascope.</p>';
   const reviseCta='<p style="margin:20px 0;padding:14px;border:1px solid #b8a18c;border-radius:9px"><b>Vous disposez de nouvelles informations ?</b><br>Vous pouvez demander une réévaluation de la formule avant de l’accepter, sans payer. <a href="'+link+'#revision" style="color:#a65b11;font-weight:bold">Demander une révision de ma formule et compléter mon dossier</a>.</p>';
   return res.status(200).json({html:renderProposalEmail({d,heading,intro,text,reviseCta,questionButton,button}),note:'Aperçu du modèle exact de l’e-mail (logo officiel, illustration pertinente, texte, boutons). Les liens sécurisés uniques sont insérés au moment de l’envoi.'});
  }
  if(action==='admin-status-empreinte'){
   if(req.method!=='POST'||!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
   if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(String(b.id||'')))return res.status(400).json({message:'Identifiant invalide'});
   const d=(await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(b.id)+'&select=id,mode_paiement,statut,initial_paid_at,devis_total_personnalise_centimes,details,recherche_debut_le&supprime_admin_le=is.null&limit=1'))?.[0];
   if(!d)return res.status(404).json({message:'Dossier inconnu'});
   return res.status(200).json({id:d.id,modePaiement:d.mode_paiement,payee:Boolean(d.initial_paid_at),statut:d.statut,prixCentimes:prixDevisDirect(d),
    debutPrevuLe:d.details?._meca_devis_debut_prevu_le||null,debutRechercheLe:d.recherche_debut_le||null,remboursementConfirme:Boolean(d.details?._meca_devis_rembourse_le),remboursementEnCours:Boolean(d.details?._meca_devis_rembourse_verrou&&!d.details?._meca_devis_rembourse_le)});
  }
  if(action==='admin-list-empreintes'){
   if(req.method!=='POST'||!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
   const rows=await query('meca_demandes_unitaires?select=id,reference,contact,offre,mode_paiement,statut,devis_decision,initial_paid_at,initial_session,solde_paid_at,empreinte_statut,empreinte_montant_centimes,devis_total_personnalise_centimes,devis_accepte_le,express_option,express_validee,reservation_option,reservation_validee,recherche_debut_le,recherche_fin_max_le,resultat_verifie_le,resultat_resume_client,resultat_validation_envoyee_le,resultat_accepte_client_le,resultat_refuse_client_le,empreinte_capturee_le,devis_email_envoye_le,details&order=cree_le.desc&limit=100');
   const dossiers=rows.filter(x=>x.mode_paiement==='empreinte'||(x.mode_paiement==='acompte_solde'&&x.statut==='devis_envoye'&&x.devis_decision==='en_attente'&&!x.initial_paid_at&&!x.solde_paid_at&&!x.initial_session));
   return res.status(200).json({dossiers:dossiers.map(({details,...row})=>({...row,humainV2:details?._meca_human_hold_v1===true,
    livraisonSouhaitee:details?._meca_livraison_souhaitee===true,livraisonConfirmee:details?._meca_livraison_confirmee===true,
    objectionType:details?._meca_objection_type||null,objectionMotif:details?._meca_objection_motif||null,
    resultatMontantCentimes:row.resultat_verifie_le?montantCaptureDevis({...row,details}):null, captureLancee:!!details?._meca_capture_lancee_le}))});
  }
  if(action==='admin-finances'){
    if(req.method!=='POST')return res.status(405).json({message:'Méthode interdite'});
    if(!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
    if(!process.env.STRIPE_SECRET_KEY)return res.status(503).json({message:'Source Stripe indisponible'});
    try{
  let cursor=null,total=0,month=0,previous=0,count=0,pages=0,exhaustive=false;
  const parisMonth=new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit'});
  const monthKey=date=>{const parts=Object.fromEntries(parisMonth.formatToParts(date).map(p=>[p.type,p.value]));return Number(parts.year)*12+Number(parts.month)-1;};
  const currentMonth=monthKey(new Date());
  while(pages<20){
   const params=new URLSearchParams({limit:'100',status:'paid'});
   if(cursor)params.set('starting_after',cursor);
   const resp=await fetch('https://api.stripe.com/v1/invoices?'+params.toString(),{headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY},signal:AbortSignal.timeout(12000)});
   if(!resp.ok)return res.status(502).json({message:'Stripe n’a pas confirmé les factures : '+resp.status});
   const payload=await resp.json();
   if(!Array.isArray(payload.data))return res.status(502).json({message:'Réponse Stripe invalide'});
   for(const invoice of payload.data){
    const subscriptionId=invoice.subscription||invoice.parent?.subscription_details?.subscription;
    if(!subscriptionId||!invoice.livemode||invoice.status!=='paid'||invoice.currency!=='eur')continue;
    const cents=Math.max(0,Math.round(Number(invoice.amount_paid||0)-Number(invoice.post_payment_credit_notes_amount||0)));
    const paidAt=invoice.status_transitions?.paid_at;
    if(cents>0&&(!Number.isSafeInteger(paidAt)||paidAt<=0))return res.status(503).json({message:'Date d’encaissement non vérifiée'});
    total+=cents;count++;
    if(cents>0){
     const paidMonth=monthKey(new Date(paidAt*1000));
     if(paidMonth===currentMonth)month+=cents;
     else if(paidMonth===currentMonth-1)previous+=cents;
    }
   }
   pages++;
   if(!payload.has_more){exhaustive=true;break}
   if(!payload.data.length)break;
   cursor=payload.data[payload.data.length-1].id;
  }
  if(!exhaustive)return res.status(503).json({message:'Historique Stripe partiel : total refusé pour éviter une statistique inexacte'});
  return res.status(200).json({ok:true,source:'stripe_paid_invoices',abonnements_ca_centimes:total,abonnements_ca_mois_centimes:month,abonnements_ca_precedent_centimes:previous,factures_payees:count,exact:true});
    }catch(e){return res.status(503).json({message:'Rapprochement des factures Stripe indisponible'})}
  }
  if(action==='admin-question-tracking'){
    if(req.method!=='POST'||!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
    if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return res.status(400).json({message:'Dossier invalide'});
    const rows=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(b.id)+'&select=questions_envoyees_le,questions_resend_id,questions_email_accepte_le,questions_email_delivre_le,questions_email_ouverture_detectee_le,questions_email_erreur,questions_lien_consulte_le,questions_reponse_client_le&limit=1');
    const d=rows?.[0];if(!d)return res.status(404).json({message:'Dossier introuvable'});
    const out={enregistreLe:d.questions_envoyees_le,accepteLe:d.questions_email_accepte_le,livreLe:d.questions_email_delivre_le,ouvertLe:d.questions_email_ouverture_detectee_le,lienConsulteLe:d.questions_lien_consulte_le,reponseLe:d.questions_reponse_client_le,erreur:d.questions_email_erreur,etatResend:null,livraisonConfirmee:!!d.questions_email_delivre_le,ouvertureDetectee:!!d.questions_email_ouverture_detectee_le,trackingDisponible:!!d.questions_email_delivre_le||!!d.questions_email_ouverture_detectee_le};
    if(d.questions_resend_id&&process.env.RESEND_API_KEY&&process.env.RESEND_TRACKING_READ_API==='true'){
     try{
      const response=await fetch('https://api.resend.com/emails/'+encodeURIComponent(d.questions_resend_id),{headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY},signal:AbortSignal.timeout(7000)});
      if(response.ok){
       const info=await response.json(),state=String(info.last_event||info.status||'').toLowerCase();
       out.etatResend=state||null;out.trackingDisponible=!!state;
       out.livraisonConfirmee=out.livraisonConfirmee||/delivered|opened|clicked/.test(state);
       out.ouvertureDetectee=out.ouvertureDetectee||/opened|clicked/.test(state);
      }
     }catch{}
    }
    return res.status(200).json(out);
  }
  if(['admin-notify','admin-notify-with-files','admin-preview-questions'].includes(action)){
    if(req.method!=='POST'||!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
    if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return res.status(400).json({message:'Dossier invalide'});
    const rows=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(b.id)+'&select=id,reference,email,statut,details&limit=1');
    if(!rows?.length)return res.status(404).json({message:'Dossier absent'});
    const d=rows[0],message=String(b.message||'').trim();
    if(action==='admin-preview-questions'){
      if(message.length>3000)return res.status(400).json({message:'Le texte de l’aperçu dépasse 3 000 caractères'});
      return res.status(200).json({html:questionHtml(d,message)});
    }
    const conversationMessageId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(b.messageId||'')?b.messageId:null;
    const recordMail=(mailId,accepted,failed=false)=>conversationMessageId?query('meca_messages_dossiers?id=eq.'+conversationMessageId+'&dossier_id=eq.'+d.id+'&auteur=eq.administrateur',{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({courriel_resend_id:mailId,courriel_accepte_le:accepted,courriel_non_confirme:failed})}).catch(()=>{}):Promise.resolve();
    let mailFiles;
    if(action==='admin-notify-with-files'){
     if(!conversationMessageId)return res.status(400).json({message:'Message avec pièces jointes invalide.'});
     try{
      const files=await query('rpc/meca_service_pieces_jointes_message',{method:'POST',body:JSON.stringify({p_dossier:d.id,p_message:conversationMessageId})});
      if(!Array.isArray(files)||!files.length)throw Error('Pièces jointes absentes');
      mailFiles=files.map(f=>({filename:f.nom,content_type:f.mime,content:f.contenu}));
     }catch{
      await recordMail(null,null,true);
      return res.status(503).json({message:'Pièces jointes non chargées. Aucun e-mail envoyé.'});
     }
    }
    const mailOptions=mailFiles?{attachments:mailFiles,idempotencyKey:'dossier-message-'+conversationMessageId}:{};
    if(b.type==='questions'){
     if(message.length<20||message.length>3000)return res.status(400).json({message:'Questions trop courtes ou trop longues'});
     const now=new Date().toISOString();
     await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({questions_envoyees_le:now,questions_resend_id:null,questions_email_accepte_le:null,questions_email_delivre_le:null,questions_email_ouverture_detectee_le:null,questions_email_erreur:null,questions_lien_consulte_le:null,questions_reponse_client_le:null})});
     try{
       const mailId=await email(d.email,'Mécascope — quelques précisions sur '+(d.details?._meca_intake_kind==='vehicle'?'votre recherche de véhicule':'votre pièce')+' · '+d.reference,questionHtml(d,message),{devis:true,...mailOptions});
       await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({questions_resend_id:mailId,questions_email_accepte_le:new Date().toISOString(),questions_email_erreur:null})});
       await recordMail(mailId,new Date().toISOString());
       return res.status(200).json({sent:true,mode:'questions',mailAccepted:true});
     }catch(error){
       await recordMail(null,null,true);
       await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({questions_email_erreur:'Envoi non confirmé par Resend'})}).catch(()=>{});
       return res.status(502).json({sent:false,mode:'questions',message:'Question enregistrée, mais la notification e-mail n’a pas été confirmée par Resend.'});
     }
    }
    if(['echec','refuse','solde_paye'].includes(d.statut))return res.status(409).json({message:'Le dossier est clôturé ou refusé'});
    try{
     const link='https://xn--mcascope-b1a.fr/repondre.html?t='+questionToken(d.id);
     const mailId=await email(d.email,'Mécascope — nouveau message pour '+d.reference,
      '<div style="font:16px Arial;max-width:550px;margin:auto"><h2>Mécascope</h2><p>Une nouvelle réponse est disponible pour votre dossier <strong>'+safe(d.reference)+'</strong>.</p><p>'+safe(message).replace(/\n/g,'<br>')+'</p><p><a href="'+safe(link)+'">Répondre à Mécascope</a></p><p>Ce lien est personnel. Ne le partagez pas.</p></div>',mailOptions);
     await recordMail(mailId,new Date().toISOString());
     return res.status(200).json({sent:true});
    }catch{await recordMail(null,null,true);return res.status(502).json({message:'Envoi non confirmé par Resend'});}

  }
  if(action==='admin-sms-templates'){
    if(!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
    if(req.method!=='POST')return res.status(405).json({message:'Méthode non autorisée'});
    const mode=b.mode||'list';
    if(mode==='list'){
      const models=await query('meca_sms_modeles?select=type,message,modifie_le&order=type.asc');
      return res.status(200).json({models:models||[]});
    }
    if(mode!=='save'||!['proposition','piece_trouvee'].includes(b.smsType)||typeof b.message!=='string')
      return res.status(400).json({message:'Modèle de SMS invalide'});
    const message=b.message.trim();
    const info=measureSms(message);
    if(!message||message.length>160||!info.oneSms)
      return res.status(400).json({message:'Un SMS unique doit contenir 160 unités GSM-7 maximum, ou 70 unités Unicode. Retirez des caractères ou des accents avant d’enregistrer.',measure:info});
    const updated=await query('meca_sms_modeles?type=eq.'+b.smsType,{
      method:'PATCH',headers:{Prefer:'return=representation'},
      body:JSON.stringify({message,modifie_le:new Date().toISOString()})
    });
    if(!Array.isArray(updated)||updated.length!==1)
      return res.status(503).json({message:'Enregistrement du modèle non confirmé'});
    return res.status(200).json({saved:true,model:updated[0],measure:info});
  }
  if(action==='admin-sms-claim'){
    if(!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
    if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return res.status(400).json({message:'Dossier invalide'});
    const smsType=b.smsType??'proposition';
    if(!['proposition','piece_trouvee'].includes(smsType))return res.status(400).json({message:'Type SMS inconnu'});
    const rows=await query('meca_demandes_unitaires?id=eq.'+b.id+'&select=id,telephone,statut,initial_paid_at,solde_paid_at,solde_email_envoye_le&limit=1');
    const dossier=rows?.[0];
    const eligible=smsType==='proposition'?dossier?.statut==='devis_envoye':(
      dossier?.statut==='reussite'&&!!dossier?.initial_paid_at&&!!dossier?.solde_email_envoye_le&&!dossier?.solde_paid_at);
    if(!eligible)return res.status(409).json({message:smsType==='piece_trouvee'?'Acompte ou annonce de résultat non confirmés : SMS interdit.':'Aucune proposition envoyée pour ce dossier'});
    const existing=await query('meca_sms_notifications?dossier_id=eq.'+b.id+'&type=eq.'+smsType+'&select=statut&limit=1');
    if(existing?.length)return res.status(200).json({claimed:false,status:existing[0].statut});
    const numero=String(dossier.telephone||'').trim();
    const insert=await query('meca_sms_notifications?on_conflict=dossier_id,type',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=representation'},body:JSON.stringify({dossier_id:b.id,type:smsType,telephone:numero,statut:'en_attente'})});
    const claimed=Array.isArray(insert)&&insert.length===1;
    if(!claimed)return res.status(200).json({claimed:false,status:'en_attente'});
    const templates=await query('meca_sms_modeles?type=eq.'+smsType+'&select=message&limit=1');
    const message=String(templates?.[0]?.message||DEFAULT_SMS[smsType]);
    // Un modèle non valide ne doit jamais déclencher un envoi facturable.
    if(!measureSms(message).oneSms)return res.status(409).json({message:'Modèle SMS invalide : envoi bloqué'});
    return res.status(200).json({claimed:true,telephone:numero,message});
   }
   if(action==='admin-sms-complete'){
    if(!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
    const smsType=b.smsType??'proposition';
    if(!/^[a-f0-9-]{36}$/i.test(String(b.id||''))||!['proposition','piece_trouvee'].includes(smsType)||!['envoye','echec','non_envoye'].includes(b.status))return res.status(400).json({message:'Paramètres invalides'});
    const result=await query('meca_sms_notifications?dossier_id=eq.'+b.id+'&type=eq.'+smsType+'&statut=eq.en_attente',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({statut:b.status,ovh_job_id:String(b.jobId||'').slice(0,100),erreur:String(b.error||'').slice(0,250),modifie_le:new Date().toISOString()})});
    return res.status(200).json({ok:Array.isArray(result)&&result.length===1});
   }
   if(action==='admin-email-tracking'){
   if(!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
   if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return res.status(400).json({message:'Dossier invalide'});
   const records=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(b.id)+'&select=id,devis_email_resend_id,devis_email_envoye_le,devis_email_delivre_le,devis_email_delivre_confirme,devis_email_delivre_verifie_le,devis_email_ouverture_detectee_le,devis_page_consultee_le,devis_page_consultations,devis_decision,devis_accepte_le,devis_refuse_le,initial_paid_at,devis_version&limit=1');
   const item=records?.[0];if(!item)return res.status(404).json({message:'Dossier non trouvé'});
   const id=String(item.devis_email_resend_id||'');
   let source='webhook_resend',trackingWarning=null;
   // Les anciennes colonnes de suivi pouvaient confondre clic, ouverture et livraison.
   // Le journal signé garde une date distincte pour chaque événement.
   const exact=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
    ?(await query('rpc/meca_service_devis_evenements',{method:'POST',body:JSON.stringify({p_dossier:item.id,p_resend:id})})||{}):{};
   item.devis_email_delivre_le=exact['email.delivered']||null;
   item.devis_email_delivre_confirme=!!item.devis_email_delivre_le;
   item.devis_email_delivre_verifie_le=null;
   item.devis_email_ouverture_detectee_le=exact['email.opened']||null;
   if(/^[0-9a-f-]{36}$/i.test(id)&&process.env.RESEND_TRACKING_READ_API==='true'){
    if(!process.env.RESEND_API_KEY){
      trackingWarning='Lecture de statut Resend non configurée ; suivi assuré par les événements webhook signés.';
    }else try{
     const response=await fetch('https://api.resend.com/emails/'+encodeURIComponent(id),{headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY},signal:AbortSignal.timeout(7000)});
     if(!response.ok)throw new Error('Resend HTTP '+response.status);
     const remote=await response.json();
     const state=String(remote.last_event||remote.status||'').toLowerCase();
     if(!state)throw new Error('Réponse Resend sans état de livraison');
     source='resend';item.resend_etat=state;
     if(state==='delivered'&&!item.devis_email_delivre_confirme)item.devis_email_delivre_confirme=true;
     if(state==='opened'&&!item.devis_email_ouverture_detectee_le)item.ouverture_sans_date=true;
    }catch(e){
      trackingWarning='Vérification Resend indisponible : '+String(e?.message||'erreur inconnue').slice(0,100);
      console.error('meca-devis-tracking',{id:b.id,error:trackingWarning});
    }
   }
   return res.status(200).json({ok:true,...item,source,trackingWarning});
  }
  if(['admin-verify-result','admin-capture-empreinte','admin-cancel-empreinte'].includes(action)){
   if(req.method!=='POST'||!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
   if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return res.status(400).json({message:'Dossier invalide'});
   const matches=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(b.id)+'&select=*&limit=1');
   const record=matches?.[0];
   if(!record||record.mode_paiement!=='empreinte'||!record.empreinte_payment_intent)return res.status(409).json({message:'Empreinte inexistante'});
   const {inspectAuthorization,captureAuthorization,cancelAuthorization}=await import('../lib/stripe-manual-capture.mjs');
   if(action==='admin-verify-result'){
    if(record.empreinte_statut!=='autorisee'||record.resultat_verifie_le)return res.status(409).json({message:'Résultat déjà validé ou empreinte non autorisée'});
    const humainV2=estEmpreinteHumaineV2(record);
    if(humainV2&&(!consentementEmpreinteHumaineV2(record)||record.resultat_refuse_client_le))
     return res.status(409).json({message:'Consentement non vérifiable ou contestation en cours'});
    if(humainV2&&b.scopeVerified!==true)
     return res.status(400).json({message:'Confirmez que le résultat correspond exactement au véhicule, à la pièce et aux critères convenus'});
    if(b.deliveryConfirmed===true&&(!humainV2||record.details._meca_livraison_souhaitee!==true))
     return res.status(409).json({message:'La gestion de livraison n’a pas été acceptée dans ce devis'});
    const fields=['compatibilityVerified','stockVerified','priceVerified','withinApprovedBudget'];
    const publicSummary=String(b.clientSummary||'').trim();
    if(publicSummary.length<35||publicSummary.length>1000||/https?:\/\/|www\.|@/.test(publicSummary))return res.status(400).json({message:'Décrivez la pièce trouvée au client (35 à 1 000 caractères), sans URL, e-mail ni coordonnées fournisseur.'});
    if(b.reservationConfirmed===true&&record.reservation_option!==true)return res.status(409).json({message:'La réservation n’a pas été acceptée dans ce devis'});
    if(!fields.every(k=>b[k]===true)||!String(b.verificationNote||'').trim())return res.status(400).json({message:'Compatibilité, stock, prix, budget et justification obligatoires'});
    const verifieLe=new Date().toISOString();
    const expressConfirme=b.expressEligible===true&&expressDevisDansDelai({...record,resultat_verifie_le:verifieLe});
    const patch=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(record.id)+'&empreinte_statut=eq.autorisee&resultat_verifie_le=is.null'+(humainV2?'&resultat_refuse_client_le=is.null':''),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({resultat_verifie_le:verifieLe,express_validee:expressConfirme,resultat_resume_client:publicSummary,resultat_verification_note:String(b.verificationNote).trim().slice(0,3000),...(typeof b.reservationConfirmed==='boolean'?{reservation_validee:b.reservationConfirmed}:{}),...(humainV2?{details:{...record.details,_meca_resultat_scope_confirme:true,_meca_livraison_confirmee:b.deliveryConfirmed===true}}:{}),modifie_le:verifieLe})});
    if(patch?.length!==1)return res.status(409).json({message:'Le dossier a changé. Vérifiez son état avant de continuer.'});
    return res.status(200).json({ok:true,expressConfirme,message:humainV2?'Résultat conforme vérifié. Informez le client du résultat et du montant avant toute capture.':'Résultat vérifié. Demandez maintenant au client de valider la pièce, avant toute capture.'});
   }
   if(action==='admin-capture-empreinte'){
    const humainV2=estEmpreinteHumaineV2(record);
    const recap=Date.parse(record.devis_email_envoye_le);
    const pret=humainV2?consentementEmpreinteHumaineV2(record)&&resultatHumainNotifie(record)&&Number.isFinite(recap)&&recap>=Date.parse(record.devis_accepte_le):!!record.resultat_accepte_client_le;
    if(record.devis_decision!=='accepte'||record.empreinte_statut!=='autorisee'||!record.resultat_verifie_le||!pret||record.resultat_refuse_client_le||!record.recherche_debut_le)
     return res.status(409).json({message:humainV2?'Capture interdite : autorisation active, consentement, récapitulatif envoyé, résultat conforme notifié et absence de contestation requis.':'Capture interdite : autorisation active, vérification et acceptation explicite du résultat par le client requises.'});
    const captureAmount=montantCaptureDevis(record);
    if(captureAmount===null)return res.status(409).json({message:'Montant de l’empreinte incohérent : aucun débit effectué'});
    if(humainV2){
     const check=await inspectAuthorization({paymentIntentId:record.empreinte_payment_intent,startedAt:record.recherche_debut_le});
     if(check.state!=='authorized')return res.status(409).json({message:'L’empreinte n’est plus disponible. Aucun nouveau débit effectué.'});
     const now=new Date().toISOString();
     const locked=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(record.id)+'&empreinte_statut=eq.autorisee&resultat_refuse_client_le=is.null&details->>_meca_capture_lancee_le=is.null',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({details:{...record.details,_meca_capture_lancee_le:now},modifie_le:now})});
     if(locked?.length!==1)return res.status(409).json({message:'Capture déjà lancée ou dossier modifié. Vérifiez la situation auprès de Stripe avant toute autre action.'});
    }
    const pi=await captureAuthorization({paymentIntentId:record.empreinte_payment_intent,startedAt:record.recherche_debut_le,verifiedOffer:true,clientAccepted:pret,expectedAmountCents:record.empreinte_montant_centimes,captureAmountCents:captureAmount});
    if(pi.status!=='succeeded')return res.status(409).json({message:'Capture Stripe non confirmée'});
    await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(record.id)+'&empreinte_payment_intent=eq.'+encodeURIComponent(pi.id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({empreinte_statut:'capturee',empreinte_capturee_le:new Date().toISOString(),modifie_le:new Date().toISOString()})});
    return res.status(200).json({ok:true,message:'Capture Stripe confirmée. Vous pouvez désormais préparer la notification client sans divulguer les sources avant paiement.'});
   }
   if(record.empreinte_statut==='capturee')return res.status(409).json({message:'Paiement déjà capturé : annulation impossible'});
   const pi=await cancelAuthorization({paymentIntentId:record.empreinte_payment_intent});
   await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(record.id)+'&empreinte_payment_intent=eq.'+encodeURIComponent(pi.id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({empreinte_statut:'annulee',empreinte_annulee_le:new Date().toISOString(),modifie_le:new Date().toISOString()})});
   return res.status(200).json({ok:true,message:'Autorisation annulée auprès de Stripe'});
  }
  if(action==='admin-request-result-validation'){
   if(req.method!=='POST'||!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
   if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return res.status(400).json({message:'Dossier invalide'});
   const rows=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(b.id)+'&select=*&limit=1');
   const d=rows?.[0];
   if(!d||d.mode_paiement!=='empreinte'||d.empreinte_statut!=='autorisee'||!d.resultat_verifie_le||!d.resultat_resume_client||d.resultat_accepte_client_le||d.resultat_refuse_client_le)
    return res.status(409).json({message:'Aucun résultat vérifié en attente de confirmation client'});
   const humainV2=estEmpreinteHumaineV2(d);
   const rev=Number(d.devis_version)||1;
   const stage='devis_envoye';
   const token=createHmac('sha256',process.env.STRIPE_WEBHOOK_SECRET).update('meca-unitaire-v1:'+d.id+':'+stage+(rev>1?':revision:'+rev:'')).digest('hex');
   if(hash(token)!==d.jeton_hash)return res.status(409).json({message:'Lien de mission non concordant, renvoyez une proposition sécurisée'});
   const captureAmount=montantCaptureDevis(d);
   if(captureAmount===null)return res.status(409).json({message:'Montant de l’empreinte incohérent : validation non envoyée'});
   const price=captureAmount/100;
   const url='https://xn--mcascope-b1a.fr/mission.html?t='+encodeURIComponent(token)+'#resultat';
   if(humainV2){
    await email(d.email,'Mécascope — résultat de votre recherche '+safe(d.reference),
     '<p>Bonjour,</p><p>Une pièce correspondant aux critères convenus a été vérifiée pour le dossier <b>'+safe(d.reference)+'</b>.</p><p>'+safe(d.resultat_resume_client)+'</p><p>La prestation de recherche et les options dues s’élèvent à <b>'+safe(price.toLocaleString('fr-FR',{minimumFractionDigits:2}))+' €</b>. L’empreinte bancaire ne vous oblige pas à acheter la pièce auprès du fournisseur. Si le résultat ne correspond pas à votre demande, ou si vous souhaitez exercer votre droit de rétractation lorsqu’il s’applique, signalez-le dans votre dossier.</p><p><a href="'+url+'">Consulter le résultat et nous contacter</a></p>');
   }else await email(d.email,'Mécascope — validez la pièce trouvée pour '+safe(d.reference),
      '<div style="font:16px Arial;max-width:620px;margin:auto;padding:20px"><h2>Une pièce correspondant à votre recherche a été identifiée</h2><p>Dossier <b>'+safe(d.reference)+'</b></p><p>'+safe(d.resultat_resume_client)+'</p><p>Vous pouvez accepter ou refuser cette proposition. <b>Aucun prélèvement n’a encore eu lieu.</b> Si vous l’acceptez, vous autorisez la facturation du montant prévu au devis de '+safe(String(price.toLocaleString('fr-FR')))+' €, options dues comprises. Si vous refusez, l’empreinte sera annulée et 0 € sera débité.</p><p><a style="display:inline-block;padding:14px 20px;background:#ed932d;color:#171717;text-decoration:none;font-weight:bold;border-radius:8px" href="'+url+'">Accepter ou refuser la pièce trouvée</a></p><p>Ne transmettez pas ce lien personnel.</p></div>');
   await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&mode_paiement=eq.empreinte&empreinte_statut=eq.autorisee',{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({resultat_validation_envoyee_le:new Date().toISOString(),modifie_le:new Date().toISOString()})});
   return res.status(200).json({ok:true,message:humainV2?'Avis de résultat transmis au client. Aucun débit effectué.':'Demande de validation transmise au client. Aucun débit effectué.'});
  }
  if(action==='admin-notify-empreinte'){
   if(req.method!=='POST'||!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
   if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return res.status(400).json({message:'Dossier invalide'});
   const rows=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(b.id)+'&select=*&limit=1');
   const d=rows?.[0];
   if(!d||d.mode_paiement!=='empreinte'||d.empreinte_statut!=='capturee'||!d.empreinte_capturee_le||!d.resultat_verifie_le)return res.status(409).json({message:'Notification interdite avant capture Stripe confirmée'});
   if(d.solde_email_envoye_le)return res.status(200).json({ok:true,already:true});
   await email(d.email,'Votre recherche Mécascope — '+safe(d.reference),'<p>Bonjour,</p><p>Votre dossier <b>'+safe(d.reference)+'</b> a abouti et le paiement de votre prestation est confirmé.</p><p>Connectez-vous à votre espace Mécascope pour consulter la suite de votre dossier et échanger avec notre équipe.</p><p>Cordialement,<br>L’équipe Mécascope</p>');
   await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&empreinte_statut=eq.capturee&solde_email_envoye_le=is.null',{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({statut:'reussite',solde_email_envoye_le:new Date().toISOString(),modifie_le:new Date().toISOString()})});
   return res.status(200).json({ok:true,message:'Client informé après capture bancaire'});
  }
  if(action==='admin-convert-empreinte'){
   if(req.method!=='POST'||!(await getAdmin(req)))return res.status(403).json({message:'Administration uniquement'});
   if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return res.status(400).json({message:'Dossier invalide'});
   const records=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(b.id)+'&select=*&limit=1');
   const d=records?.[0];
   if(!d||d.mode_paiement==='empreinte'||d.initial_paid_at||d.solde_paid_at||d.initial_session||d.solde_session||!['deposee','devis_envoye','refuse'].includes(d.statut)||d.devis_decision==='accepte')return res.status(409).json({message:'Ancien dossier non éligible : paiement ou devis déjà accepté'});
   const rows=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&mode_paiement=eq.acompte_solde&initial_paid_at=is.null&solde_paid_at=is.null&initial_session=is.null&solde_session=is.null',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({mode_paiement:'empreinte',statut:'deposee',devis_decision:'en_attente',devis_accepte_le:null,devis_envoye_le:null,proposition_texte:null,empreinte_statut:null,modifie_le:new Date().toISOString()})});
   if(rows?.length!==1)return res.status(409).json({message:'Dossier modifié entre-temps'});
   return res.status(200).json({ok:true,message:'Dossier préparé. Un nouveau devis doit être rédigé et accepté par le client avant toute empreinte.'});
  }
  if(action==='admin-list'){
   if(!(await getAdmin(req)))return res.status(403).json({message:'Accès réservé à Mécascope'});
   const rows=await query('meca_demandes_unitaires?select=id,reference,contact,email,telephone,details,offre,statut,express_option,reservation_option,express_validee,reservation_validee,initial_paid_at,solde_paid_at,mode_paiement,empreinte_statut,empreinte_montant_centimes,recherche_fin_max_le,resultat_verifie_le,cree_le&order=cree_le.desc&limit=100');
   return res.status(200).json({dossiers:rows});
  }
  if(['admin-quote','admin-revise-quote','admin-success','admin-fail'].includes(action)){
   if(!(await getAdmin(req)))return res.status(403).json({message:'Accès réservé à Mécascope'});
   if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return res.status(400).json({message:'Identifiant invalide'});
   const rows=await query('meca_demandes_unitaires?id=eq.'+b.id+'&select=*&limit=1');
   const d=rows?.[0];if(!d)return res.status(404).json({message:'Dossier inconnu'});
   if(retraitDate(d)&&action!=='admin-fail')return res.status(409).json({message:'Rétractation enregistrée : consultez les échanges avant de poursuivre.'});
   if(d.details?._meca_intake_kind==='vehicle'&&!ordreMission)return res.status(409).json({message:'Utilisez le devis et les étapes de paiement dédiés au véhicule dans ce dossier.'});
   if(d.statut==='deposee'&&action==='admin-quote'&&b.offre==='web_mondiale')return res.status(410).json({message:'L’ancienne formule Web n’est plus proposée. Utilisez le lien vérifié ou un devis de recherche humaine.'});
   if(estEmpreinteHumaineV2(d))return res.status(409).json({message:'Le tarif et les options sont figés par votre client. Gérez ce dossier dans le suivi de l’empreinte.'});
   if(action==='admin-fail'){
    if(devisDirect(d)){
     const reason=String(b.raisonEchec||'').trim();
     if(b.confirmerRemboursement!==true||reason.length<15||reason.length>1200)return res.status(400).json({message:'Documentez l’échec (15 à 1 200 caractères) et confirmez le remboursement intégral.'});
     if(!origin(req)||process.env.MECASCOPE_ENABLE_LIVE_BILLING!=='true')return res.status(403).json({message:'Remboursement indisponible'});
     const {status,...result}=await remboursementDevisDirect(d,reason,{key:process.env.STRIPE_SECRET_KEY,query});
     return res.status(status).json({ok:status<300,...result});
    }
    if(d.statut!=='acompte_paye')return res.status(409).json({message:'Échec uniquement après versement de l’acompte'});
    await replace(d,'acompte_paye',{statut:'echec'});
    return res.status(200).json({ok:true,message:'Recherche clôturée sans solde.'});
   }
   let order=null;
   if(ordreMission){
    const block=missionBlockReason(d);
    if(block)return res.status(409).json({message:block});
    if((await query('meca_factures_directes?dossier_id=eq.'+d.id+'&statut=in.(preparation,open,paid,uncollectible)&select=id&limit=1'))?.length)return res.status(409).json({message:'Une facture existe déjà pour ce dossier.'});
    try{order=missionDraft(d,b)}catch(e){return res.status(400).json({message:e.message});}
    if(b.confirmed!==true||!missionPreviewConfirmed(d,order,b.previewToken,questionSecret()))return res.status(409).json({message:'Prévisualisez l’ordre de mission et confirmez son envoi.'});
    if(missionRevision(d))action='admin-revise-quote';
    else if(d.statut==='devis_envoye'&&(d.devis_total_personnalise_centimes!==order.amount||d.offre!==order.plan||d.proposition_texte!==order.text))return res.status(409).json({message:'Le tarif initial de cette mission ne peut plus être modifié ici.'});
   }else if(action==='admin-quote'&&d.details?._meca_ordre_mission===true)return res.status(409).json({message:'Il s’agit d’un ordre de mission. Retrouvez son suivi dans Devis.'});
   const proposal=order?.text||String(b.proposal||'').trim();
   if(!order&&(devisDirect(d)||(d.statut==='deposee'&&action==='admin-quote'&&b.offre!=='web_mondiale'))&&
     /empreinte bancaire|sans débit immédiat|(?:seulement|uniquement) si (?:nous trouvons|une pièce est trouvée)|aucun (?:acompte ni )?débit immédiat/i.test(proposal))
    return res.status(400).json({message:'Retirez de votre message les anciennes mentions d’empreinte ou de débit différé : ce devis se règle sur Stripe après acceptation, avec garantie de remboursement selon ses conditions.'});
   if(['admin-quote','admin-revise-quote'].includes(action) && (!order&&(proposal.length<80||proposal.length>2800||!proposal.includes(d.reference))))return res.status(400).json({message:'Complétez votre proposition personnalisée (80 à 2 800 caractères), avec la référence du dossier.'});
   if(action==='admin-quote' && d.statut==='devis_envoye' && d.proposition_texte && d.proposition_texte!==proposal)return res.status(409).json({message:'Le devis est déjà accessible au paiement. Son argumentaire ne peut être modifié sans une procédure de révision sécurisée.'});
   let plan=d.offre,stage,selectedExpress=null,selectedReservation=false;let revisionData=null;
   if(action==='admin-quote'){
    if(d.revision_demandee_le)return res.status(409).json({message:'Le client a demandé une révision : utilisez Modifier le devis pour envoyer une nouvelle proposition.'});
    if(d.statut==='devis_envoye'&&!devisDirect(d)&&d.mode_paiement!=='empreinte')return res.status(409).json({message:'Cet ancien devis doit d’abord être converti en empreinte bancaire puis rédigé et envoyé à nouveau.'});
    if(!['deposee','devis_envoye'].includes(d.statut)||!offers[order?.plan||b.offre]||d.initial_paid_at||d.devis_decision==='accepte')return res.status(409).json({message:'Devis non autorisé'});
    // L'IA recommande sans jamais décider : l'administrateur choisit et confirme la formule.
    const planFige=d.qualification_ia?.formule;
    const advertised=order?order.amount/100:d.statut==='devis_envoye'&&d.devis_total_personnalise_centimes?d.devis_total_personnalise_centimes/100:offers[b.offre].total;
    if(!order&&!proposal.includes(advertised.toLocaleString('fr-FR',{maximumFractionDigits:2})+' €'))return res.status(409).json({message:'Le message client doit mentionner le montant exact de '+advertised+' €. Envoi bloqué.'});
    if(d.statut==='devis_envoye'&&d.devis_decision!=='en_attente')return res.status(409).json({message:'Devis déjà accepté ou refusé : aucun renvoi ou changement commercial possible.'});
    if(d.statut==='devis_envoye'&&d.offre!==(order?.plan||b.offre))return res.status(409).json({message:'Une proposition a déjà été envoyée. Son tarif ne peut plus être modifié pendant qu’un paiement Stripe peut être en cours.'});
    selectedExpress=d.statut==='devis_envoye'?d.express_option:null;
    selectedReservation=d.statut==='devis_envoye'?d.reservation_option:false;
    if(d.statut==='devis_envoye'&&(d.express_option!==selectedExpress||d.reservation_option!==selectedReservation))
      return res.status(409).json({message:'Les options déjà acceptables par paiement ne peuvent plus être modifiées sur ce devis.'});
    plan=order?.plan||b.offre;stage='devis_envoye';
   }else if(action==='admin-revise-quote'){
    if(!['devis_envoye','refuse'].includes(d.statut)||!['en_attente','refuse'].includes(d.devis_decision)||d.initial_paid_at||d.initial_session||d.solde_paid_at||d.empreinte_payment_intent)
      return res.status(409).json({message:'Modification impossible : devis accepté, empreinte déjà autorisée ou paiement engagé.'});
    if(!order&&!offers[d.offre])return res.status(409).json({message:'Formule d’origine inconnue'});
    const pricingMode=String(b.pricingMode||'personnalise');
    if(!['formule','personnalise'].includes(pricingMode))return res.status(400).json({message:'Choisissez une formule existante ou un prix personnalisé.'});
    const chosenOffer=order?.plan||(pricingMode==='formule'?String(b.offre||''):d.offre);
    if(!offers[chosenOffer])return res.status(400).json({message:'Formule non reconnue'});
    const total=order?.amount??(pricingMode==='formule'?offers[chosenOffer].total*100:Number(b.totalCentimes));
    if(!Number.isSafeInteger(total)||total<(order?50:1900)||total>200000)return res.status(400).json({message:'Montant invalide : entre 19 et 2 000 €.'});
    const euros=centimes=>(centimes/100).toLocaleString('fr-FR',{maximumFractionDigits:2})+' €';
    if(!order&&(!proposal.includes(euros(total))||!proposal.includes(d.reference)))return res.status(400).json({message:'Le message doit contenir la référence du dossier et le montant total exact '+euros(total)+'.'});
    if(!order&&!devisDirect(d)&&(!proposal.includes('48 h')||!proposal.includes('24 h')||!/(?:^|[^0-9])5\s*€/.test(proposal)))return res.status(400).json({message:'Les options facultatives Express 48 h, Express 24 h et réservation 5 € doivent rester expliquées au client.'});
    const version=(Number(d.devis_version)||1)+1;
    plan=chosenOffer;
    revisionData={mode_paiement:order||devisDirect(d)?modeDirect:'empreinte',devis_total_personnalise_centimes:order||devisDirect(d)||pricingMode==='personnalise'?total:null,devis_acompte_personnalise_centimes:null,devis_version:version,
      initial_price:null,solde_price:null,devis_accepte_le:null,devis_refuse_le:null,initial_session:null,solde_session:null,
      express_option:null,reservation_option:false,options_paiement_avance:true,devis_decision:'en_attente',
      empreinte_statut:null,empreinte_payment_intent:null,empreinte_montant_centimes:null,
      proposition_texte:proposal,devis_envoye_le:new Date().toISOString(),revision_demandee_le:null,revision_demande_details:null,
      ...(order?{details:{...d.details,_meca_ordre_mission:true,_meca_devis_interactif:true,...(order.vehicle?{_meca_devis_taux_vehicule:order.vehicleRate,_meca_devis_options_vehicule:order.vehicleOptions,_meca_devis_options_vehicule_acceptees:[],...(order.cgvVersion?{_meca_devis_cgv_version:order.cgvVersion,_meca_devis_cgv_sha256:order.cgvHash}:{})}:{})},
       devis_email_envoye_le:null,devis_email_resend_id:null,devis_email_ouverture_detectee_le:null,devis_email_delivre_le:null,
       devis_email_delivre_confirme:false,devis_email_delivre_verifie_le:null,devis_page_consultee_le:null,devis_page_consultations:0}:{}),
      qualification_ia:d.qualification_ia?.formule?{...d.qualification_ia,revision_commerciale:true,formule_choisie_admin:plan}:null};
    selectedExpress=null;selectedReservation=false;stage='devis_envoye';
   }else{
    if(devisDirect(d)&&!d.recherche_debut_le&&(!d.details?._meca_devis_debut_prevu_le||Date.parse(d.details._meca_devis_debut_prevu_le)>Date.now()))return res.status(409).json({message:'La recherche ne peut pas commencer avant la fin du délai de rétractation.'});
    if(devisDirect(d)&&d.details?._meca_devis_rembourse_verrou)return res.status(409).json({message:'Un remboursement est en cours de rapprochement.'});
    if(action==='admin-success'&&d.statut==='reussite'&&d.initial_paid_at&&d.solde_email_envoye_le)return res.status(200).json({ok:true,already:true,message:'Résultat déjà notifié au client.'});
    if(!['acompte_paye','reussite'].includes(d.statut)||!d.initial_paid_at||!offers[plan])return res.status(409).json({message:'Solde interdit tant que l’acompte n’est pas confirmé'});
    const verifiedResult=await query('meca_resultats_fournisseurs?dossier_id=eq.'+d.id+'&select=dossier_id&limit=1');
    if(!verifiedResult?.length)return res.status(409).json({message:'Enregistrez le résultat fournisseur avant de proposer le solde.'});
    if(!devisDirect(d)&&!String(d.details?.budget??'').trim()&&d.options_paiement_avance===true&&!d.sans_plafond_confirme)return res.status(409).json({message:'Le client doit accepter explicitement la recherche sans budget maximal avant toute facturation du solde.'});
    if((b.expressEligible===true&&!d.express_option)||(b.reservationConfirmed===true&&!d.reservation_option))
      return res.status(409).json({message:'Supplément non accepté dans le devis initial'});
    stage='reussite';
   }
   const currentRevision=revisionData?.devis_version||(action==='admin-quote'?(d.devis_version||1):1);
   const token=createHmac('sha256',process.env.STRIPE_WEBHOOK_SECRET).update('meca-unitaire-v1:'+d.id+':'+stage+(currentRevision>1?':revision:'+currentRevision:'')).digest('hex'),offer=offers[plan];
   if(revisionData){
    const oldTotal=d.devis_total_personnalise_centimes||(offers[d.offre]?.total||0)*100;
    const oldDeposit=d.devis_acompte_personnalise_centimes||(offers[d.offre]?.deposit||0)*100;
    await query('meca_devis_historique?on_conflict=dossier_id,version',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify({dossier_id:d.id,version:d.devis_version||1,offre:d.offre,total_centimes:oldTotal,acompte_centimes:oldDeposit,proposition_texte:d.proposition_texte})});
   }
   const updated=(action==='admin-success'&&d.statut==='reussite')?d:await replace(d,d.statut,{statut:stage,offre:plan,jeton_hash:hash(token),...(action==='admin-success'&&devisDirect(d)&&!d.recherche_debut_le?{recherche_debut_le:d.details._meca_devis_debut_prevu_le}:{}),...(revisionData?revisionData:action==='admin-quote'&&d.statut==='devis_envoye'?{devis_envoye_le:new Date().toISOString()}:action==='admin-quote'?{mode_paiement:plan==='web_mondiale'?'empreinte':modeDirect,initial_price:null,solde_price:null,devis_total_personnalise_centimes:order?.amount??(plan==='web_mondiale'?null:Math.round(offer.total*100)),devis_acompte_personnalise_centimes:null,...(order?{details:{...(d.details||{}),_meca_ordre_mission:true,_meca_devis_interactif:true,...(order.vehicle?{_meca_devis_taux_vehicule:order.vehicleRate,_meca_devis_options_vehicule:order.vehicleOptions,_meca_devis_options_vehicule_acceptees:[],...(order.cgvVersion?{_meca_devis_cgv_version:order.cgvVersion,_meca_devis_cgv_sha256:order.cgvHash}:{})}:{})},devis_envoye_le:new Date().toISOString()}:{}),express_option:selectedExpress,reservation_option:selectedReservation,options_paiement_avance:true,devis_decision:'en_attente',proposition_texte:proposal}:{express_validee:!d.options_paiement_avance&&b.expressEligible===true,reservation_validee:b.reservationConfirmed===true&&d.reservation_option===true})},!!revisionData||!!order,!!order);
   const shownTotal=updated.devis_total_personnalise_centimes?updated.devis_total_personnalise_centimes/100:offer.total;
   const shownDeposit=updated.mode_paiement==='empreinte'?0:(updated.devis_acompte_personnalise_centimes?updated.devis_acompte_personnalise_centimes/100:offer.deposit);
   const shownBalance=updated.mode_paiement==='empreinte'?0:shownTotal-shownDeposit;
   const link='https://xn--mcascope-b1a.fr/mission.html?t='+encodeURIComponent(token);
   const text=action==='admin-success'&&devisDirect(updated)?(vehicleQuote(updated)?'<p>La recherche est terminée. Consultez votre dossier pour le résultat. Un complément peut être facturé séparément, uniquement si vous achetez un véhicule trouvé dans le cadre de la mission, selon le devis convenu.</p>':'<p>La recherche est terminée. Aucun solde ni nouveau paiement n’est demandé. Consultez votre dossier pour le résultat.</p>'):renderProposalBody({updated,action,revisionData,offer,shownTotal,shownBalance,proposal,d});
   const isProposal=['admin-quote','admin-revise-quote'].includes(action);
   const heading=isProposal?(revisionData?'Votre devis Mécascope révisé est disponible':'Votre proposition Mécascope est prête'):'Votre recherche Mécascope : résultat disponible';
   const intro=isProposal?'<p>Bonjour,</p><p>Nous avons étudié votre demande concernant <strong>'+safe(d.details?.part||'la pièce recherchée')+'</strong>. La pièce concernée est présentée ci-dessous.</p><p>'+(revisionData?'Votre précédent devis est remplacé par cette nouvelle proposition.':'Votre proposition est prête.')+' Vous pouvez la consulter, l’accepter ou la refuser sans engagement.</p>':'<p>Votre dossier <strong>'+safe(d.reference)+'</strong> a été mis à jour.</p>';
   const button='<p style="margin:22px 0"><a href="'+safe(link)+'" style="display:inline-block;background:#ed932d;color:#171717;font-weight:700;padding:14px 20px;border-radius:6px;text-decoration:none">'+(isProposal?'Choisir mes options et valider le devis':'Consulter mon dossier')+'</a></p>';
   const questionButton=isProposal?'<p style="margin:12px 0 22px"><a href="'+safe(link)+'#question" style="display:inline-block;background:#283b4c;color:#ffffff;font-weight:700;padding:14px 20px;border:1px solid #ed932d;border-radius:6px;text-decoration:none">Poser une question à Mécascope</a></p><p style="color:#52565c;font-size:14px">Une question avant de décider ? Écrivez-nous directement dans votre dossier. Notre équipe vous répondra dans votre conversation Mécascope.</p>':'';
   const reviseCta=isProposal?'<p style="margin:20px 0;padding:14px;border:1px solid #b8a18c;border-radius:9px"><b>Vous disposez de nouvelles informations ?</b><br>Vous pouvez demander une réévaluation de la formule avant de l’accepter, sans payer. <a href="'+safe(link)+'#revision" style="color:#a65b11;font-weight:bold">Demander une révision de ma formule et compléter mon dossier</a>.</p>':'';
   const mode=isProposal&&(revisionData||d.statut!=='devis_envoye')?'reserve':'retry';
   const numero=isProposal?await quoteReference(updated,mode):null;
   if(isProposal&&mode==='reserve'&&!numero)return res.status(409).json({message:'Numéro de devis indisponible. Actualisez le dossier avant tout envoi.'});
   const numbered={...d,quoteReference:numero};
   const html=order?renderMissionMail(numbered,order,link):renderProposalEmail({d:numbered,heading,intro,text,reviseCta,questionButton,button});
   const subject=order?(order.subject||missionSubject):heading+' — '+d.reference;
   try{
    const resendId=await email(d.email,subject,html,{devis:isProposal,...(order?{idempotencyKey:'meca-ordre-mission-'+d.id+'-v'+currentRevision,...(order.cgvVersion?{attachments:[vehicleCgvAttachment]}:{}),
     ...(order.vehicle?{plain:(numero?'Devis n° '+numero+'\n\n':'')+vehicleQuoteTextWithoutNegotiation(order.text)+'\n\nAccepter le devis : '+link+'#accepter\nRefuser le devis : '+link+'#refuser\nPoser une question : '+link+'#question'+(order.cgvVersion?'\nCGV jointes en PDF : https://xn--mcascope-b1a.fr'+vehicleCgvUrl:'')}:{} )}:{})});
    if(isProposal){
     const accepted=new Date().toISOString();
     try{await query('rpc/meca_devis_courriel_archive_v2',{method:'POST',body:JSON.stringify({p_id:resendId,p_dossier:d.id,p_version:updated.devis_version||1,p_sujet:subject,p_texte:order?order.text:(updated.proposition_texte||proposal)+'\n\nPrestation de recherche : '+offer.label+' — '+shownTotal+' €',p_date:accepted,p_offre:plan,p_montant:Math.round(shownTotal*100)})});}catch{console.error('Archivage du devis envoyé indisponible');}
     try{
      const recorded=await query('meca_demandes_unitaires?id=eq.'+d.id+'&devis_version=eq.'+String(updated.devis_version||1),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({
       devis_email_resend_id:resendId,devis_email_envoye_le:accepted,devis_email_delivre_le:null,devis_email_delivre_confirme:false,devis_email_delivre_verifie_le:null,devis_email_ouverture_detectee_le:null,
       devis_page_consultee_le:null,devis_page_consultations:0
      })});
      if(recorded?.length!==1||!recorded[0].devis_email_envoye_le||recorded[0].devis_email_resend_id!==resendId)throw Error('Enregistrement incomplet');
     }catch(error){
      console.error('Courriel accepté par Resend mais suivi non rapproché',String(error?.message||error));
      return res.status(503).json({message:'Resend a accepté le devis, mais le statut du dossier n’a pas pu être mis à jour. Vérifiez le suivi avant de relancer.'});
     }
    }
   
   }catch(e){return res.status(503).json({message:'Le dossier est enregistré mais le courriel a échoué. Renouvelez l’envoi depuis la console.'})}
   if(action==='admin-success'){
    try{await query('meca_demandes_unitaires?id=eq.'+d.id,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({solde_email_envoye_le:new Date().toISOString()})})}
    catch{return res.status(503).json({message:'Courriel transmis, confirmation d’envoi non enregistrée. Vérifiez le dossier avant de recommencer.'})}
   }
   return res.status(200).json({ok:true,statut:updated.statut,message:isProposal?(order?.vehicle?'Devis véhicule envoyé · demande traitée. Aucun paiement déclenché.':order?'Ordre de mission envoyé · demande traitée. Aucun paiement déclenché.':'Devis envoyé · demande traitée.'):'Proposition transmise au client.'});
  }
  if(action==='vehicle-accepted-quote'){
   const id=String(req.query?.dossier||'');
   if(req.method!=='GET'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))return res.status(404).json({message:'Document indisponible.'});
   if(!/(?:^|;\s*)__Host-mecascope-(?:particulier|professional)=/.test(String(req.headers.cookie||'')))return res.status(401).json({message:'Connectez-vous au compte lié à ce dossier pour consulter votre devis.'});
   const record=(await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(id)+'&supprime_admin_le=is.null&select=*&limit=1'))?.[0];
   if(!vehicleQuote(record)||!(await clientAccount(req,record))||record.devis_decision!=='accepte'||!record.devis_accepte_le||!record.initial_paid_at)
    return res.status(404).json({message:'Document indisponible.'});
   const ref=await quoteReference(record).catch(()=>null);
   if(!ref)return res.status(409).json({message:'Numéro du devis indisponible. Contactez Mécascope.'});
   const {vehicleAcceptedQuotePDF}=await import('../lib/vehicle-accepted-quote.mjs');
   const pdf=await vehicleAcceptedQuotePDF(record,ref,vehicleCgvFor(record));
   res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','attachment; filename="Mecascope-'+ref+'-accepte.pdf"');
   res.setHeader('X-Content-Type-Options','nosniff');return res.status(200).send(pdf);
  }
  const token=req.method==='GET'?req.query?.t:b.token;
  let d=await dossier(token);
  if(!d&&['status','vehicle-withdrawal'].includes(action)&&/^[a-f0-9]{64}$/.test(String(token||''))){
   d=(await query('meca_demandes_unitaires?devis_retractation_lien_hash=eq.'+hash(token)+'&select=*&limit=1'))?.[0];
   if(d&&!retraitApplicable(d))d=null;
   if(d&&action==='status')return res.status(200).json({vehicleQuote:true,retractationDisponible:true,
    retractationLe:retraitDate(d),reference:d.reference,retractationSeulement:true});
  }
  if(!d)return res.status(404).json({message:'Lien invalide ou expiré'});
  const humainV2=estEmpreinteHumaineV2(d);
  if(humainV2&&!(await clientAccount(req,d)))
   return res.status(401).json({code:'hold-session',message:'Rouvrez le dossier sur le navigateur utilisé pour votre demande ou connectez-vous avec la même adresse e-mail.'});
  if(action==='vehicle-withdrawal'){
   if(req.method!=='POST'||!origin(req))return res.status(403).json({message:'Accès refusé.'});
   const {status,...result}=await confirmerRetrait(d,b,hash(token),{query,email,
    expire:a=>expireRetiredVehicleCheckout(d,a.initial_session,process.env.STRIPE_SECRET_KEY)});
   return res.status(status).json(result);
  }
  if(action==='proposal-viewed'){
   if(req.method!=='POST')return res.status(405).json({message:'Méthode invalide'});
   if(!origin(req))return res.status(403).json({message:'Origine refusée'});
   if(d.statut!=='devis_envoye'||d.devis_decision==='refuse'||d.initial_paid_at||d.cloture_admin_le)return res.status(200).json({ok:false,reason:'Dossier non éligible'});
   if(d.devis_page_consultee_le)return res.status(200).json({ok:true,already:true});
   const rows=await query('meca_demandes_unitaires?id=eq.'+d.id+'&devis_page_consultee_le=is.null&statut=eq.devis_envoye',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({devis_page_consultee_le:new Date().toISOString(),devis_page_consultations:1})});
   return res.status(200).json({ok:true,recorded:Array.isArray(rows)&&rows.length===1});
  }
  if(action==='status'){
   const accountReady=humainV2?true:(d.initial_paid_at||d.mode_paiement==='empreinte'&&['autorisee','capturee'].includes(d.empreinte_statut))?await clientAccount(req,d):false;
   return res.status(200).json({...minimal(d),quoteReference:d.devis_envoye_le?await quoteReference(d).catch(()=>null):null,accountReady,
    ...(vehicleQuote(d)&&d.devis_decision==='accepte'?{vehicleAcceptedAt:d.devis_accepte_le||null,...(accountReady&&d.initial_paid_at?{vehicleQuotePdf:'/api/unitaire?action=vehicle-accepted-quote&dossier='+d.id}:{})}:{})});
  }
  if(action==='negotiate-quote'){
   if(vehicleQuote(d))return res.status(409).json({message:'La négociation n’est pas proposée pour ce devis véhicule. Utilisez « Poser une question ».'});
   const reason=typeof b.reason==='string'?b.reason.trim():'',changes=typeof b.changes==='string'?b.changes.trim():'';
   if(req.method!=='POST'||!devisDirect(d))return res.status(409).json({message:'La négociation n’est pas disponible pour ce devis.'});
   if(reason.length<5||reason.length>1200||!changes||changes.length>1200)
    return res.status(400).json({message:'Indiquez le motif de votre demande et ce que vous souhaitez modifier.'});
   const saved=await query('rpc/meca_service_negocier_devis',{method:'POST',
    body:JSON.stringify({p_hash:hash(token),p_version:d.devis_version||1,p_motif:reason,p_modifications:changes})});
   if(saved!==true)return res.status(409).json({message:'Ce devis ne peut plus être négocié. Actualisez la page.'});
   return res.status(200).json({ok:true,message:'Votre message a été transmis. Le devis est suspendu : aucun paiement n’a été déclenché.'});
  }
  if(action==='request-revision'){
   if(vehicleQuote(d))return res.status(409).json({message:'Utilisez « Poser une question » pour écrire à Mécascope sur ce devis véhicule.'});
   if(req.method!=='POST')return res.status(405).json({message:'Méthode invalide'});
   if(d.statut!=='devis_envoye'||d.devis_decision!=='en_attente'||d.initial_paid_at||d.initial_session||d.revision_demandee_le)
    return res.status(409).json({message:'La révision n’est plus disponible pour ce devis ou elle a déjà été demandée.'});
   const allowed=['engine','trim','vin','fuel','gearbox','ref','budget','telephone'];
   const input=b.fields&&typeof b.fields==='object'&&!Array.isArray(b.fields)?b.fields:{};
   const additions={},old=d.details||{};
   for(const key of Object.keys(input)){
    if(!allowed.includes(key))return res.status(400).json({message:'Champ non reconnu'});
    const value=String(input[key]??'').trim();
    if(!value)continue;
    if(key==='telephone'&&String(d.telephone||'').trim())return res.status(400).json({message:'Téléphone déjà renseigné'});
    if(key!=='telephone'&&String(old[key]??'').trim())return res.status(400).json({message:'Information déjà renseignée : '+key});
    if(value.length>(key==='vin'?17:120))return res.status(400).json({message:'Information trop longue : '+key});
    if(key==='budget'&&(!/^\\d+(?:[.,]\\d{1,2})?$/.test(value)||Number(value.replace(',','.'))<=0))return res.status(400).json({message:'Budget invalide'});
    additions[key]=value;
   }
   const explanation=String(b.explanation||'').trim();
   if(explanation.length>1500||(!explanation&&!Object.keys(additions).length))return res.status(400).json({message:'Ajoutez des renseignements ou une explication de la révision (1 500 caractères maximum).'});
   const details={...old,...Object.fromEntries(Object.entries(additions).filter(([k])=>k!=='telephone'))};
   const body={details,revision_demandee_le:new Date().toISOString(),revision_demande_details:{champs: additions,motif:explanation,version_devis:d.devis_version||1},modifie_le:new Date().toISOString()};
   if(additions.telephone)body.telephone=additions.telephone;
   const rows=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&statut=eq.devis_envoye&devis_decision=eq.en_attente&revision_demandee_le=is.null&initial_paid_at=is.null&initial_session=is.null',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(body)});
   if(rows?.length!==1)return res.status(409).json({message:'Le dossier a changé, rechargez la page.'});
   // L’alerte admin ne doit pas bloquer l’enregistrement de la demande.
   try{await email('contact@xn--mcascope-b1a.fr','Demande de révision client — '+safe(d.reference),'<p>Le client a demandé une révision de sa formule pour le dossier <b>'+safe(d.reference)+'</b>.</p><p>Informations complétées : '+safe(Object.keys(additions).join(', ')||'Aucune')+'</p><p>Motif : '+safe(explanation||'Voir le dossier')+'</p><p>Ouvrez le tableau de bord administrateur Mécascope pour réexaminer la proposition.</p>')}catch{}
   return res.status(200).json({ok:true,message:'Votre demande de révision a été transmise à Mécascope. L’ancien devis est suspendu jusqu’à notre nouvelle proposition.'});
  }

  if(action==='result-objection'){
   if(req.method!=='POST')return res.status(405).json({message:'Méthode interdite'});
   if(!humainV2)return res.status(409).json({message:'Cette formalité concerne les nouveaux dossiers humains.'});
   const type=String(b.type||''), motif=String(b.motif||'').trim();
   if(!['non-conformite','retractation'].includes(type)||motif.length>1500||(type==='non-conformite'&&motif.length<5))
    return res.status(400).json({message:'Précisez la non-conformité ou choisissez la rétractation (1 500 caractères au maximum).'});
   if(d.resultat_refuse_client_le)return res.status(200).json({ok:true,message:'Votre signalement est déjà enregistré.'});
   const now=new Date().toISOString();
   // Relire la ligne si la capture a été lancée depuis la lecture du dossier :
   // ne jamais effacer son verrou en écrivant les données de l’objection.
   let current=d, saved=null;
   for(let tentative=0;tentative<2;tentative++){
    const lock=current.details?._meca_capture_lancee_le;
    const filtre=lock?'eq.'+encodeURIComponent(lock):'is.null';
    saved=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&resultat_refuse_client_le=is.null&details->>_meca_capture_lancee_le='+filtre,
     {method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({resultat_refuse_client_le:now,
      details:{...current.details,_meca_objection_type:type,_meca_objection_motif:motif,_meca_objection_le:now},modifie_le:now})});
    if(saved?.length===1)break;
    current=await dossier(token);
    if(!current||current.resultat_refuse_client_le)break;
   }
   if(saved?.length!==1){
    if(current?.resultat_refuse_client_le)return res.status(200).json({ok:true,message:'Votre signalement est déjà enregistré.'});
    return res.status(409).json({message:'Le dossier a changé, réessayez ou contactez Mécascope.'});
   }
   const captureEnCours=!!saved[0]?.details?._meca_capture_lancee_le||saved[0]?.empreinte_statut==='capturee';
   return res.status(200).json({ok:true,message:captureEnCours?'Signalement enregistré. Si un débit est intervenu, contactez Mécascope pour le suivi du remboursement.':'Signalement enregistré. Aucun nouveau débit ne sera lancé tant que votre demande n’est pas examinée.'});
  }

  if(action==='result-decision'){
   if(humainV2)return res.status(409).json({message:'Consultez le résultat et utilisez le formulaire de signalement en cas de non-conformité ou pour exercer votre rétractation.'});
   if(req.method!=='POST')return res.status(405).json({message:'Méthode interdite'});
   if(d.mode_paiement!=='empreinte'||d.empreinte_statut!=='autorisee'||d.devis_decision!=='accepte'||!d.resultat_verifie_le||!d.resultat_resume_client||!d.recherche_debut_le)
    return res.status(409).json({message:'Aucune pièce à valider pour ce dossier'});
   if(d.resultat_accepte_client_le||d.resultat_refuse_client_le)return res.status(409).json({message:'Vous avez déjà répondu à cette proposition'});
   const choice=String(b.choice||'');
   if(!['accepter','refuser'].includes(choice))return res.status(400).json({message:'Choix inconnu'});
   if(choice==='accepter'&&b.autoriserPaiement!==true)return res.status(400).json({message:'Confirmez expressément que vous acceptez la pièce et autorisez le débit de la prestation au tarif convenu.'});
   if(choice==='refuser'){
    const {cancelAuthorization}=await import('../lib/stripe-manual-capture.mjs');
    await cancelAuthorization({paymentIntentId:d.empreinte_payment_intent});
    await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&empreinte_statut=eq.autorisee&resultat_accepte_client_le=is.null',{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({resultat_refuse_client_le:new Date().toISOString(),empreinte_statut:'annulee',empreinte_annulee_le:new Date().toISOString(),modifie_le:new Date().toISOString()})});
    return res.status(200).json({ok:true,message:'Votre refus est enregistré. L’empreinte est annulée, aucun montant débité.'});
   }
   const {inspectAuthorization}=await import('../lib/stripe-manual-capture.mjs');
   const check=await inspectAuthorization({paymentIntentId:d.empreinte_payment_intent,startedAt:d.recherche_debut_le});
   if(check.state!=='authorized')return res.status(409).json({message:'L’autorisation bancaire est expirée. Contactez Mécascope pour une nouvelle empreinte avant tout paiement.'});
   const updated=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&empreinte_statut=eq.autorisee&resultat_accepte_client_le=is.null&resultat_refuse_client_le=is.null',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({resultat_accepte_client_le:new Date().toISOString(),modifie_le:new Date().toISOString()})});
   if(!updated?.length)return res.status(409).json({message:'Votre dossier a changé. Actualisez pour vérifier son statut.'});
   return res.status(200).json({ok:true,message:'Vous avez accepté la pièce trouvée. Mécascope peut maintenant procéder au débit sécurisé prévu au devis.'});
  }

  if(action==='decision'){
   if(devisDirect(d)&&b.choice==='accepter'&&(b.acceptLegal!==true||Number(b.montantCentimes)!==prixDevisDirect(d)||b.express!==''||b.reservation!==false||typeof b.demarrageAnticipe!=='boolean'||typeof b.retractationReconnue!=='boolean'||b.demarrageAnticipe!==b.retractationReconnue))
    return res.status(400).json({message:'Confirmez le tarif exact et les conditions du devis. Les options ne sont pas incluses dans ce paiement.'});
   if(req.method!=='POST'||!d.options_paiement_avance)return res.status(409).json({message:'Décision indisponible pour cette proposition'});
   if(d.statut!=='devis_envoye'||d.revision_demandee_le)return res.status(409).json({message:'Ce devis est en révision ou n’est plus en attente de réponse'});
   const choice=String(b.choice||'');
   if(!['accepter','refuser'].includes(choice))return res.status(400).json({message:'Choix invalide'});
   if(choice==='accepter'&&(!Object.hasOwn(b,'express')||!['','24h','48h'].includes(b.express)||!Object.hasOwn(b,'reservation')||typeof b.reservation!=='boolean'))
     return res.status(400).json({message:'Veuillez valider explicitement les choix Express et réservation, y compris si vous ne souhaitez aucune option.'});
   if(choice==='accepter'&&!vehicleQuote(d)&&!String(d.details?.budget??'').trim()&&b.sansPlafondConfirme!==true)return res.status(400).json({message:'Veuillez confirmer que sans budget maximal indiqué, une offre qualifiée peut valider la recherche quel que soit le prix de la pièce. L’achat reste facultatif.'});
   if(d.devis_decision!=='en_attente')return res.status(409).json({message:'Votre décision a déjà été enregistrée'});
   const express=choice==='accepter'&&['24h','48h'].includes(b.express)?b.express:null;
   const reservation=choice==='accepter'&&b.reservation===true;
   if(d.offre==='web_mondiale'&&reservation)return res.status(400).json({message:'La recherche Web internationale exclut toute réservation fournisseur.'});
   let chosenVehicleOptions=[];
   if(choice==='accepter'&&vehicleQuote(d)){
    try{
     chosenVehicleOptions=chooseVehicleOptions(d,b.vehicleOptions);
     if(readVehicleOptions(d).length&&b.vehicleOptionsAmount!==vehicleOptionsTotal(chosenVehicleOptions))throw Error('Le montant des options a changé. Rechargez le devis avant de l’accepter.');
    }catch(error){return res.status(400).json({message:error.message});}
   }
   const values=choice==='refuser'?{statut:'refuse',devis_decision:'refuse',devis_refuse_le:new Date().toISOString()}:
     {...(devisDirect(d)?{details:{...d.details,_meca_devis_direct_cgv_le:new Date().toISOString(),_meca_devis_direct_conditions:vehicleCgvFor(d)?'vehicule-cgv-'+vehicleCgvFor(d).version:'paiement-direct-20261209',...(vehicleQuote(d)?{_meca_devis_options_vehicule_acceptees:chosenVehicleOptions.map(o=>o.id)}:{}),_meca_devis_execution_anticipee:b.demarrageAnticipe,_meca_devis_retractation_reconnue:b.retractationReconnue}}:{}),devis_decision:'accepte',devis_accepte_le:new Date().toISOString(),express_option:express,reservation_option:reservation,...(d.mode_paiement==='empreinte'&&reservation?{details:{...d.details,[CLE_RESERVATION_DEVIS]:DEVIS_RESERVATION_CENTIMES}}:{}),sans_plafond_confirme:!String(d.details?.budget??'').trim()?b.sansPlafondConfirme===true:false};
   const rows=await query('meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&statut=eq.devis_envoye&devis_decision=eq.en_attente&devis_version=eq.'+String(d.devis_version||1)+'&revision_demandee_le=is.null&cloture_admin_le=is.null&supprime_admin_le=is.null',{
    method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({...values,modifie_le:new Date().toISOString()})});
   if(rows?.length!==1)return res.status(409).json({message:'Ce devis a déjà changé, actualisez la page'});
   return res.status(200).json({ok:true,decision:rows[0].devis_decision,statut:rows[0].statut,initial:minimal(rows[0]).initial});
  }

  if(action!=='checkout')return res.status(400).json({message:'Action inconnue'});
  if(telephoneDecision(d))return res.status(409).json({message:'La réponse au devis a été enregistrée par téléphone. Aucun paiement ne peut être effectué sur ce lien.'});
  if(devisDirect(d)){
   if(req.method!=='POST'||!origin(req)||b.stage!=='initial'||process.env.MECASCOPE_ENABLE_LIVE_BILLING!=='true')return res.status(403).json({message:'Paiement indisponible.'});
   const {status,...result}=await checkoutDevisDirect(d,token,{key:process.env.STRIPE_SECRET_KEY,query});
   return res.status(status).json(result);
  }
  if(d.mode_paiement!=='empreinte')return res.status(409).json({message:'Ce dossier utilise un ancien devis à acompte. Mécascope doit vous envoyer un nouveau devis avec empreinte bancaire sans débit avant toute recherche.'});
  if(d.mode_paiement==='empreinte'){
   if((humainV2&&d.resultat_refuse_client_le)||b.stage!=='initial'||d.statut!=='devis_envoye'||d.devis_decision!=='accepte'||d.revision_demandee_le||d.initial_paid_at||d.solde_paid_at||d.empreinte_statut==='capturee')return res.status(409).json({message:'Empreinte indisponible pour ce dossier'});
   if(d.empreinte_payment_intent)return res.status(409).json({message:'Une empreinte existe déjà. Consultez son statut avant de réessayer.'});
   const amount=montantAutorisationDevis(d);
   if(amount===null)return res.status(409).json({message:'Montant du devis incohérent'});
   const params=new URLSearchParams();
   params.set('mode','payment');params.set('allowed_payment_method_types[0]','card');
   params.set('line_items[0][price_data][currency]','eur');
   params.set('line_items[0][price_data][unit_amount]',String(amount));
   params.set('line_items[0][price_data][product_data][name]','Mécascope — empreinte bancaire '+d.reference);
   params.set('line_items[0][quantity]','1');
   params.set('payment_intent_data[capture_method]','manual');
   params.set('payment_intent_data[metadata][service]','mecascope_unitaire_empreinte');
   params.set('payment_intent_data[metadata][dossier_id]',d.id);
   params.set('metadata[service]','mecascope_unitaire_empreinte');
   params.set('metadata[dossier_id]',d.id);
   params.set('customer_email',d.email);params.set('client_reference_id',d.id);
   params.set('success_url','https://xn--mcascope-b1a.fr/mission.html?t='+encodeURIComponent(token)+'&paiement=retour&etape=initial');
   params.set('cancel_url','https://xn--mcascope-b1a.fr/mission.html?t='+encodeURIComponent(token)+'&paiement=annule&etape=initial');
   const response=await fetch('https://api.stripe.com/v1/checkout/sessions',{method:'POST',headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY,'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':'meca-manual-checkout-'+d.id+'-v'+String(d.devis_version||1)+'-'+String(d.empreinte_annulee_le||'initial')},body:params.toString(),signal:AbortSignal.timeout(12000)});
   const session=await obj(response);
   if(!response.ok||!session?.url)return res.status(503).json({message:'Empreinte momentanément indisponible'});
   return res.status(200).json({checkoutUrl:session.url,mode:'empreinte'});
  }
  const stage=b.stage,offer=offers[d.offre];
  if(!offer||!['initial','solde'].includes(stage))return res.status(400).json({message:'Paiement invalide'});
  if(stage==='solde'&&!(await clientAccount(req,d)))return res.status(403).json({message:'Connectez-vous à votre espace Mécascope confirmé, particulier ou professionnel selon le dossier, avant de régler le solde.'});
  if(stage==='initial'&&(d.statut!=='devis_envoye'||d.revision_demandee_le||(d.options_paiement_avance&&d.devis_decision!=='accepte'))||stage==='solde'&&d.statut!=='reussite')
   return res.status(409).json({message:'Ce paiement n’est pas disponible pour le dossier'});
  const customPrice=stage==='initial'?d.devis_acompte_personnalise_centimes:(d.devis_total_personnalise_centimes-d.devis_acompte_personnalise_centimes);
  const custom=Number.isSafeInteger(Number(d.devis_total_personnalise_centimes))&&d.devis_total_personnalise_centimes!==null;
  const price=custom?'custom:'+customPrice:process.env[stage==='initial'?offer.initial:offer.balance];
  if(!price||price!==d[stage==='initial'?'initial_price':'solde_price'])
   return res.status(503).json({message:'Tarif du dossier non validé'});
  const params=new URLSearchParams();
  params.set('mode','payment');
  if(custom){params.set('line_items[0][price_data][currency]','eur');params.set('line_items[0][price_data][unit_amount]',String(customPrice));params.set('line_items[0][price_data][product_data][name]','Mécascope — '+d.reference+' — '+(stage==='initial'?'acompte devis révisé':'solde devis révisé'))}
  else params.set('line_items[0][price]',price);
  params.set('line_items[0][quantity]','1');
  const additions=stage==='initial'&&d.options_paiement_avance?
    [d.express_option?(d.express_option==='24h'?'STRIPE_PRICE_EXPRESS_24':'STRIPE_PRICE_EXPRESS_48'):null].filter(Boolean):
    stage==='solde'?
    [!d.options_paiement_avance&&d.express_validee?(d.express_option==='24h'?'STRIPE_PRICE_EXPRESS_24':'STRIPE_PRICE_EXPRESS_48'):null,d.reservation_validee&&d.reservation_option?'STRIPE_PRICE_RESERVATION':null].filter(Boolean):[];
  for(let i=0;i<additions.length;i++){
   const extra=process.env[additions[i]];if(!extra)return res.status(503).json({message:'Tarif de supplément indisponible'});
   params.set('line_items['+(i+1)+'][price]',extra);params.set('line_items['+(i+1)+'][quantity]','1');
  }
  // Une facture Stripe n'est établie qu'après la confirmation d'un paiement réel.
  params.set('billing_address_collection','required');
  params.set('invoice_creation[enabled]','true');
  params.set('invoice_creation[invoice_data][description]','Mécascope — '+d.reference+' — '+(stage==='initial'?'paiement initial':'solde de recherche'));
  params.set('invoice_creation[invoice_data][footer]','Mécascope · Eric Van Dieman EI · SIRET 518 613 617 00035 · TVA non applicable, article 293 B du CGI.');
  params.set('customer_email',d.email);params.set('client_reference_id',d.id);
  params.set('metadata[service]','mecascope_unitaire');params.set('metadata[dossier_id]',d.id);
  params.set('metadata[stage]',stage);params.set('metadata[price_id]',price);
  params.set('payment_intent_data[metadata][dossier_id]',d.id);
  params.set('success_url','https://xn--mcascope-b1a.fr/mission.html?t='+encodeURIComponent(token)+'&paiement=retour&etape='+stage);
  params.set('cancel_url','https://xn--mcascope-b1a.fr/mission.html?t='+encodeURIComponent(token)+'&paiement=annule&etape='+stage);
  const sr=await fetch('https://api.stripe.com/v1/checkout/sessions',{
   method:'POST',headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY,'Content-Type':'application/x-www-form-urlencoded',
    'Idempotency-Key':'meca-unitaire-'+stage+'-'+d.id},
   body:params.toString(),signal:AbortSignal.timeout(12000)});
  const session=await obj(sr);
  if(!sr.ok||!session?.url||session.mode!=='payment')return res.status(503).json({message:'Paiement momentanément indisponible'});
  return res.status(200).json({checkoutUrl:session.url});
 }catch{return res.status(503).json({message:'Impossible de traiter cette étape. Aucun paiement supplémentaire confirmé.'})}
}
