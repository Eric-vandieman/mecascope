import {randomUUID} from 'node:crypto';
const err=(status,message)=>Object.assign(new Error(message),{status});
const safeId=x=>typeof x==='string'?x:x?.id;
const ref=id=>'?id=eq.'+encodeURIComponent(id);
const owner=id=>'?owner_id=eq.'+encodeURIComponent(id);
const validCents=n=>Number.isSafeInteger(n)&&n>=50&&n<=99999999;
const domain='https://xn--mcascope-b1a.fr';
export const stripeReady=()=>process.env.MECASCOPE_ENABLE_LIVE_BILLING==='true'&&/^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY||'')&&!!process.env.STRIPE_WEBHOOK_SECRET;
export function confirmedAmount(request,work){
 if(!request||request.status==='closed'||request.service_key==='wallet_open'||work?.stage!=='client_wait'||work.quote?.payment_confirmed!==true)return null;
 const n=work.quote?.payment_amount;
 return validCents(n)?n:null;
}
export function paymentSummary(row){return row?{id:row.id,status:row.status,amount:row.amount,paidAt:row.paid_at}:null}
async function stripe(path,fields,key=process.env.STRIPE_SECRET_KEY,idem){
 const r=await fetch('https://api.stripe.com/v1/'+path,{method:fields?'POST':'GET',headers:{Authorization:'Bearer '+key,'Stripe-Version':'2026-11-18.endive',...(fields?{'Content-Type':'application/x-www-form-urlencoded'}:{}),...(idem?{'Idempotency-Key':idem}:{})},body:fields?new URLSearchParams(fields):undefined,signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw err(503,'Service de paiement Stripe temporairement indisponible. Aucun nouveau paiement confirmé.');
 return r.json();
}
async function customer(db,u){
 const q=owner(u.id);let [row]=await db('billing_customers',q);
 if(row)return row.stripe_customer;
 const c=await stripe('customers',{'metadata[prestige_owner]':u.id,email:u.email},undefined,'prestige-customer-'+u.id);
 try{await db('billing_customers','','POST',{owner_id:u.id,stripe_customer:c.id});}catch(e){[row]=await db('billing_customers',q);if(!row||row.stripe_customer!==c.id)throw e;}
 return c.id;
}
const dest=(tab,flag,admin)=>domain+'/prestige/espace.html?projet='+tab+'&paiement='+flag+(admin?'&admin=1':'');
const common=(cid,tab,admin)=>({customer:cid,success_url:dest(tab,'retour',admin),cancel_url:dest(tab,'annule',admin),integration_identifier:'mecascope_prestige_akapbqnd',locale:'fr'});
export async function billingView(db,uid,requests){
 const [rows,works]=await Promise.all([db('payments',owner(uid)),requests.length?db('work','?id=in.('+requests.map(x=>x.id).join(',')+')'):[]]);
 const p=new Map(rows.map(x=>[x.id,x])),w=new Map(works.map(x=>[x.id,x]));
 return requests.map(q=>{const work=w.get(q.id),amount=confirmedAmount(q,work);return {...q,payment:paymentSummary(p.get(q.id)),payableAmount:amount,quoteDescription:amount&&typeof work?.quote?.client_description==='string'?work.quote.client_description:null}});
}
export async function savedCards(db,uid){
 if(!stripeReady())return {cards:[]};
 const [c]=await db('billing_customers',owner(uid));if(!c)return {cards:[]};
 const list=await stripe('payment_methods?customer='+encodeURIComponent(c.stripe_customer)+'&type=card&limit=20');
 return {cards:(list.data||[]).filter(x=>x.allow_redisplay==='always'&&x.card).map(x=>({brand:x.card.brand,last4:x.card.last4,month:x.card.exp_month,year:x.card.exp_year}))};
}
export async function setupCard(db,u,admin){
 if(!stripeReady())throw err(503,'Paiement momentanément indisponible.');
 const cid=await customer(db,u);
 const session=await stripe('checkout/sessions',{...common(cid,'concierge',admin),mode:'setup',currency:'eur','metadata[prestige_setup]':'1','metadata[prestige_owner]':u.id,'custom_text[submit][message]':'Vous autorisez Stripe à enregistrer cette carte pour vos futurs paiements confirmés. Aucun montant ne sera débité.'});
 return {url:session.url};
}
export async function checkoutRequest(db,u,b,admin){
 if(!stripeReady())throw err(503,'Paiement momentanément indisponible.');
 if(b.confirm!==true||!validCents(b.amount))throw err(400,'Confirmez le montant affiché.');
 const [request]=await db('concierge',ref(b.id)+'&owner_id=eq.'+encodeURIComponent(u.id));
 if(!request)throw err(404,'Demande introuvable.');
 let [row]=await db('payments',ref(request.id));const [work]=await db('work',ref(request.id));
 const amount=confirmedAmount(request,work);
 if(row&&['paid','refunded','review'].includes(row.status))throw err(409,'Ce règlement est déjà traité ou en vérification.');
 if(!row){
  if(amount!==b.amount)throw err(409,'Le devis doit être confirmé ou a changé. Actualisez.');
  try{[row]=await db('payments','','POST',{id:request.id,owner_id:u.id,amount,label:request.service});}catch(e){[row]=await db('payments',ref(request.id));if(!row)throw e;}
 }
 if(row.owner_id!==u.id||row.amount!==b.amount)throw err(409,'Montant différent. Actualisez.');
 const cid=await customer(db,u);
 if(row.stripe_session){
  const session=await stripe('checkout/sessions/'+encodeURIComponent(row.stripe_session));
  if(session.status==='complete')throw err(409,'Paiement en cours de vérification. Revenez dans quelques instants.');
  if(session.status==='open'){
   if(amount!==row.amount)throw err(409,'Le devis a changé. Contactez Éric avant tout règlement.');
   return {url:session.url};
  }
  if(session.status!=='expired'||amount!==row.amount)throw err(409,'Devis à vérifier auprès d’Éric.');
  const next=await db('payments',ref(row.id)+'&attempt=eq.'+row.attempt+'&status=in.(pending,failed)','PATCH',{attempt:randomUUID(),attempted_at:new Date().toISOString(),stripe_session:null,status:'pending'});
  [row]=next.length?next:await db('payments',ref(row.id));
 }
 if(amount!==row.amount||row.status!=='pending'||Date.now()-Date.parse(row.attempted_at)>23*3600000)throw err(409,'Règlement à vérifier auprès d’Éric.');
 // Same idempotency key and same request parameters for concurrent/retried calls.
 const fields={...common(cid,'concierge',false),mode:'payment','line_items[0][price_data][currency]':'eur','line_items[0][price_data][unit_amount]':String(row.amount),'line_items[0][price_data][product_data][name]':'Mécascope Prestige · '+row.label,'line_items[0][quantity]':'1','saved_payment_method_options[payment_method_save]':'enabled','saved_payment_method_options[payment_method_remove]':'enabled','metadata[prestige_payment]':row.id,'metadata[prestige_attempt]':row.attempt,'payment_intent_data[metadata][prestige_payment]':row.id,'payment_intent_data[metadata][prestige_attempt]':row.attempt};
 const session=await stripe('checkout/sessions',fields,undefined,'prestige-payment-'+row.attempt);
 await db('payments',ref(row.id)+'&attempt=eq.'+row.attempt,'PATCH',{stripe_session:session.id});
 return {url:session.url};
}
export async function handlePrestigeBilling(event,res,{key,url,admin}){
 const o=event.data?.object||{},meta=o.metadata||{};
 if(!meta.prestige_payment&&!meta.prestige_setup)return false;
 const db=async(t,q='',method='GET',body)=>{const r=await fetch(url+'/rest/v1/meca_prestige_'+t+q,{method,headers:{apikey:admin,...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{}),'Content-Type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Prestige billing storage unavailable');return r.json()};
 try{
  if(event.type==='charge.refunded'){
   const pid=safeId(o.payment_intent);if(!pid)return false;
   let [row]=await db('payments','?stripe_payment_intent=eq.'+encodeURIComponent(pid));if(!row){[row]=await db('payments',ref(meta.prestige_payment));if(!row||row.attempt!==meta.prestige_attempt)throw Error('Refund reference mismatch');}
   await db('payments',ref(row.id),'PATCH',{status:o.refunded===true?'refunded':'review'});res.status(200).json({ok:true});return true;
  }
  if(meta.prestige_setup==='1'&&event.type==='checkout.session.completed'&&o.mode==='setup'){
   const [c]=await db('billing_customers',owner(meta.prestige_owner));if(!c||c.stripe_customer!==safeId(o.customer))throw Error('Setup owner mismatch');
   const setup=await stripe('setup_intents/'+encodeURIComponent(safeId(o.setup_intent)),null,key);
   if(setup.status!=='succeeded'||safeId(setup.customer)!==c.stripe_customer)throw Error('Setup not complete');
   const pm=await stripe('payment_methods/'+encodeURIComponent(safeId(setup.payment_method)),null,key);
   if(safeId(pm.customer)!==c.stripe_customer)throw Error('Payment method owner mismatch');
   await stripe('payment_methods/'+encodeURIComponent(pm.id),{allow_redisplay:'always'},key,'prestige-redisplay-'+setup.id);
  }else if(meta.prestige_payment&&['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed'].includes(event.type)){
   const [row]=await db('payments',ref(meta.prestige_payment));if(!row||row.attempt!==meta.prestige_attempt||row.stripe_session&&row.stripe_session!==o.id||o.mode!=='payment'||o.currency!=='eur'||o.amount_total!==row.amount)throw Error('Payment mismatch');
   const [c]=await db('billing_customers',owner(row.owner_id));if(!c||c.stripe_customer!==safeId(o.customer))throw Error('Customer mismatch');
   if(event.type==='checkout.session.async_payment_failed'){await db('payments',ref(row.id)+'&status=eq.pending','PATCH',{status:'failed',stripe_session:o.id});}
   else if(o.payment_status==='paid'){await db('payments',ref(row.id)+'&status=in.(pending,failed)','PATCH',{status:'paid',stripe_session:o.id,stripe_payment_intent:safeId(o.payment_intent),paid_at:new Date(event.created*1000).toISOString()});}
  }
  res.status(200).json({ok:true});return true;
 }catch{res.status(503).json({message:'Vérification Prestige à réessayer'});return true;}
}
