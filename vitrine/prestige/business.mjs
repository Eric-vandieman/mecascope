import {memberLink} from './member-link.mjs?v=20270101';
import {liveSponsorSlots,approvedCampaigns,campaignCurrent} from './sponsor-banners.mjs?v=ad-identities-3';
import {partnerPricing,partnerPrice,formatPartnerPrice} from './business-pricing.mjs?v=1';
const placements=[
 ['accueil','Accueil Prestige','149 € / mois','Bandeau sous la présentation du club.','clubhouse-desktop-day.webp'],
 ['fil','Fil du Cercle','99 € / mois','Bandeau partenaire unique en haut du Fil du Cercle, avant les publications.','section-day-salon.webp'],
 ['gazette','Gazette Prestige','59 € / édition ou 199 € / 4 éditions','Encart dans l’édition hebdomadaire.','section-day-actualites.webp'],
 ['paddock','Paddock des passionnés','149 € / mois','Partenaire d’un jeu ou d’un défi.','section-day-paddock.webp'],
 ['radar','Radar Prestige','99 € / mois','Encart contextualisé dans la veille automobile.','section-day-radar.webp'],
 ['outils','Outils du club','79 € / mois','Encart associé à un calculateur pertinent.','section-day-outils.webp'],
 ['article','Article sponsorisé','99 € / article','Présentation éditoriale identifiée dans la Gazette.','concierge-editorial.webp'],
 ['event','Événements Prestige','Dès 490 € / événement','Présence partenaire sur les supports de l’événement.','section-day-paddock.webp'],
 ['directory-feature','Entreprise à la une dans l’annuaire','Sur devis','Emplacement publicitaire mis en évidence avant les secteurs, réservé à une entreprise déjà vérifiée et publiée. Une seule entreprise à la une à la fois, aux dates validées par Éric.','mecascope-classic-directory.webp'],
 ['directory','Annuaire du Cercle','49 € / mois ou inclus dans les autres offres','Fiche professionnelle consultable dans l’annuaire après vérification et validation par Éric.','section-day-account.webp']
];
const packs=[
 {name:'Annuaire',price:49,items:['directory'],features:['Fiche professionnelle réservée aux entreprises sélectionnées','Vérification de l’identité, de la conformité et de la réputation','Métier, services et site internet dans les résultats de recherche des membres']},
 {name:'Essentiel',price:79,items:['directory','fil'],features:['Offre Annuaire incluse','Publication dans le Fil du Cercle','Statistiques mensuelles']},
 {name:'Prestige',price:199,items:['directory','fil','accueil','gazette'],features:['Tous les avantages Essentiel','Bandeau sur Accueil Prestige','2 éditions de la Gazette par mois','Visibilité renforcée']},
 {name:'Signature',price:349,items:['directory','fil','accueil','gazette','article'],features:['Tous les avantages Prestige','4 éditions de la Gazette par mois','1 article sponsorisé par mois','Exclusivité mensuelle dans les secteurs réservés, selon disponibilité et validation']}
];
const make=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
const action=(txt,fn,primary=false)=>{const b=make('button',txt,'button '+(primary?'primary':'outline'));b.type='button';b.onclick=fn;return b};
const terms=()=>{const a=make('a','Conditions générales · Partenaires Prestige');a.href='cgv.html#annuaire';a.target='_blank';a.rel='noopener';return a};
const list=items=>{const ul=make('ul');for(const t of items)ul.append(make('li',t));return ul};
function section(title,cls=''){const p=make('section',undefined,'panel business-panel '+cls);p.append(make('h2',title));return p}
function selectionNotice(){
 const n=make('aside',undefined,'business-verification-notice');
 n.append(make('span','SÉLECTION DES ENTREPRISES','business-verification-kicker'),make('strong','24 à 48 h','business-verification-time'),make('p','Vérification de votre entreprise par Éric, Président de MS Prestige, à compter de la réception d’un dossier complet.'));
 return n;
}
function selectionCriteria(){
 const panel=make('section',undefined,'business-selection-panel');
 panel.append(make('h3','Un annuaire sélectif, et non un simple espace publicitaire'),make('p','Les 49 € HT par mois financent le référencement dans un réseau privé et sélectif, ainsi que l’examen de votre candidature. Le paiement ne garantit pas l’admission : seules les entreprises dont le sérieux, la conformité et la réputation correspondent aux exigences de MS Prestige sont sélectionnées.'));
 const grid=make('div',undefined,'business-selection-grid');
 for(const [title,desc] of [
  ['Identité et existence légale','Cohérence du nom, de l’activité, du SIREN/SIRET et de l’inscription aux registres officiels (RNE, RCS lorsque applicable).'],
  ['Conformité professionnelle','Vérification des justificatifs, des qualifications, des autorisations et des assurances nécessaires selon l’activité.'],
  ['Réputation et fiabilité','Examen des avis publics, de la presse et des signalements pertinents ; recherche d’incohérences, de plaintes récurrentes et de pratiques frauduleuses.'],
  ['Exigence Prestige','Évaluation du sérieux, du professionnalisme et de la qualité des services. Validation ou refus motivé après examen individuel par Éric.']
 ]){const item=make('div',undefined,'business-selection-criterion');item.append(make('strong',title),make('p',desc));grid.append(item)}
 panel.append(grid,make('p','Délai habituel : 24 à 48 heures après réception des informations nécessaires. Des justificatifs complémentaires peuvent être demandés. Un avis négatif isolé n’entraîne pas automatiquement un refus ; le contexte et la fiabilité des informations sont examinés. Une fiche validée peut être réexaminée si de nouveaux éléments sérieux apparaissent. La sélection ne constitue pas une garantie absolue de qualité ou d’absence de litige.','business-selection-note'));
 return panel;
}
const logoAccept='image/png,image/jpeg,image/webp';
async function encodeCompanyLogo(file){
 if(!file||!logoAccept.split(',').includes(file.type)||file.size>2621440)throw Error('Choisissez un logo PNG, JPG ou WebP de 2,5 Mio maximum.');
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Impossible de lire le logo.'));reader.readAsDataURL(file)});
}
function logoPicker(storedURL=''){
 const label=make('label','Logo officiel de votre entreprise (facultatif)','business-logo-picker'),input=make('input'),preview=make('img',undefined,'business-logo-preview'),note=make('small','PNG (fond transparent recommandé), JPG ou WebP · 2,5 Mio maximum. Vous devez être autorisé à utiliser ce logo. Il ne sera publié qu’après validation par Éric.');
 input.type='file';input.accept=logoAccept;preview.alt='Aperçu du logo officiel';preview.hidden=!storedURL;if(storedURL)preview.src=storedURL;
 input.onchange=async()=>{if(!input.files[0]){preview.hidden=!storedURL;if(storedURL)preview.src=storedURL;return}try{const data=await encodeCompanyLogo(input.files[0]);preview.src='data:'+input.files[0].type+';base64,'+data;preview.hidden=false;input.setCustomValidity('')}catch(e){input.setCustomValidity(e.message);preview.hidden=true;input.reportValidity()}};
 input.addEventListener('change',()=>{if(!input.files[0])input.setCustomValidity('')});
 label.append(input,preview,note);return {label,input};
}
function contact(root,call,title,price,quote=null){
 const d=make('dialog',undefined,'business-dialog'),f=make('form'),close=action('Annuler',()=>d.close()),submit=make('button','Transmettre à Éric','button primary');submit.type='submit';const feedback=make('p','','formnote');feedback.setAttribute('role','status');
 const companyLabel=make('label','Nom officiel de votre entreprise'),company=make('input');company.required=true;company.maxLength=150;companyLabel.append(company);const logo=logoPicker(),sectorLabel=make('label','Secteur d’activité'),sector=make('select');sector.required=true;for(const [v,t] of [['','Choisir'],['real_estate','Immobilier de prestige'],['watchmaking','Horlogerie / bijouterie'],['car_insurance','Assurance automobile spécialisée'],['other','Autre secteur']]){const o=make('option',t);o.value=v;sector.append(o)}sectorLabel.append(sector);
 const lbl=make('label','Votre projet (facultatif, sans coordonnées personnelles)');const field=make('textarea');field.maxLength=800;lbl.append(field);
 if(packs.some(p=>p.name===title)){f.append(selectionNotice());}f.append(make('h2','Demander '+title),make('p',(price==='Sur devis'?price:price+' HT')+' · '+(quote?'Tarif indicatif calculé sur '+quote.members+' membres vérifiés ; confirmé à la signature pour un mois. Révision communiquée avant renouvellement. ':'')+'Sous réserve de validation des disponibilités. Aucun paiement à cette étape.'),terms(),companyLabel,sectorLabel,logo.label,lbl,close,submit,feedback);d.append(f);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();
 f.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{const logoData=logo.input.files[0]?await encodeCompanyLogo(logo.input.files[0]):null;await call('partner-offer-request',{plan:title,company:company.value,sector:sector.value,logo:logoData,project:field.value,...(quote?{members:quote.members,price:quote.prices[title]}:{})});feedback.textContent='Votre demande a été transmise à Éric.';close.textContent='Fermer';field.disabled=company.disabled=sector.disabled=logo.input.disabled=true}catch(e){feedback.textContent=e.message;submit.disabled=false}};
}
export function requestPrestigePartner(root,call){contact(root,call,'un partenariat Prestige','Sur devis');}
function mock(p){
 const [id,title,price,desc,img]=p,card=make('article',undefined,'business-preview'),screen=make('div',undefined,'business-screen business-'+id),bar=make('div','MS PRESTIGE','business-screenbar');
 screen.append(bar);const hero=make('div',undefined,'business-mockhero');hero.style.backgroundImage='url(assets/'+img+')';hero.append(make('strong',title));const ad=make('div',undefined,'business-ad');ad.append(make('small',id==='directory'?'FICHE ENTREPRISE':'PARTENAIRE PRESTIGE · EXEMPLE'),make('strong','Votre entreprise'),make('span',id==='directory'?'Activité · Voir le site':'Découvrir l’entreprise'));
 if(id==='outils'||id==='radar'||id==='paddock'){screen.append(hero,make('div','Contenu du Cercle','business-mockrow'),ad,make('div','Contenu du Cercle','business-mockrow'))}else if(id==='fil')screen.append(hero,ad,make('div','Contenu du Cercle','business-mockrow'));else screen.append(hero,ad);
 card.append(screen,make('h3',title),make('p',desc));return card;
}
function pricingExplanation(){
 const wrap=make('div',undefined,'business-pricing-explanation'),button=action('Comprendre la tarification des partenariats',toggle),content=make('div',undefined,'business-pricing-content');
 content.id='partner-pricing-explanation';content.hidden=true;button.setAttribute('aria-controls',content.id);button.setAttribute('aria-expanded','false');
 function toggle(){content.hidden=!content.hidden;button.setAttribute('aria-expanded',String(!content.hidden));}
 content.append(make('h3','Évolution des tarifs selon le nombre de membres vérifiés'),make('p','L’Annuaire reste à 49 € HT par mois. Les trois autres offres évoluent avec l’audience vérifiée du Cercle, sans augmentation automatique du nombre de publicités. Un tarif minimum s’applique tant que le calcul progressif ne le dépasse pas.'));
 const scroll=make('div',undefined,'business-pricing-scroll'),table=make('table',undefined,'business-pricing-table'),caption=make('caption','Exemples de tarifs mensuels HT'),thead=make('thead'),header=make('tr'),tbody=make('tbody');
 for(const label of ['Membres vérifiés','Annuaire','Essentiel','Prestige','Signature']){const th=make('th',label);th.scope='col';header.append(th)}thead.append(header);
 for(const count of [2,100,200,300,400,500,1000,2000,5000,10000]){
  const row=make('tr',undefined,count===500?'business-pricing-reference':'');const heading=make('th',count.toLocaleString('fr-FR'));heading.scope='row';row.append(heading);
  for(const name of ['Annuaire','Essentiel','Prestige','Signature'])row.append(make('td',formatPartnerPrice(partnerPrice(name,count))));
  tbody.append(row);
 }
 table.append(caption,thead,tbody);scroll.append(table);content.append(scroll,make('h3','Comment le prix est calculé'),make('p','Le prix est égal au plus élevé des deux montants suivants : le tarif minimum de l’offre ou 49 € plus les coefficients par membre appliqués par tranches cumulatives.'));
 const rateScroll=make('div',undefined,'business-pricing-scroll'),rateTable=make('table',undefined,'business-pricing-table'),rateHead=make('thead'),rateHeader=make('tr'),rateBody=make('tbody');
 for(const label of ['Offre','Minimum','1 à 500','501 à 2 000','Dès 2 001']){const th=make('th',label);th.scope='col';rateHeader.append(th)}rateHead.append(rateHeader);
 for(const name of ['Essentiel','Prestige','Signature']){const row=make('tr'),heading=make('th',name);heading.scope='row';row.append(heading,make('td',formatPartnerPrice(partnerPricing[name].floor)));for(const rate of partnerPricing[name].rates)row.append(make('td',formatPartnerPrice(rate)+' / membre'));rateBody.append(row)}
 rateTable.append(make('caption','Coefficients HT par tranche'),rateHead,rateBody);rateScroll.append(rateTable);
 content.append(rateScroll,make('p','Exemple : à 300 membres, l’offre Essentiel coûte 49 € + (300 × 0,20 €), soit 109 € HT par mois. Le prix minimum de 79 € n’est plus applicable.'),make('p','Votre prix est confirmé à la signature pour un mois. Toute révision est communiquée avant renouvellement.'));
 wrap.append(button,content);return wrap;
}
function priorityPartners(){
 const box=section('Nos partenaires privilégiés','business-priority-panel');
 box.append(make('p','Dans un souci de cohérence et de qualité de service auprès de nos membres, MS Prestige privilégie certaines catégories d’entreprises pour la mise en avant dans ses espaces publicitaires. Toutes les candidatures professionnelles peuvent néanmoins être étudiées, même en dehors de ces secteurs prioritaires.'));
 const exclusive=make('div',undefined,'business-exclusive-sector-grid');
 for(const [name,desc] of [
  ['Agences immobilières de prestige','Immobilier haut de gamme et biens d’exception'],
  ['Assureurs automobiles spécialisés','Protection des véhicules de prestige et de collection'],
  ['Horlogers et bijoutiers','Montres, bijoux et pièces d’exception']
 ]){const card=make('article',undefined,'business-exclusive-sector');card.append(make('span','Exclusivité mensuelle','business-exclusive-label'),make('h3',name),make('p',desc));exclusive.append(card)}
 const guarantee=make('div',undefined,'business-exclusive-policy');guarantee.append(make('h3','Un seul annonceur par secteur réservé'),make('p','Pour chacune des trois catégories ci-dessus, une seule entreprise peut être mise en avant dans l’ensemble des espaces publicitaires de MS Prestige durant une même période de souscription d’un mois. Aucun autre annonceur concurrent du même secteur ne sera diffusé pendant cette période, quelle que soit sa formule publicitaire.'),make('p','La réservation est soumise à disponibilité et à la sélection d’Éric, Président de MS Prestige, qui décide des entreprises mises en avant et de leur ordre de priorité. Une candidature ne constitue pas une réservation. L’exclusivité prend fin au terme de la période confirmée, sauf renouvellement accepté.'),make('p','Cette exclusivité concerne la diffusion publicitaire et non les fiches professionnelles de l’Annuaire du Cercle.'));
 const other=make('div',undefined,'business-priority-other');other.append(make('h3','Sept autres secteurs prioritaires'),make('p','Ces secteurs sont également privilégiés, mais plusieurs entreprises d’un même secteur peuvent faire l’objet de campagnes simultanées.'));
 const ol=make('ol',undefined,'business-priority-list');ol.start=4;for(const label of ['Hôtels et voyages de luxe','Detailing et protection automobile','Gestionnaires de patrimoine','Nautisme de prestige','Architectes et habitat haut de gamme','Aviation privée','Restaurants gastronomiques'])ol.append(make('li',label));other.append(ol);
 box.append(exclusive,guarantee,other);return box;
}
function placementCard(p,root,call){
 const [id,title,price,desc,img]=p,card=make('article',undefined,'business-placement-card placement-'+id);
 const photo=make('div',undefined,'business-placement-photo'),image=make('img');image.src='assets/'+img;image.alt='';image.loading='lazy';image.decoding='async';
 const mark=make('div',undefined,'business-placement-mark');mark.append(make('small',liveSponsorSlots.includes(id)?'PUBLICITÉ · EXEMPLE ACTUEL':'PARTENAIRE PRESTIGE · EXEMPLE'),make('strong',liveSponsorSlots.includes(id)?'Mécascope':'Votre entreprise'));
 photo.append(image,mark);const content=make('div',undefined,'business-placement-content');content.append(make('h3',title),make('p',desc));
 const footer=make('div',undefined,'business-placement-footer');footer.append(make('strong',price==='Sur devis'?price:price+' HT','business-placement-price'),action('Demander cet emplacement',()=>contact(root,call,title,price),true));
 card.append(photo,content,footer);return card;
}
export async function renderPartners(root,{call,navigate}){
 const intro=section('Votre entreprise au cœur du Cercle','business-hero business-partner-hero');intro.append(make('p','Présentez vos services aux membres vérifiés de MS Prestige. Choisissez un partenariat ou un emplacement à la carte.'),action('Voir l’annuaire du Cercle',()=>navigate('annuaire')));root.append(intro,priorityPartners());
 const area=section('Les offres de partenariat','business-offers-panel'),audience=make('p','Calcul des tarifs selon les membres vérifiés…','business-audience'),grid=make('div',undefined,'business-pack-grid'),details=section('Aperçu de votre diffusion','business-diffusion-panel'),preview=make('div',undefined,'business-preview-grid'),detailTitle=make('p',''),cards=[];
 let quote=null,selected=packs[0];
 function priceLabel(pack){return quote?formatPartnerPrice(quote.prices[pack.name]):pack.name==='Annuaire'?'49 €':'Dès '+formatPartnerPrice(partnerPricing[pack.name].floor)}
 function select(pack){selected=pack;detailTitle.textContent=pack.name+' · '+priceLabel(pack)+' HT / mois — les emplacements inclus';preview.replaceChildren(...pack.items.map(id=>mock(placements.find(p=>p[0]===id))));for(const [card,p] of cards)card.classList.toggle('selected',p===pack)}
 for(const pack of packs){const card=make('article',undefined,'business-pack business-pack-'+pack.name.toLowerCase()),amount=make('strong',priceLabel(pack),'business-price'),button=action('Demander cette offre',()=>contact(root,call,pack.name,priceLabel(pack)+' / mois',pack.name==='Annuaire'?null:quote),true);button.disabled=pack.name!=='Annuaire';const priceRow=make('div',undefined,'business-price-row'),fixed=pack.name==='Annuaire';priceRow.append(amount,make('span',fixed?'Fixe':'Évolutif','business-price-kind'+(fixed?' fixed':'')));card.append(make('h3',pack.name),priceRow,make('p',fixed?'HT / mois · Tarif fixe':'HT / mois · Évolutif selon le nombre de membres vérifiés','business-price-caption'),list(pack.features),action('Voir la diffusion',()=>select(pack)),button);cards.push([card,pack,amount,button]);grid.append(card)}
 const policy=make('p','Annuaire : 49 € HT/mois, tarif fixe. Autres offres : prix minimum de 79 €, 199 € et 349 € HT/mois, ajusté par tranches cumulatives de membres vérifiés. Engagement d’un mois, tarif confirmé à la signature et non modifié pendant le mois souscrit. Le prix du mois suivant est communiqué avant renouvellement, que le partenaire peut refuser.');
 const selection=make('div',undefined,'business-partner-selection');const selectionCopy=make('div');selectionCopy.append(make('h3','Un partenariat soumis à validation'),make('p','L’Annuaire du Cercle est inclus dans chaque formule. La présence d’une entreprise est réservée aux professionnels sélectionnés pour leur conformité, leur réputation et leur sérieux. Aucun paiement ne donne automatiquement droit à une publication.'));selection.append(selectionCopy,selectionNotice());area.append(selection,audience,grid,pricingExplanation(),policy,terms());details.append(detailTitle,make('p','Représentations illustratives : aucune campagne n’est activée avant validation.'),preview);root.append(area,details);select(packs[0]);
 const custom=section('Emplacements à la carte','business-placements-panel'),items=make('div',undefined,'business-placement-grid');for(const p of placements.filter(x=>x[0]!=='directory'))items.append(placementCard(p,root,call));custom.append(make('p','Les emplacements actuellement disponibles affichent Mécascope classique à titre de démonstration. En haut du Fil du Cercle, un carrousel présente aussi l’invitation à devenir Partenaire Prestige. Un partenaire validé peut prendre sa place pendant sa période de diffusion. Les formats Gazette et article seront disponibles au lancement de la Gazette.'),items);root.append(custom);
 try{const data=await call('partner-pricing');if(!Number.isSafeInteger(data.members)||data.members<0||packs.some(p=>!Number.isSafeInteger(data.prices?.[p.name])||data.prices[p.name]<partnerPricing[p.name].floor))throw Error('Tarifs indisponibles.');if(!area.isConnected)return;quote=data;audience.textContent=data.members.toLocaleString('fr-FR')+' membre'+(data.members===1?'':'s')+' vérifié'+(data.members===1?'':'s')+' · Tarifs actuels indicatifs';for(const [card,pack,amount,button] of cards){amount.textContent=priceLabel(pack);button.disabled=false}select(selected)}catch(e){if(area.isConnected)audience.textContent='Nombre de membres momentanément indisponible : tarifs planchers indiqués. Actualisez pour obtenir le prix exact.'}
}

