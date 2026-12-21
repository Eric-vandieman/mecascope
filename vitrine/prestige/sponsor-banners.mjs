// Mécascope classic: house ads occupy only the publication slots offered by the club.
const brandLogo='/logo-horizontal-metallic.webp';
const house={
 accueil:{title:'La pièce mécanique introuvable ?',description:'Mécascope la recherche pour vous. Pièces rares, épuisées ou difficiles à trouver.',cta:'Découvrir Mécascope',href:'/',image:'/fond-accueil-original.webp'},
 fil:{title:'Une pièce rare à retrouver ?',description:'Confiez votre recherche de pièces automobiles à Mécascope.',cta:'Rechercher une pièce',href:'/rechercher-une-piece.html',image:'/historique-pieces-rares-fond-original.png'},
 paddock:{title:'La passion automobile, jusque dans les détails.',description:'Préservez votre automobile : Mécascope recherche les pièces dont vous avez besoin.',cta:'Découvrir nos recherches',href:'/rechercher-une-piece.html',image:'/historique-pieces-rares-fond-original.png'},
 radar:{title:'À la recherche de votre prochaine automobile ?',description:'Mécascope vous accompagne dans votre recherche de véhicule.',cta:'Lancer une recherche',href:'/rechercher-un-vehicule.html',image:'/fond-accueil-original.webp'},
 outils:{title:'Acheter une automobile en toute connaissance de cause.',description:'Découvrez le service d’inspection avant achat de Mécascope.',cta:'Inspection préachat',href:'/inspection-preachat.html',image:'/fond-tarifs-client.webp'},
 event:{title:'Prenez soin de votre passion automobile.',description:'Découvrez les services de recherche de pièces et de véhicules de Mécascope.',cta:'Découvrir Mécascope',href:'/',image:'/fond-qui-sommes-nous-mecascope.webp'}
};
export const liveSponsorSlots=Object.freeze(Object.keys(house));
// Approved campaigns can be configured independently by placement. An empty or expired
// campaign automatically gives way to the house creative. Dates use ISO 8601.
export const approvedCampaigns=Object.freeze({});
function safeURL(value){if(typeof value!=='string'||!value.trim())return null;try{const u=new URL(value,location.origin);return ['https:','http:'].includes(u.protocol)?u.href:null}catch{return null}}
export function sponsorCreative(slot,campaign=approvedCampaigns[slot],now=Date.now()){
 if(!Object.hasOwn(house,slot))return null;
 const start=Date.parse(campaign?.startsAt),end=Date.parse(campaign?.endsAt);
 if(campaign?.approved===true&&Number.isFinite(start)&&Number.isFinite(end)&&start<=now&&now<end&&campaign.advertiser&&campaign.title&&campaign.cta&&safeURL(campaign.href))return {...campaign,house:false};
 return {...house[slot],advertiser:'Mécascope',logo:brandLogo,house:true};
}
const node=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt)a.textContent=txt;return a};
export function sponsorBanner(slot){
 const ad=sponsorCreative(slot);if(!ad)return null;
 const section=node('aside','meca-sponsor meca-sponsor-'+slot+(ad.house?' meca-sponsor-house':' meca-sponsor-partner'));section.dataset.sponsorSlot=slot;section.setAttribute('aria-label','Publicité – '+ad.advertiser);
 const picture=node('div','meca-sponsor-picture');const photo=safeURL(ad.image);if(photo){const img=node('img');img.src=photo;img.alt='';img.loading='lazy';img.decoding='async';picture.append(img)}
 const copy=node('div','meca-sponsor-copy');const brand=node('div','meca-sponsor-brand');brand.append(node('span','meca-sponsor-label','PUBLICITÉ · '+ad.advertiser));
 const logo=safeURL(ad.logo);if(logo){const img=node('img','meca-sponsor-logo');img.src=logo;img.alt=ad.advertiser;img.loading='lazy';brand.append(img)}
 copy.append(brand,node('strong','meca-sponsor-title',ad.title));if(ad.description)copy.append(node('p','meca-sponsor-description',ad.description));
 const link=node('a','meca-sponsor-cta',ad.cta+' →');link.href=safeURL(ad.href);link.target='_blank';link.rel='noopener noreferrer sponsored';link.setAttribute('aria-label',ad.cta+' – '+ad.advertiser+' (nouvel onglet)');copy.append(link);
 section.append(picture,copy);return section;
}
