const euro=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(n/100);
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const node=(tag,text,cls)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;if(cls)x.className=cls;return x};
export function signatureCard(){const card=node('div',null,'signature-metal-card');card.setAttribute('role','img');card.setAttribute('aria-label','Carte Mécascope Prestige Signature, métal bleu nuit et platine');const emblem=node('div','♔','signature-crown'),m=node('div','M','signature-monogram');card.append(emblem,m,node('div','MÉCASCOPE PRESTIGE','signature-brand'),node('div','SIGNATURE','signature-name'),node('div','GESTION AUTOMOBILE PRIVÉE','signature-sub'));return card}
function button(label,fn,primary=false){const b=node('button',label,'button '+(primary?'primary':'outline'));b.type='button';b.onclick=fn;return b}
function labeled(label,input){const l=node('label',label);l.append(input);return l}
function field(type,placeholder=''){const input=node('input');input.type=type;input.placeholder=placeholder;return input}
function options(select,values){select.replaceChildren();for(const [v,label] of values){const o=node('option',label);o.value=v;select.append(o)}}
function limitsLabel(plan){return plan?.revisionLimit!=null&&plan?.tireLimit!=null?'Plafonds TTC par véhicule et par an : révision '+euro(plan.revisionLimit)+' · pneumatiques '+euro(plan.tireLimit):'Plafonds de révision et de pneumatiques à définir sur devis.'}
function coverageTiles(terms){
 const coverage=node('div',null,'signature-quote-coverage');
 const included=node('section',null,'signature-quote-included'),excluded=node('section',null,'signature-quote-excluded');
 included.append(node('h4','Ce qui est compris dans votre contrat'));
 const inList=node('ul');for(const line of terms.included)inList.append(node('li',line));included.append(inList);
 excluded.append(node('h4','Ce qui n’est pas compris dans votre contrat'));
 const outList=node('ul');for(const line of terms.excluded)outList.append(node('li',line));excluded.append(outList);
 coverage.append(included,excluded);return coverage;
}
function termsDetails(terms,plan){const section=node('details',null,'signature-details');section.append(node('summary','Voir les détails de '+plan.label),node('p',limitsLabel(plan),'signature-caps'),coverageTiles(terms),node('h4','Conditions de votre contrat annuel'),node('p',terms.conditions));return section}
export async function renderSignature(container,{call,cars=[],onSent,president=false}){
 const p=node('section',null,'panel signature-panel');p.append(node('h2','Mécascope Signature'),signatureCard(),node('p','Un seul règlement annuel. Éric prend en charge vos véhicules, établit le calendrier d’entretien selon leur carnet constructeur, coordonne et règle les prestataires pour les prestations comprises. Jusqu’à trois véhicules.'),node('strong','Offre limitée à 3 membres maximum'),node('p','Honoraires de transaction : 1 % entre membres validés · 2 % hors réseau. Ces commissions sont distinctes du contrat annuel, sur devis.'),node('p','Chaque véhicule a son propre tarif ; les montants s’additionnent. Aucun engagement ni paiement avant validation du contrat par Éric, sous réserve de disponibilité.'));
 container.append(p);
 let data;try{data=await call('signature-catalog')}catch(e){p.append(node('p',e.message,'request-error'));return}
 const {catalog,plans,terms}=data;
 const grid=node('div',null,'signature-plans');for(const plan of Object.values(plans)){const t=node('article',null,'tile');t.append(node('h3',plan.label),node('strong',plan.amount===null?'Exclusivement sur devis':euro(plan.amount)+' / an / véhicule'),node('p',limitsLabel(plan),'signature-caps'),termsDetails(terms,plan));grid.append(t)}p.append(grid);
 if(president){p.append(node('p','Mode président : aperçu du configurateur. Aucune demande ne pourra être envoyée.','notice'))}
 const form=node('form',null,'signature-configurator'),rows=node('div'),total=node('section',null,'signature-total'),err=node('p',null,'request-error');err.setAttribute('role','status');
 const items=[];const byId=new Map(catalog.map(x=>[x.id,x]));
 const brands=[...new Set(catalog.map(x=>x.brand))].sort((a,b)=>a.localeCompare(b,'fr'));
 function summary(){
  const selected=items.map(x=>byId.get(x.model.value));
  const sum=selected.reduce((a,v)=>a+(v?plans[v.tier].amount||0:0),0),review=selected.some(v=>!v||plans[v.tier].amount===null);
  total.replaceChildren(node('h3','Votre proposition annuelle'));
  const breakdown=node('ul',null,'signature-quote-vehicles');
  items.forEach((item,i)=>{
   const vehicle=selected[i],plan=vehicle?plans[vehicle.tier]:null;
   const name=vehicle?[vehicle.brand,vehicle.model].join(' '):[item.manualBrand.value,item.manualModel.value].filter(Boolean).join(' ')||'Véhicule à préciser';
   const row=node('li',null,'signature-quote-vehicle'),label=node('div');
   label.append(node('b','Véhicule '+(i+1)+' · '+name),node('p',plan?plan.label:'Classification à confirmer par Éric'),node('p',limitsLabel(plan),'signature-caps'));
   row.append(label,node('b',plan?.amount!=null?euro(plan.amount)+' / an':'Sur devis','signature-quote-price'));breakdown.append(row);
  });
  const price=node('div',null,'signature-quote-total');
  price.append(node('span',review?'Montant annuel indicatif':'Total annuel'),node('strong',review?(sum?euro(sum)+' + véhicules sur devis':'Sur devis'):euro(sum)));
  total.append(breakdown,price,node('p',review?'Éric confirmera le montant total après étude des véhicules non tarifés.':'Un paiement unique pour 12 mois, après validation par Éric.'));
  const coverage=coverageTiles(terms);
  const conditions=node('section',null,'signature-quote-conditions');conditions.append(node('h4','Conditions de votre contrat annuel'),node('p',terms.conditions));
  total.append(coverage,conditions);
  add.disabled=items.length>=3;submit.disabled=president;
 }
 function addVehicle(){
  if(items.length>=3)return;
  const row=node('fieldset',null,'signature-vehicle'),title=node('legend','Véhicule '+(items.length+1)),garage=node('select'),brand=node('select'),model=node('select'),manualBrand=field('text','Marque'),manualModel=field('text','Modèle exact'),year=field('number','2022'),mileage=field('number','25000'),version=field('text','Version / finition exacte'),result=node('p',null,'signature-classification');
  year.required=true;year.min='1886';year.max=String(new Date().getFullYear()+1);mileage.required=true;mileage.min='0';mileage.max='2000000';version.maxLength=120;
  options(garage,[['','Saisie manuelle'],...cars.filter(c=>c.status!=='withdrawn'&&c.details?.market_origin!=='external').map(c=>[c.id,[c.details?.brand,c.details?.model,c.details?.version,c.details?.year].filter(Boolean).join(' ')])]);
  options(brand,[['','Sélectionner une marque'],...brands.map(b=>[b,b]),['other','Autre marque / modèle non référencé']]);brand.required=true;
  const manual=node('div',null,'fields');manual.append(labeled('Marque exacte',manualBrand),labeled('Modèle exact',manualModel));
  function updateModels(){const matches=catalog.filter(x=>x.brand===brand.value).sort((a,b)=>a.model.localeCompare(b.model,'fr',{numeric:true}));options(model,[['','Sélectionner le modèle et la version'],...matches.map(x=>[x.id,x.model]),['other','Modèle / version non référencé']]);if(brand.value==='other')model.value='other';update()}
  function update(){const e=byId.get(model.value),unknown=brand.value==='other'||model.value==='other';manual.hidden=!unknown;manualBrand.required=unknown;manualModel.required=unknown;model.required=true;result.textContent=e?plans[e.tier].label+' · '+(plans[e.tier].amount===null?'Sur devis':euro(plans[e.tier].amount)+' / an'):'Classification à confirmer par Éric';summary()}
  brand.onchange=updateModels;model.onchange=update;manualBrand.oninput=summary;manualModel.oninput=summary;
  garage.onchange=()=>{const c=cars.find(c=>c.id===garage.value);if(!c)return;const d=c.details||{};year.value=d.year||'';mileage.value=d.mileage??'';version.value=d.version||'';const b=brands.find(x=>norm(x)===norm(d.brand));brand.value=b||'other';updateModels();const e=catalog.find(x=>x.brand===b&&norm(x.model)===norm([d.model,d.version].filter(Boolean).join(' ')))||(!d.version&&catalog.find(x=>x.brand===b&&norm(x.model)===norm(d.model)));model.value=e?.id||'other';manualBrand.value=d.brand||'';manualModel.value=d.model||'';update()};
  const inputs=node('div',null,'fields');inputs.append(labeled('Depuis mon garage (facultatif)',garage),labeled('Marque',brand),labeled('Modèle / version',model),labeled('Année',year),labeled('Kilométrage réel (km)',mileage),labeled('Précisions sur la version',version));row.append(title,inputs,manual,result,button('Retirer ce véhicule',()=>{if(items.length===1)return;items.splice(items.findIndex(x=>x.row===row),1);row.remove();items.forEach((v,i)=>v.title.textContent='Véhicule '+(i+1));summary()}));rows.append(row);items.push({row,title,garage,brand,model,manualBrand,manualModel,year,mileage,version});updateModels();
 }
 const add=button('Ajouter un véhicule',addVehicle),consent=field('checkbox'),submit=node('button','Demander mon devis annuel Signature','button primary');consent.required=true;submit.type='submit';form.append(node('h3','Composer mon contrat'),rows,add,total,labeled(' Je confirme avoir pris connaissance des prestations comprises, exclusions et conditions ; ma demande sera étudiée par Éric avant tout paiement.',consent),submit,err);p.append(form);addVehicle();
 form.onsubmit=async e=>{e.preventDefault();if(president||!form.reportValidity())return;submit.disabled=true;err.textContent='';try{await call('signature-request',{vehicles:items.map(x=>({catalogId:byId.has(x.model.value)?x.model.value:null,brand:x.manualBrand.value,model:x.manualModel.value,year:x.year.value,mileage:x.mileage.value,version:x.version.value,garageId:x.garage.value||null})),confirm:consent.checked,termsVersion:terms.version});err.textContent='Demande transmise à Éric. Aucun règlement effectué.';onSent?.()}catch(e){err.textContent=e.message;submit.disabled=false}};
}
