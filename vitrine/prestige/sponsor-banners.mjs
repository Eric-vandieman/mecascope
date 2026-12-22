// Classic Mécascope service ads keep their original logo; only the Prestige partner invitation uses the club wordmark.
const officialAdvertiser='Mécascope Prestige';
const classicLogo='/logo-horizontal-metallic.webp';
const house={
 accueil:{service:'Recherche de pièces automobiles',title:'La pièce que vous cherchez existe peut-être encore.',description:'Mécascope recherche pour vous les références rares, épuisées ou difficiles à trouver, pour votre automobile de prestige ou de collection.',benefits:[['Pièces introuvables','Origine, anciens stocks et pistes de remplacement.'],['Moteurs et transmissions','Recherche par code moteur, boîte ou référence.'],['Recherche personnalisée','Un interlocuteur pour étudier votre besoin.']],cta:'Rechercher une pièce',href:'/rechercher-une-piece.html',secondary:['Voir les services Mécascope','/'],image:'/fond-accueil-original.webp',photoPosition:'right center'},
 fil:{service:'Recherche de véhicules',title:'Vous rêvez d’une automobile précise ?',description:'Confiez-nous votre projet : modèle, motorisation, options, budget et historique souhaités. Mécascope recherche et sélectionne les véhicules correspondant à vos critères.',benefits:[['Recherche ciblée','France et international selon votre projet.'],['Annonces et historiques','Analyse des annonces, échanges vendeurs et justificatifs disponibles.'],['Accompagnement','Sélection et aide à la négociation selon devis.']],cta:'Rechercher un véhicule',href:'/rechercher-un-vehicule.html',secondary:['Découvrir l’inspection préachat','/inspection-preachat.html'],image:'/prestige/assets/showroom-gt3.webp',photoPosition:'center'},
 paddock:{service:'Répertoire des pièces rares',title:'Les secrets mécaniques de vos automobiles préférées.',description:'Explorez les 1 000 fiches documentaires Mécascope pour identifier une pièce, découvrir son histoire et préparer une recherche de référence rare.',benefits:[['1 000 fiches','Documentation et difficulté estimée de recherche.'],['Moteurs et boîtes','Codes, références et familles mécaniques.'],['Automobiles de collection','Composants de modèles anciens et spécialisés.']],cta:'Explorer les pièces rares',href:'/historique-pieces-rares.html',secondary:['Rechercher une pièce','/rechercher-une-piece.html'],image:'/fond-tarifs-client.webp',photoPosition:'left center'},
 radar:{service:'Mécascope Verdict',title:'Une annonce vous intéresse ? Faites-la analyser.',description:'Avant de vous déplacer ou de vous engager, obtenez un second regard argumenté sur le véhicule que vous avez repéré.',benefits:[['Analyse de l’annonce','Cohérence des caractéristiques et informations.'],['Points de vigilance','Faiblesses mécaniques connues et historique fourni.'],['59 € par annonce','Tarif standard, demande initiale sans paiement.']],cta:'Demander mon Verdict',href:'/conseils-mecaniques.html',secondary:['Rechercher un véhicule','/rechercher-un-vehicule.html'],image:'/prestige/assets/showroom-993.webp',photoPosition:'center'},
 outils:{service:'Conseils et accompagnement mécanique',title:'Prenez les bonnes décisions avant de réparer.',description:'Un devis de garage difficile à comprendre ? Une motorisation à choisir ? Mécascope analyse vos informations à distance et vous aide à poser les bonnes questions.',benefits:[['Devis Clair · 49 €','Décryptage des travaux et pièces facturées.'],['Fiabilité Moteur · 49 €','Points faibles connus et entretien à vérifier.'],['Analyse écrite','Un avis expliqué, à distance et sans abonnement.']],cta:'Découvrir les conseils mécaniques',href:'/conseils-mecaniques.html',secondary:['Consulter les tarifs','/tarifs.html'],image:'/fond-qui-sommes-nous-mecascope.webp',photoPosition:'right center'},
 event:{service:'Inspection de préachat',title:'Avant de prendre le volant, faites examiner le véhicule.',description:'Mécascope se déplace chez le vendeur en France et en Europe pour observer le véhicule, comparer les documents et relever les écarts avec l’annonce.',benefits:[['Visite sur place','État visible, mécanique et documents disponibles.'],['Compte rendu','Constats, photos utiles et points non vérifiés.'],['Dès 349 €','Tarif de départ autour du Mans, devis selon distance.']],cta:'Demander un devis d’inspection',href:'/demande-inspection.html',secondary:['Découvrir les contrôles','/inspection-preachat.html'],image:'/prestige/assets/showroom-demo-vantage.webp',photoPosition:'center'}
};
export const liveSponsorSlots=Object.freeze([...Object.keys(house),'directory-feature']);
// Approved campaigns can be configured independently by placement. An empty or expired
// campaign automatically gives way to the house creative. Dates use ISO 8601.
// directory-feature uses {approved:true,company,website,startsAt,endsAt}; the directory resolves it only against a currently verified, published company.
export const approvedCampaigns={};
export function configureCampaigns(data={}){for(const key of Object.keys(approvedCampaigns))delete approvedCampaigns[key];for(const [key,v] of Object.entries(data))if(liveSponsorSlots.includes(key))approvedCampaigns[key]=v;}
export function campaignCurrent(c,now=Date.now()){if(c?.approved!==true)return false;if(c.start_on&&c.end_on){const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));return c.start_on<=day&&c.end_on>=day;}return Date.parse(c.startsAt)<=now&&now<Date.parse(c.endsAt);}
function safeURL(value){if(typeof value!=='string'||!value.trim())return null;try{const u=new URL(value,location.origin);return ['https:','http:'].includes(u.protocol)?u.href:null}catch{return null}}
export function sponsorCreative(slot,campaign=approvedCampaigns[slot],now=Date.now()){
 if(!Object.hasOwn(house,slot))return null;
 const start=Date.parse(campaign?.startsAt),end=Date.parse(campaign?.endsAt);
 if(campaignCurrent(campaign,now)&&campaign.advertiser&&campaign.title&&campaign.cta&&safeURL(campaign.href))return {...campaign,house:false};
 return {...house[slot],advertiser:'Mécascope',logo:classicLogo,house:true};
}
const node=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt)a.textContent=txt;return a};
// The same monogram and stacked wordmark as the member sidebar.
function officialBrand(){
 const brand=node('div','brand meca-official-brand');brand.setAttribute('aria-label',officialAdvertiser);
 const mark=node('span','mark','M');mark.append(node('span','','◆'));mark.setAttribute('aria-hidden','true');
 const wordmark=node('span','wordmark','MÉCASCOPE');wordmark.append(node('small','','PRESTIGE'));brand.append(mark,wordmark);return brand;
}
function adLink(label,href,advertiser,secondary=false){
 const url=safeURL(href);if(!label||!url)return null;
 const a=node('a','meca-sponsor-cta'+(secondary?' meca-sponsor-secondary':''));a.append(node('span','',label),node('span','meca-sponsor-arrow','→'));
 a.href=url;a.target='_blank';a.rel='noopener noreferrer sponsored';a.setAttribute('aria-label',label+' – '+advertiser+' (nouvel onglet)');return a;
}
function actionLink(label,action,secondary=false){const button=node('button','meca-sponsor-cta'+(secondary?' meca-sponsor-secondary':''));button.type='button';button.append(node('span','',label),node('span','meca-sponsor-arrow','→'));button.addEventListener('click',action);return button;}
export function sponsorBanner(slot,{creative=null,primaryAction=null,secondaryAction=null}={}){
 const ad=creative||sponsorCreative(slot);if(!ad)return null;
 const section=node('aside','meca-sponsor meca-sponsor-'+slot+(ad.house?' meca-sponsor-house':' meca-sponsor-partner')+(ad.invitation?' meca-sponsor-invitation':''));section.dataset.sponsorSlot=slot;section.setAttribute('aria-label','Publicité – '+ad.advertiser);
 const header=node('div','meca-sponsor-header');const brand=node('div','meca-sponsor-brand');
 const logo=safeURL(ad.logo);if(logo){const img=node('img','meca-sponsor-logo');img.src=logo;img.alt=ad.advertiser;img.loading='lazy';brand.append(img)}else brand.append(node('strong','meca-sponsor-advertiser',ad.advertiser));
 header.append(brand,node('span','meca-sponsor-label','PUBLICITÉ · '+ad.advertiser));
 const main=node('div','meca-sponsor-main'),copy=node('div','meca-sponsor-copy');
 if(ad.service)copy.append(node('span','meca-sponsor-service',ad.service));
 copy.append(node('h3','meca-sponsor-title',ad.title));if(ad.description)copy.append(node('p','meca-sponsor-description',ad.description));
 const picture=node('div','meca-sponsor-picture');const photo=safeURL(ad.image);if(photo){const img=node('img');img.src=photo;img.alt='';img.loading='lazy';img.decoding='async';if(ad.photoPosition)img.style.objectPosition=ad.photoPosition;picture.append(img)}
 main.append(copy,picture);
 if(Array.isArray(ad.benefits)&&ad.benefits.length){const benefits=node('ul','meca-sponsor-benefits');for(const [title,detail] of ad.benefits.slice(0,3)){const li=node('li','meca-sponsor-benefit');const marker=node('span','meca-sponsor-check','✓');marker.setAttribute('aria-hidden','true');const txt=node('div','');txt.append(node('strong','',title),node('span','',detail));li.append(marker,txt);benefits.append(li)}main.append(benefits)}
 const footer=node('div','meca-sponsor-actions');const primary=primaryAction?actionLink(ad.cta,primaryAction):adLink(ad.cta,ad.href,ad.advertiser);if(primary)footer.append(primary);if(Array.isArray(ad.secondary)){const second=secondaryAction?actionLink(ad.secondary[0],secondaryAction,true):adLink(ad.secondary[0],ad.secondary[1],ad.advertiser,true);if(second)footer.append(second)}
 section.append(header,main,footer);return section;
}

