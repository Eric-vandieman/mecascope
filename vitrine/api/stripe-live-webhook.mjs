import {handlePrestigeBilling} from '../lib/prestige-billing.mjs';
import {webhookDevisDirect} from '../lib/paiement-devis-humain.mjs';
import {handleDirectInvoiceWebhook} from '../lib/factures-directes.mjs';
import handleUnitaire from '../lib/unitaire-webhook-handler.mjs';
import handleAutoPayment from '../lib/auto-payment-webhook.mjs';
import handleHumanPayment from '../lib/human-payment-webhook.mjs';
import handlePassivePayment from '../lib/passif-payment-webhook.mjs';
import handleExpressPayment from '../lib/express-payment-webhook.mjs';
import handleEmpreinte from '../lib/empreinte-webhook-handler.mjs';
import {createHmac,timingSafeEqual} from 'node:crypto';
// Intégration préparée : ne fonctionne qu'après configuration secrets LIVE + migration SQL.
export const config={api:{bodyParser:false}};
const RAW_LIMIT=1024*1024;
async function rawBody(req){
 const raw=Buffer.isBuffer(req.rawBody)?req.rawBody:typeof req.rawBody==='string'?Buffer.from(req.rawBody):null;
 if(raw){if(raw.length>RAW_LIMIT)throw Error('Payload trop volumineux');return raw}
 if(Number(req.headers?.['content-length']||0)>RAW_LIMIT)throw Error('Payload trop volumineux');
 // Standalone Vercel Node restores the original byte stream on data/end.
 // Never touch the JSON req.body getter or reserialise a signed payload.
 if(typeof req.on==='function')return new Promise((resolve,reject)=>{
  const chunks=[];let total=0,settled=false;
  const fail=error=>{if(!settled){settled=true;reject(error)}};
  req.on('error',fail);req.on('aborted',()=>fail(Error('Requête interrompue')));
  req.on('data',chunk=>{
   if(settled)return;
   const data=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);
   total+=data.length;
   if(total>RAW_LIMIT){fail(Error('Payload trop volumineux'));return}
   chunks.push(data);
  });
  req.on('end',()=>{if(!settled){settled=true;resolve(Buffer.concat(chunks,total))}});
 });
 if(typeof req[Symbol.asyncIterator]==='function'){
  const chunks=[];let total=0;
  for await(const chunk of req){const data=Buffer.from(chunk);total+=data.length;if(total>RAW_LIMIT)throw Error('Payload trop volumineux');chunks.push(data)}
  return Buffer.concat(chunks,total);
 }
 throw Error('Corps brut indisponible');
}
function signed(buf,signature,secret){
 const chunks=String(signature||'').split(',').map(x=>x.split('='));
 const stamp=chunks.find(([k])=>k==='t')?.[1];
 if(!stamp||!/^[0-9]+$/.test(stamp)||Math.abs(Date.now()/1000-Number(stamp))>300)return false;
 const expected=createHmac('sha256',secret).update(stamp+'.').update(buf).digest();
 return chunks.some(([kind,value])=>{
  if(kind!=='v1'||!value||!/^[a-f0-9]{64}$/.test(value))return false;
  return timingSafeEqual(expected,Buffer.from(value,'hex'));
 });
}
const plans={priorite:['STRIPE_PRICE_PRIORITE',0],pro5:['STRIPE_PRICE_PRO5',10],pro10:['STRIPE_PRICE_PRO10',20]};
const id=x=>typeof x==='string'?x:x?.id||'';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).end();
 const secret=process.env.STRIPE_WEBHOOK_SECRET,key=process.env.STRIPE_SECRET_KEY;
 const url=process.env.SUPABASE_URL,admin=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(process.env.MECASCOPE_ENABLE_LIVE_BILLING!=='true'||!secret||!(/^((sk|rk)_live_)/).test(key||'')||!url||!admin)
  return res.status(503).json({message:'Facturation non activée'});
 let event;
 try{
  const bytes=await rawBody(req);
  if(!signed(bytes,req.headers['stripe-signature'],secret))return res.status(400).json({message:'Signature invalide'});
  event=JSON.parse(bytes.toString('utf8'));
 }catch{return res.status(400).json({message:'Evénement Stripe invalide'})}
 if(event.livemode!==true)return res.status(400).json({message:'Environnement incorrect'});
 if(await handlePrestigeBilling(event,res,{key,url,admin}))return;
 if(await handleDirectInvoiceWebhook(event,res,{key,url,admin}))return;
 if(await handleExpressPayment(event,res,{key,url,admin}))return;
 if(await handleHumanPayment(event,res,{key,url,admin}))return;
 if(await handlePassivePayment(event,res,{key,url,admin}))return;
 if(await handleAutoPayment(event,res,{key,url,admin}))return;
 if(await handleEmpreinte(event,res,{key,url,admin}))return;
 if(await webhookDevisDirect(event,res,{key,url,admin}))return;
 if(await handleUnitaire(event,res,{key,url,admin}))return;
 const o=event.data?.object||{};
 if(!['invoice.paid','checkout.session.completed','customer.subscription.deleted'].includes(event.type))return res.status(200).json({ignored:true});
 async function stripe(path){
  const r=await fetch('https://api.stripe.com/v1/'+path,{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error('Erreur de validation Stripe');
  return r.json();
 }
 async function rpc(functionName,body){
  const r=await fetch(url+'/rest/v1/rpc/'+functionName,{
   method:'POST',headers:{apikey:admin,...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{}),'Content-Type':'application/json'},
   body:JSON.stringify(body),signal:AbortSignal.timeout(12000)
  });
  if(!r.ok)throw Error('Base des crédits non raccordée');
  return r.json().catch(()=>null);
 }
 try{
  if(event.type==='customer.subscription.deleted'){
   if(o.metadata?.service!=='mecascope')return res.status(200).json({ignored:true});
   await rpc('meca_stripe_statut_abonnement',{p_subscription:o.id,p_statut:'resilie'});
   return res.status(200).json({received:true});
  }
  let subscriptionId='';
  if(event.type==='checkout.session.completed'){
   if(o.mode!=='subscription'||!o.subscription)return res.status(200).json({ignored:true});
   subscriptionId=id(o.subscription);
  }else if(event.type==='invoice.paid'){
   if(o.status!=='paid'||o.amount_paid===undefined)return res.status(400).json({message:'Facture non réglée'});
   subscriptionId=id(o.parent?.subscription_details?.subscription||o.subscription);
  }
  if(!subscriptionId)return res.status(200).json({ignored:true});
  const s=await stripe('subscriptions/'+encodeURIComponent(subscriptionId));
  if(!s.livemode||s.id!==subscriptionId||!s.customer)throw Error('Abonnement non vérifié');
  // Ce compte Stripe est partagé avec d'autres produits de l'entreprise.
  // Les événements des autres applications ne doivent jamais créer de crédit Mécascope.
  if(s.metadata?.service!=='mecascope')return res.status(200).json({ignored:true});
  const garage=id(s.metadata?.garage_id),plan=s.metadata?.plan;
  if(!/^[a-f0-9-]{36}$/i.test(garage)||!Object.hasOwn(plans,plan))throw Error('Garage ou formule absent');
  const [envKey,credits]=plans[plan],publishedPrice=process.env[envKey];
  // Historic subscriptions keep their original price and existing monthly credits.
  const legacy={pro5:['price_1UfgjCEiChhaPDNJPIpf3no5','price_1UiDRuEiChhaPDNJQ8Wg4cN4','price_1UkRdFEiChhaPDNJQhg8MNKa'],pro10:['price_1UfgjEEiChhaPDNJaYAoF4N9','price_1UkRdGEiChhaPDNJfF5G16T2']};
  const validPrices=[publishedPrice,...(legacy[plan]??[])].filter(Boolean);
  const matched=s.items?.data?.map(item=>id(item.price)).find(p=>validPrices.includes(p));
  if(!matched)throw Error('Prix Stripe non reconnu');
  const expectedPrice=matched;
  if(!['active','past_due','trialing'].includes(s.status))throw Error('Abonnement non actif');
  await rpc('meca_stripe_lier_abonnement',{
   p_garage:garage,p_subscription:subscriptionId,p_customer:id(s.customer),
   p_plan:plan,p_price:expectedPrice,p_credits:credits
  });
  if(event.type==='invoice.paid'){
   if(!String(o.id||'').startsWith('in_'))throw Error('Facture invalide');
   if(Number(o.amount_paid)<=0||!credits)return res.status(200).json({received:true,credits:false});
   if(o.billing_reason&&!['subscription_create','subscription_cycle'].includes(o.billing_reason))
    return res.status(200).json({received:true,credits:false});
   const lines=o.lines?.has_more||!Array.isArray(o.lines?.data)
    ?(await stripe('invoices/'+encodeURIComponent(o.id)+'/lines?limit=100')).data:o.lines.data;
   const periods=(Array.isArray(lines)?lines:[]).filter(l=>{
    const price=id(l.pricing?.price_details?.price||l.price);
    const prorata=l.parent?.subscription_item_details?.proration??l.proration;
    return price===expectedPrice&&prorata!==true&&Number.isSafeInteger(l.period?.end)&&l.period.end>0;
   }).map(l=>l.period.end);
   const unique=[...new Set(periods)];
   if(unique.length!==1)throw Error('Période de crédit Stripe non identifiable');
   await rpc('meca_stripe_crediter_facture',{p_subscription:subscriptionId,p_invoice:o.id,
    p_periode_fin:new Date(unique[0]*1000).toISOString()});
  }
  return res.status(200).json({received:true});
 }catch{
  // Stripe réessaiera cet événement plutôt que de valider un paiement sans crédits.
  return res.status(500).json({message:'Synchronisation non finalisée'});
 }
}
