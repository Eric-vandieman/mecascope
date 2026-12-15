// Public indexed purchase requests only. No scraping behind login.
import {timingSafeEqual} from 'node:crypto';
const norm=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const secret=()=>process.env.MECA_PUSH_DB_SECRET||'';
const same=(a,b)=>{const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length>0&&x.length===y.length&&timingSafeEqual(x,y)};
const rpc=async(name,args,token)=>{
 const r=await fetch(String(process.env.SUPABASE_URL||'').replace(/\/$/,'')+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,...token?{Authorization:'Bearer '+token}:{},'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('Service prospection indisponible (HTTP '+r.status+')');
 return r.json();
};
export function candidate(x,now=Date.now()){
 try{
  const u=new URL(String(x.url||x.link||''));
  if(u.href.length>2000||u.protocol!=='https:'||u.username||u.password||u.port||!u.hostname.includes('.')||/leboncoin|encheres|auction|interencheres|agorastore|reddit\.com/.test(u.hostname))return null;
  if(/facebook\.com$/.test(u.hostname)&&!/\/groups\/[^/]+\/(?:posts|permalink)\/[^/]+/.test(u.pathname))return null;
  if(u.pathname==='/'&&!u.searchParams.has('offre'))return null;
  const title=String(x.title||'').trim().slice(0,200),snippet=String(x.content||x.snippet||'').trim().slice(0,650);
  const t=norm(title+' '+snippet);
  if(!/\b(?:je recherche|je cherche|j[’']?achete|souhaite acheter|recherche a acheter|recherche voiture|recherche vehicule|recherche auto|cherche voiture|cherche vehicule|cherche auto|achat recherche)\b/.test(t))return null;
  if(!/\b(?:voiture|vehicule|auto|automobile|utilitaire|camping.car|4x4|pick.up|suv|berline|break|citadine|porsche|bmw|audi|mercedes|renault|peugeot|citroen|toyota|tesla|volkswagen|ford|fiat|dacia|jeep|honda|mazda|skoda|nissan|volvo|opel|mini|seat|hyundai|kia|suzuki|land rover)\b/.test(t))return null;
  if(/\b(?:enchere|encheres|a vendre|je vends|nous vendons|vente aux|vendu|recherche de piece|piece detachee|moteur nu|offre d'emploi)\b/.test(norm(title))||/\b(?:je vends|nous vendons|vente aux encheres|cherche un emploi|recherche une piece|cherche une piece|piece detachee)\b/.test(t))return null;
  const raw=String(x.published_date||x.date||'');
  let ms=NaN;
  if((/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(raw)&&/(Z|[+-]\d\d:\d\d)$/.test(raw))||/^[A-Za-z]{3},\s+\d{1,2}\s+[A-Za-z]{3}\s+\d{4}\s+\d\d:\d\d:\d\d\s+GMT$/.test(raw))ms=Date.parse(raw);
  const relative=norm(raw).match(/^(?:il y a\s*)?(\d+)\s*(minute[s]?|heure[s]?|min|h)(?:\s*(?:ago))?$/);
  if(relative)ms=now-Number(relative[1])*(/^(h|heure)/.test(relative[2])?3600000:60000);
  if(!Number.isFinite(ms)||ms>now+300000||now-ms>3*3600000)return null;
  u.hash='';for(const k of [...u.searchParams.keys()])if(/^utm_|^(fbclid|gclid|ref|tracking)$/i.test(k))u.searchParams.delete(k);u.searchParams.sort();
  const budgetMatch=(title+' '+snippet).match(/(?:budget\s*(?:max(?:imum)?\.?)?\s*[:=]?\s*)?(\d{1,3}(?:[ .\u202f]\d{3})+|\d{4,6})\s*(?:€|euros?\b)/i);
  const budget=budgetMatch?budgetMatch[1]+' €':null;
  return {url:u.href,title,excerpt:snippet,source:u.hostname.replace(/^www\./,''),indexed_at:new Date(ms).toISOString(),date_evidence:raw.slice(0,100),budget};
 }catch{return null}
}
async function scan(){
 const key=process.env.TAVILY_API_KEY;
 if(!key)throw Error('Tavily non configuré');
 const query='France annonce demande achat automobile "je recherche" OR "je cherche" OR "recherche voiture" OR "recherche véhicule" budget forum groupe public -leboncoin -enchères';
 const r=await fetch('https://api.tavily.com/search',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({query,search_depth:'basic',auto_parameters:false,topic:'general',time_range:'day',include_published_date:true,filter_by_published_date:true,country:'france',max_results:20,include_answer:false,include_raw_content:false,include_images:false}),signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('Tavily HTTP '+r.status);
 const data=await r.json();if(!Array.isArray(data.results))throw Error('Réponse Tavily invalide');
 return [...new Map(data.results.map(x=>candidate(x)).filter(Boolean).map(x=>[x.url,x])).values()];
}
export async function prospecting(req,res,token=null){
 res.setHeader('Cache-Control','private,no-store');
 const b=req.body||{},action=b.action;
 const scheduled=action==='prospecting_cron';
 if(scheduled&&!same(req.headers['x-meca-push-secret'],secret()))return res.status(403).json({message:'Accès refusé'});
 if(!scheduled&&!token)return res.status(401).json({message:'Connexion requise'});
 try{
  if(['touran_watch_list','touran_watch_toggle','touran_watch_status'].includes(action)){
   const operation=action==='touran_watch_list'?'list':action==='touran_watch_toggle'?'toggle':'status';
   const id=operation==='status'?String(b.id||''):null;
   const state=operation==='list'?null:String(b.status||'');
   if(operation==='status'&&(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)||!['new','seen','ignored'].includes(state)))return res.status(400).json({message:'Statut invalide'});
   if(operation==='toggle'&&!['active','paused'].includes(state))return res.status(400).json({message:'État de veille invalide'});
   return res.json(await rpc('meca_touran_watch_admin',{p_action:operation,p_id:id,p_status:state},token));
  }
  if(action==='prospecting_list')return res.json(await rpc('meca_prospecting_admin',{p_action:'list',p_id:null,p_status:null},token));
  if(action==='prospecting_status'){
   if(!/^[a-f0-9-]{36}$/i.test(String(b.id||''))||!['new','contacted','ignored','converted'].includes(b.status))return res.status(400).json({message:'Statut invalide'});
   return res.json(await rpc('meca_prospecting_admin',{p_action:'status',p_id:b.id,p_status:b.status},token));
  }
  if(action!=='prospecting_scan'&&!scheduled)return res.status(400).json({message:'Action inconnue'});
  if(!scheduled)await rpc('meca_prospecting_admin',{p_action:'authorize',p_id:null,p_status:null},token);
  const claim=await rpc('meca_prospecting_worker',{p_secret:secret(),p_action:'claim',p_run:null,p_items:[],p_error:null});
  if(!claim?.run)return res.json({skipped:true,message:'Recherche déjà exécutée récemment ou en cours.'});
  try{
   const items=await scan();
   return res.json(await rpc('meca_prospecting_worker',{p_secret:secret(),p_action:'finish',p_run:claim.run,p_items:items,p_error:null}));
  }catch(e){
   await rpc('meca_prospecting_worker',{p_secret:secret(),p_action:'finish',p_run:claim.run,p_items:[],p_error:String(e.message||'Recherche indisponible').slice(0,200)}).catch(()=>{});
   return res.status(503).json({message:'Recherche indisponible : '+String(e.message).slice(0,100)});
  }
 }catch{return res.status(503).json({message:'Service de prospection indisponible ou accès refusé.'})}
}
