// Profil visible uniquement au sein du Cercle ; aucun numéro d'adhérent ni document privé.
const categories={discussion:'Discussion',photo:'Photo',vehicle:'Véhicule',entraide:'Entraide'};
const date=(v,options={month:'long',year:'numeric'})=>{const d=new Date(v);return Number.isFinite(d.getTime())?d.toLocaleDateString('fr-FR',options):''};
const plural=(n,s,p)=>n+' '+(n===1?s:p);
export async function renderPublicMemberProfile({root,state,id,call,el,btn,note,memberAvatar,appendRole,saleBadge,carTitle,carImages,api,onBack,backLabel='← Retour au Fil du Cercle',onGarage,onCar,onPost,onEdit}){
 const page=el('section',undefined,'mp-page'),bar=el('div',undefined,'mp-toolbar'),back=btn(backLabel,onBack),title=el('span','Profil du Cercle','mp-toolbar-title'),content=el('div',undefined,'mp-content');bar.append(back,title);page.append(bar,content);root.append(page);content.append(note('Chargement du profil…'));
 try{
  const [data,garage]=await Promise.all([call('feed-member-profile',undefined,{id}),call('garages',undefined,{id}).catch(()=>({cars:[],unavailable:true}))]);if(!page.isConnected)return;
  const m=data.member;if(!m)throw Error('Profil indisponible.');const cars=(garage.cars||[]).filter(car=>car.member===id),awards=data.awards||[],posts=data.posts||[],verifiedCars=cars.filter(car=>car.passport?.verified===true),own=id===state.member?.user_id||id===state.member?.id;
  page.dataset.rank=m.president?'president':['classic','black','gold','vip','signature'].includes(m.avatarTier)?m.avatarTier:'classic';
  const heading=document.getElementById('club-title');if(heading)heading.textContent='Profil de '+m.pseudo;
  const hero=el('section',undefined,'mp-hero'),who=el('div',undefined,'mp-who'),photo=memberAvatar(m,'mp-avatar account-avatar'),identity=el('div',undefined,'mp-identity'),rank=el('div',undefined,'mp-rank');appendRole(rank,m);
  const name=el('h2',m.pseudo),since=date(m.memberSince);identity.append(el('span','MS PRESTIGE','mp-eyebrow'),name,rank);if(since)identity.append(el('p','Membre depuis '+since,'mp-since'));who.append(photo,identity);
  const summary=el('div',undefined,'mp-hero-summary'),stat=(value,label)=>{const a=el('div',undefined,'mp-stat');a.append(el('strong',value),el('span',label));return a};
  summary.append(stat(garage.unavailable?'—':String(cars.length),'Véhicules présentés'),stat(String(posts.length),'Publications récentes'),stat(String(awards.length),'Titres du Paddock'));
  hero.append(who,summary);
  const about=el('section',undefined,'mp-about'),aboutHeader=el('h3','À propos'),bio=el('p',m.bio||'Ce membre n’a pas encore ajouté de présentation.','mp-bio');about.append(aboutHeader,bio);if(own)about.append(btn('Modifier ma présentation',onEdit));
  const distinction=el('section',undefined,'mp-distinctions');distinction.append(el('h3','Distinctions & labels'));const badges=el('div',undefined,'mp-badges');
  function earned(symbol,label,description,tone){const b=el('article',undefined,'mp-earned '+tone),icon=el('span',symbol,'mp-medal'),copy=el('div');icon.setAttribute('aria-hidden','true');copy.append(el('strong',label),el('small',description));b.append(icon,copy);badges.append(b)}
  if(m.admitted)earned('✓','Membre admis','Admission validée par le Président','verified');
  if(m.founder)earned('◆','Membre fondateur','Membre des premières adhésions fondatrices','founder');
  if(verifiedCars.length)earned('✓',plural(verifiedCars.length,'passeport véhicule vérifié','passeports véhicules vérifiés'),'Véhicules du garage présentés avec ce label','passport');
  if(awards.length)earned('★',plural(awards.length,'titre du Paddock','titres du Paddock'),'Dernier titre : '+date(awards[0].month),'champion');
  if(!badges.children.length)badges.append(el('p','Aucune distinction à afficher.'));
  distinction.append(badges);if(awards.length){const palmares=el('details',undefined,'mp-palmares');palmares.append(el('summary','Palmarès du Paddock'));const list=el('ul');for(const award of awards){list.append(el('li',date(award.month)+' · '+Number(award.points||0)+' points'))}palmares.append(list);distinction.append(palmares)}
  const info=el('div',undefined,'mp-info-grid');info.append(about,distinction);
  const collection=el('section',undefined,'mp-collection'),collectionHead=el('header',undefined,'mp-section-head'),collectionText=el('div');collectionText.append(el('h3','Son garage'),el('p',garage.unavailable?'Garage momentanément indisponible.':plural(cars.length,'véhicule présenté au Cercle','véhicules présentés au Cercle')));collectionHead.append(collectionText,btn('Découvrir le garage',onGarage,true));collection.append(collectionHead);
  const carGrid=el('div',undefined,'mp-car-grid');for(const car of cars){const tile=el('article',undefined,'mp-car'),cover=el('button',undefined,'mp-car-cover'),src=carImages(car)[0],carName=carTitle(car);cover.type='button';cover.setAttribute('aria-label','Présenter '+carName);cover.onclick=()=>onCar(car,cars);
   if(src){const img=el('img');img.src=src;img.alt=carName;img.loading='lazy';cover.append(img)}else cover.append(el('span','Vue non publiée','mp-car-empty'));
   const body=el('div',undefined,'mp-car-body'),tags=el('div',undefined,'mp-car-tags');body.append(el('h4',carName));tags.append(saleBadge(car));if(car.passport?.verified===true)tags.append(el('span','✓ Passeport véhicule vérifié','mp-passport'));body.append(tags);
   const specs=el('dl',undefined,'mp-specs');for(const [label,value] of [['Année',car.details?.year],['Kilométrage',car.details?.mileage?String(car.details.mileage)+' km':null],['Motorisation',car.details?.engine],['Puissance',car.details?.power],['Transmission',car.details?.gearbox]]){if(value){const item=el('div');item.append(el('dt',label),el('dd',String(value)));specs.append(item)}}if(specs.children.length)body.append(specs);body.append(btn('Présenter le véhicule',()=>onCar(car,cars),true));tile.append(cover,body);carGrid.append(tile)}
  if(cars.length)collection.append(carGrid);else if(!garage.unavailable)collection.append(note('Aucun véhicule n’est actuellement présenté dans le garage public de ce membre.'));
  const recent=el('section',undefined,'mp-recent'),recentHead=el('header',undefined,'mp-section-head'),copy=el('div');copy.append(el('h3','Carnet des publications'),el('p','Dernières publications · 30 jours · 10 maximum'));recentHead.append(copy);recent.append(recentHead);
  if(!posts.length)recent.append(note('Aucune publication récente.'));
  const journal=el('div',undefined,'mp-journal');for(const post of posts){const row=el('article',undefined,'mp-journal-entry'),details=el('div',undefined,'mp-journal-copy');details.append(el('small',date(post.created_at,{day:'numeric',month:'long',year:'numeric'})+' · '+(categories[post.category]||'Publication'),'mp-post-meta'));if(post.body)details.append(el('p',post.body,'mp-post-text'));else details.append(el('p',categories[post.category]||'Publication'));details.append(btn('Voir la publication',()=>onPost(post.id)));row.append(details);
  if(post.hasImage){const photo=el('button',undefined,'mp-post-photo');photo.type='button';photo.setAttribute('aria-label','Voir la publication et ses photos');photo.onclick=()=>onPost(post.id);const img=el('img');img.src=api+'&action=feed-media&id='+encodeURIComponent(post.id)+'&index=0';img.alt='Photo publiée par '+m.pseudo;img.loading='lazy';photo.append(img);if(post.photoCount>1)photo.append(el('span',plural(post.photoCount,'photo','photos'),'mp-photo-count'));row.append(photo)}journal.append(row)}recent.append(journal);
  content.replaceChildren(hero,info,collection,recent);
 }catch(e){if(page.isConnected)content.replaceChildren(note(e.message||'Profil momentanément indisponible.'),btn('Réessayer',()=>{page.remove();renderPublicMemberProfile(arguments[0])}))}
}
