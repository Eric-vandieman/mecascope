// Optional Tavily search. One basic request, no retries or premium features.
export async function searchTavily(piece){
 const apiKey=process.env.TAVILY_API_KEY;
 if(!apiKey)return {status:'non_configure',sources:[],credits:0};
 const q=[piece.reference_constructeur?'"'+piece.reference_constructeur+'"':'',piece.marque,piece.modele,piece.annee,piece.motorisation,piece.piece].filter(Boolean).join(' ').replace(/\s+/g,' ').slice(0,300)+' achat vente pièce détachée spare part for sale';
 if(!q)return {status:'identification_insuffisante',sources:[],credits:0};
 try{
  const r=await fetch('https://api.tavily.com/search',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},body:JSON.stringify({query:q,search_depth:'basic',auto_parameters:false,topic:'general',max_results:10,include_answer:false,include_raw_content:false,include_images:false,include_usage:true}),signal:AbortSignal.timeout(12000)});
  if(!r.ok)return {status:r.status===401?'cle_invalide':[429,432,433].includes(r.status)?'quota_ou_limite':'erreur_http_'+r.status,sources:[],credits:null};
  const data=await r.json();
  if(!Array.isArray(data.results))return {status:'reponse_invalide',sources:[],credits:null};
  const sources=data.results.flatMap(x=>{
   try{const u=new URL(x.url);if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.'))return [];return [{titre:String(x.title||u.hostname).slice(0,180),url:u.href,extrait:String(x.content||'').slice(0,450),prix_eur:null,comparabilite:'a_verifier',stock_annonce:'non confirme',fournisseur:'Tavily',alerte:'Résultat web : prix, type, compatibilité et stock à confirmer'}]}catch{return []}
  });
  return {status:'ok',sources,credits:Number.isFinite(data.usage?.credits)?data.usage.credits:1};
 }catch{return {status:'erreur',sources:[],credits:null}}
}
