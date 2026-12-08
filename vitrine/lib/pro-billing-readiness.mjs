const plans={pro5:{env:'STRIPE_PRICE_PRO5',amount:24900},pro10:{env:'STRIPE_PRICE_PRO10',amount:39900}};
export const isProPlan=plan=>Object.hasOwn(plans,plan);
export const proPrice=plan=>isProPlan(plan)?process.env[plans[plan].env]:undefined;
const enabled=()=>process.env.MECASCOPE_PRO2_PAYMENTS_ENABLED==='true'&&process.env.MECASCOPE_ENABLE_LIVE_BILLING==='true'&&
 /^((sk|rk)_live_)/.test(process.env.STRIPE_SECRET_KEY||'')&&
 !!process.env.STRIPE_WEBHOOK_SECRET&&!!process.env.SUPABASE_SERVICE_ROLE_KEY&&
 !!process.env.SUPABASE_URL&&!!process.env.SUPABASE_PUBLISHABLE_KEY;
export async function inspectProBilling(requested){
 if(!enabled())return {database:false,stripe:false};
 const stripeHeaders={Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY};
 const db=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const dbHeaders={apikey:db,...(db.startsWith('eyJ')?{Authorization:'Bearer '+db}:{})};
 const stripeGet=async path=>{
  try{const r=await fetch('https://api.stripe.com/v1/'+path,{headers:stripeHeaders,signal:AbortSignal.timeout(7000)});
   return r.ok?{ok:true,data:await r.json()}:{ok:false};}catch{return {ok:false};}
 };
 const checks=requested&&isProPlan(requested)?[requested]:['pro5','pro10'];
 const storage=async()=>{
  try{return (await fetch(process.env.SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/meca_stripe_abonnements?select=stripe_subscription_id&limit=0',{headers:dbHeaders,signal:AbortSignal.timeout(7000)})).ok;}
  catch{return false;}
 };
 const [subscriptions,database,...offers]=await Promise.all([
  stripeGet('subscriptions?limit=1'),storage(),...checks.map(async plan=>{
   const price=proPrice(plan);
   if(!price)return false;
   const r=await stripeGet('prices/'+encodeURIComponent(price)),p=r.data;
   return r.ok&&p?.active===true&&p.livemode===true&&p.currency==='eur'&&p.unit_amount===plans[plan].amount&&p.recurring?.interval==='month'&&(p.recurring?.interval_count??1)===1;
  })
 ]);
 return {database,stripe:subscriptions.ok&&offers.every(Boolean)};
}
