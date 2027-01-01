// Profil visible uniquement au sein du Cercle ; aucun numéro d'adhérent ni document privé.
const categories={discussion:'Discussion',photo:'Photo',vehicle:'Véhicule',entraide:'Entraide'};
const date=(v,options={month:'long',year:'numeric'})=>{const d=new Date(v);return Number.isFinite(d.getTime())?d.toLocaleDateString('fr-FR',options):''};
const plural=(n,s,p)=>n+' '+(n===1?s:p);
const rankLabels={classic:'Membre classique',black:'Membre Black',gold:'Membre Gold',vip:'Membre VIP',signature:'Membre Signature',president:'Président MS Prestige'};
const rankInfo={classic:'Adhésion au Cercle',black:'Carte Privilège Black',gold:'Carte Privilège Gold',vip:'Carte Privilège VIP',signature:'Statut Signature actif',president:'Fondateur et président du Cercle'};
export function profileDistinctions(m,cars,awards){
 const result=[],rank=m.president?'president':Object.hasOwn(rankLabels,m.avatarTier)?m.avatarTier:'classic';
 if(m.founder===true||m.president===true)result.push({key:'founder',label:'Membre fondateur',sub:m.president?'Créateur du Cercle':'Premiers membres du Cercle',tone:'founder',mark:'F'});
 if(m.ambassador===true)result.push({key:'ambassador',label:'Ambassadeur du Cercle',sub:'Distinction honorifique',tone:'ambassador',mark:'A'});
 if(m.personality===true)result.push({key:'personality',label:'Personnalité du Cercle',sub:'Distinction honorifique',tone:'personality',mark:'P'});
 const tier=m.membershipTier||rank,base=['black','gold','vip'].find(t=>tier===t||tier===t+'_founder')||'classic';
 if(rank==='signature'&&base!=='classic')result.push({key:base,label:m.membershipLabel||rankLabels[base],sub:rankInfo[base],tone:base,icon:base});
 result.push({key:rank,label:rank==='president'||rank==='signature'?rankLabels[rank]:m.membershipLabel||rankLabels[rank],sub:rankInfo[rank],tone:rank,icon:rank});
 if(m.admitted&&!m.president)result.push({key:'admitted',label:'Admission validée',sub:'Membre admis par le Président',tone:'admitted',icon:'classic'});
 const verified=cars.filter(c=>c.ownershipVerified===true).length,passports=cars.filter(c=>c.passport?.verified===true).length;
 if(verified)result.push({key:'ownership',label:'Propriété vérifiée',sub:plural(verified,'véhicule','véhicules'),tone:'ownership',icon:'classic'});
 if(passports)result.push({key:'passport',label:'Passeport Mécascope vérifié',sub:plural(passports,'véhicule labellisé','véhicules labellisés'),tone:'passport',mark:'✓'});
 if(awards.length)result.push({key:'champion',label:'Champion du Paddock',sub:plural(awards.length,'titre','titres')+' · '+date(awards[0].month),tone:'champion',mark:'★'});
 return result;
}
export async function renderPublicMemberProfile({root,state,id,call,el,btn,note,memberAvatar,appendRole,badgeIcon,saleBadge,carTitle,carImages,showroomInfo,api,onBack,backLabel='← Retour au Fil du Cercle',onGarage,onCar,onPost,onEdit}){
 const page=el('section',undefined,'mp-page'),bar=el('div',undefined,'mp-toolbar'),back=btn(backLabel,onBack),title=el('span','Profil du Cercle','mp-toolbar-title'),content=el('div',undefined,'mp-content');bar.append(back,title);page.append(bar,content);root.append(page);content.append(note('Chargement du profil…'));
 try{
  const [data,garage]=await Promise.all([call('feed-member-profile',undefined,{id}),call('garages',undefined,{id}).catch(()=>({cars:[],unavailable:true}))]);if(!page.isConnected)return;
  const m=data.member;if(!m)throw Error('Profil indisponible.');const cars=(garage.cars||[]).filter(car=>car.member===id),awards=data.awards||[],posts=data.posts||[],own=id===state.member?.user_id||id===state.member?.id;
  page.dataset.rank=m.president?'president':['classic','black','gold','vip','signature'].includes(m.avatarTier)?m.avatarTier:'classic';
  const heading=document.getElementById('club-title');if(heading)heading.textContent='Profil de '+m.pseudo;
  const hero=el('section',undefined,'mp-hero'),who=el('div',undefined,'mp-who'),photo=memberAvatar(m,'mp-avatar account-avatar'),identity=el('div',undefined,'mp-identity'),rank=el('div',undefined,'mp-rank');
  const name=el('h2',m.pseudo),since=date(m.memberSince);
  const mark=el('img',undefined,'mp-brand');mark.src='assets/garage-ms-logo.webp';mark.alt='MS Prestige — Le cercle automobile privé';
  identity.append(name);appendRole(rank,{...m,founder:false});identity.append(rank);if(since)identity.append(el('p','Membre depuis '+since,'mp-since'));who.append(photo,identity);
  const summary=el('div',undefined,'mp-hero-summary'),stat=(value,label)=>{const a=el('div',undefined,'mp-stat');a.append(el('strong',value),el('span',label));return a};
  summary.append(stat(garage.unavailable?'—':String(cars.length),'Véhicules au garage'),stat(String(posts.length),'Publications récentes'),stat(String(awards.length),'Titres du Paddock'));
  const heroBody=el('div',undefined,'mp-hero-body');heroBody.append(who,summary);hero.append(mark,heroBody);
  const about=el('section',undefined,'mp-about'),aboutHeader=el('h3','À propos'),bio=el('p',m.bio||'Ce membre n’a pas encore ajouté de présentation.','mp-bio');about.append(aboutHeader,bio);if(own)about.append(btn('Modifier ma présentation',onEdit));
  const distinction=el('section',undefined,'mp-distinctions'),distHeader=el('header',undefined,'mp-section-head');distHeader.append(el('h3','Distinctions & labels'));distinction.append(distHeader);const badges=el('div',undefined,'mp-badges');
  for(const item of profileDistinctions(m,cars,awards)){
   const b=el('article',undefined,'mp-earned '+item.tone),medal=el('div',undefined,'mp-medal'),face=el('div',undefined,'mp-medal-face'),copy=el('div',undefined,'mp-earned-copy');medal.setAttribute('aria-hidden','true');
   // The original membership pictograms are reused; the honorary awards have their own medallions.
   const symbol=item.icon&&badgeIcon?badgeIcon(item.icon):el('span',item.mark||'◆','mp-medal-symbol');
   face.append(symbol);medal.append(face);copy.append(el('strong',item.label),el('small',item.sub));b.append(medal,copy);badges.append(b);
  }
  distinction.append(badges);if(awards.length){const palmares=el('details',undefined,'mp-palmares');palmares.append(el('summary','Palmarès du Paddock'));const list=el('ul');for(const award of awards){list.append(el('li',date(award.month)+' · '+Number(award.points||0)+' points'))}palmares.append(list);distinction.append(palmares)}
  const info=el('div',undefined,'mp-info-grid');info.append(distinction,about);
  const collection=el('section',undefined,'mp-collection'),collectionHead=el('header',undefined,'mp-section-head'),collectionText=el('div');collectionText.append(el('h3',own?'Mon garage':'Son garage'),el('p',garage.unavailable?'Garage momentanément indisponible.':plural(cars.length,'véhicule présenté au Cercle','véhicules présentés au Cercle')));collectionHead.append(collectionText,btn('Découvrir le garage',onGarage,true));collection.append(collectionHead);
  const carGrid=el('div',undefined,'mp-car-grid');for(const car of cars){const tile=el('article',undefined,'mp-car'),cover=el('button',undefined,'mp-car-cover'),src=carImages(car)[0],carName=carTitle(car);cover.type='button';cover.setAttribute('aria-label','Présenter '+carName);cover.onclick=()=>onCar(car,cars);
   if(src){const img=el('img');img.src=src;img.alt=carName;img.loading='lazy';cover.append(img);cover.append(el('span','Photo du véhicule','mp-photo-caption'))}else{
     cover.append(el('span','Découvrir le showroom','mp-car-empty'));
     if(showroomInfo)showroomInfo(car.id).then(result=>{if(!cover.isConnected||!result.available)return;const img=el('img');img.src=result.staticAsset?'assets/'+result.staticAsset:api+'&action=showroom-image&id='+encodeURIComponent(car.id);img.alt=carName+' — représentation';img.loading='lazy';img.onerror=()=>{cover.replaceChildren(el('span','Découvrir le showroom','mp-car-empty'))};cover.replaceChildren(img,el('span',result.mode==='illustration'?'Représentation du modèle':'Reconstitution IA','mp-photo-caption'));}).catch(()=>{});
   }
   const body=el('div',undefined,'mp-car-body'),tags=el('div',undefined,'mp-car-tags');body.append(el('h4',carName));tags.append(saleBadge(car));if(car.ownershipVerified===true&&!car.declared)tags.append(el('span','Propriété vérifiée','mp-passport'));if(car.passport?.verified===true)tags.append(el('span','✓ Passeport véhicule vérifié','mp-passport'));body.append(tags);
   const specs=el('dl',undefined,'mp-specs');for(const [label,value] of [['Année',car.details?.year],['Kilométrage',car.details?.mileage?String(car.details.mileage)+' km':null],['Motorisation',car.details?.engine],['Puissance',car.details?.power],['Transmission',car.details?.gearbox]]){if(value){const item=el('div');item.append(el('dt',label),el('dd',String(value)));specs.append(item)}}if(specs.children.length)body.append(specs);body.append(btn('Présenter le véhicule',()=>onCar(car,cars),true));tile.append(cover,body);carGrid.append(tile)}
  if(cars.length)collection.append(carGrid);else if(!garage.unavailable)collection.append(note('Aucun véhicule n’est actuellement présenté dans le garage public de ce membre.'));
  const recent=el('section',undefined,'mp-recent'),recentHead=el('header',undefined,'mp-section-head'),copy=el('div');copy.append(el('h3','Carnet des publications'),el('p','Dernières publications · 30 jours · 10 maximum'));recentHead.append(copy);recent.append(recentHead);
  if(!posts.length)recent.append(note('Aucune publication récente.'));
  const journal=el('div',undefined,'mp-journal');for(const post of posts){const row=el('article',undefined,'mp-journal-entry'),details=el('div',undefined,'mp-journal-copy');details.append(el('small',date(post.created_at,{day:'numeric',month:'long',year:'numeric'})+' · '+(categories[post.category]||'Publication'),'mp-post-meta'));if(post.body)details.append(el('p',post.body,'mp-post-text'));else details.append(el('p',categories[post.category]||'Publication'));details.append(btn('Voir la publication',()=>onPost(post.id)));row.append(details);
  if(post.hasImage){const photo=el('button',undefined,'mp-post-photo');photo.type='button';photo.setAttribute('aria-label','Voir la publication et ses photos');photo.onclick=()=>onPost(post.id);const img=el('img');img.src=api+'&action=feed-media&id='+encodeURIComponent(post.id)+'&index=0';img.alt='Photo publiée par '+m.pseudo;img.loading='lazy';photo.append(img);if(post.photoCount>1)photo.append(el('span',plural(post.photoCount,'photo','photos'),'mp-photo-count'));row.append(photo)}journal.append(row)}recent.append(journal);
  content.replaceChildren(hero,info,collection,recent);
 }catch(e){if(page.isConnected)content.replaceChildren(note(e.message||'Profil momentanément indisponible.'),btn('Réessayer',()=>{page.remove();renderPublicMemberProfile(arguments[0])}))}
}
