const validAttempt=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
export const ownerCookie=c=>String(c||'').split(';').some(x=>x.trim()==='__Host-meca-sans-stats=1');

export async function measureAuto(req,stage){
 const attempt=req.body?.tentative_mesure;
 if(ownerCookie(req.headers.cookie)||!validAttempt(attempt))return;
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY,base=process.env.SUPABASE_URL;
 if(!key||!base)return;
 try{
  const response=await fetch(String(base).replace(/\/$/,'')+'/rest/v1/rpc/meca_auto_mesurer_tentative',{
   method:'POST',headers:{apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{}),'Content-Type':'application/json'},
   body:JSON.stringify({p_tentative:attempt,p_etape:stage}),
   signal:AbortSignal.timeout(1800)
  });
  if(!response.ok)console.warn('meca-auto-measurement',response.status);
 }catch{console.warn('meca-auto-measurement-unavailable')}
}
