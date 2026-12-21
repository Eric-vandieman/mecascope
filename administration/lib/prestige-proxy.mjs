// Fixed first-party upstream. Only the short-lived admin access token crosses origins.
const upstream='https://xn--mcascope-b1a.fr';
export async function prestigeProxy(req,res,fetcher=fetch){
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({message:'Méthode non autorisée'});
 if(req.method==='POST'&&req.headers.origin!=='https://'+req.headers.host)return res.status(403).json({message:'Origine non autorisée'});
 const access=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-admin='));
 if(!access)return res.status(401).json({message:'Session administrateur expirée'});
 const url=new URL('/api/particulier-auth?prestige=manage',upstream);
 for(const key of ['action','id','doc','kind','owner','days'])if(typeof req.query?.[key]==='string')url.searchParams.set(key,req.query[key]);
 try{
  const response=await fetcher(url,{method:req.method,redirect:'error',headers:{Cookie:access,...(req.method==='POST'?{Origin:upstream,'Content-Type':'application/json'}:{})},...(req.method==='POST'?{body:JSON.stringify(req.body||{})}:{}),signal:AbortSignal.timeout(25000)});
  for(const name of ['content-type','content-disposition'])if(response.headers.has(name))res.setHeader(name,response.headers.get(name));
  return res.status(response.status).send(Buffer.from(await response.arrayBuffer()));
 }catch{return res.status(503).json({message:'Service Prestige momentanément indisponible'});}
}
