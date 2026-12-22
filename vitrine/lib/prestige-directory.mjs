import {validateLogo,serveLogo} from './prestige-logo.mjs';
import {isPresident} from './prestige-member.mjs';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const clean=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
export const sectors=['Automobile','Immobilier','Finance et assurances','Artisanat et bâtiment','Commerce','Conseil et services','Hôtellerie et restauration','Santé et bien-être','Technologie','Voyages et loisirs','Autre'];
const kinds=['registration','insurance','identity','authority','logo'];
const publicFields=['company','profession','sector','city','description','website','keywords','status','verified_at','paid_until'];
const privateSelect='owner_id,'+publicFields.join(',')+',updated_at,dossier,document_flags';
const uidValid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const owner=v=>'?owner_id=eq.'+encodeURIComponent(v);
function url(value,label,hosts){
 const raw=clean(value,500);if(!raw)return '';
 try{const u=new URL(/^https?:\/\//i.test(raw)?raw:'https://'+raw);if(!['http:','https:'].includes(u.protocol)||!u.hostname.includes('.')||u.username||u.password||u.href.length>500||(hosts&&!hosts.some(h=>u.hostname===h||u.hostname.endsWith('.'+h))))throw Error();return u.href}catch{throw fail(400,'Lien invalide : '+label+'.')}
}
function recentDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z'),now=new Date(),limit=new Date(now);if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)return false;limit.setUTCMonth(limit.getUTCMonth()-3);limit.setUTCHours(0,0,0,0);return d>=limit&&d<=now}
export function normalizeDirectory(b){
 const result=Object.fromEntries(Object.entries({company:150,profession:150,sector:100,city:150,description:2000,website:500,keywords:300}).map(([k,n])=>[k,clean(b[k],n)]));
 if(result.company.length<2||result.profession.length<2||!sectors.includes(result.sector)||!result.city||result.description.length<10||b.consent!==true)throw fail(400,'Complétez la fiche et confirmez sa publication dans le Cercle.');
 result.website=url(result.website,'site officiel');
 const v=b.dossier||{},dossier=Object.fromEntries(Object.entries({registration_number:32,legal_name:150,legal_form:100,registered_address:250,manager_name:150,manager_relation:30,role:120,registration_date:10,insurance_status:30,insurance_reason:400,professional_email:150,professional_phone:50,associates:500,qualifications:500}).map(([k,n])=>[k,clean(v[k],n)]));
 dossier.registration_number=dossier.registration_number.replace(/\s/g,'');
 if(!/^\d{9}(\d{5})?$/.test(dossier.registration_number)||!dossier.legal_name||!dossier.legal_form||!dossier.registered_address||!dossier.manager_name||!['self','other'].includes(dossier.manager_relation)||!dossier.role||!recentDate(dossier.registration_date)||!['provided','not_applicable'].includes(dossier.insurance_status)||(dossier.insurance_status==='not_applicable'&&!dossier.insurance_reason))throw fail(400,'Complétez les informations légales, le justificatif de moins de trois mois et la situation d’assurance.');
 if(!dossier.professional_email||!/^\S+@\S+\.\S+$/.test(dossier.professional_email)||!dossier.professional_phone)throw fail(400,'Renseignez les coordonnées professionnelles.');
 for(const [key,label,hosts] of [['google_reviews','Avis Google',['google.com','google.fr','g.page','goo.gl']],['trustpilot','Trustpilot',['trustpilot.com','trustpilot.fr']],['facebook','Facebook',['facebook.com','fb.com']],['instagram','Instagram',['instagram.com']],['tiktok','TikTok',['tiktok.com']],['linkedin','LinkedIn',['linkedin.com']]])dossier[key]=url(v[key],label,hosts);
 if(!dossier.google_reviews&&!dossier.trustpilot)throw fail(400,'Ajoutez un lien direct vers les avis Google ou Trustpilot.');
 dossier.publish_social=v.publish_social===true;return {...result,dossier};
}
const socialKeys=['google_reviews','trustpilot','facebook','instagram','tiktok','linkedin'];
const publicRow=r=>({...Object.fromEntries(publicFields.map(k=>[k,r[k]])),social:r.status==='published'&&r.verified_at&&r.dossier?.publish_social===true?Object.fromEntries(socialKeys.filter(k=>r.dossier[k]).map(k=>[k,r.dossier[k]])):{},verification:r.status==='published'&&r.verified_at?{registration:'Validé',insurance:r.dossier?.insurance_status==='not_applicable'?'Situation examinée · non applicable':'Validée',identity:'Contrôlée',reputation:'Examinée',partnership:'Confirmé'}:null});
const officialCompany=Object.freeze({
 company:'Mécascope',profession:'Recherche de pièces et véhicules automobiles',sector:'Automobile',city:'Mulsanne · Le Mans (72)',description:'Mécascope accompagne les particuliers et professionnels dans la recherche de pièces automobiles, notamment rares ou difficiles à trouver, la recherche de véhicules et l’aide à la décision automobile. Un interlocuteur : Éric Van Dieman.',website:'https://xn--mcascope-b1a.fr/',keywords:'pièces détachées sourcing automobile mécanique véhicules achat conseil',status:'published',verified_at:null,official:true,pseudo:'Éric',social:{facebook:'https://www.facebook.com/profile.php?id=61597049507723'},contact:{email:'contact@xn--mcascope-b1a.fr',phone:'07 69 53 16 85'},verification:{registration:'Identité légale renseignée sur le site',insurance:'Confirmée par le responsable de l’entreprise',identity:'Exploitant identifié',reputation:'Contrôlée par Éric · avis consultables sur les plateformes',partnership:'Entreprise fondatrice du Cercle'}
});
const privateRow=r=>({...publicRow(r),dossier:r.dossier||{},documents:r.document_flags||{},updated_at:r.updated_at});
const requiredDocs=r=>['registration',...(r.dossier?.insurance_status==='provided'?['insurance']:[]),...(r.dossier?.manager_relation==='other'?['identity']:[])];
function complete(row){return !!row?.dossier?.registration_number&&recentDate(row.dossier.registration_date)&&requiredDocs(row).every(k=>row.document_flags?.[k]?.mime&&!row.document_flags[k].removed)}
function paidDate(value){const d=new Date(value);if(!/^\d{4}-\d{2}-\d{2}$/.test(String(value))||!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value||d.getTime()<=Date.now())throw fail(400,'Indiquez une date future de fin de validité du règlement ou partenariat.');return d.toISOString();}
export async function handleDirectory({db,uid,m,a,b,req,res,identifyFile}){
 const own=owner(uid),president=isPresident(m);
 if(a==='directory-list'&&req.method==='GET'){
  if(m?.status==='pending'){const [row]=await db('directory',own+'&select='+privateSelect);return res.status(200).json({list:[],own:row?privateRow(row):null,pending:[]});}
  const [rows,members,ownRows]=await Promise.all([db('directory','?status=eq.published&verified_at=not.is.null&paid_until=gt.'+encodeURIComponent(new Date().toISOString())+'&order=company.asc&limit=1000&select=owner_id,dossier,document_flags,'+publicFields.join(',')),db('members','?or=(status.eq.approved,and(status.eq.pending,admission_owner.eq.company))&select=user_id,pseudo,status&limit=1000'),db('directory',own+'&select='+privateSelect)]);
  const active=new Map(members.filter(x=>x.status==='approved').map(x=>[x.user_id,x.pseudo]));const eligible=new Map(members.map(x=>[x.user_id,x.pseudo]));
  const entries=rows.filter(x=>active.has(x.owner_id)).map(x=>({...publicRow(x),pseudo:active.get(x.owner_id),logo_owner:x.document_flags?.logo?.mime?x.owner_id:null}));const founder=entries.find(x=>x.pseudo==='Éric'&&x.company.toLowerCase().trim()==='mécascope'&&x.verified_at);const list=[founder?{...officialCompany,...founder,social:{...officialCompany.social,...founder.social},official:true}:officialCompany,...entries.filter(x=>x!==founder)];
  const pending=president?(await db('directory','?status=eq.pending&order=updated_at.desc&limit=1000&select='+privateSelect)).filter(x=>eligible.has(x.owner_id)).map(x=>({...privateRow(x),id:x.owner_id,pseudo:eligible.get(x.owner_id),complete:complete(x)})):[];
  const renewals=president?(await db('directory','?status=eq.published&order=paid_until.asc&limit=1000&select=owner_id,company,paid_until,verified_at')).map(r=>({id:r.owner_id,company:r.company,paid_until:r.paid_until,verified_at:r.verified_at})):[];return res.status(200).json({list,own:ownRows[0]?privateRow(ownRows[0]):null,pending,renewals});
 }
 if(a==='directory-save'&&req.method==='POST'){
  const data={...normalizeDirectory(b),status:'pending',verified_at:null,updated_at:new Date().toISOString()};
  if((await db('directory',own+'&select=owner_id')).length)await db('directory',own+'&select=owner_id','PATCH',data);else await db('directory','?select=owner_id','POST',{owner_id:uid,...data});
  return res.status(200).json({ok:true});
 }
 if(a==='directory-upload'&&req.method==='POST'){
  const kind=b.kind;if(!kinds.includes(kind))throw fail(400,'Type de document invalide.');
  const [row]=await db('directory',own+'&status=eq.pending&select=updated_at,document_flags');if(!row)throw fail(409,'Enregistrez d’abord votre candidature.');
  const max=2621440;if(typeof b.data!=='string'||b.data.length>Math.ceil(max*4/3)+4||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.data))throw fail(400,'Fichier invalide ou trop volumineux (2,5 Mio).');
  const bytes=Buffer.from(b.data,'base64'),mime=kind==='logo'?validateLogo(b.data,identifyFile).mime:identifyFile(bytes);if(!mime||!['application/pdf','image/jpeg','image/png','image/webp'].includes(mime)||bytes.length>max)throw fail(400,'Formats autorisés : PDF, JPG, PNG ou WebP, 2,5 Mio maximum.');
  const at=new Date().toISOString(),flags={...row.document_flags,[kind]:{mime,received_at:at}};
  const q=own+'&status=eq.pending&updated_at=eq.'+encodeURIComponent(row.updated_at)+'&select=owner_id';
  if(!(await db('directory',q,'PATCH',{['doc_'+kind]:{mime,data:b.data},document_flags:flags,updated_at:at})).length)throw fail(409,'Dossier modifié. Actualisez et réessayez.');
  return res.status(200).json({ok:true});
 }
 if(a==='directory-logo'&&req.method==='GET'){
  const target=req.query.owner||uid;if(!uidValid(target))throw fail(400,'Logo invalide.');
  const [row]=await db('directory',owner(target)+'&select=doc_logo,status,verified_at,paid_until');
  if(target!==uid&&!president){if(m?.status!=='approved'||row?.status!=='published'||!row.verified_at||!(Date.parse(row.paid_until)>Date.now())||!(await db('members','?user_id=eq.'+target+'&status=eq.approved&select=user_id')).length)throw fail(404,'Logo indisponible.');}
  return serveLogo(res,row?.doc_logo);
 }
 if(a==='directory-document'&&req.method==='GET'){
  const kind=req.query.kind,target=req.query.owner||uid;if(!kinds.includes(kind)||!uidValid(target))throw fail(400,'Document invalide.');
  if(target!==uid&&!president)throw fail(403,'Document privé.');
  const [row]=await db('directory',owner(target)+'&select=doc_'+kind);const file=row?.['doc_'+kind];if(!file?.data)throw fail(404,'Document indisponible.');
  res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type',file.mime);res.setHeader('Content-Disposition','attachment; filename="prestige-'+kind+'.'+({'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.mime]||'bin')+'"');return res.status(200).send(Buffer.from(file.data,'base64'));
 }
 if(a==='directory-remove'&&req.method==='POST'){if(m?.admission_owner==='company')throw fail(409,'L’annuaire est lié à votre admission. Contactez Éric pour modifier votre situation.');await db('directory',own+'&select=owner_id','DELETE');return res.status(200).json({ok:true})}
 if(a==='directory-renew'&&req.method==='POST'){if(!president||!uidValid(b.id)||b.billingConfirmed!==true)throw fail(403,'Confirmation présidentielle requise.');const date=paidDate(b.paidUntil);if(!(await db('directory',owner(b.id)+'&status=eq.published&verified_at=not.is.null&select=owner_id','PATCH',{paid_until:date})).length)throw fail(404,'Fiche vérifiée introuvable.');return res.status(200).json({ok:true});}
 if(a==='directory-review'&&req.method==='POST'){
  if(!president)throw fail(403,'Réservé au président.');
  if(b.status==='published'&&(b.billingConfirmed!==true||b.checksConfirmed!==true))throw fail(400,'Confirmez les vérifications et le règlement ou partenariat avant publication.');
  if(!uidValid(b.id)||!['published','rejected'].includes(b.status)||typeof b.updated_at!=='string')throw fail(400,'Décision invalide.');
  const q=owner(b.id)+'&status=eq.pending&updated_at=eq.'+encodeURIComponent(b.updated_at);
  const [row]=await db('directory',q+'&select='+privateSelect);if(!row)throw fail(409,'Fiche modifiée ou déjà examinée. Actualisez.');
  if(b.status==='published'&&!complete(row))throw fail(400,'Dossier incomplet ou justificatif d’immatriculation à actualiser.');
  const flags={...row.document_flags};if(flags.identity)flags.identity={...flags.identity,removed:true};
  const patch={status:b.status,verified_at:b.status==='published'?new Date().toISOString():null,paid_until:b.status==='published'?paidDate(b.paidUntil):null,updated_at:new Date().toISOString(),doc_identity:null,document_flags:flags};
  if(!(await db('directory',q+'&select=owner_id','PATCH',patch)).length)throw fail(409,'Fiche modifiée ou déjà examinée. Actualisez.');
  return res.status(200).json({ok:true});
 }
 throw fail(404,'Action introuvable.');
}
