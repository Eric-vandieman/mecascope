import {matchesVehicle,normalizeIdentity} from '../vehicle-identity.mjs';
const api='/api/particulier-auth?prestige=public-market';
const results=document.querySelector('#market-results'),status=document.querySelector('#market-status'),search=document.querySelector('#market-search');
let cars=[];
const el=(tag,txt,cls)=>{let item=document.createElement(tag);if(txt!==undefined)item.textContent=txt;if(cls)item.className=cls;return item};
const formatPrice=value=>Number(value)>0?new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(Number(value)):'Prix sur demande';
const photoUrl=id=>api+'&action=photo&id='+encodeURIComponent(id);
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function card(c){
 const d=normalizeIdentity(c.details||{}),title=[d.brand,d.model,d.version].filter(Boolean).join(' ')||'Automobile Prestige',article=el('article',undefined,'pm-card'),pictures=Array.isArray(c.photos)?c.photos:[];
 let photo;if(pictures.length){photo=el('img',undefined,'pm-photo');photo.src=photoUrl(pictures[0]);photo.alt=title;photo.loading='lazy';photo.onerror=()=>{photo.replaceWith(el('div','Photo indisponible','pm-photo pm-no-photo'))};article.append(photo)}else article.append(el('div','Photo à venir','pm-photo pm-no-photo'));
 const info=el('div',undefined,'pm-content');info.append(el('span',c.intent==='considering'?'À l’écoute d’une proposition':'À vendre','lp-kicker'),el('h3',title),el('p',[d.year,d.mileage?d.mileage+' km':'',d.market_country].filter(Boolean).join(' · ')),el('strong',formatPrice(d.price),'pm-price'));
 if(pictures.length>1){let gallery=el('div',undefined,'pm-gallery');for(const [i,id] of pictures.entries()){const button=el('button');button.type='button';button.setAttribute('aria-label','Afficher la photo '+(i+1));const thumb=el('img');thumb.src=photoUrl(id);thumb.alt='';thumb.loading='lazy';button.append(thumb);button.onclick=()=>{photo.src=thumb.src};gallery.append(button)}info.append(gallery)}
 const more=el('details'),specs=el('dl');more.append(el('summary','Caractéristiques du véhicule'));for(const [key,label] of [['year','Année'],['engine','Motorisation'],['power','Puissance'],['gearbox','Boîte de vitesses'],['exterior','Extérieur'],['interior','Intérieur'],['market_country','Pays']])if(d[key])specs.append(el('dt',label),el('dd',d[key]));more.append(specs);info.append(more);
 const contact=el('a','Je suis intéressé · contacter Éric','button primary');contact.href='espace.html?projet=achat&vehicule='+encodeURIComponent(c.id);contact.addEventListener('click',()=>{try{sessionStorage.setItem('prestige-market-vehicle',c.id)}catch{}});info.append(contact);article.append(info);return article;
}
function draw(){const q=normalize(search.value),list=cars.filter(c=>matchesVehicle(q,c.details));results.replaceChildren();status.textContent=list.length+' véhicule'+(list.length!==1?'s':'');for(const c of list)results.append(card(c));if(!list.length)results.append(el('p',q?'Aucun véhicule ne correspond à votre recherche.':'Aucune annonce disponible actuellement. Revenez prochainement.','pm-empty'))}
search.addEventListener('input',draw);
try{const r=await fetch(api+'&action=list',{cache:'no-store'});if(!r.ok)throw Error('Marché momentanément indisponible.');const data=await r.json();cars=Array.isArray(data.cars)?data.cars:[];draw()}catch(e){status.textContent=e.message;results.replaceChildren(el('p','Réessayez dans quelques instants.','pm-empty'))}
