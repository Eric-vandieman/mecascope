const categories=['message','radar','gazette','offre','rappel','devis','paiement','inscription','feed_comment','feed_reply','paddock'];
const fail=(status,message)=>Object.assign(Error(message),{status});
const endpointOk=s=>{try{const u=new URL(s);return s.length<1900&&u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&(/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com)$/.test(u.hostname)||/\.push\.apple\.com$/.test(u.hostname))}catch{return false}};
export async function prestigePush(s,uid,a,b){
 const db=s.db,own='?owner_id=eq.'+encodeURIComponent(uid);
 if(a==='push-preferences'){const rows=await db('push_preferences',own);return {preferences:Object.fromEntries(categories.map(k=>[k,rows.find(r=>r.category===k)?.enabled??!['feed_comment','feed_reply','paddock'].includes(k)])),publicKey:process.env.MECA_CLIENT_VAPID_PUBLIC||null}}
 if(a==='push-preference'){if(!categories.includes(b.category)||typeof b.enabled!=='boolean')throw fail(400,'Préférence invalide');const existing=await db('push_preferences',own+'&category=eq.'+b.category);if(existing.length)await db('push_preferences',own+'&category=eq.'+b.category,'PATCH',{enabled:b.enabled});else await db('push_preferences','','POST',{owner_id:uid,category:b.category,enabled:b.enabled});return {ok:true}}
 const endpoint=b.subscription?.endpoint||b.endpoint;if(typeof endpoint!=='string'||!endpointOk(endpoint))throw fail(400,'Appareil invalide');
 const path='/rest/v1/meca_client_push_subscriptions',scope='?utilisateur=eq.'+encodeURIComponent(uid)+'&endpoint=eq.'+encodeURIComponent(endpoint)+'&prestige=eq.true';
 if(a==='push-device-status'){const r=await s.request(path+scope+'&actif=eq.true&select=id');if(!r.ok)throw fail(503,'Notifications indisponibles');return {active:(await r.json()).length>0}}
 if(a==='push-device-off'){const r=await s.request(path+scope,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({actif:false})});if(!r.ok)throw fail(503,'Désactivation impossible');return {active:false}}
 if(a==='push-device-on'){const k=b.subscription?.keys||{};if(!/^[A-Za-z0-9_-]{50,200}$/.test(k.p256dh||'')||!/^[A-Za-z0-9_-]{12,200}$/.test(k.auth||''))throw fail(400,'Clés invalides');const r=await s.request(path+'?on_conflict=endpoint',{method:'POST',headers:{'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({utilisateur:uid,endpoint,p256dh:k.p256dh,auth_secret:k.auth,actif:true,prestige:true,actualise_le:new Date().toISOString()})});if(!r.ok)throw fail(503,'Activation impossible');return {active:true}}
 throw fail(400,'Action inconnue');
}