const sectors=['Automobile','Immobilier','Finance et assurances','Artisanat et bâtiment','Commerce','Conseil et services','Hôtellerie et restauration','Santé et bien-être','Technologie','Voyages et loisirs','Autre'];
export const normalizeSearch=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\bagent(?:e)?s?\b|\bagences?\b/g,'agenc').replace(/\bimmobili\w*/g,'immobili').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
export const directoryMatches=(row,q,sector='')=>(!sector||row.sector===sector)&&normalizeSearch(q).split(' ').filter(Boolean).every(w=>normalizeSearch([row.company,row.profession,row.sector,row.city,row.description,row.keywords,row.pseudo].join(' ')).includes(w));
const dossierFields=[
 ['registration_number','SIREN / SIRET',32,true],['legal_name','Dénomination sociale officielle',150,true],['legal_form','Forme juridique (SAS, SARL, EI…)',100,true],['registered_address','Adresse du siège social',250,true],['manager_name','Nom et prénom du dirigeant',150,true],['manager_relation','Le dirigeant correspond-il au titulaire du compte ?',30,true,[['','Sélectionner'],['self','Oui, je suis le dirigeant'],['other','Non, je représente l’entreprise']]],['role','Votre fonction dans l’entreprise',120,true],['registration_date','Date d’émission du Kbis / extrait RNE',10,true],['insurance_status','Assurance professionnelle',30,true,[['','Sélectionner'],['provided','Attestation d’assurance disponible'],['not_applicable','Non applicable à mon activité — préciser']]],['insurance_reason','Motif si assurance non applicable',400,false],['professional_email','E-mail professionnel',150,true],['professional_phone','Téléphone professionnel',50,true],['associates','Associés ou représentants utiles à la vérification (facultatif : nom et fonction)',500,false],['qualifications','Qualifications, agréments, certifications (facultatif)',500,false],['google_reviews','Lien direct vers vos avis Google',500,false],['trustpilot','Lien direct vers Trustpilot',500,false],['facebook','Page Facebook professionnelle',500,false],['instagram','Compte Instagram professionnel',500,false],['tiktok','Compte TikTok professionnel',500,false],['linkedin','Page LinkedIn professionnelle',500,false]
];
const docFields=[['registration','Kbis de moins de 3 mois / justificatif RNE récent'],['insurance','Attestation d’assurance liée à l’activité'],['identity','Pièce d’identité du dirigeant s’il diffère du titulaire'],['authority','Mandat / justificatif de représentation ou d’un associé concerné (facultatif)'],['logo','Logo officiel de l’entreprise']];
function verifiedLabel(row){const badge=make('div',undefined,'business-verified-label'),symbol=make('span','✓','business-verified-symbol'),caption=make('div');symbol.setAttribute('aria-hidden','true');caption.append(make('strong','Entreprise vérifiée'),make('small','MS PRESTIGE'));badge.append(symbol,caption);badge.title='Dossier examiné et validé par MS Prestige · ce label ne garantit pas les prestations.';if(row.verified_at){const day=new Date(row.verified_at);if(Number.isFinite(day.getTime()))badge.title+=' Validation : '+day.toLocaleDateString('fr-FR')+'.'}return badge}
function businessCard(row){const c=make('article',undefined,'business-directory-card'),mark=make('span',row.company.slice(0,2).toUpperCase(),'business-monogram'),head=make('div');head.append(make('h3',row.company),make('p',row.profession+' · '+row.city));const top=make('div',undefined,'business-directory-head');top.append(mark,head);c.append(top);if(row.status==='published'&&row.verified_at)c.append(verifiedLabel(row));c.append(make('span',row.sector,'business-sector'),make('p',row.description),make('p','Membre : '+(row.pseudo||'Votre fiche'),'business-member'));if(row.website){try{const u=new URL(row.website);if(['http:','https:'].includes(u.protocol)){const a=make('a','Visiter le site internet','button outline');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';c.append(a)}}catch{}}return c}
function privateLink(value,label){try{const u=new URL(value);if(!['http:','https:'].includes(u.protocol))return null;const a=make('a',label,'business-private-link');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a}catch{return null}}
function documentLink(api,kind,owner,label){const a=make('a',label,'button outline');a.href=api+'&action=directory-document&kind='+encodeURIComponent(kind)+(owner?'&owner='+encodeURIComponent(owner):'');return a}
function privateReview(row,api){
 const box=make('section',undefined,'business-proof-review');box.append(make('h4','Dossier de vérification confidentiel'),make('p',row.complete?'Pièces requises présentes · à contrôler manuellement.':'Dossier incomplet ou justificatif à actualiser.'));
 const details=make('dl',undefined,'business-private-details');
 for(const [key,label] of dossierFields){const value=row.dossier?.[key];if(!value)continue;const dt=make('dt',label),dd=make('dd');const link=privateLink(value,value);dd.append(link||document.createTextNode(value==='self'?'Titulaire du compte':value==='other'?'Représentant tiers':value==='provided'?'Attestation fournie':value==='not_applicable'?'Non applicable':value));details.append(dt,dd)}
 box.append(details,make('h4','Justificatifs privés'));for(const [kind,label] of docFields){if(row.documents?.[kind]?.mime&&!row.documents[kind].removed){if(kind==='logo'){const img=make('img',undefined,'business-logo-preview');img.alt='Logo officiel';img.src=api+'&action=directory-logo&owner='+encodeURIComponent(row.id);box.append(img)}box.append(documentLink(api,kind,row.id,'Télécharger — '+label));}else box.append(make('p',label+' : non fourni ou retiré.'))}return box;
}
function editor(root,call,own,refresh,encodeFile,api){
 const d=make('dialog',undefined,'business-dialog business-dossier-dialog'),f=make('form'),grid=make('div',undefined,'business-fields'),error=make('p','','formnote');error.setAttribute('role','status');
 const fields=[['company','Nom de l’entreprise (affiché)',150,true],['profession','Métier / activité',150,true],['sector','Secteur',100,true],['city','Ville / zone d’intervention',150,true],['website','Site internet',500,false],['keywords','Mots-clés (ex. agent immobilier, achat, vente)',300,false],['description','Présentation des services',2000,true]];
 for(const [key,title,max,required] of fields){const label=make('label',title),input=make(key==='description'?'textarea':key==='sector'?'select':'input');input.name=key;input.required=required;input.maxLength=max;if(key==='sector'){for(const name of ['Sélectionner un secteur',...sectors]){const opt=make('option',name);opt.value=name=== 'Sélectionner un secteur'?'':name;input.append(opt)}}input.value=own?.[key]||'';label.append(input);grid.append(label)}
 const privateGrid=make('div',undefined,'business-fields business-private-fields'),inputs={};
 for(const [key,title,max,required,choices] of dossierFields){
  const label=make('label',title),input=make(choices?'select':['insurance_reason','associates','qualifications'].includes(key)?'textarea':'input');input.name='dossier_'+key;input.required=required;input.maxLength=max;
  if(choices)for(const [value,name] of choices){const opt=make('option',name);opt.value=value;input.append(opt)}
  else if(key==='registration_date'){input.type='date';input.max=new Date().toISOString().slice(0,10)}
  else if(key==='professional_email')input.type='email';
  else if(key==='professional_phone')input.type='tel';
  else if(['google_reviews','trustpilot','facebook','instagram','tiktok','linkedin'].includes(key))input.placeholder='https://…';
  input.value=own?.dossier?.[key]||'';inputs[key]=input;label.append(input);privateGrid.append(label);
 }
 const docs=make('div',undefined,'business-doc-fields'),files={};
 for(const [kind,title] of docFields){if(kind==='logo')continue;const label=make('label',title),input=make('input');input.type='file';input.accept='application/pdf,image/jpeg,image/png,image/webp';files[kind]=input;const stored=own?.documents?.[kind];label.append(input);if(stored?.mime&&!stored.removed){label.append(make('small','Justificatif enregistré · choisissez un fichier uniquement pour le remplacer.'),documentLink(api,kind,null,'Télécharger le justificatif actuel'))}docs.append(label)}
 const logo=logoPicker(own?.documents?.logo?.mime?api+'&action=directory-logo':'');files.logo=logo.input;
 function sync(){const saved=k=>own?.documents?.[k]?.mime&&!own.documents[k].removed;files.registration.required=!saved('registration');files.insurance.required=inputs.insurance_status.value==='provided'&&!saved('insurance');files.identity.required=inputs.manager_relation.value==='other'&&!saved('identity');inputs.insurance_reason.required=inputs.insurance_status.value==='not_applicable'}
 inputs.insurance_status.onchange=inputs.manager_relation.onchange=sync;sync();
 const consent=make('label',undefined,'business-consent'),check=make('input');check.type='checkbox';check.name='consent';check.required=true;consent.append(check,make('span','Je confirme l’exactitude des informations, mon autorisation à transmettre les justificatifs et le tarif de 49 € HT/mois (ou inclus dans un partenariat). Je comprends que seule ma fiche publique sera publiée, après contrôle par Éric et validation du partenariat.'));
 const submit=make('button',own?'Soumettre mes modifications':'Transmettre mon dossier','button primary');submit.type='submit';const tariff=make('div',undefined,'business-tariff');tariff.append(make('strong','49 € HT / mois'),make('p','Vérification en principe sous 24 à 48 h après réception du dossier complet. Aucun débit à cette étape.'));
 const socialConsent=make('label',undefined,'business-consent'),socialCheck=make('input');socialCheck.type='checkbox';socialCheck.checked=own?.dossier?.publish_social===true;socialConsent.append(socialCheck,make('span','Je souhaite afficher les liens publics de mes réseaux sociaux professionnels et de mes avis sur ma fiche après validation.'));const privacy=make('p','Les justificatifs de vérification sont réservés au titulaire du dossier et à Éric. Seul le logo officiel peut être affiché dans l’annuaire après validation. Seuls les liens professionnels dont vous autorisez la publication peuvent être visibles. Ne transmettez que les justificatifs nécessaires. La pièce d’identité du tiers est supprimée après décision.');const privacyLink=make('a','Confidentialité et données personnelles');privacyLink.href='cgu.html#confidentialite';privacyLink.target='_blank';privacyLink.rel='noopener';
 f.append(make('h2',own?'Modifier ma fiche':'Proposer mon entreprise'),tariff,terms(),make('h3','1. Informations visibles des membres'),grid,logo.label,make('h3','2. Identification et réputation — confidentiel'),make('p','Un lien direct vers Google ou Trustpilot est obligatoire. Ajoutez vos réseaux professionnels si vous en disposez.'),privateGrid,make('h3','3. Justificatifs confidentiels'),make('p','PDF, JPG, PNG ou WebP · 2,5 Mio maximum par fichier après compression des images. Kbis/RNE récent obligatoire ; pièce d’identité uniquement si le dirigeant est différent du titulaire.'),docs,privacy,privacyLink,socialConsent,consent,action('Annuler',()=>d.close()),submit,error);d.append(f);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();
 f.onsubmit=async e=>{e.preventDefault();if(!inputs.google_reviews.value.trim()&&!inputs.trustpilot.value.trim()){error.textContent='Renseignez un lien vers vos avis Google ou Trustpilot.';return}submit.disabled=true;let saved=false;try{const dossier={...Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value])),publish_social:socialCheck.checked};const profile=Object.fromEntries(fields.map(([k])=>[k,f.elements.namedItem(k).value]));error.textContent='Préparation des justificatifs…';const uploads=[];for(const [kind,file] of Object.entries(files))if(file.files[0])uploads.push([kind,await (kind==='logo'?encodeCompanyLogo(file.files[0]):encodeFile(file.files[0]))]);await call('directory-save',{...profile,dossier,consent:check.checked});saved=true;for(const [kind,data] of uploads){error.textContent='Envoi des justificatifs…';await call('directory-upload',{kind,data})}d.close();await refresh()}catch(e){error.textContent=e.message+(saved?' Votre fiche est enregistrée en attente ; réessayez l’envoi ou ouvrez-la de nouveau pour compléter le dossier.':'');submit.disabled=false;if(saved)await refresh()}};
}
function companyLogo(row){if(row.official){const image=make('img',undefined,'business-company-logo');image.src='/logo-ms-officiel.webp?v=ms-20261125';image.alt='Mécascope';return image}if(row.logo_owner){const image=make('img',undefined,'business-company-logo');const mode=new URLSearchParams(location.search).get('admin')==='1'?'member-admin':'member';image.src='/api/particulier-auth?prestige='+mode+'&action=directory-logo&owner='+encodeURIComponent(row.logo_owner);image.alt='Logo '+row.company;image.loading='lazy';image.onerror=()=>image.replaceWith(make('span',row.company.slice(0,2).toUpperCase(),'business-monogram'));return image}return make('span',row.company.slice(0,2).toUpperCase(),'business-monogram')}
function officialMark(){return make('span','Entreprise fondatrice','business-official-mark')}
function classicDirectoryRow(row,open){
 const card=make('article',undefined,'classic-directory-feature');
 const logo=companyLogo(row);logo.classList.add('classic-directory-logo');
 const info=make('div',undefined,'classic-directory-info');
 const marks=make('div',undefined,'classic-directory-marks');
 marks.append(make('span','Entreprise fondatrice','classic-directory-founder'),make('span','✓ Entreprise vérifiée','classic-directory-verified'));
 info.append(marks,make('h3','Mécascope','classic-directory-name'),make('p','Mulsanne (72) · Sarthe','classic-directory-location'),make('p','Recherche automobile et expertise mécanique','classic-directory-tagline'));
 const services=make('ul',undefined,'classic-directory-services');
 for(const service of ['Véhicules et pièces rares','Moteurs et boîtes de vitesses','Inspection préachat','Analyse d’annonces et conseils'])services.append(make('li',service));
 info.append(services);
 const bottom=make('div',undefined,'classic-directory-bottom');
 const rating=make('span','★★★★★  5/5','classic-directory-stars');rating.title='Note déclarée par l’exploitant';rating.setAttribute('aria-label','Note déclarée : cinq étoiles sur cinq');
 const button=action('Voir la fiche entreprise',()=>open(row),true);button.classList.add('classic-directory-open');
 bottom.append(rating,button);card.append(logo,info,bottom);
 card.addEventListener('click',e=>{if(!e.target.closest('button,a'))open(row)});
 return card;
}
function companyRow(row,open){
 if(row.official)return classicDirectoryRow(row,open);
 const card=make('article',undefined,'directory-compact-row'),logo=companyLogo(row),info=make('div',undefined,'directory-compact-info');
 info.append(make('h3',row.company),make('p',[row.profession,row.city].filter(Boolean).join(' · ')));
 if(row.verified_at)info.append(make('span','✓ Entreprise vérifiée','directory-compact-check'));
 const button=action('Voir la fiche entreprise',()=>open(row),true);
 card.append(logo,info,button);card.addEventListener('click',e=>{if(!e.target.closest('button,a'))open(row)});return card;
}
function companyDetail(row,back,openMemberProfile){
 const panel=make('section',undefined,'panel business-panel business-company-detail company-showcase');
 const nav=make('div',undefined,'company-showcase-nav');nav.append(action('← Retour à l’annuaire',back));panel.append(nav);
 const official=row.official,verified=official||!!row.verified_at;
 const hero=make('div',undefined,'company-showcase-hero');if(official)hero.style.backgroundImage="linear-gradient(90deg,#090909ee,#09090955),url('assets/clubhouse-desktop-day.webp')";
 hero.append(make('span','ANNUAIRE DU CERCLE · VITRINE PROFESSIONNELLE','company-kicker'));
 const head=make('div',undefined,'company-showcase-head');head.append(companyLogo(row));const title=make('div');title.append(make('h2',row.company),make('p',[row.profession,row.city].filter(Boolean).join(' · ')));if(row.member_id&&row.pseudo){const member=make('p',undefined,'business-member');member.append(document.createTextNode('Membre : '),memberLink(row,make('strong',row.pseudo),openMemberProfile));title.append(member)}head.append(title);hero.append(head);
 const marks=make('div',undefined,'business-company-marks');if(verified)marks.append(verifiedLabel(row));if(official)marks.append(officialMark(),make('strong','★★★★★  5/5 · note déclarée','company-stars'));hero.append(marks);panel.append(hero);
 const links=make('div',undefined,'company-showcase-links');const socials=official?{facebook:'https://www.facebook.com/profile.php?id=61597049507723'}:row.social||{};
 for(const [url,label] of [[row.website|| (official?'https://xn--mcascope-b1a.fr/':''),'Visiter le site internet'],...([['facebook','Facebook'],['instagram','Instagram'],['tiktok','TikTok'],['linkedin','LinkedIn'],['google_reviews','Avis Google'],['trustpilot','Trustpilot']].map(([key,label])=>[socials[key],label]))]){const a=privateLink(url,label);if(a){a.className='button outline';links.append(a)}}
 if(row.contact?.email){const a=make('a','Contacter par e-mail','button outline');a.href='mailto:'+row.contact.email;links.append(a)}if(row.contact?.phone){const a=make('a',row.contact.phone,'button outline');a.href='tel:'+row.contact.phone.replace(/[^+0-9]/g,'');links.append(a)}panel.append(links);
 const intro=make('section',undefined,'company-showcase-section');intro.append(make('span','À PROPOS','company-kicker'),make('h3',official?'L’expertise automobile au service de vos ambitions':'Présentation de l’entreprise'),make('p',official?'Mécascope accompagne les particuliers dans leurs recherches automobiles, de la pièce détachée au véhicule de collection ou de prestige. Basée près du Mans, l’entreprise propose un accompagnement personnalisé adapté à chaque projet, avec une branche dédiée à l’automobile d’exception : MS Prestige.':row.description));if(row.sector)intro.append(make('p','Secteur : '+row.sector));panel.append(intro);
 if(official){const services=make('section',undefined,'company-showcase-section');services.append(make('span','NOS DOMAINES D’EXPERTISE','company-kicker'),make('h3','Deux univers, une même passion automobile'));const grid=make('div',undefined,'company-service-grid');
 for(const [name,desc,img] of [['Recherche de véhicules','Recherche ciblée selon le budget, le modèle, les options et les critères du client. Identification de pistes et accompagnement dans la sélection.','section-day-radar.webp'],['Recherche de pièces automobiles','Recherche de pièces mécaniques, moteurs, boîtes de vitesses et références difficiles à trouver, auprès de fournisseurs et spécialistes.','section-day-outils.webp'],['MS Prestige','Recherche de véhicules d’exception, de sport et de collection, accompagnement à l’achat et à la vente, conciergerie automobile.','concierge-editorial.webp'],['Le Cercle privé Prestige','Club réservé aux propriétaires de véhicules de prestige vérifiés : échanges, garages virtuels, événements et réseau de partenaires.','section-day-paddock.webp']]){const card=make('article',undefined,'company-service-card'),photo=make('img');photo.src='assets/'+img;photo.alt='Illustration de '+name;photo.loading='lazy';const copy=make('div');copy.append(make('h4',name),make('p',desc));card.append(photo,copy);grid.append(card)}services.append(grid);panel.append(services)}
 const checks=make('section',undefined,'company-showcase-section company-showcase-checks');checks.append(make('span','CONFIANCE & TRANSPARENCE','company-kicker'),make('h3','Contrôles et certification'));if(verified)checks.append(verifiedLabel(row));const checkList=make('dl',undefined,'business-detail-checks');const values=official?{registration:'Validé — entreprise immatriculée',insurance:'Validé — assurance professionnelle',identity:'Validé — exploitant identifié',reputation:'5/5 — note déclarée par l’exploitant, non actualisée automatiquement',partnership:'Entreprise fondatrice'}:row.verification||{};
 for(const [key,label] of [['registration','Existence et immatriculation'],['insurance','Assurance professionnelle'],['identity','Identité du dirigeant'],['reputation','Réputation et avis'],['partnership','Statut du partenariat']]){checkList.append(make('dt',label),make('dd',values[key]||'Non renseigné'))}checks.append(checkList,make('p',official?'Contrôles confirmés par Éric, exploitant et responsable de l’annuaire. Les justificatifs restent confidentiels.':'Les justificatifs restent confidentiels. Le label atteste d’un examen du dossier, pas d’une garantie de résultat.','business-member'));panel.append(checks);return panel
}
export async function openDirectoryReview({call,api}){
 const d=make('dialog',undefined,'business-dialog business-dossier-dialog'),head=make('div',undefined,'business-review-dialog-head'),content=make('div');head.append(make('h2','Validation des entreprises'),action('Fermer',()=>d.close()));d.append(head,content);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();
 async function refresh(){content.replaceChildren(make('p','Chargement…'));try{const data=await call('directory-list');if(!d.isConnected)return;content.replaceChildren(make('p','Espace réservé au Président. Contrôlez les justificatifs et le règlement avant publication.'));for(const row of data.renewals||[]){const tile=make('div',undefined,'tile');tile.append(make('h3',row.company),make('p','Validité : '+(row.paid_until?.slice(0,10)||'à confirmer')),action('Confirmer un renouvellement',async()=>{const paidUntil=prompt('Nouvelle échéance réglée (AAAA-MM-JJ) :');if(!paidUntil)return;try{await call('directory-renew',{id:row.id,paidUntil,billingConfirmed:true});await refresh()}catch(e){tile.append(make('p',e.message))}}));content.append(tile)}if(!data.pending.length)content.append(make('p','Aucune fiche en attente.'));for(const row of data.pending){const card=businessCard(row),feedback=make('p','','formnote');card.append(privateReview(row,api));for(const [status,label] of [['published','Confirmer le partenariat et publier'],['rejected','Refuser la fiche']]){const button=action(label,async()=>{try{if(status==='published'&&!confirm('Confirmez-vous avoir contrôlé l’identité, l’existence légale, la conformité, la réputation et le sérieux de l’entreprise, puis validé son règlement ou son partenariat ?'))return;const paidUntil=status==='published'?prompt('Fin de validité du règlement ou partenariat (AAAA-MM-JJ) :'):null;if(status==='published'&&!paidUntil)return;await call('directory-review',{id:row.id,status,updated_at:row.updated_at,billingConfirmed:status==='published',checksConfirmed:status==='published',paidUntil});await refresh()}catch(e){feedback.textContent=e.message}},status==='published');if(status==='published'&&!row.complete)button.disabled=true;card.append(button)}card.append(feedback);content.append(card)}}catch(e){content.replaceChildren(make('p',e.message))}}
 await refresh();
}
export async function renderDirectory(root,{call,navigate,openMemberProfile,president,encodeFile,api,dreamStyleRow}){
 const intro=section('L’Annuaire du Cercle','business-hero business-directory-hero');const copy=make('div',undefined,'business-directory-intro');copy.append(make('p','Découvrez un réseau d’entreprises soigneusement sélectionnées pour leur sérieux, leur réputation et leur professionnalisme. Le référencement est proposé à 49 € HT par mois ou inclus dans les offres Essentiel, Prestige et Signature.'),action('Découvrir les offres Partenaire Prestige',()=>navigate('partenaires')));const header=make('div',undefined,'business-directory-intro-grid');const side=make('div',undefined,'business-directory-top-actions'),notice=selectionNotice();let own=null;
 const propose=action('Proposer mon entreprise',()=>editor(root,call,own,refresh,encodeFile,api),true);propose.disabled=true;const status=make('p','','business-directory-own-status');side.append(notice,propose,status);header.append(copy,side);intro.append(header);const body=section('Rechercher une entreprise','business-directory-search-panel');root.append(intro,selectionCriteria(),body);
 const search=make('input');search.type='search';search.placeholder='Ex. agent immobilier, architecte, Le Mans';search.setAttribute('aria-label','Rechercher un métier ou une entreprise');
 const toolbar=make('div',undefined,'business-search directory-global-search');toolbar.append(search);
 const feature=make('section',undefined,'directory-featured-section'),categories=make('section',undefined,'directory-category-section'),results=make('section',undefined,'directory-results-section');
 const categoryGrid=make('div',undefined,'directory-category-grid'),categoryTitle=make('h3','Explorer les secteurs d’activité');
 categories.append(categoryTitle,categoryGrid);
 const nav=make('div',undefined,'directory-results-nav'),back=action('← Tous les secteurs',()=>{selected=null;search.value='';page=0;paint();body.scrollIntoView({block:'start',behavior:'smooth'})}),heading=make('h3','');
 nav.append(back,heading);
 const result=make('p','Chargement…','business-member');result.setAttribute('role','status');
 const grid=make('div',undefined,'garage-list dream-list business-directory-list'),pagination=make('div',undefined,'directory-pagination');
 results.append(nav,result,grid,pagination);results.hidden=true;
 const error=make('p','Chargement de l’annuaire…','directory-load-status');error.setAttribute('role','status');
 let detail=null,selected=null,page=0,all=[],loaded=false;const pageSize=12;
 const showList=()=>{if(detail){detail.remove();detail=null}body.hidden=false;body.scrollIntoView({block:'start',behavior:'smooth'})};
 function open(row){if(detail)detail.remove();body.hidden=true;detail=companyDetail(row,showList,openMemberProfile);root.append(detail);detail.scrollIntoView({block:'start',behavior:'smooth'})}
 function featuredCompany(){
  const c=approvedCampaigns['directory-feature'],now=Date.now();
  if(campaignCurrent(c,now)&&c.company&&c.website){
   const match=all.find(x=>x.verified_at&&x.company===c.company&&(x.website===c.website||x.website+'/'===c.website));
   if(match)return {row:match,sponsored:true};
  }
  const row=all.find(x=>x.official);return row?{row,sponsored:false}:null;
 }
 function renderOverview(){
  feature.replaceChildren();const active=featuredCompany();feature.hidden=!active;
  if(active){const title=make('div',undefined,'directory-feature-title');title.append(make('h3','Entreprise à la une'),make('span',active.sponsored?'Publicité · Partenaire Prestige':'Mécascope · Entreprise fondatrice','directory-feature-label'));feature.append(title,companyRow(active.row,open))}
  categoryGrid.replaceChildren();
  for(const name of sectors){
   const count=all.filter(x=>x.sector===name).length;
   const button=make('button',undefined,'directory-category-button');button.type='button';
   const label=make('span',undefined,'directory-category-label');label.append(make('strong',name==='Autre'?'Autres secteurs':name),make('small',count+' entreprise'+(count===1?'':'s')));
   button.append(label,make('span','→','directory-category-arrow'));button.onclick=()=>{selected=name;page=0;paint();results.scrollIntoView({block:'start',behavior:'smooth'})};categoryGrid.append(button)
  }
 }
 function paint(){
  if(!loaded)return;
  const query=search.value.trim(),overview=selected===null&&!query;
  feature.hidden=!overview||!featuredCompany();categories.hidden=!overview;results.hidden=overview;
  if(overview){renderOverview();return}
  const found=all.filter(x=>directoryMatches(x,query,selected||''));const pages=Math.max(1,Math.ceil(found.length/pageSize));page=Math.min(page,pages-1);
  heading.textContent=selected||'Résultats de recherche';result.textContent=found.length+' entreprise'+(found.length===1?'':'s')+' trouvée'+(found.length===1?'':'s');
  grid.replaceChildren(...found.slice(page*pageSize,(page+1)*pageSize).map(row=>companyRow(row,open)));
  if(!found.length)grid.append(make('p',query?'Aucune fiche ne correspond à cette recherche.':'Aucune entreprise publiée dans ce secteur pour le moment.'));
  pagination.replaceChildren();pagination.hidden=pages<=1;
  if(pages>1){const move=n=>{page=n;paint();results.scrollIntoView({block:'start',behavior:'smooth'})};const prev=action('← Précédent',()=>move(page-1)),next=action('Suivant →',()=>move(page+1));prev.disabled=page===0;next.disabled=page===pages-1;pagination.append(prev,make('span','Page '+(page+1)+' / '+pages),next)}
 }
 search.oninput=()=>{page=0;paint()};body.append(toolbar,error,feature,categories,results);feature.hidden=true;categories.hidden=true;
 async function refresh(){let data;try{data=await call('directory-list')}catch(e){error.hidden=false;error.textContent=e.message;return}if(!body.isConnected)return;
  all=Array.isArray(data.list)?data.list:[];loaded=true;error.hidden=true;paint();
  own=data.own;const statusText={pending:'Dossier en cours de vérification',published:'Votre fiche est publiée',rejected:'Dossier à compléter après refus'};propose.disabled=false;propose.textContent=own?'Modifier ma fiche':'Proposer mon entreprise';status.replaceChildren();if(own){status.append(document.createTextNode(statusText[own.status]||''),document.createTextNode(' · '));const remove=make('button','Retirer ma fiche','business-inline-remove');remove.type='button';remove.onclick=async()=>{if(confirm('Retirer définitivement votre fiche de l’annuaire ?')){try{await call('directory-remove',{});await refresh()}catch(e){result.textContent=e.message}}};status.append(remove)}
 }
 await refresh();
}

export async function openAdmissionDirectory(root,{call,encodeFile,api,refresh}){const data=await call('directory-list');editor(root,call,data.own,refresh,encodeFile,api);}
