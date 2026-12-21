// Isolated preview of a verified founding member. No real membership mutation.
export const opening=Date.parse('2027-01-01T00:00:00+01:00');
export const accessible=Object.freeze(['home','collection','recherches','concierge','privilege','marche','demandes','account']);
export const locked=key=>!accessible.includes(key);
export const previewURL=admin=>'espace.html?preview=approved&prelaunch=1'+(admin?'&returnAdmin=1':'');
export function countdown(now=Date.now()){const s=Math.max(0,Math.floor((opening-now)/1000));return [Math.floor(s/86400),Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60]}
export function sample(){return {member:{id:'preview-verified',user_id:'preview-verified',pseudo:'Camille Prestige',full_name:'Camille Dupont',city:'Le Mans',interests:'Automobiles de prestige',status:'approved',president:false,avatarTier:'classic',roleLabel:'Membre classique',admission_car_id:'preview-car'},user:{accountName:'Camille Dupont'},profile:{address:{country:'France'},buyer:false,favorites:[]},cars:[{id:'preview-car',status:'approved',intent:'collection',details:{brand:'Porsche',model:'911',version:'Carrera S',year:'2021',mileage:'28000',gearbox:'PDK',exterior:'Gris',description:'Véhicule fictif de démonstration'}}],files:[],searches:[],concierge:[],interests:[],monthly:null,founderCounts:{black:0,gold:0,vip:0},vipPlaces:0,vipStandardPlaces:0,newsletter:false,billingEnabled:false}}
export async function authorize(returnAdmin,fetcher=fetch){
 const api='/api/particulier-auth?prestige='+(returnAdmin?'member-admin':'member'),get=action=>fetcher(api+'&action='+action,{credentials:'same-origin',cache:'no-store'});
 const response=await get('home');if(!response.ok)throw Error('Reconnectez-vous à votre compte président pour accéder à cet aperçu.');
 const {member}=await response.json();if(member?.status!=='approved'||member.president!==true)throw Error('Cet aperçu est réservé au président de Mécascope Prestige.');
 try{const r=await get('membership-prices');if(r.ok)return (await r.json()).prices||null}catch{}return null;
}
export function localCall(s,prices,action='home',data){
 const ok={ok:true},id=()=> 'preview-'+Math.random().toString(36).slice(2),put=(list,value)=>{const i=list.findIndex(x=>x.id===value.id);if(i>=0)list[i]=value;else list.push(value)};
 switch(action){
 case 'home':return s;
 case 'profile-save':s.profile={...s.profile,address:data.address,buyer:!!data.buyer};return ok;
 case 'member-profile-save':Object.assign(s.member,{pseudo:data.pseudo,city:data.city,interests:data.interests});return ok;
 case 'car-save':{const carId=data.id||id();put(s.cars,{id:carId,status:'draft',intent:data.intent,details:data.details});return {ok:true,carId}}
 case 'car-intent':{const c=s.cars.find(c=>c.id===data.id);if(c){c.intent=data.intent;Object.assign(c.details,data.details||{})}return ok}
 case 'car-withdraw':s.cars=s.cars.filter(c=>c.id!==data.id);return ok;
 case 'search-save':{const key=data.id||id();put(s.searches,{id:key,status:'draft',details:data.details});return {ok:true,id:key}}
 case 'search-withdraw':s.searches=s.searches.filter(c=>c.id!==data.id);return ok;
 case 'dream-info':case 'dream-generate':return {available:false,status:'not_requested'};
 case 'market':return {cars:[],searches:[],members:[],gallery:[],external:[]};
 case 'membership-prices':if(prices)return {prices};throw Error('Tarifs membres indisponibles pour cet aperçu.');
 case 'billing-methods':return {methods:[],cards:[]};
 case 'feed-community-preferences':return {showReactions:false,guidesEnabled:false,seen:[]};
 case 'feed-community-save':case 'feed-guide-seen':case 'push-preference':case 'audience-preference':return ok;case 'analytics-preference':return {allowed:false};
 case 'push-preferences':return {preferences:{},publicKey:null};
 case 'feed-notifications':return {notifications:[],unread:0};
 case 'phone-count':return {unread:0,operator:0};
 case 'phone-inbox':return {messages:[],members:[],radar:[],requests:[]};
 case 'phone-read':return ok;
 case 'newsletter-preference':s.newsletter=!!data.subscribe;return ok;
 case 'vehicle-social':return {reactions:[],comments:[],videos:[]};
 case 'vehicle-videos':return {videos:[]};
 case 'showroom-info':return {available:false};
 default:throw Error('Mode aperçu : aucune action réelle n’est effectuée. Cette action est uniquement simulable ou disponible après ouverture.');
 }}
