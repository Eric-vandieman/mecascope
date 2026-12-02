// Passerelle serveur privée entre l'administration et l'API marketing du site public.
// La clé Resend reste exclusivement dans le projet public Mécascope.
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store, max-age=0');
 if(req.method!=='POST')return res.status(405).json({message:'Méthode non autorisée'});
 try{
  if(new URL(String(req.headers.origin||'')).host!==req.headers.host)return res.status(403).json({message:'Origine refusée'});
 }catch{return res.status(403).json({message:'Origine refusée'})}
 const token=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-admin='))?.slice(13);
 if(!token)return res.status(401).json({message:'Session administrateur requise'});
 const allowed=new Set(['overview','create_draft','send']);
 const body=req.body||{};
 if(!allowed.has(body.action))return res.status(400).json({message:'Action inconnue'});
 try{
  const result=await fetch('https://xn--mcascope-b1a.fr/api/unitaire',{
   method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({...body,action:'admin-marketing',operation:body.action}),signal:AbortSignal.timeout(45000)});
  const data=await result.json().catch(()=>({message:'Réponse du service marketing indisponible'}));
  return res.status(result.status).json(data);
 }catch(e){return res.status(503).json({message:'Connexion au service marketing indisponible.'})}
}