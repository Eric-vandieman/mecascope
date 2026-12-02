// Optional SerpApi Google Search connector. Only one request per manual search.
// The API returns web leads, NOT stock, price or fitment confirmation.
export async function searchSerpApi(piece){
 const apiKey=process.env.SERPAPI_API_KEY;
 if(!apiKey)return {status:'non_configure',sources:[],searches:0};
 const part=String(piece.piece||'').trim();
 const brand=String(piece.marque||'').trim(),model=String(piece.modele||'').trim();
 if(!brand||!part)return {status:'identification_insuffisante',sources:[],searches:0};
 // Escape quoted OEM and keep the query bounded; do not use client notes.
 const oem=String(piece.reference_constructeur||'').trim().replace(/["\r\n]/g,'').slice(0,70);
 const q=[oem?'"'+oem+'"':'',brand,model,String(piece.annee||'').trim(),part,'pièce détachée occasion à vendre'].filter(Boolean).join(' ').slice(0,350);
 try{
  const url=new URL('https://serpapi.com/search.json');
  for(const [k,v] of Object.entries({engine:'google',q,hl:'fr',gl:'fr',num:'20',api_key:apiKey,output:'json'}))url.searchParams.set(k,v);
  const r=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(14000)});
  if(!r.ok)return {status:r.status===401||r.status===403?'cle_invalide':r.status===429?'quota_ou_limite':'erreur_http_'+r.status,sources:[],searches:0};
  const data=await r.json();
  if(data.error)return {status:/limit|quota|exhaust|searches left/i.test(String(data.error))?'quota_ou_limite':'erreur_api',sources:[],searches:0};
  if(!Array.isArray(data.organic_results))return {status:'reponse_invalide',sources:[],searches:0};
  const normalize=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const partName=normalize(part);
  const engine=/\b(moteur|motor|engine|motore)\b/.test(partName);
  const partTerms=partName.split(' ').filter(x=>x.length>=4&&!['pour','avec','sans','complet','piece'].includes(x));
  const sources=data.organic_results.flatMap(x=>{
   try{
    const u=new URL(String(x.link||''));if(!['https:','http:'].includes(u.protocol)||!u.hostname.includes('.')||u.username||u.password||/\.pdf$/i.test(u.pathname))return [];
    const title=String(x.title||'').slice(0,190),snippet=String(x.snippet||'').slice(0,480),t=normalize(title),ctx=normalize(title+' '+snippet);
    const brandOk=normalize(brand).split(' ').filter(w=>w.length>=3).every(w=>ctx.includes(w));
    const modelOk=normalize(model).split(' ').filter(w=>w.length>=3).every(w=>ctx.includes(w));
    const partOk=engine?/\b(moteur|motor|engine|motore|motori|komplettmotor)\b/.test(t):partTerms.some(w=>t.includes(w));
    const technical=/\b(fiche technique|huile moteur|engine oil|oil filter|manuel|forum|avis|tutoriel|wikipedia)\b/.test(t);
    const vehicle=/\b(moteur hs|voiture complete|vehicule complet|voiture occasion|vehicle for sale|car for sale)\b/.test(t)||/\/auto\/annonce|\/voiture|\/voitures|\/occasion\/auto/.test(u.pathname.toLowerCase());
    if(!brandOk||!modelOk||!partOk||technical||vehicle)return [];
    return [{titre:title,url:u.href,extrait:snippet,prix_eur:null,reference_vue:'',comparabilite:'a_verifier',stock_annonce:'non confirme',fournisseur:'SerpApi Google',alerte:'Résultat Google : compatibilité, prix et stock à confirmer'}];
   }catch{return []}
  });
  return {status:'ok',sources,searches:1,bruts:data.organic_results.length};
 }catch{return {status:'erreur',sources:[],searches:0}}
}
