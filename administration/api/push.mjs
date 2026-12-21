import webpush from 'web-push';
import {timingSafeEqual} from 'node:crypto';
export const config={maxDuration:20};
const base=()=>String(process.env.SUPABASE_URL||'').replace(/\/$/,'');
const pub=()=>process.env.SUPABASE_PUBLISHABLE_KEY||'';
const secret=()=>process.env.MECA_PUSH_DB_SECRET||'';
const json=(res,code,body)=>res.status(code).json(body);
const cookie=(req,name)=>String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||'';
const same=(a,b)=>{const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length===y.length&&x.length>0&&timingSafeEqual(x,y)};
function vapidDetails(client=false){
 const publicKey=client?process.env.MECA_CLIENT_VAPID_PUBLIC:process.env.MECA_VAPID_PUBLIC;
 const privateKey=client?(process.env.MECA_CLIENT_VAPID_PRIVATE||
   (publicKey&&publicKey===process.env.MECA_VAPID_PUBLIC?process.env.MECA_VAPID_PRIVATE:null)):process.env.MECA_VAPID_PRIVATE;
 if(!publicKey||!privateKey)throw Error(client?'Clés VAPID client absentes':'Clés VAPID absentes');
 return {subject:'mailto:contact@xn--mcascope-b1a.fr',publicKey,privateKey};
}
async function rpc(fn,args={},token){
 const r=await fetch(base()+'/rest/v1/rpc/'+fn,{
  method:'POST',headers:{apikey:pub(),...token?{Authorization:'Bearer '+token}:{},'Content-Type':'application/json'},
  body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
 if(!r.ok){
  const info=await r.json().catch(()=>({}));
  const code=String(info?.code||'');
  const message=code==='42501'?'Accès administrateur refusé par Supabase':code==='PGRST202'?'Fonction de notifications indisponible dans Supabase':code==='23514'?'Abonnement de ce navigateur refusé':r.status===401?'Connexion Supabase expirée':'Échec du service de notifications (HTTP '+r.status+')';
  throw Object.assign(new Error(message),{status:r.status,code});
 }
 if(r.status===204||r.status===205)return null;
 const body=await r.text();
 return body?JSON.parse(body):null;
}
async function authorized(req){
 const token=cookie(req,'__Host-admin');
 if(!token)return null;
 const check=await fetch(base()+'/rest/v1/rpc/synthese_administration',{
  method:'POST',headers:{apikey:pub(),Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:'{}',signal:AbortSignal.timeout(10000)});
 return check.ok?token:null;
}
const isOrigin=req=>{try{return new URL(req.headers.origin).host===req.headers.host}catch{return false}};
function target(item){
 const u=new URL(item.endpoint);
 if(u.protocol!=='https:'||u.port||u.username||u.password||!(/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com)$/.test(u.hostname)||/\.push\.apple\.com$/.test(u.hostname)))throw Error('Destination Push non autorisée');
 return {endpoint:item.endpoint,keys:item.keys};
}
async function deliver(subscriptions,payload,client=false){
 const keys=vapidDetails(client);
 const expired=[];let success=0;let errors=[];
 for(const sub of (subscriptions||[]).slice(0,40)){
  try{await webpush.sendNotification(target(sub),JSON.stringify(payload),{TTL:3600,urgency:'high',vapidDetails:keys});success++}
  catch(e){
   if([404,410].includes(e.statusCode))expired.push(sub.endpoint);
   else errors.push('Push HTTP '+String(e.statusCode||'erreur'));
  }
 }
 return {success,expired,errors};
}
async function dispatch(id){
 const claimed=await rpc('meca_push_claim',{p_secret:secret(),p_id:id});
 if(!claimed?.claimed)return {ignored:true};
 const data=claimed;
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(data.dossier_id||'')?encodeURIComponent(data.dossier_id):'';
 const passive=['passif_correspondance','passif_paiement'].includes(data.event_type);
 const facture=data.event_type==='solde_regle'&&data.source_type==='unitaire'&&/^Facture /.test(data.reference||'');
 const review=data.event_type==='avis_client'&&data.source_type==='unitaire';
 const touran=data.event_type==='prospection_nouvelle'&&/^Touran ·/.test(data.reference||'');
 const prestige=String(data.event_type).startsWith('prestige_')||data.event_type==='nouvelle_demande'&&/^Prestige · /.test(data.reference||'');
 const url=prestige?'/prestige.html':touran?('/#/admin/prospection'+(uuid?'?touran='+uuid:'')):data.event_type==='prospection_nouvelle'?('/#/admin/prospection'+(uuid?'?prospect='+uuid:'')):passive?('/#/admin/clients-passifs'+(uuid?'?passif='+uuid:'')):
  data.event_type==='web_paiement'?'/recherches-autonomes.html':
  data.event_type==='message_client'&&data.source_type==='unitaire'?('/#/admin/messages'+(uuid?'?dossier='+uuid:'')):
  '/#/admin/demandes'+(uuid?'?dossier='+uuid+(data.source_type==='professionnel'?'&source=professionnel':'')+(review?'&onglet=avis':facture?'&onglet=facture':''):'');
 const isUrgent=['demande_urgente','prestige_urgence'].includes(data.event_type);
 const eventLabels={
  prospection_nouvelle:['🔎 Mécascope — Nouvelle piste de prospection',data.reference+' · Date indexée récente, publication à vérifier.'],
  devis_accepte:['✅ Mécascope — Devis accepté','Le client a accepté votre proposition ; paiement initial attendu.'],
  devis_refuse:['❌ Mécascope — Devis refusé','Le client a refusé votre proposition ; dossier clôturé.'],
  devis_emis:['📤 Mécascope — Devis envoyé','Votre proposition a été envoyée au client.'],
  paiement_initial:['💳 Mécascope — Paiement reçu','Règlement confirmé. Vérifiez la date de démarrage dans le dossier.'],
  solde_regle:['💶 Mécascope — Solde réglé','Le client a réglé le solde du dossier.'],
  piece_trouvee:['✅ Mécascope — Pièce trouvée','Un résultat fournisseur a été enregistré.'],
  recherche_infructueuse:['📁 Mécascope — Recherche clôturée','Recherche terminée sans résultat.'],
  dossier_urgent:['⚡ Mécascope — Option Express','Un client a sélectionné une option Express.'],
  demande_pro_validee:['🏢 Mécascope — Demande Pro validée','La demande professionnelle est validée.'],
  nouvelle_demande_pro:['🏢 Mécascope — Nouvelle demande Pro','Un professionnel a déposé une recherche.'],
  nouvelle_demande:['🔧 Mécascope — Nouvelle demande','Un particulier a déposé une recherche.'],
  nouvelle_demande_vehicule:['🚗 Mécascope — Nouvelle demande véhicule','Une nouvelle recherche de véhicule a été déposée. Ouvrez le dossier pour la consulter.'],
  avis_client:['⭐ Mécascope — Nouvel avis client','Un avis a été reçu. Ouvrez le dossier pour le consulter.'],
  message_client:['💬 Mécascope — Message client','Un nouveau message client est arrivé.'],
  passif_correspondance:['🔎 Mécascope — Correspondance en veille','Une nouvelle annonce est à vérifier dans Clients passifs.'],
  passif_paiement:['💳 Mécascope — Lien passif réglé','Stripe a confirmé le règlement de 7,90 €.'],
  web_paiement:['💳 Mécascope — Recherche Web réglée','Une recherche Web a été réglée.'],
  humaine_empreinte:['🔐 Mécascope — Empreinte autorisée','Une empreinte de recherche humaine a été autorisée, sans débit.'],
  humaine_capture:['💳 Mécascope — Recherche humaine réglée','Le règlement d’une recherche humaine a été confirmé.'],
  humaine_annulation:['🔓 Mécascope — Empreinte libérée','L’autorisation bancaire d’une recherche humaine a été annulée.']
 };
 const notification=prestige?['Mécascope Prestige — '+({'prestige_inscription':'Nouvelle candidature','prestige_concierge':'Conciergerie','prestige_message':'Nouveau message','prestige_marche':'Marché Prestige','prestige_paiement':'Paiement confirmé'}[data.event_type]||'Nouvelle demande'),'Une nouvelle activité vous attend dans votre administration Prestige.']:touran?['🚗 Mécascope — Touran détecté',data.reference+' · Annonce à vérifier auprès du vendeur.']:facture?['💳 Mécascope — Facture réglée','Un paiement de facture est confirmé. Consultez le dossier.']:eventLabels[data.event_type];
 const result=data.subscribers?.length===0?{success:0,expired:[],errors:[]}:await deliver(data.subscribers,{
  id:data.id,title:isUrgent?(prestige?'🚨 MÉCASCOPE PRESTIGE — DEMANDE URGENTE':'🚨🚨 MÉCASCOPE — DEMANDE URGENTE'):(notification?.[0]||'🔧 Mécascope — Nouvelle alerte'),
  urgent:isUrgent,
  body:isUrgent?(prestige?'Demande urgente de conciergerie · vérifier le dossier et la couverture VIP.':'Nouveau client en urgence : à examiner en priorité (Express non souscrit).'):(notification?.[1]||data.reference+' : nouvelle activité à consulter.'),
  url,prestige,tag:'meca-'+data.id
 });
 const nobodyEnabled=Array.isArray(data.subscribers)&&data.subscribers.length===0;
 // An opt-out is not a failure and must not become a backlog sent after changing preferences.
 const ok=nobodyEnabled||result.success>0&&result.errors.length===0;
 await rpc('meca_push_finish',{p_secret:secret(),p_id:id,p_success:ok,
  p_error:nobodyEnabled?null:result.success===0?'Aucun appareil livré : '+result.errors.join(', '):result.errors.join(', '),
  p_expired:result.expired}).catch(()=>{});
 return {sent:result.success,errors:result.errors.length,expired:result.expired.length};
}
async function dispatchClient(id){
 const claimed=await rpc('meca_client_push_claim',{p_secret:secret(),p_id:id});
 if(!claimed?.claimed)return {ignored:true};
 const prestige=String(claimed.event_type).startsWith('prestige_');
 const labels={prestige_message:'Nouveau message',prestige_radar:'Radar Prestige',prestige_gazette:'Nouvelle gazette',prestige_offre:'Offre confidentielle',prestige_rappel:'Rappel automobile',prestige_devis:'Devis disponible',prestige_paiement:'Paiement confirmé',prestige_inscription:'Inscription validée',prestige_feed_comment:'Nouveau commentaire',prestige_feed_reply:'Réponse à votre commentaire',prestige_paddock:'Nouveaux jeux du Paddock'};
 const quote=claimed.event_type==='devis_disponible';
 const vehicleMessage=claimed.event_type==='message_vehicule';
 const payload={
  id:claimed.id,
  title:prestige?'Mécascope Prestige — '+(labels[claimed.event_type]||'Notification'):vehicleMessage?'Mécascope — Nouveau message':quote?'📋 Mécascope — Votre devis est disponible':'✅ Mécascope — Une pièce a été trouvée',
  body:prestige?(claimed.event_type==='prestige_paddock'?'Les défis du jour sont disponibles. À vous de jouer !':claimed.event_type==='prestige_feed_comment'?'Un membre a commenté votre publication.':claimed.event_type==='prestige_feed_reply'?'Un membre a répondu à votre commentaire.':'Une nouvelle information vous attend dans votre espace privé.'):vehicleMessage?'Un nouveau message est disponible. Consultez-le dans votre espace Mécascope.':quote?'Votre proposition de recherche est prête. Connectez-vous pour consulter votre devis et répondre.':'Une source de pièce a été identifiée pour votre dossier. Consultez le résultat dans votre espace Mécascope.',
  url:prestige?(claimed.event_type==='prestige_paddock'?'/prestige/espace.html?espace=paddock':claimed.event_type==='prestige_feed_comment'||claimed.event_type==='prestige_feed_reply'?'/prestige/espace.html?espace=feed&notifications=1':'/prestige/espace.html?phone=1'):'/mon-espace.html#demandes',prestige,
  tag:'meca-client-'+claimed.id
 };
 const noSubscribers=Array.isArray(claimed.subscribers)&&!claimed.subscribers.length;
 let result;
 try{
  result=noSubscribers?{success:0,expired:[],errors:[]}:await deliver(claimed.subscribers,payload,true);
 }catch{
  result={success:0,expired:[],errors:['Configuration du service push client indisponible']};
 }
 const ok=noSubscribers||result.success>0&&result.errors.length===0;
 await rpc('meca_client_push_finish',{p_secret:secret(),p_id:id,p_success:ok,
  p_error:noSubscribers?null:result.success===0?'Aucun appareil atteint : '+result.errors.join(', '):result.errors.join(', '),
  p_expired:result.expired}).catch(()=>{});
 return {sent:result.success,errors:result.errors.length,expired:result.expired.length};
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private,no-store');
 if(req.method!=='POST')return json(res,405,{message:'Méthode non autorisée'});
 const b=req.body||{};
 try{
  if(b.action==='dispatch-client'){
   if(!same(req.headers['x-meca-push-secret'],secret()))return json(res,403,{message:'Accès refusé'});
   if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return json(res,400,{message:'Événement invalide'});
   return json(res,200,await dispatchClient(b.id));
  }
  if(b.action==='dispatch'){
   if(!same(req.headers['x-meca-push-secret'],secret()))return json(res,403,{message:'Accès refusé'});
   if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return json(res,400,{message:'Événement invalide'});
   return json(res,200,await dispatch(b.id));
  }
  if(!isOrigin(req))return json(res,403,{message:'Origine non autorisée'});
  if(!base()||!pub())return json(res,503,{message:'Configuration Supabase manquante'});
  const token=await authorized(req);
  if(!token)return json(res,401,{message:'Authentification administrateur requise'});
  if(b.action==='preferences')return json(res,200,{preferences:await rpc('meca_push_preferences_lire',{},token)});
  if(b.action==='save-preference'){
   if(typeof b.event_type!=='string'||typeof b.push_enabled!=='boolean'||typeof b.center_enabled!=='boolean')
    return json(res,400,{message:'Choix de notification invalide'});
   return json(res,200,{saved:await rpc('meca_push_preferences_modifier',{
    p_type:b.event_type,p_push:b.push_enabled,p_center:b.center_enabled
   },token)});
  }
  if(b.action==='config')return json(res,200,{publicKey:process.env.MECA_VAPID_PUBLIC||null,ready:!!process.env.MECA_VAPID_PRIVATE});
  if(b.action==='center')return json(res,200,await rpc('meca_push_center',{p_mark_read:b.mark||null},token));
  if(b.action==='pro-detail'){if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return json(res,400,{message:'Dossier invalide'});return json(res,200,{dossier:await rpc('meca_push_pro_dossier',{p_id:b.id},token)})}
  if(b.action==='single-dossier'){if(!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return json(res,400,{message:'Dossier invalide'});return json(res,200,{dossier:await rpc('meca_push_single_dossier',{p_id:b.id},token)})}
  if(b.action==='subscribe'){
   const sub=b.subscription||{},keys=sub.keys||{};
   if(typeof sub.endpoint!=='string'||typeof keys.p256dh!=='string'||typeof keys.auth!=='string')return json(res,400,{message:'Abonnement invalide'});
   target(sub);
   await rpc('meca_push_subscribe',{p_endpoint:sub.endpoint,p_p256dh:keys.p256dh,p_auth:keys.auth},token);
   const pending=await rpc('meca_push_pending',{p_secret:secret()}).catch(()=>[]);
   for(const id of (pending||[]).slice(0,8))await dispatch(id).catch(()=>{});
   return json(res,200,{active:true});
  }
  if(b.action==='unsubscribe'){
   if(typeof b.endpoint!=='string')return json(res,400,{message:'Abonnement invalide'});
   await rpc('meca_push_unsubscribe',{p_endpoint:b.endpoint},token);
   return json(res,200,{active:false});
  }
  if(b.action==='test'){
   if(typeof b.endpoint!=='string'||b.endpoint.length>2200)return json(res,400,{message:'Aucun abonnement de cet appareil détecté'});
   const targets=await rpc('meca_push_test_targets',{},token);
   const subs=(Array.isArray(targets)?targets:[]).filter(s=>s.endpoint===b.endpoint);
   if(!subs.length)return json(res,409,{message:'Cet appareil n’est pas encore abonné'});
   const sent=await deliver(subs,{id:'test-'+Date.now(),title:'🔔 Mécascope — Test',
    body:'Vos notifications administrateur sont configurées.',url:'/#/admin',tag:'meca-test-'+Date.now()});
   if(!sent.success)return json(res,502,{message:'Le service Push a refusé la notification de test'});
   return json(res,200,{submitted:sent.success,message:'Notification transmise au service Push de votre téléphone'});
  }
  return json(res,400,{message:'Action inconnue'});
 }catch(e){const status=e.status===401?401:e.status===403?403:503;
  const message=e.message&&/^(Accès administrateur|Fonction de notifications|Abonnement de ce navigateur|Connexion Supabase|Échec du service de notifications|Clés VAPID|Destination Push)/.test(e.message)?e.message:'Service de notifications momentanément indisponible';
  console.error('meca-push-error',{action:String(b.action||'').slice(0,30),status,code:e.code||null,error:String(e.message||'').slice(0,160)});
  return json(res,status,{message});
 }
}