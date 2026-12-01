// Optional official eBay Browse connector. No credentials in source.
const markets=['EBAY_FR','EBAY_DE','EBAY_IT','EBAY_ES','EBAY_GB','EBAY_US'];
const norm=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const read=async(url,options)=>{const r=await fetch(url,{...options,signal:AbortSignal.timeout(7000)});if(!r.ok)throw Error('eBay HTTP '+r.status);return r.json()};
export async function searchEbay(piece){
 const client=process.env.EBAY_CLIENT_ID,secret=process.env.EBAY_CLIENT_SECRET;
 if(!client||!secret)return {status:'non_configure',sources:[]};
 const q=[piece.reference_constructeur||'',piece.marque,piece.reference_constructeur?'':piece.modele,piece.piece].filter(Boolean).join(' ').slice(0,100);
 if(!q)return {status:'identification_insuffisante',sources:[]};
 try{
 const auth=await read('https://api.ebay.com/identity/v1/oauth2/token',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(client+':'+secret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',scope:'https://api.ebay.com/oauth/api_scope'})});
 if(!auth.access_token)throw Error('Jeton absent');
 const target=norm(piece.reference_constructeur);
 const batches=await Promise.allSettled(markets.map(async market=>{
 const headers={Authorization:'Bearer '+auth.access_token,'X-EBAY-C-MARKETPLACE-ID':market};
 const data=await read('https://api.ebay.com/buy/browse/v1/item_summary/search?'+new URLSearchParams({q,limit:'10'}),{headers});
 const list=(data.itemSummaries||[]).filter(x=>!target||norm(x.title).includes(target)).slice(0,2);
 return Promise.all(list.map(async x=>{
 try{
 const d=await read('https://api.ebay.com/buy/browse/v1/item/'+encodeURIComponent(x.itemId),{headers});
 const available=(d.estimatedAvailabilities||[]).some(a=>['IN_STOCK','LIMITED_STOCK'].includes(a.estimatedAvailabilityStatus))&&(!d.itemEndDate||Date.parse(d.itemEndDate)>Date.now());
 const price=d.price?.currency==='EUR'?Number(d.price.value):null;
 if(!d.itemWebUrl||!/^https:\/\//.test(d.itemWebUrl))return null;
 return {titre:d.title||x.title,url:d.itemWebUrl,prix_eur:Number.isFinite(price)?price:null,etat:d.condition||'inconnu',reference_vue:target&&norm(d.title).includes(target)?piece.reference_constructeur:'',type_piece:'Type à vérifier',pays:d.itemLocation?.country||market,comparabilite:'a_verifier',alerte:'Compatibilité à vérifier',fournisseur:'eBay Browse',stock_annonce:available?'disponible selon eBay':'non confirme',stock_verifie_le:new Date().toISOString()};
 }catch{return null}
 }));
 }));
 const sources=batches.flatMap(b=>b.status==='fulfilled'?b.value.filter(Boolean):[]);
 return {status:batches.every(b=>b.status==='rejected')?'erreur':batches.some(b=>b.status==='rejected')?'partiel':'ok',sources};
 }catch{return {status:'erreur',sources:[]}}
}
