import {facebookListingLink} from './admin-search-sources.mjs';

const text=(v,max)=>typeof v==='string'?v.normalize('NFKC').replace(/https?:\/\/\S+|\b[^\s]+@[^\s]+\b|(?:\+\d{2,3}|0)[\s.-]*\d(?:[\s.-]*\d){8,10}\b|\b[A-HJ-NPR-Z0-9]{17}\b/gi,' ')
 .replace(/[^\p{L}\p{N}\s._'-]+/gu,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
const printable=(v,max)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/(?:https?:\/\/|www\.)\S+/gi,'').trim().slice(0,max):'';
const standard=(v)=>String(v||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const gone=/annonce\s+(?:supprim|expir|désactiv)|already sold|no longer available|cette annonce n.est plus disponible/i;

export function facebookFocus(kind,c={}){
 const models=(kind==='vehicle'?c.models:[c.model]);
 const makes=(kind==='vehicle'?c.brands:[c.brand]);
 const labels=[...(Array.isArray(makes)?makes:[]),...(Array.isArray(models)?models:[])].map(v=>text(v,65)).filter(Boolean);
 const part=kind==='part'?text(c.part,85):'';
 const ref=kind==='part'?text(c.ref,45):'';
 const prefs=kind==='vehicle'?[c.seats?text(c.seats,2)+' places':'',text(c.gearbox,40)]:[];
 const query=[...new Set([...labels.slice(0,4),part,ref,...prefs].filter(Boolean))].join(' ').slice(0,230);
 const manual=new URL('https://www.facebook.com/marketplace/search/');
 if(query)manual.searchParams.set('query',query);
 return {query,url:manual.href,modelHints:(Array.isArray(models)?models:[]).map(v=>standard(text(v,65))).filter(Boolean),part,ref};
}

export async function searchAdminFacebook(kind,c,{env=process.env,fetcher=fetch}={}){
 const focus=facebookFocus(kind,c);
 const ready=(statut,pistes=[])=>({statut,url:focus.url,pistes});
 if(!focus.query)return ready('aucun_critere');
 if(!env.TAVILY_API_KEY)return ready('non_configure');
 const france=(c.zone||c.searchZone)!=='monde';
 try{
  const r=await fetcher('https://api.tavily.com/search',{method:'POST',redirect:'error',
   headers:{Authorization:'Bearer '+env.TAVILY_API_KEY,'Content-Type':'application/json'},
   body:JSON.stringify({query:focus.query+' à vendre occasion'+(france?' France':''),search_depth:'basic',
    include_domains:['facebook.com'],max_results:10,include_answer:false,include_raw_content:false,include_images:false}),
   signal:AbortSignal.timeout(8500)});
  if(!r.ok)return ready('indisponible');
  const response=await r.json();
  if(!Array.isArray(response?.results))return ready('indisponible');
  const byLink=new Map();
  for(const entry of response.results.slice(0,12)){
   const url=facebookListingLink(entry?.url);
   const titre=printable(entry?.title,180),snippet=printable(entry?.content,450);
   if(!url||!titre||gone.test(titre+' '+snippet)||byLink.has(url))continue;
   const content=standard(titre+' '+snippet),part=standard(focus.part).split(' ').filter(x=>x.length>3&&!['avec','pour','piece','gauche','droite'].includes(x));
   if(kind==='part'&&part.length&&!part.some(x=>content.includes(x))&&(!focus.ref||!content.replace(/ /g,'').includes(standard(focus.ref).replace(/ /g,''))))continue;
   if(kind==='vehicle'&&focus.modelHints.length&&!focus.modelHints.some(x=>content.includes(x)||content.replace(/ /g,'').includes(x.replace(/ /g,''))))continue;
   byLink.set(url,{url,titre});
   if(byLink.size>=6)break;
  }
  return ready(byLink.size?'ok':'aucune_annonce_publique',[...byLink.values()]);
 }catch{return ready('indisponible')}
}