export function welcome(root,{el,btn,navigate,navItems}){
 const section=el('section',undefined,'approved-preview-hero'),copy=el('div');copy.append(el('span','✓ Dossier validé','approved-preview-valid'),el('h2','Bienvenue dans votre Cercle.'),el('p','Votre dossier a été accepté. Vous faites désormais partie des premiers membres de Mécascope Prestige.'),el('p','Préparez votre espace personnel avant l’ouverture officielle du 1er janvier 2027 à minuit, heure de Paris.'));
 const clock=el('div',undefined,'approved-preview-clock'),cells=['Jours','Heures','Minutes','Secondes'].map(label=>{const box=el('div'),n=el('strong','00');box.append(n,el('small',label));clock.append(box);return n});const tick=()=>countdown().forEach((n,i)=>cells[i].textContent=String(n).padStart(2,'0'));tick();
 copy.append(clock,btn('Préparer mon garage',()=>navigate('collection'),true),btn('Personnaliser mon profil',()=>navigate('account')));section.append(copy);root.append(section);const timer=setInterval(()=>{if(!section.isConnected){clearInterval(timer);return}tick()},1000);
 const descriptions={collection:'Préparez votre collection personnelle.',account:'Complétez votre profil et vos préférences.',recherches:'Préparez vos futurs projets automobiles.',concierge:'Explorez les prestations et contactez Éric ou Céleda.',privilege:'Consultez les offres réservées aux membres.',marche:'Sélection Prestige accessible ; Off Market à l’ouverture.',demandes:'Retrouvez vos démarches personnelles.'};
 for(const [heading,filter] of [['Accessible dès maintenant',key=>!locked(key)&&key!=='home'],['À découvrir le 1er janvier',locked]]){const p=el('section',undefined,'panel');p.append(el('h2',heading));const grid=el('div',undefined,'approved-preview-grid');for(const [key,icon,title] of navItems.filter(([key])=>filter(key))){const t=el('article',undefined,'tile');t.append(el('span',locked(key)?'🔒 Ouverture le 1er janvier':icon,'approved-preview-lock-label'),el('h3',title));if(descriptions[key])t.append(el('p',descriptions[key]));t.append(btn(locked(key)?'Voir la disponibilité':'Accéder',()=>navigate(key),!locked(key)));grid.append(t)}p.append(grid);root.append(p)}
}
export function lockScreen(root,{el,btn,navigate,title}){const p=el('section',undefined,'panel approved-preview-lock-screen');p.append(el('span','🔒','approved-preview-icon'),el('h2',title),el('h3','Ouverture le 1er janvier 2027'),el('p','Votre dossier est validé. Cet espace sera accessible à l’inauguration du Cercle. Vous pouvez déjà préparer votre profil et votre garage personnel.'),btn('Retour à mon accueil',()=>navigate('home'),true),btn('Mon garage',()=>navigate('collection')));root.append(p)}
export function installStyle(){const style=document.createElement('style');style.textContent=`
.approved-preview-hero{min-height:360px;background:linear-gradient(90deg,#0b0c10ee,#0b0c1077),url('assets/clubhouse-desktop.webp') center/cover;border-radius:12px;padding:clamp(22px,5vw,65px);color:#fff;display:flex;align-items:center;margin-bottom:20px}.approved-preview-hero>div{max-width:760px}.approved-preview-hero h2{color:#fff;font-size:clamp(32px,5vw,62px);margin:14px 0}.approved-preview-hero p{color:#f3eee6;font-size:17px;line-height:1.55}.approved-preview-valid{display:inline-block;background:#214c38;color:#c8f2d5;padding:7px 12px;border-radius:5px;margin-bottom:12px}.approved-preview-hero .button{margin:8px 8px 0 0}.approved-preview-clock{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;max-width:500px;margin:20px 0}.approved-preview-clock div{padding:10px 6px;border:1px solid #ac925e;background:#121318cc;text-align:center;border-radius:5px}.approved-preview-clock strong{display:block;color:#ecd3a2;font-size:clamp(20px,4vw,36px);font-variant-numeric:tabular-nums}.approved-preview-clock small{color:white;font-size:12px}.approved-preview-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:15px}.approved-preview-grid .tile{padding:20px}.approved-preview-grid .tile h3{margin:10px 0}.approved-preview-icon{font-size:28px;color:#c7a86f}.approved-preview-lock-label{font-size:12px;color:#b49b70;font-weight:bold}.approved-preview-lock-screen{text-align:center;padding:clamp(24px,6vw,80px)!important}.approved-preview-lock-screen .button{margin:8px}.approved-preview-nav-lock .side-nav-copy::after{content:' • 01/01';font-size:11px;color:#c3a778}.approved-preview-nav-lock{opacity:.8}.approved-preview .preview-banner{position:sticky;top:0;z-index:9999}.approved-preview .club-topbar{position:relative}
`;document.head.append(style)}
