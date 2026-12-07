export const config={maxDuration:60};
export default async function handler(req,res){
 res.setHeader('Cache-Control','private,no-store');
 if(req.method!=='POST')return res.status(405).json({message:'Méthode non autorisée'});
 try{if(new URL(req.headers.origin).host!==req.headers.host)return res.status(403).json({message:'Origine non autorisée'})}catch{return res.status(403).json({message:'Origine non autorisée'})}
 const token=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-admin='))?.slice(13)||'';
 if(!token)return res.status(401).json({message:'Connexion administrateur requise'});
 const action=String(req.body?.action||'').slice(0,40);
 if(!['list','search','save-offer','send-offer','message','close','from-dossier','human-link','badge','ack-match','offer-context','prepare-offer','preview-after-payment','preview-sent-offer','ack-contestation','offer-copy','record-decline','track-offer'].includes(action))return res.status(400).json({message:'Action inconnue'});
 const body=req.body||{};
 try{
  const response=await fetch('https://xn--mcascope-b1a.fr/api/particulier-auth?action=passif',{method:'POST',
   headers:{Authorization:'Bearer '+decodeURIComponent(token),'Content-Type':'application/json'},
   body:JSON.stringify(body),signal:AbortSignal.timeout(action==='search'?58000:21000)});
  const data=await response.json().catch(()=>({message:'Réponse de la recherche passive indisponible'}));
  return res.status(response.status).json(data);
 }catch(e){return res.status(503).json({message:'Service clients passifs temporairement indisponible : '+String(e.message||'erreur').slice(0,130)})}
}