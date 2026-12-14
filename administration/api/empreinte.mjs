// Authenticated administration gateway. Stripe and database secrets stay on the public backend.
export const config={maxDuration:60};
const backend='https://xn--mcascope-b1a.fr';
const actions={facture_directe:'admin-facture-directe',list:'admin-list-empreintes',convert:'admin-convert-empreinte',verify:'admin-verify-result',capture:'admin-capture-empreinte',cancel:'admin-cancel-empreinte',request_validation:'admin-request-result-validation',notify:'admin-notify-empreinte',status:'admin-status-empreinte',refund_failed_quote:'admin-fail'};
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'||req.headers.origin!=='https://'+req.headers.host)return res.status(403).json({message:'Accès refusé'});
 const token=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-admin='))?.slice('__Host-admin='.length);
 if(!token)return res.status(403).json({message:'Session administrateur requise'});
 const b=req.body||{},mapped=actions[String(b.action||'')];
 if(!mapped)return res.status(400).json({message:'Action inconnue'});
 if(mapped!=='admin-list-empreintes'&&!(mapped==='admin-facture-directe'&&b.operation==='pending_summary')&&!/^[a-f0-9-]{36}$/i.test(String(b.id||'')))return res.status(400).json({message:'Dossier invalide'});
 try{
  const upstream=await fetch(backend+'/api/unitaire',{method:'POST',headers:{'Content-Type':'application/json','Origin':backend,'Authorization':'Bearer '+decodeURIComponent(token)},body:JSON.stringify({...b,action:mapped}),signal:AbortSignal.timeout(mapped==='admin-facture-directe'?57000:22000)});
  const data=await upstream.json().catch(()=>({message:'Réponse serveur invalide'}));
  return res.status(upstream.status).json(data);
 }catch{return res.status(503).json({message:'Connexion sécurisée à Mécascope indisponible'})}
}
