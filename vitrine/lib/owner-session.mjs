// Cross-space access for the verified business owner only. Never infer ownership
// from editable user metadata or an email supplied by the browser.
export const isOwner=u=>u?.id==='09eef6c5-c9c9-4dad-93ba-11b9185cb1a7'&&!!u.email_confirmed_at&&u.email?.toLowerCase()==='vandieman.eric@xn--mcascope-b1a.fr';
export const isParticular=u=>isOwner(u)||u?.user_metadata?.profil==='particulier';
export const isProfessional=u=>isOwner(u)||u?.user_metadata?.profil==='professionnel';
const refreshName='__Host-meca-owner-refresh';
const accessNames=['__Host-mecascope-particulier','__Host-mecascope-professional','__Host-admin'];
const cookie=(name,value,age)=>`${name}=${encodeURIComponent(value||'')}; Path=/; Secure; HttpOnly; SameSite=${name==='__Host-admin'?'Strict':'Lax'}; Max-Age=${age}`;
const read=(req,name)=>{try{return decodeURIComponent(String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||'')}catch{return ''}};
export const hasOwnerSession=req=>!!read(req,refreshName);
export function ownerCookies(session){const age=Math.max(1,Math.min(Number(session.expires_in)||3600,3600));return [...accessNames.map(n=>cookie(n,session.access_token,age)),cookie(refreshName,session.refresh_token,365*86400),cookie('__Host-admin-refresh','',0),cookie('__Host-meca-vehicule-refresh','',0)];}
export function clearOwnerCookies(){return [...accessNames,refreshName,'__Host-admin-refresh','__Host-meca-vehicule-refresh'].map(n=>cookie(n,'',0));}
const pending=new Map();
export async function refreshOwner(req,res){
 const refresh=read(req,refreshName);if(!refresh||refresh.length>4096)return null;
 const base=String(process.env.SUPABASE_URL||'').replace(/\/$/,''),key=process.env.SUPABASE_PUBLISHABLE_KEY;if(!base||!key)return null;
 const headers={apikey:key,'Content-Type':'application/json'};
 // Coalesce simultaneous refreshes in the same instance; Supabase rotates tokens.
 if(!pending.has(refresh))pending.set(refresh,(async()=>{try{
  const r=await fetch(base+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers,body:JSON.stringify({refresh_token:refresh}),signal:AbortSignal.timeout(10000)});if(!r.ok)return null;
  const data=await r.json();if(!data.access_token||!data.refresh_token)return null;
  const v=await fetch(base+'/auth/v1/user',{headers:{...headers,Authorization:'Bearer '+data.access_token},signal:AbortSignal.timeout(10000)});if(!v.ok)return null;
  const user=await v.json();return isOwner(user)?{data,user,token:data.access_token}:null;
 }catch{return null}})().finally(()=>pending.delete(refresh)));
 const result=await pending.get(refresh);if(result)res.setHeader('Set-Cookie',ownerCookies(result.data));return result;
}
// Restore expired short cookies before a protected request on this same host.
export async function restoreOwnerRequest(req,res,name){
 if(read(req,name)||!hasOwnerSession(req))return;
 if(req.method!=='GET'&&!(req.method==='POST'&&req.headers.origin==='https://'+req.headers.host))return;
 const result=await refreshOwner(req,res);if(!result)return;
 const existing=String(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x&&!accessNames.some(n=>x.startsWith(n+'=')));
 req.headers.cookie=[...existing,...accessNames.map(n=>n+'='+encodeURIComponent(result.token))].join('; ');
}
