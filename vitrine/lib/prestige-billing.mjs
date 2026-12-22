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
export function documentTotal(doc){const lines=doc?.payload?.lines;if(!Array.isArray(lines)||!lines.length)return null;const t=lines.reduce((sum,l)=>{if(!Number.isSafeInteger(l.qty)||l.qty<1||!Number.isSafeInteger(l.cents)||l.cents<0||!Number.isSafeInteger(l.vat)||l.vat<0||l.vat>10000)return NaN;const ht=l.qty*l.cents;return sum+ht+Math.round(ht*l.vat/10000)},0);return Number.isSafeInteger(t)&&t>=0&&t<=99999999?t:null}
export async function latestPaymentQuote(db,uid,id){const [quote]=await db('admin_documents','?owner_id=eq.'+encodeURIComponent(uid)+'&dossier_id=eq.'+encodeURIComponent(id)+'&kind=eq.quote&published_at=not.is.null&order=published_at.desc,id.desc&limit=1');return quote||null}
export function assertAcceptedQuote(quote,amount){if(!quote||quote.member_decision!=='accepted'||documentTotal(quote)!==amount)throw err(409,'Acceptez le dernier devis PDF correspondant au montant confirmé avant de régler.');return true}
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
 const [rows,works,documents]=await Promise.all([db('payments',owner(uid)),requests.length?db('work','?id=in.('+requests.map(x=>x.id).join(',')+')'):[],requests.length?db('admin_documents',owner(uid)+'&kind=eq.quote&published_at=not.is.null&select=id,dossier_id,member_decision,payload,published_at&order=published_at.desc,id.desc&limit=500'):[]]);
 const p=new Map(rows.map(x=>[x.id,x])),w=new Map(works.map(x=>[x.id,x]));
 return requests.map(q=>{const work=w.get(q.id),amount=confirmedAmount(q,work);const document=documents.find(d=>d.dossier_id===q.id);return {...q,quoteDocument:document?{id:document.id,decision:document.member_decision,amount:documentTotal(document)}:null,payment:paymentSummary(p.get(q.id)),payableAmount:amount,included:work?.quote?.payment_confirmed===true&&work?.quote?.payment_amount===0&&(String(work?.quote?.tier||'').startsWith('vip')||q.service_key==='passport'),quoteDescription:(amount||work?.quote?.payment_amount===0)&&typeof work?.quote?.client_description==='string'?work.quote.client_description:null}});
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
 if(request.service_key!=='membership')assertAcceptedQuote(await latestPaymentQuote(db,u.id,request.id),amount);
 if(row&&['paid','refunded','review'].includes(row.status))throw err(409,'Ce règlement est déjà traité ou en vérification.');
 if(!row){
  if(amount!==b.amount)throw err(409,'Le devis doit être confirmé ou a changé. Actualisez.');
  try{[row]=await db('payments','','POST',{id:request.id,owner_id:u.id,amount,label:request.service});}catch(e){[row]=await db('payments',ref(request.id));if(!row)throw e;}
 }
 if(row.owner_id!==u.id||row.amount!==b.amount)throw err(409,'Montant différent. Actualisez.');
 if(request.service_key==='signature'){const held=await db('rpc/meca_prestige_signature_reserve','','POST',{p_id:request.id,p_owner:u.id,p_amount:row.amount});if(held!==true)throw err(409,'Signature : les trois places sont occupées, un contrat existe déjà ou les véhicules doivent être vérifiés par Éric. Aucun règlement lancé.');}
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
 const fields={...common(cid,'concierge',false),mode:'payment','invoice_creation[enabled]':'true','line_items[0][price_data][currency]':'eur','line_items[0][price_data][unit_amount]':String(row.amount),'line_items[0][price_data][product_data][name]':'Mécascope Prestige · '+row.label,'line_items[0][quantity]':'1','saved_payment_method_options[payment_method_save]':'enabled','saved_payment_method_options[payment_method_remove]':'enabled','metadata[prestige_payment]':row.id,'metadata[prestige_attempt]':row.attempt,'payment_intent_data[metadata][prestige_payment]':row.id,'payment_intent_data[metadata][prestige_attempt]':row.attempt};
 if(request.service_key==='signature'&&await db('rpc/meca_prestige_signature_reserve','','POST',{p_id:request.id,p_owner:u.id,p_amount:row.amount})!==true)throw err(409,'Réservation Signature à vérifier.');
 const session=await stripe('checkout/sessions',fields,undefined,'prestige-payment-'+row.attempt);
 await db('payments',ref(row.id)+'&attempt=eq.'+row.attempt,'PATCH',{stripe_session:session.id});
 return {url:session.url};
}
// Stripe Billing: one recurring invoice per month, with a fixed twelve-month end.
export function termEnd(anchor){
 const d=new Date(anchor*1000),month=d.getUTCMonth(),day=d.getUTCDate();d.setUTCDate(1);d.setUTCFullYear(d.getUTCFullYear()+1);d.setUTCMonth(month);const last=new Date(Date.UTC(d.getUTCFullYear(),month+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));return Math.floor(d.getTime()/1000);
}
export function monthlyCheckoutFields(row,cid){
 const label=row.tier.startsWith('vip')?'VIP':row.tier.startsWith('gold')?'Gold':'Black';
 return {...common(cid,'privilege',false),mode:'subscription','line_items[0][price_data][currency]':'eur','line_items[0][price_data][unit_amount]':String(row.amount),'line_items[0][price_data][recurring][interval]':'month','line_items[0][price_data][product_data][name]':'Mécascope Prestige '+label+' · 12 mensualités','line_items[0][quantity]':'1','metadata[prestige_monthly]':row.id,'metadata[prestige_attempt]':row.attempt,'subscription_data[metadata][prestige_monthly]':row.id,'subscription_data[metadata][prestige_attempt]':row.attempt,'custom_text[submit][message]':'Engagement de 12 mensualités. Arrêt automatique à la fin des 12 mois, sans renouvellement tacite.'};
}
export async function checkoutMonthly(db,u,b){
 if(!stripeReady()||b.confirm!==true||![4900,6900,9900,11900,39900,49900].includes(b.amount)||!['black','gold','vip'].includes(b.tier))throw err(400,'Choix ou paiement indisponible.');
 let offer;try{offer=b.tier==='vip'?await db('rpc/meca_prestige_vip_quote','','POST',{p_uid:u.id,p_amount:b.amount,p_vehicles:b.vehicleIds}):await db('rpc/meca_prestige_monthly_quote','','POST',{p_uid:u.id,p_tier:b.tier,p_amount:b.amount})}catch{throw err(409,'Tarif ou abonnement à vérifier. Actualisez votre compte ou contactez Éric.');}
 let [row]=await db('monthly',ref(offer.id)+'&owner_id=eq.'+encodeURIComponent(u.id));if(!row||row.status!=='pending'||row.amount!==b.amount||row.stripe_subscription)throw err(409,'Abonnement déjà en cours.');
 const cid=await customer(db,u);
 if(row.stripe_session){const session=await stripe('checkout/sessions/'+encodeURIComponent(row.stripe_session));if(session.status==='open')return {url:session.url};if(session.status!=='expired')throw err(409,'Paiement en cours de vérification.');const next=await db('monthly',ref(row.id)+'&attempt=eq.'+row.attempt+'&stripe_subscription=is.null','PATCH',{attempt:randomUUID(),attempted_at:new Date().toISOString(),stripe_session:null});[row]=next.length?next:await db('monthly',ref(row.id));}
 if(row.stripe_subscription||Date.now()-Date.parse(row.attempted_at)>23*3600000)throw err(409,'Abonnement à vérifier auprès d’Éric.');
 const session=await stripe('checkout/sessions',monthlyCheckoutFields(row,cid),undefined,'prestige-monthly-'+row.attempt);
 await db('monthly',ref(row.id)+'&attempt=eq.'+row.attempt,'PATCH',{stripe_session:session.id});return {url:session.url};
}
const subscriptionId=o=>safeId(o.parent?.subscription_details?.subscription||o.subscription);
export async function handleMonthly(event,db,key){
 const o=event.data?.object||{},kind=event.type,meta=o.metadata||{};
 const invoiceEvent=['invoice.paid','invoice.payment_failed'].includes(kind),subEvent=kind.startsWith('customer.subscription.'),checkoutEvent=kind.startsWith('checkout.session.');
 if(!invoiceEvent&&!subEvent&&!checkoutEvent&&!['charge.refunded','charge.dispute.created','radar.early_fraud_warning.created'].includes(kind))return false;
 let sid=subEvent?o.id:subscriptionId(o),hint=meta.prestige_monthly||o.parent?.subscription_details?.metadata?.prestige_monthly||o.subscription_details?.metadata?.prestige_monthly,invoice=o,risk=false;
 if(checkoutEvent&&!hint)return false;
 if(!invoiceEvent&&!subEvent&&!checkoutEvent){
  let charge=o;if(kind!=='charge.refunded'){const chargeId=safeId(o.charge);if(!chargeId)return false;charge=await stripe('charges/'+encodeURIComponent(chargeId),null,key);}
  const customerId=safeId(charge.customer);if(!customerId||(await db('billing_customers','?stripe_customer=eq.'+encodeURIComponent(customerId))).length===0)return false;
  const pi=safeId(charge.payment_intent);let iid=safeId(charge.invoice);if(!iid&&pi){const list=await stripe('invoice_payments?payment%5Btype%5D=payment_intent&payment%5Bpayment_intent%5D='+encodeURIComponent(pi),null,key);iid=safeId(list.data?.find(x=>x.status==='paid')?.invoice);}if(!iid)return false;
  invoice=await stripe('invoices/'+encodeURIComponent(iid),null,key);sid=subscriptionId(invoice);hint=invoice.parent?.subscription_details?.metadata?.prestige_monthly||invoice.subscription_details?.metadata?.prestige_monthly;risk=true;
 }
 let [row]=sid?await db('monthly','?stripe_subscription=eq.'+encodeURIComponent(sid)):[];
 if(!row&&hint)[row]=await db('monthly',ref(hint));
 if(!row&&sid&&(invoiceEvent||subEvent||risk)){
  const customerId=safeId(invoice.customer||o.customer);
  if(!customerId||(await db('billing_customers','?stripe_customer=eq.'+encodeURIComponent(customerId))).length===0)return false;
  const sub=await stripe('subscriptions/'+encodeURIComponent(sid),null,key);hint=sub.metadata?.prestige_monthly;if(hint)[row]=await db('monthly',ref(hint));
 }
 if(!row){if(hint)throw Error('Missing Prestige monthly reference');return false;}
 if(checkoutEvent&&kind==='checkout.session.expired'&&!sid){if(row.tier.startsWith('vip')&&meta.prestige_attempt===row.attempt&&row.stripe_session===o.id)await db('rpc/meca_prestige_vip_expire','','POST',{p_id:row.id,p_attempt:row.attempt,p_session:o.id});return true;}
 if(!sid||!/^sub_/.test(sid))throw Error('Missing Stripe subscription');
 const sub=await stripe('subscriptions/'+encodeURIComponent(sid),null,key),[c]=await db('billing_customers',owner(row.owner_id));
 const item=sub.items?.data?.[0],price=item?.price;
 if(!c||safeId(sub.customer)!==c.stripe_customer||sub.metadata?.prestige_monthly!==row.id||sub.metadata?.prestige_attempt!==row.attempt||row.stripe_subscription&&row.stripe_subscription!==sid||sub.items?.data?.length!==1||item.quantity!==1||price?.unit_amount!==row.amount||price?.currency!=='eur'||price?.recurring?.interval!=='month'||price?.recurring?.interval_count!==1)throw Error('Subscription ownership/price mismatch');
 if(checkoutEvent&&(safeId(o.customer)!==c.stripe_customer||o.mode!=='subscription'||(row.stripe_session&&row.stripe_session!==o.id)))throw Error('Checkout ownership mismatch');
 const [member]=await db('members','?user_id=eq.'+encodeURIComponent(row.owner_id));if(member?.status!=='approved'&&!['canceled','incomplete_expired'].includes(sub.status)&&!sub.cancel_at_period_end)await stripe('subscriptions/'+encodeURIComponent(sid),{cancel_at_period_end:'true',proration_behavior:'none'},key,'prestige-stop-'+sid);
 const cap=row.term_end?Math.floor(Date.parse(row.term_end)/1000):termEnd(sub.billing_cycle_anchor);
 if(!Number.isFinite(cap))throw Error('Invalid term');
 await db('monthly',ref(row.id)+'&attempt=eq.'+row.attempt,'PATCH',{stripe_subscription:sid,term_end:new Date(cap*1000).toISOString()});
 // Never renew beyond agreed term. Respect an earlier manual cancellation.
 if(member?.status==='approved'&&['active','trialing','past_due','unpaid'].includes(sub.status)&&(!sub.cancel_at||sub.cancel_at>cap)&&!sub.cancel_at_period_end){
  await stripe('subscriptions/'+encodeURIComponent(sid),{cancel_at:String(cap),proration_behavior:'none'},key,'prestige-term-'+sid+'-'+cap);
 }
 if(risk){await db('rpc/meca_prestige_monthly_risk','','POST',{p_id:row.id,p_invoice:invoice.id});return true;}
 if(invoiceEvent){
  if(safeId(o.customer)!==c.stripe_customer||o.currency!=='eur')throw Error('Invoice customer mismatch');
  if(kind==='invoice.payment_failed'){if(row.status!=='review'&&row.status!=='ended')await db('monthly',ref(row.id)+'&status=neq.review&status=neq.ended','PATCH',{status:'past_due'});return true;}
  if(o.status!=='paid'||o.amount_paid!==row.amount||!['subscription_create','subscription_cycle'].includes(o.billing_reason))throw Error('Invoice not confirmed or amount mismatch');
  const line=o.lines?.data?.find(x=>x.amount===row.amount&&x.period?.end&&safeId(x.parent?.subscription_item_details?.subscription_item||x.subscription_item)===item.id)|| (o.lines?.data?.length===1?o.lines.data[0]:null);
  if(!line||line.amount!==row.amount||!line.period?.end||line.period.end>cap+60)throw Error('Monthly invoice period mismatch');
  await db('rpc/meca_prestige_monthly_paid','','POST',{p_id:row.id,p_subscription:sid,p_invoice:o.id,p_amount:row.amount,p_period_end:new Date(line.period.end*1000).toISOString(),p_paid_at:new Date((o.status_transitions?.paid_at||event.created)*1000).toISOString()});
 }
 if(subEvent&&['canceled','incomplete_expired'].includes(sub.status)){
  await db('monthly',ref(row.id)+'&status=neq.review','PATCH',{status:'ended'});
  await db('concierge',ref(row.id),'PATCH',{status:'closed'});
 }
 return true;
}
export async function handlePrestigeBilling(event,res,{key,url,admin}){
 const o=event.data?.object||{},meta=o.metadata||{};
 const db=async(t,q='',method='GET',body)=>{const r=await fetch(url+'/rest/v1/'+(t.startsWith('rpc/')?t:'meca_prestige_'+t)+q,{method,headers:{apikey:admin,...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{}),'Content-Type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Prestige billing storage unavailable');const raw=await r.text();return raw?JSON.parse(raw):null};
 try{
  if(!meta.prestige_payment&&!meta.prestige_setup){if(await handleMonthly(event,db,key)){res.status(200).json({ok:true});return true;}return false;}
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

export async function stopMemberRenewals(db,uid){
 if(!stripeReady())throw err(503,'Stripe indisponible : arrêt des renouvellements non confirmé.');
 const [member]=await db('members','?user_id=eq.'+encodeURIComponent(uid));if(!member||!['suspended','rejected'].includes(member.status))throw err(409,'Le membre doit être suspendu ou refusé.');
 const [c]=await db('billing_customers',owner(uid));const rows=await db('monthly',owner(uid));let stopped=0;
 for(const row of rows){if(!row.stripe_subscription&&!row.stripe_session)continue;if(!c)throw err(409,'Client Stripe à vérifier.');
  if(row.stripe_session){const session=await stripe('checkout/sessions/'+encodeURIComponent(row.stripe_session));if(safeId(session.customer)!==c.stripe_customer||session.metadata?.prestige_monthly!==row.id)throw err(409,'Session Stripe à vérifier.');if(session.status==='open')await stripe('checkout/sessions/'+encodeURIComponent(session.id)+'/expire',{},undefined,'prestige-stop-session-'+session.id);}
  if(row.stripe_subscription){const sub=await stripe('subscriptions/'+encodeURIComponent(row.stripe_subscription));if(safeId(sub.customer)!==c.stripe_customer||sub.metadata?.prestige_monthly!==row.id)throw err(409,'Abonnement Stripe à vérifier.');if(!['canceled','incomplete_expired'].includes(sub.status)&&!sub.cancel_at_period_end){const result=await stripe('subscriptions/'+encodeURIComponent(sub.id),{cancel_at_period_end:'true',proration_behavior:'none'},undefined,'prestige-stop-'+sub.id);if(!result.cancel_at_period_end)throw err(503,'Arrêt Stripe non confirmé.');}stopped++;}
 }return {stopped};
}

export async function releaseSignatureReservation(db,id){
 const [contract]=await db('signature_contracts','?request_id=eq.'+encodeURIComponent(id));const [request]=await db('concierge',ref(id));const [payment]=await db('payments',ref(id));
 if(!contract||contract.status!=='reserved'||request?.status!=='closed'||!payment||!['pending','failed'].includes(payment.status))throw err(409,'Clôturez la demande et vérifiez son règlement avant de libérer la place.');
 if(!stripeReady())throw err(503,'Stripe indisponible : la réservation reste protégée.');
 if(!payment.stripe_session||!/^(cs_)/.test(payment.stripe_session))throw err(409,'Aucune session Stripe enregistrée : intervention technique nécessaire pour éviter un paiement tardif.');
 const session=await stripe('checkout/sessions/'+encodeURIComponent(payment.stripe_session));if(session.status!=='expired'||session.payment_status==='paid'||session.metadata?.prestige_payment!==id||session.metadata?.prestige_attempt!==payment.attempt)throw err(409,'La session de paiement doit être expirée et non réglée.');
 const released=await db('rpc/meca_prestige_signature_release','','POST',{p_id:id,p_session:payment.stripe_session,p_attempt:payment.attempt});if(released!==true)throw err(409,'Réservation modifiée. Actualisez.');return {ok:true};
}