function partnerInvitationBanner(requestPartner,viewOffers){
 const slide=node('aside','meca-sponsor-invitation-editorial');slide.setAttribute('aria-label','Publicité – Partenaire Prestige');
 const photo=node('div','meca-invitation-photo'),image=node('img');image.src='/prestige/assets/section-day-salon.webp';image.alt='';image.decoding='async';photo.append(image);slide.append(photo);
 const copy=node('div','meca-invitation-editorial-copy');
 const brand=officialBrand();brand.classList.add('meca-invitation-brand');
 copy.append(brand,node('h3','meca-invitation-title','Votre entreprise mérite cette place.'),node('p','meca-invitation-description','Professionnels membres du Cercle : présentez votre savoir-faire à une communauté vérifiée, dans un espace publicitaire rare et sélectionné.'));
 const actions=node('div','meca-invitation-actions');actions.append(actionLink('Faire une demande de Partenaire Prestige',requestPartner),actionLink('Découvrir les offres',viewOffers,true));copy.append(actions);slide.append(copy);
 const label=node('span','meca-invitation-label','PUBLICITÉ · EXCLUSIVEMENT RÉSERVÉ AUX MEMBRES PROFESSIONNELS');slide.append(label);return slide;
}
export function feedSponsorCarousel({requestPartner,viewOffers}){
 const creative=sponsorCreative('fil');
 // A contracted, currently active advertiser takes over the placement for its period.
 if(!creative?.house)return sponsorBanner('fil');
 const wrap=node('div','meca-sponsor-carousel');wrap.setAttribute('aria-label','Publicités du Fil du Cercle');wrap.setAttribute('aria-roledescription','carrousel');wrap.dataset.sponsorSlot='fil';
 const deck=node('div','meca-sponsor-deck');
 const slides=[sponsorBanner('fil'),partnerInvitationBanner(requestPartner,viewOffers)];
 deck.append(...slides);wrap.append(deck);
 const controls=node('div','meca-sponsor-carousel-controls'),dots=slides.map((slide,i)=>{const dot=node('button','meca-sponsor-dot');dot.type='button';dot.setAttribute('aria-label',i===0?'Afficher la publicité Mécascope':'Afficher l’invitation Partenaire Prestige');dot.addEventListener('click',()=>select(i));controls.append(dot);return dot});
 const pause=node('button','meca-sponsor-pause','Pause');pause.type='button';pause.setAttribute('aria-label','Mettre en pause le carrousel publicitaire');controls.append(pause);wrap.append(controls);
 const reduce=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 let current=0,paused=reduce,interval=null;
 function select(index){current=index;slides.forEach((slide,i)=>{const visible=i===current;slide.classList.toggle('is-current',visible);slide.inert=!visible;slide.setAttribute('aria-hidden',String(!visible));dots[i].setAttribute('aria-pressed',String(visible));});}
 function syncPause(){pause.textContent=paused?'Reprendre':'Pause';pause.setAttribute('aria-label',paused?'Reprendre le carrousel publicitaire':'Mettre en pause le carrousel publicitaire');}
 function restart(){if(interval!==null)clearInterval(interval);interval=setInterval(()=>{if(!wrap.isConnected){clearInterval(interval);interval=null;return}if(!paused&&!document.hidden&&!wrap.hidden&&!slides[current].contains(document.activeElement))select((current+1)%slides.length);},7000)}
 pause.addEventListener('click',()=>{paused=!paused;syncPause();restart()});
 dots.forEach(dot=>dot.addEventListener('click',restart));

 select(0);syncPause();restart();return wrap;
}
