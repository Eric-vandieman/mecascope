// Stripe manual-capture primitives. Server-only: never expose STRIPE_SECRET_KEY.
import {authorizationState,canCapture,commercialDeadline} from './authorization-rules.mjs';
const root='https://api.stripe.com/v1';
async function stripe(path,params,method='POST',idempotencyKey){
 const secret=process.env.STRIPE_SECRET_KEY;
 if(!/^(sk|rk)_(test|live)_/.test(secret||''))throw Error('Stripe secret unavailable');
 const response=await fetch(root+path,{method,headers:{Authorization:'Bearer '+secret,...(method==='POST'?{'Content-Type':'application/x-www-form-urlencoded'}:{}),...(idempotencyKey?{'Idempotency-Key':idempotencyKey}:{})},...(params?{body:new URLSearchParams(params).toString()}:{}),signal:AbortSignal.timeout(12000)});
 const body=await response.json().catch(()=>null);
 if(!response.ok)throw Error('Stripe error '+response.status+': '+(body?.error?.code||'unknown'));
 return body;
}
export async function createAuthorization({dossierId,amountCents,currency='eur',customerEmail}){
 if(!/^[a-f0-9-]{36}$/i.test(dossierId)||!Number.isSafeInteger(amountCents)||amountCents<100||amountCents>200000||currency!=='eur')throw Error('Invalid authorization');
 return stripe('/payment_intents',{amount:String(amountCents),currency,'capture_method':'manual','payment_method_types[0]':'card','receipt_email':customerEmail,'metadata[dossier_id]':dossierId,'metadata[service]':'mecascope_unitaire_empreinte'},'POST','meca-auth-'+dossierId+'-'+amountCents);
}
export async function retrieveAuthorization(id){
 if(!/^pi_[a-zA-Z0-9]+$/.test(id))throw Error('Invalid PaymentIntent');
 return stripe('/payment_intents/'+encodeURIComponent(id),null,'GET');
}
export function captureExpiry(intent){
 const card=intent?.latest_charge?.payment_method_details?.card;
 const value=card?.capture_before;
 return Number.isInteger(value)&&value>0?value:null;
}
export async function inspectAuthorization({paymentIntentId,startedAt,now=Date.now()}){
 const intent=await retrieveAuthorization(paymentIntentId);
 // Expiry is not reliably present unless latest_charge is expanded.
 const chargeId=typeof intent.latest_charge==='string'?intent.latest_charge:intent.latest_charge?.id;
 const charge=chargeId?await stripe('/charges/'+encodeURIComponent(chargeId),null,'GET'):null;
 const captureBefore=captureExpiry({latest_charge:charge});
 return {intent,captureBefore,state:authorizationState({status:intent.status,captureBefore,startedAt,now}),deadline:commercialDeadline(startedAt)};
}
export async function captureAuthorization({paymentIntentId,startedAt,verifiedOffer,clientAccepted,expectedAmountCents,captureAmountCents,now=Date.now()}){
 const {intent,captureBefore}=await inspectAuthorization({paymentIntentId,startedAt,now});
 if(!Number.isSafeInteger(expectedAmountCents)||!Number.isSafeInteger(captureAmountCents)||captureAmountCents<100||captureAmountCents>expectedAmountCents||intent.amount_capturable!==expectedAmountCents||intent.currency!=='eur'||!canCapture({status:intent.status,captureBefore,startedAt,verifiedOffer,clientAccepted,now}))throw Error('Capture blocked by business rules');
 return stripe('/payment_intents/'+encodeURIComponent(paymentIntentId)+'/capture',{amount_to_capture:String(captureAmountCents)},'POST','meca-capture-'+paymentIntentId+'-'+captureAmountCents);
}
export async function cancelAuthorization({paymentIntentId}){
 const intent=await retrieveAuthorization(paymentIntentId);
 if(intent.status==='canceled')return intent;
 if(intent.status!=='requires_capture'&&intent.status!=='requires_confirmation'&&intent.status!=='requires_action'&&intent.status!=='requires_payment_method')throw Error('Authorization not cancellable');
 return stripe('/payment_intents/'+encodeURIComponent(paymentIntentId)+'/cancel',{},'POST','meca-cancel-'+paymentIntentId);
}
