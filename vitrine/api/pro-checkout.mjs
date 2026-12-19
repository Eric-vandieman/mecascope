import {isOwner,isParticular,isProfessional} from '../lib/owner-session.mjs';
import {inspectProBilling,isProPlan,proPrice} from '../lib/pro-billing-readiness.mjs';
// Abonnements professionnels : la facturation reste désactivée tant que
// Stripe LIVE, les prix, le webhook et le registre des crédits ne sont pas raccordés.
const COOKIE='__Host-mecascope-professional';
const getCookie=h=>{const value=String(h||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='));if(!value)return '';try{return decodeURIComponent(value.slice(COOKIE.length+1))}catch{return ''}};
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method==='GET'){
  const requested=String(req.query?.plan||'');
  if(requested&&!isProPlan(requested))return res.status(400).json({available:false});
  const state=await inspectProBilling(requested);
  return res.status(200).json({available:state.stripe&&state.database});
 }
 if(req.method!=='POST')return res.status(405).json({message:'Méthode non autorisée'});
 try{if(new URL(req.headers.origin).host!==req.headers.host)return res.status(403).json({message:'Origine non autorisée'});}catch{return res.status(403).json({message:'Origine non autorisée'});}
 const plan=String(req.body?.plan||'');
 if(!isProPlan(plan))return res.status(400).json({message:'Formule invalide'});
 const stripeKey=process.env.STRIPE_SECRET_KEY,price=proPrice(plan);
 const cookie=getCookie(req.headers.cookie);
 if(!cookie)return res.status(401).json({message:'Connectez-vous au compte responsable du garage.'});
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_PUBLISHABLE_KEY;
 const state=await inspectProBilling(plan);
 if(!price||!state.stripe||!state.database)return res.status(503).json({message:'La souscription en ligne n’est pas encore activée. Aucun paiement ne sera engagé.'});
 const headers={apikey:key,Authorization:'Bearer '+cookie,'Content-Type':'application/json'};
 try{
  const [identity,profile]=await Promise.all([
   fetch(url+'/auth/v1/user',{headers,signal:AbortSignal.timeout(10000)}),
   fetch(url+'/rest/v1/rpc/meca_tableau_bord',{method:'POST',headers,body:'{}',signal:AbortSignal.timeout(10000)})
  ]);
  if(!identity.ok||!profile.ok)return res.status(403).json({message:'Compte professionnel non validé.'});
  const user=await identity.json(),data=await profile.json();
  if(!user.email_confirmed_at||!isProfessional(user)||data.role!=='owner'||!data.garage?.id)
    return res.status(403).json({message:'Souscription réservée au titulaire d’un établissement professionnel validé.'});
  // Ne pas permettre le paiement tant que l'entreprise n'a pas été approuvée.
  // Ce champ doit être ajouté dans le parcours de vérification administrative.
  if(data.garage.verified!==true)return res.status(403).json({message:'Le SIRET de votre établissement doit être validé avant la souscription.'});
  // Interdire plusieurs abonnements actifs pour un même établissement.
  // Sinon des factures différentes accorderaient plusieurs lots de crédits au garage.
  const admin=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const dbHeaders={apikey:admin,...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{})};
  const subscriptions=await fetch(url+'/rest/v1/meca_stripe_abonnements?garage_id=eq.'+encodeURIComponent(data.garage.id)+'&statut=eq.actif&select=stripe_subscription_id&limit=1',{headers:dbHeaders,signal:AbortSignal.timeout(10000)});
  if(!subscriptions.ok)return res.status(503).json({message:'Vérification de votre abonnement indisponible. Aucun paiement engagé.'});
  const existing=await subscriptions.json();
  if(Array.isArray(existing)&&existing.length)return res.status(409).json({message:'Votre établissement possède déjà un abonnement actif. Contactez Mécascope pour changer de formule.'});

  const form=new URLSearchParams();
  form.set('mode','subscription');form.set('line_items[0][price]',price);form.set('line_items[0][quantity]','1');
  form.set('client_reference_id',data.garage.id);
  form.set('customer_email',user.email);
  form.set('metadata[garage_id]',data.garage.id);form.set('metadata[plan]',plan);form.set('metadata[service]','mecascope');
  form.set('subscription_data[metadata][garage_id]',data.garage.id);
  form.set('subscription_data[metadata][plan]',plan);
  form.set('subscription_data[metadata][service]','mecascope');
  form.set('success_url','https://xn--mcascope-b1a.fr/espace-pro.html?paiement=retour&session_id={CHECKOUT_SESSION_ID}');
  form.set('cancel_url','https://xn--mcascope-b1a.fr/abonnement.html?plan='+encodeURIComponent(plan)+'&paiement=annule');
  const request=await fetch('https://api.stripe.com/v1/checkout/sessions',{
   method:'POST',headers:{Authorization:'Bearer '+stripeKey,'Content-Type':'application/x-www-form-urlencoded'},
   body:form.toString(),signal:AbortSignal.timeout(12000)
  });
  const session=await request.json().catch(()=>({}));
  if(!request.ok||!session.url||session.mode!=='subscription')return res.status(503).json({message:'La création de la session de paiement a échoué. Aucun paiement n’a été engagé.'});
  return res.status(200).json({checkoutUrl:session.url});
 }catch{return res.status(503).json({message:'Service d’abonnement momentanément indisponible.'})}
}
