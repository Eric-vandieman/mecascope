import {createHmac,timingSafeEqual} from 'node:crypto';
const origin='https://xn--mcascope-b1a.fr';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const validity=90*24*3600;
const consentVersion='mecascope-avis-2026-12-14-v1';
const problem=(status,message)=>Object.assign(Error(message),{status,publicMessage:message});
const errorLink=()=>problem(404,'Ce lien d’avis est invalide ou a expiré.');
const signature=(payload,key)=>createHmac('sha256',key).update('mecascope:avis-facture:v1:'+payload).digest('base64url');
const passiveSignature=(payload,key)=>createHmac('sha256',key).update('mecascope:avis-lien-regle:v1:'+payload).digest('base64url');
export function passiveReviewLink(id,paidAt,key){
 const expires=Math.floor(Date.parse(paidAt)/1000)+validity;
 if(!key||!uuid.test(id||'')||!Number.isSafeInteger(expires)||expires<=Date.now()/1000)return null;
 const payload=id+'.'+expires;
 return origin+'/avis-client.html?paiement=1#t=l.'+payload+'.'+passiveSignature(payload,key);
}
function passiveReviewToken(token,key,now=Math.floor(Date.now()/1000)){
 if(typeof token!=='string'||!key||!/^l\.[a-f0-9-]{36}\.\d{10}\.[A-Za-z0-9_-]{43}$/.test(token))return null;
 const [,id,expires,signed]=token.split('.');
 if(!uuid.test(id)||Number(expires)<=now||Number(expires)>now+validity+300)return null;
 return timingSafeEqual(Buffer.from(passiveSignature(id+'.'+expires,key)),Buffer.from(signed))?id:null;
}
export function finalInvoiceForReview(row){
 if(row?.inspection_etape==='acompte'||row?.vehicule_etape==='vehicule_depart')return false;
 if(row?.inspection_etape==='solde'||row?.vehicule_etape==='vehicule_solde')return true;
 const label=String(row?.libelle||'').normalize('NFD').replace(/\p{M}/gu,'');
 const advance=label.search(/\b(?:acompte|avance|demarrage)\b/i);
 const final=label.search(/\b(?:solde|finale?|complement)\b/i);
 return advance===-1||(final!==-1&&final<advance);
}
export const reviewSecret=()=>process.env.MECASCOPE_AVIS_SECRET||process.env.SUPABASE_SERVICE_ROLE_KEY;
export function reviewLink(row,key){
  const expires=Math.floor(Date.parse(row?.cree_le)/1000)+validity;
  if(!key||!uuid.test(row?.id||'')||!Number.isSafeInteger(expires)||!row.document_data?.review_invite)return null;
  const payload=row.id+'.'+expires;
  return origin+'/avis-client.html#t='+payload+'.'+signature(payload,key);
}
export function paidInvoiceLink(row,key){
  const expires=Math.floor(Date.parse(row?.regle_le)/1000)+validity;
  if(!key||row?.statut!=='paid'||!uuid.test(row?.id||'')||!Number.isSafeInteger(expires))return null;
  const payload=row.id+'.'+expires;
  return origin+'/avis-client.html?paiement=1#t='+payload+'.'+signature(payload,key);
}
export function reviewToken(token,key,now=Math.floor(Date.now()/1000)){
  if(typeof token!=='string'||!key||!/^[a-f0-9-]{36}\.\d{10}\.[A-Za-z0-9_-]{43}$/.test(token))return null;
  const [id,expires,signed]=token.split('.');
  if(!uuid.test(id)||Number(expires)<=now||Number(expires)>now+validity+300)return null;
  const expected=signature(id+'.'+expires,key);
  return timingSafeEqual(Buffer.from(expected),Buffer.from(signed))?id:null;
}
function string(v,max){
  if(v===undefined||v===null)return '';
  if(typeof v!=='string'||v.length>max)throw problem(400,'L’un des champs est trop long.');
  return v.replace(/\r\n?/g,'\n').replace(/[\x00-\x09\x0b-\x1f\x7f]/g,'').trim();
}
function score(v){
  if(!Number.isInteger(v)||v<1||v>5)throw problem(400,'Choisissez une note de 1 à 5 pour chacune des deux questions.');
  return v;
}
const partLabel=d=>d?.details?._meca_intake_kind==='vehicle'?'Recherche de véhicule':d?.details?._meca_intake_kind==='inspection'?'Inspection de préachat':'Recherche de pièce';
export function normalizeReview(body){
 const accord=body.consent===true;
 const commentaire=string(body.comment,1200),souhaite=string(body.wish,280);
 if(accord&&!commentaire)throw problem(400,'Ajoutez un commentaire si vous souhaitez en autoriser la publication.');
 const prenom=accord?string(body.first,35):'',initiale=accord?string(body.initial,1).toUpperCase():'',ville=accord?string(body.city,60):'';
 if(prenom&&!/^[\p{L}\p{M}][\p{L}\p{M}'’-]*$/u.test(prenom)||initiale&&!/^\p{L}$/u.test(initiale)||ville&&!/^[\p{L}\p{M}][\p{L}\p{M}'’ -]*$/u.test(ville))
  throw problem(400,'Indiquez seulement le prénom, une lettre et la ville, sans adresse.');
 const recommandation=body.recommend;
 if(recommandation&&!['oui','peut-etre','non'].includes(recommandation))throw problem(400,'La réponse de recommandation est invalide.');
 return {qualite:score(body.quality),relation:score(body.relationship),recommander:recommandation||null,souhaite,commentaire,
  accord_publication:accord,accord_version:accord&&body?.publicationScope==='commentaire-notes-recommandation-v2'?'mecascope-avis-2026-12-15-v2':consentVersion,prenom_public:prenom,initiale_publique:initiale,ville_publique:ville};
}
export async function collectInvoiceReview(body,query,key){
 const passiveId=passiveReviewToken(body?.token,key);
 const id=passiveId||reviewToken(body?.token,key);
 if(!id)throw errorLink();
 let record,reviewAllowed,paid,summary;
 if(passiveId){
  record=(await query('meca_clients_passifs?id=eq.'+id+'&select=id,dossier_id,origine_dossier,statut,paiement_confirme_le,stripe_session_id&limit=1'))?.[0];
  if(record?.statut!=='paye'||!record.paiement_confirme_le||!/^cs_live_[A-Za-z0-9_]+$/.test(record.stripe_session_id||'')||record.origine_dossier!=='unitaire'||!uuid.test(record.dossier_id||''))throw errorLink();
  paid=true;reviewAllowed=true;summary={amount:790,date:record.paiement_confirme_le,reference:null};
 }else{
  record=(await query('meca_factures_directes?id=eq.'+id+'&select=id,dossier_id,review_invite:document_data->>review_invite,review_after_payment_only:document_data->>review_after_payment_only,envoye_le,statut,regle_le,montant_centimes,numero_stripe,reference_mensuelle,inspection_etape,vehicule_etape,libelle&limit=1'))?.[0];
  if(!record||!record.envoye_le||!['open','paid','uncollectible'].includes(record.statut))throw errorLink();
  paid=record.statut==='paid'&&Boolean(record.regle_le);
  reviewAllowed=finalInvoiceForReview(record)&&record.review_invite!=='false'&&(paid||(record.review_invite==='true'&&record.review_after_payment_only!=='true'));
  if(Number.isSafeInteger(record.montant_centimes)&&record.montant_centimes>0)
   summary={amount:record.montant_centimes,date:record.regle_le,reference:record.reference_mensuelle||record.numero_stripe||null};
 }
 if(body.operation==='paid-info'?!paid:!reviewAllowed)throw errorLink();
 const dossiers=await query('meca_demandes_unitaires?id=eq.'+record.dossier_id+'&supprime_admin_le=is.null&select=id&limit=1');
 if(!dossiers?.[0])throw errorLink();
 const path='meca_avis_facturation?dossier_id=eq.'+record.dossier_id+'&select=recu_le&limit=1';
 if(body.operation==='paid-info')return {paid:true,reviewAllowed,accepted:reviewAllowed&&Boolean((await query(path))?.length),...(summary?{summary}:{})};
 if(body.operation==='info')return {accepted:Boolean((await query(path))?.length)};
 if(body.operation!=='submit')throw problem(400,'Action inconnue.');
 const data={...normalizeReview(body),dossier_id:record.dossier_id,...(passiveId?{passif_id:id}:{facture_id:id})};
 // Unique per dossier, even if a customer double clicks or receives two links.
 await query('meca_avis_facturation?on_conflict=dossier_id',{method:'POST',
  headers:{Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify(data)});
 return {accepted:true};
}
export async function adminInvoiceReview(database,d){
 const fields='qualite,relation,recommander,souhaite,commentaire,accord_publication,prenom_public,initiale_publique,ville_publique,recu_le';
 const review=(await database('meca_avis_facturation?dossier_id=eq.'+encodeURIComponent(d.id)+'&select='+fields+'&limit=1'))?.[0];
 if(!review||!Number.isInteger(review.qualite)||!Number.isInteger(review.relation))return {review:null};
 // Only client-entered, consented public identity; never repurpose the billing name/address.
 const name=review.accord_publication&&review.prenom_public?[review.prenom_public,review.initiale_publique?review.initiale_publique+'.':''].filter(Boolean).join(' '):'Client Mécascope';
 return {review:{...review,publicName:name,category:partLabel(d),part:d.details?._meca_intake_kind==='vehicle'||d.details?._meca_intake_kind==='inspection'?'':string(String(d.details?.part||d.details?.piece||'').slice(0,120),120)}};
}
