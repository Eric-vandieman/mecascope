export const categories={member:'Nouveau membre',founder:'Membre fondateur',vehicle:'Nouveau véhicule',garage:'Garage enrichi',purchase:'Achat via Mécascope',sale:'Vente via Mécascope',member_sale:'Vente entre membres',offmarket_sale:'Vente Off Market',passport:'Passeport Vérifié',research:'Recherche automobile réussie',parts:'Recherche de pièce rare réussie',market:'Marché Prestige',exclusive:'Exclusivité Off Market',partner:'Nouveau partenaire',directory:'Entreprise vérifiée',champion:'Vainqueur mensuel du Paddock',weekly_car:'Voiture de la semaine'};
const idOK=x=>typeof x==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
const fail=(status,message)=>Object.assign(Error(message),{status});
const clean=(s,mask)=>typeof s==='string'?mask(s).replace(/[\r\n\u0000-\u001f]/g,' ').slice(0,80).trim():'';
export function message(e,mask=x=>x){
 const alias=clean(e.pseudo,mask),who=alias||'Un membre du cercle',car=[clean(e.brand,mask),clean(e.model,mask)].filter(Boolean).join(' '),vehicle=car||'un véhicule';
 switch(e.kind){case 'member':return alias?`Bienvenue à ${alias}, nouveau membre du cercle`:'Bienvenue à un nouveau membre du cercle';case 'founder':return `${who} rejoint les membres fondateurs`;case 'vehicle':return `${who} vient d’ajouter ${vehicle} à son garage`;case 'garage':return `${who} enrichit son garage avec ${vehicle}`;case 'purchase':return `${who} vient d’acquérir un véhicule via MS Prestige`;case 'sale':return `${who} vient de vendre un véhicule via MS Prestige`;case 'member_sale':return 'Un véhicule vient de changer de propriétaire entre deux membres du cercle';case 'offmarket_sale':return 'Un véhicule vient d’être vendu via le réseau Off Market';case 'passport':return `${who} a obtenu le Passeport Vérifié${car?' de son véhicule '+car:' de son véhicule'}`;case 'research':return 'Une mission de recherche automobile vient d’aboutir';case 'parts':return 'Une mission de recherche de pièce rare vient d’aboutir';case 'market':return `${car||'Un véhicule d’exception'} rejoint le Marché Prestige`;case 'exclusive':return 'Une nouvelle exclusivité est disponible en Off Market';case 'partner':return 'Un nouveau partenaire rejoint MS Prestige';case 'directory':return 'Une nouvelle entreprise vérifiée rejoint l’Annuaire du cercle';case 'champion':return `${who} remporte le classement mensuel du Paddock`;case 'weekly_car':return car?`${car} est élue voiture de la semaine`:'Un véhicule du cercle est élu voiture de la semaine';default:return null;}
}
const elId=id=>'?id=eq.'+encodeURIComponent(id);
export async function tickerMember(db,uid,approved,prelaunch,a,method,b,mask){
 if(!approved)throw fail(403,'Réservé aux membres validés.');
 if(a==='ticker-preference'){if(method==='GET'){const [r]=await db('ticker_preferences','?owner_id=eq.'+uid);return {allowed:r?.allowed===true};}if(method!=='POST'||typeof b.allowed!=='boolean')throw fail(400,'Choix invalide.');const [r]=await db('ticker_preferences','?owner_id=eq.'+uid);if(r)await db('ticker_preferences','?owner_id=eq.'+uid,'PATCH',{allowed:b.allowed});else await db('ticker_preferences','','POST',{owner_id:uid,allowed:b.allowed});return {allowed:b.allowed};}
 if(a!=='ticker-live'||method!=='GET'||prelaunch)throw fail(403,'Flux réservé aux membres après le lancement.');
 await db('rpc/meca_prestige_ticker_weekly','','POST',{});
 const rows=await db('rpc/meca_prestige_ticker_snapshot','','POST',{});return {events:rows.filter(e=>Object.hasOwn(categories,e.kind)).map(e=>({id:e.id,kind:e.kind,created_at:e.created_at,text:message(e,mask),...(['member','founder','vehicle','garage','purchase','sale','passport','champion'].includes(e.kind)&&e.pseudo&&e.member_id?{member_id:e.member_id,pseudo:clean(e.pseudo,mask)}:{})}))};
}
export async function tickerAdmin(db,a,method,b){
 if(a==='ticker-admin'&&method==='GET'){const [settings,events]=await Promise.all([db('ticker_categories','?order=kind'),db('ticker_events','?select=id,kind,created_at,hidden&order=id.desc&limit=100')]);return {settings,events};}
 if(method!=='POST')throw fail(405,'Méthode invalide.');
 if(a==='ticker-category'&&Object.hasOwn(categories,b.kind)&&typeof b.enabled==='boolean'){await db('ticker_categories','?kind=eq.'+b.kind,'PATCH',{enabled:b.enabled});return {ok:true};}
 if(a==='ticker-hide'&&Number.isSafeInteger(b.id)&&b.id>0&&typeof b.hidden==='boolean'){await db('ticker_events',elId(b.id),'PATCH',{hidden:b.hidden});return {ok:true};}
 // The site has no confirmed transfer/transaction entity. The president explicitly confirms the actual outcome against an existing completed dossier, never against a quote or a payment alone.
 if(a==='ticker-outcome'&&b.confirm===true&&idOK(b.id)&&['purchase','sale','member_sale','offmarket_sale','research','parts'].includes(b.kind)){
  const [q]=await db('concierge',elId(b.id)),[w]=await db('work',elId(b.id));if(!q||w?.stage!=='done')throw fail(400,'La mission doit être terminée.');
  const allowed=q.service_key==='acquisition'?['purchase','research']:q.service_key==='sale'?['sale','member_sale','offmarket_sale']:q.service_key==='parts'?['parts']:[];if(!allowed.includes(b.kind))throw fail(400,'Le résultat ne correspond pas au dossier.');
  const [m]=await db('members','?user_id=eq.'+q.owner_id+'&status=eq.approved');if(!m)throw fail(400,'Membre validé requis.');if(['sale','member_sale','offmarket_sale'].includes(b.kind)){const previous=await db('ticker_events','?source_key=eq.'+q.id+'&kind=in.(sale,member_sale,offmarket_sale)');if(previous.length&&previous[0].kind!==b.kind)throw fail(409,'Une autre catégorie de vente est déjà enregistrée.');}
  await db('rpc/meca_prestige_ticker_add','','POST',{p_kind:b.kind,p_source:q.id,p_owner:q.owner_id,p_car:null});return {ok:true};
 }
 throw fail(400,'Action inconnue.');
}
