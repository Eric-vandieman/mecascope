// API marketing privée : les campagnes partent uniquement vers le segment consentant Resend.
// Authentification obligatoire d'un administrateur Mécascope via Supabase.
const SEGMENT='374cfaa1-b8bc-4488-95f2-65ab32ff09d4';
const SUP='https://api.resend.com';
const SYSTEM_EXCLUDED=new Set(['vandieman-eric@hotmail.fr']);
const clean=x=>String(x??'').trim();
const normalize=x=>clean(x).toLowerCase();
const validEmail=x=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)&&x.length<255;
const esc=x=>clean(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function dbGet(table,fields){
 const base=clean(process.env.SUPABASE_URL).replace(/\/$/,'');
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!base||!key)throw Error('Base marketing indisponible');
 const response=await fetch(base+'/rest/v1/'+table+'?select='+encodeURIComponent(fields)+'&limit=1000',{
  headers:{apikey:key,Authorization:'Bearer '+key},signal:AbortSignal.timeout(14000)});
 if(!response.ok)throw Error('Lecture des contacts impossible ('+table+')');
 const data=await response.json();return Array.isArray(data)?data:[];
}
async function authorised(token){
 if(!token||!process.env.SUPABASE_URL||!process.env.SUPABASE_PUBLISHABLE_KEY)return false;
 const r=await fetch(clean(process.env.SUPABASE_URL).replace(/\/$/,'')+'/rest/v1/rpc/meca_admin_reporting',{
  method:'POST',headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:'{}',signal:AbortSignal.timeout(14000)});
 return r.ok;
}
async function resend(path,{method='GET',body}={}){
 const key=process.env.RESEND_API_KEY;if(!key)throw Error('Clé Resend absente de la production');
 const r=await fetch(SUP+path,{method,headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
  ...(body!==undefined?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(18000)});
 const obj=await r.json().catch(()=>({}));
 if(!r.ok)throw Error('Resend : '+(obj.message||obj.name||'Erreur '+r.status));
 return obj;
}
async function contacts(){
 const [manual,dossiers,visitors,permissions]=await Promise.all([
  dbGet('meca_contacts_manuels','email,nom,prenom,telephone,cree_le'),
  dbGet('meca_demandes_unitaires','email,contact,telephone,cree_le'),
  dbGet('meca_auto_visiteurs','email,nom,telephone,consentement_marketing,cree_le'),
  dbGet('meca_auto_consentements_marketing','email,consentement_email_sms,consentement_le,origine')
 ]);
 const byEmail=new Map();
 function add(c,source){
  const email=normalize(c.email),name=clean([c.prenom,c.nom].filter(Boolean).join(' ')||c.contact||c.nom);
  if(!validEmail(email)||email.endsWith('@sessions.mecascope.fr')||email.endsWith('@invalid.local')
   ||email.startsWith('visiteur-')||SYSTEM_EXCLUDED.has(email)
   ||/test[\s_-]*technique|essai\s*technique/i.test(name)
   ||/eric\s+van\s*die?man|eric\s+vandiman/i.test(name))return;
  let out=byEmail.get(email);
  if(!out){out={email,nom:'',telephone:'',sources:[],consentement:false,date_consentement:null};byEmail.set(email,out)}
  if(name&&!out.nom)out.nom=name;
  if(c.telephone&&!out.telephone)out.telephone=clean(c.telephone);
  if(!out.sources.includes(source))out.sources.push(source);
  if(c.consentement_marketing===true)out.consentement=true;
 }
 manual.forEach(c=>add(c,'Fiches clients'));
 dossiers.forEach(c=>add(c,'Demandes humaines'));
 visitors.forEach(c=>add(c,'Recherches web'));
 const consentMap=new Map();
 permissions.forEach(c=>{const email=normalize(c.email);if(validEmail(email))
  consentMap.set(email,{value:c.consentement_email_sms===true,date:c.consentement_le||null})});
 for(const c of byEmail.values()){
  const x=consentMap.get(c.email);
  if(x){c.consentement=x.value;c.date_consentement=x.date}
 }
 const list=[...byEmail.values()].sort((a,b)=>a.email.localeCompare(b.email,'fr'));
 return {list,optins:list.filter(c=>c.consentement),totals:{contacts:list.length,consentants:list.filter(c=>c.consentement).length,sans_consentement:list.filter(c=>!c.consentement).length}};
}
const htmlEmail=(subject,message)=>{
 const paragraphs=clean(message).split(/\n\s*\n/).map(x=>'<p style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.75;color:#263543;margin-top:0;margin-bottom:16px">'+esc(x).replace(/\n/g,'<br>')+'</p>').join('');
 return '<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head><body style="margin:0;padding:0;background-color:#f0f3f6"><table width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f0f3f6"><tr><td align="center" style="padding-top:32px;padding-bottom:32px;padding-left:14px;padding-right:14px"><table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#ffffff;border-radius:12px"><tr><td bgcolor="#142334" style="padding-top:27px;padding-bottom:26px;padding-left:30px;padding-right:30px"><h1 style="font-family:Arial,Helvetica,sans-serif;font-size:25px;line-height:1.25;color:#ffad4d;margin:0">MÉCASCOPE</h1><p style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:#dfe9f3;margin:7px 0 0">La recherche de pièces difficiles</p></td></tr><tr><td style="padding-top:30px;padding-bottom:25px;padding-left:30px;padding-right:30px"><h2 style="font-family:Arial,Helvetica,sans-serif;font-size:22px;line-height:1.4;color:#142334;margin:0 0 20px">'+esc(subject)+'</h2>'+paragraphs+'<p style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.7;color:#263543;margin-top:16px">L’équipe Mécascope</p><p style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.7"><a href="https://xn--mcascope-b1a.fr" style="color:#bf731d">Découvrir Mécascope</a></p></td></tr><tr><td bgcolor="#eef2f5" style="padding-top:21px;padding-bottom:21px;padding-left:30px;padding-right:30px"><p style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#536674;margin:0">Vous recevez ce message à la suite de votre inscription aux communications Mécascope. <a style="color:#145c94" href="{{{RESEND_UNSUBSCRIBE_URL}}}">Se désinscrire</a></p></td></tr></table></td></tr></table></body></html>';
};
async function reconcile(optins){
 if(optins.length>100)throw Error('Plus de 100 contacts consentants : synchronisation par lots à configurer avant envoi pour éviter un envoi partiel.');
 const expected=new Map(optins.map(c=>[c.email,c]));
 // Vérifier qu'aucun contact non autorisé ne se trouve dans le segment dédié.
 const before=await resend('/segments/'+SEGMENT+'/contacts');
 if(before.has_more)throw Error('Audience trop importante pour vérifier complètement les abonnements.');
 const existing=Array.isArray(before.data)?before.data:[];
 for(const c of existing){
  const mail=normalize(c.email);
  if(!expected.has(mail)){
   await resend('/contacts/'+encodeURIComponent(mail)+'/segments/'+SEGMENT,{method:'DELETE'});
  }
 }
 for(const c of optins){
  // Créer ou rattacher un contact sans jamais le réabonner s'il s'est désinscrit via Resend.
  const have=existing.some(e=>normalize(e.email)===c.email);
  if(have)continue;
  const created=await fetch(SUP+'/contacts',{method:'POST',
   headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},
   body:JSON.stringify({email:c.email,first_name:c.nom.split(' ')[0]||'',segments:[{id:SEGMENT}]}),signal:AbortSignal.timeout(14000)});
  if(!created.ok&&created.status!==409){
   const info=await created.json().catch(()=>({}));throw Error('Synchronisation contact impossible : '+(info.message||created.status));
  }
  if(created.status===409)await resend('/contacts/'+encodeURIComponent(c.email)+'/segments/'+SEGMENT,{method:'POST',body:{}});
 }
 const after=await resend('/segments/'+SEGMENT+'/contacts');
 if(after.has_more)throw Error('Audience Resend trop grande pour vérification.');
 const actual=(after.data||[]).map(x=>normalize(x.email));
 if(actual.length!==expected.size||actual.some(e=>!expected.has(e)))throw Error('Synchronisation incomplète : envoi annulé par sécurité.');
 return actual.length;
}
export async function marketingHandler(req,res){
 res.setHeader('Cache-Control','no-store, max-age=0');
 if(req.method!=='POST')return res.status(405).json({message:'Méthode non autorisée'});
 const token=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
 try{
  if(!await authorised(token))return res.status(403).json({message:'Accès administrateur refusé'});
  const a=clean(req.body?.operation||req.body?.action);
  if(a==='overview'){
   const db=await contacts();
   const broadcasts=await resend('/broadcasts?limit=30').catch(()=>({data:[]}));
   return res.status(200).json({contacts:db.list,statistiques:db.totals,
    campagnes:(broadcasts.data||[]).filter(x=>x.segment_id===SEGMENT||x.segment?.id===SEGMENT).slice(0,30),
    domaine_pret:!!process.env.RESEND_API_KEY});
  }
  if(a==='create_draft'){
   const subject=clean(req.body?.subject).slice(0,160);
   const name=clean(req.body?.name).slice(0,120)||subject;
   const content=clean(req.body?.message).slice(0,12000);
   if(subject.length<4||content.length<30)return res.status(400).json({message:'Objet et contenu de campagne obligatoires.'});
   const from=clean(process.env.MECASCOPE_MAIL_FROM);
   if(!from)return res.status(503).json({message:'Expéditeur Mécascope non configuré sur Resend.'});
   const created=await resend('/broadcasts',{method:'POST',body:{segment_id:SEGMENT,name,subject,from,
    text:content+'\n\nPour vous désinscrire : {{{RESEND_UNSUBSCRIBE_URL}}}',html:htmlEmail(subject,content)}});
   return res.status(200).json({ok:true,id:created.id||created.data?.id,message:'Brouillon créé dans Resend. Aucun e-mail envoyé.'});
  }
  if(a==='send'){
   const id=clean(req.body?.id);
   if(!/^[a-z0-9-]{25,40}$/i.test(id)||req.body?.confirmation!=='ENVOYER')return res.status(400).json({message:'Confirmation d’envoi invalide.'});
   const d=await contacts();
   if(!d.optins.length)return res.status(409).json({message:'Aucun contact ayant accepté les campagnes. Envoi interdit.'});
   const broadcast=await resend('/broadcasts/'+id);
   if(broadcast.segment_id!==SEGMENT&&broadcast.segment?.id!==SEGMENT)return res.status(403).json({message:'Campagne en dehors du segment Mécascope autorisé.'});
   if(!['draft','created'].includes(String(broadcast.status||'').toLowerCase()))return res.status(409).json({message:'Cette campagne n’est plus un brouillon.'});
   const count=await reconcile(d.optins);
   const sent=await resend('/broadcasts/'+id+'/send',{method:'POST',body:{}});
   return res.status(200).json({ok:true,id:sent.id||id,destinataires_elegibles:count,message:'Campagne transmise à Resend pour distribution aux abonnés autorisés.'});
  }
  return res.status(400).json({message:'Action inconnue'});
 }catch(error){return res.status(503).json({message:String(error.message||'Service marketing indisponible').slice(0,220)})}
}