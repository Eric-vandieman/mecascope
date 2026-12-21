const placements=[
 ['accueil','Accueil Prestige','149 € / mois','Bandeau sous la présentation du club.','clubhouse-desktop-day.webp'],
 ['fil','Fil du Cercle','99 € / mois','Publication partenaire entre les publications des membres.','section-day-salon.webp'],
 ['gazette','Gazette Prestige','59 € / édition ou 199 € / 4 éditions','Encart dans l’édition hebdomadaire.','section-day-actualites.webp'],
 ['paddock','Paddock des passionnés','149 € / mois','Partenaire d’un jeu ou d’un défi.','section-day-paddock.webp'],
 ['radar','Radar Prestige','99 € / mois','Encart contextualisé dans la veille automobile.','section-day-radar.webp'],
 ['outils','Outils du club','79 € / mois','Encart associé à un calculateur pertinent.','section-day-outils.webp'],
 ['article','Article sponsorisé','99 € / article','Présentation éditoriale identifiée dans la Gazette.','concierge-editorial.webp'],
 ['event','Événements Prestige','Dès 490 € / événement','Présence partenaire sur les supports de l’événement.','section-day-paddock.webp'],
 ['directory','Annuaire du Cercle','Inclus dans les packs','Fiche professionnelle consultable dans l’annuaire.','section-day-account.webp']
];
const packs=[
 {name:'Essentiel',price:149,items:['directory','fil'],features:['Fiche entreprise dans l’annuaire','Publication dans le Fil du Cercle','Statistiques mensuelles']},
 {name:'Prestige',price:349,items:['directory','fil','accueil','gazette'],features:['Tous les avantages Essentiel','Bandeau sur Accueil Prestige','2 éditions de la Gazette par mois','Visibilité renforcée']},
 {name:'Signature',price:599,items:['directory','fil','accueil','gazette','article'],features:['Tous les avantages Prestige','4 éditions de la Gazette par mois','1 article sponsorisé par mois','Exclusivité sectorielle sous réserve de disponibilité']}
];
const make=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
const action=(txt,fn,primary=false)=>{const b=make('button',txt,'button '+(primary?'primary':'outline'));b.type='button';b.onclick=fn;return b};
const list=items=>{const ul=make('ul');for(const t of items)ul.append(make('li',t));return ul};
function section(title,cls=''){const p=make('section',undefined,'panel business-panel '+cls);p.append(make('h2',title));return p}
function contact(root,call,title,price){
 const d=make('dialog',undefined,'business-dialog'),f=make('form'),close=action('Annuler',()=>d.close()),submit=make('button','Transmettre à Éric','button primary');submit.type='submit';const feedback=make('p','','formnote');feedback.setAttribute('role','status');
 const lbl=make('label','Votre projet (facultatif, sans coordonnées personnelles)');const field=make('textarea');field.maxLength=800;lbl.append(field);
 f.append(make('h2','Demander '+title),make('p',price+' HT · Sous réserve de validation des disponibilités. Aucun paiement à cette étape.'),lbl,close,submit,feedback);d.append(f);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();
 f.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await call('phone-send',{body:'[Partenaire Prestige] Demande : '+title+' — '+price+' HT. '+field.value});feedback.textContent='Votre demande a été transmise à Éric.';close.textContent='Fermer';field.disabled=true}catch(e){feedback.textContent=e.message;submit.disabled=false}};
}
function mock(p){
 const [id,title,price,desc,img]=p,card=make('article',undefined,'business-preview'),screen=make('div',undefined,'business-screen business-'+id),bar=make('div','MÉCASCOPE PRESTIGE','business-screenbar');
 screen.append(bar);const hero=make('div',undefined,'business-mockhero');hero.style.backgroundImage='url(assets/'+img+')';hero.append(make('strong',title));const ad=make('div',undefined,'business-ad');ad.append(make('small',id==='directory'?'FICHE ENTREPRISE':'PARTENAIRE PRESTIGE · EXEMPLE'),make('strong','Votre entreprise'),make('span',id==='directory'?'Activité · Voir le site':'Découvrir l’entreprise'));
 if(id==='fil'||id==='outils'||id==='radar'||id==='paddock'){screen.append(hero,make('div','Contenu du Cercle','business-mockrow'),ad,make('div','Contenu du Cercle','business-mockrow'))}else screen.append(hero,ad);
 card.append(screen,make('h3',title),make('p',desc));return card;
}
export function renderPartners(root,{call,navigate}){
 const intro=section('Votre entreprise au cœur du Cercle','business-hero');intro.append(make('p','Présentez vos services aux membres vérifiés de Mécascope Prestige. Choisissez un partenariat ou un emplacement à la carte.'),action('Voir l’annuaire du Cercle',()=>navigate('annuaire')));root.append(intro);
 const area=section('Les offres de partenariat'),grid=make('div',undefined,'business-pack-grid'),details=section('Aperçu de votre diffusion'),preview=make('div',undefined,'business-preview-grid'),detailTitle=make('p',''),cards=[];
 function select(pack){detailTitle.textContent=pack.name+' · '+pack.price+' € HT / mois — les emplacements inclus';preview.replaceChildren(...pack.items.map(id=>mock(placements.find(p=>p[0]===id))));for(const [card,p] of cards)card.classList.toggle('selected',p===pack)}
 for(const pack of packs){const card=make('article',undefined,'business-pack');card.append(make('h3',pack.name),make('strong',pack.price+' €','business-price'),make('p','HT / mois'),list(pack.features),action('Voir la diffusion',()=>select(pack)),action('Demander cette offre',()=>contact(root,call,pack.name,pack.price+' € / mois'),true));cards.push([card,pack]);grid.append(card)}
 area.append(grid);details.append(detailTitle,make('p','Représentations illustratives : aucune campagne n’est activée avant validation.'),preview);root.append(area,details);select(packs[1]);
 const custom=section('Emplacements à la carte'),items=make('div',undefined,'business-preview-grid');for(const p of placements.filter(x=>x[0]!=='directory')){const card=mock(p);card.append(make('strong',p[2]+' HT'),action('Demander cet emplacement',()=>contact(root,call,p[1],p[2]),true));items.append(card)}custom.append(items);root.append(custom);
}
const sectors=['Automobile','Immobilier','Finance et assurances','Artisanat et bâtiment','Commerce','Conseil et services','Hôtellerie et restauration','Santé et bien-être','Technologie','Voyages et loisirs','Autre'];
export const normalizeSearch=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\bagent(?:e)?s?\b|\bagences?\b/g,'agenc').replace(/\bimmobili\w*/g,'immobili').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
export const directoryMatches=(row,q,sector='')=>(!sector||row.sector===sector)&&normalizeSearch(q).split(' ').filter(Boolean).every(w=>normalizeSearch([row.company,row.profession,row.sector,row.city,row.description,row.keywords,row.pseudo].join(' ')).includes(w));
function businessCard(row){const c=make('article',undefined,'business-directory-card'),mark=make('span',row.company.slice(0,2).toUpperCase(),'business-monogram'),head=make('div');head.append(make('h3',row.company),make('p',row.profession+' · '+row.city));const top=make('div',undefined,'business-directory-head');top.append(mark,head);c.append(top,make('span',row.sector,'business-sector'),make('p',row.description),make('p','Membre : '+(row.pseudo||'Votre fiche'),'business-member'));if(row.website){try{const u=new URL(row.website);if(['http:','https:'].includes(u.protocol)){const a=make('a','Visiter le site internet','button outline');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';c.append(a)}}catch{}}return c}
function editor(root,call,own,refresh){
 const d=make('dialog',undefined,'business-dialog'),f=make('form'),grid=make('div',undefined,'business-fields'),error=make('p','','formnote');error.setAttribute('role','status');
 const fields=[['company','Nom de l’entreprise',150,true],['profession','Métier / activité',150,true],['sector','Secteur',100,true],['city','Ville / zone d’intervention',150,true],['website','Site internet',500,false],['keywords','Mots-clés (ex. agent immobilier, achat, vente)',300,false],['description','Présentation des services',2000,true]];
 for(const [key,title,max,required] of fields){const label=make('label',title),input=make(key==='description'?'textarea':key==='sector'?'select':'input');input.name=key;input.required=required;input.maxLength=max;if(key==='sector'){for(const name of ['Sélectionner un secteur',...sectors]){const opt=make('option',name);opt.value=name=== 'Sélectionner un secteur'?'':name;input.append(opt)}}input.value=own?.[key]||'';label.append(input);grid.append(label)}
 const consent=make('label',undefined,'business-consent'),check=make('input');check.type='checkbox';check.name='consent';check.required=true;consent.append(check,make('span','J’accepte que cette fiche et son site professionnel soient visibles par les membres validés, après contrôle par Éric. Ne publiez pas de coordonnées personnelles.'));
 const submit=make('button','Soumettre ma fiche','button primary');submit.type='submit';f.append(make('h2',own?'Modifier ma fiche':'Proposer mon entreprise'),grid,consent,action('Annuler',()=>d.close()),submit,error);d.append(f);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();
 f.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await call('directory-save',{...Object.fromEntries(new FormData(f)),consent:check.checked});d.close();await refresh()}catch(e){error.textContent=e.message;submit.disabled=false}};
}
export async function renderDirectory(root,{call,navigate,president}){
 const intro=section('Le réseau professionnel des membres','business-hero');intro.append(make('p','Retrouvez les entreprises du Cercle par métier, secteur ou localisation. Les fiches sont proposées gratuitement et contrôlées avant publication.'),action('Découvrir les offres Partenaire Prestige',()=>navigate('partenaires')));const body=section('Rechercher une entreprise');root.append(intro,body);
 const search=make('input');search.type='search';search.placeholder='Ex. agent immobilier, architecte, Le Mans';search.setAttribute('aria-label','Rechercher un métier ou une entreprise');const filter=make('select');filter.setAttribute('aria-label','Secteur d’activité');for(const s of ['Tous les secteurs',...sectors]){const o=make('option',s);o.value=s==='Tous les secteurs'?'':s;filter.append(o)}const toolbar=make('div',undefined,'business-search');toolbar.append(search,filter);const result=make('p','Chargement…','business-member');result.setAttribute('role','status');const grid=make('div',undefined,'business-directory-grid'),ownArea=make('div'),reviews=make('div');body.append(toolbar,result,grid,ownArea,reviews);
 async function refresh(){let data;try{data=await call('directory-list')}catch(e){result.textContent=e.message;return}if(!body.isConnected)return;
  function paint(){const found=data.list.filter(x=>directoryMatches(x,search.value,filter.value));result.textContent=found.length+' entreprise'+(found.length===1?'':'s')+' trouvée'+(found.length===1?'':'s');grid.replaceChildren(...found.map(businessCard));if(!found.length)grid.append(make('p',search.value||filter.value?'Aucune fiche ne correspond à cette recherche.':'Aucune entreprise publiée pour le moment.'))}
  search.oninput=filter.onchange=paint;paint();
  const own=data.own,statusText={pending:'En attente de validation',published:'Publiée',rejected:'À modifier après refus'};
  ownArea.replaceChildren();const my=section('Mon entreprise');if(own){my.append(make('p',statusText[own.status]),businessCard(own))}my.append(action(own?'Modifier ma fiche':'Proposer mon entreprise',()=>editor(root,call,own,refresh),true));if(own)my.append(action('Retirer ma fiche',async()=>{if(confirm('Retirer définitivement votre fiche de l’annuaire ?')){try{await call('directory-remove',{});await refresh()}catch(e){result.textContent=e.message}}}));ownArea.append(my);
  reviews.replaceChildren();if(president){const review=section('Fiches à valider · Président');if(!data.pending.length)review.append(make('p','Aucune fiche en attente.'));for(const row of data.pending){const card=businessCard(row),feedback=make('p','','formnote');for(const [status,label] of [['published','Valider la publication'],['rejected','Refuser la fiche']])card.append(action(label,async()=>{try{await call('directory-review',{id:row.id,status,updated_at:row.updated_at});await refresh()}catch(e){feedback.textContent=e.message}},status==='published'));card.append(feedback);review.append(card)}reviews.append(review)}
 }
 await refresh();
}
