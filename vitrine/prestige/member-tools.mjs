import {feeEstimate,registrationEstimate,importEstimate,tripEstimate,amount} from './member-tools-core.mjs?v=1';
const make=(tag,txt,cls)=>{const a=document.createElement(tag);if(txt!=null)a.textContent=txt;if(cls)a.className=cls;return a};
const euro=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(n);
const fmt=(n,d=2)=>new Intl.NumberFormat('fr-FR',{maximumFractionDigits:d}).format(n);
const cardData=[['classic','Sans carte'],['black','Black'],['gold','Gold'],['vip','VIP'],['signature','Signature']];
const modes=[['achat','Achat · vendeur extérieur'],['vente','Vente · acheteur extérieur'],['achat-reseau','Achat · entre membres'],['vente-reseau','Vente · entre membres'],['exclusive','Vente · exclusivité Off Market vérifiée']];
const currencies=['EUR','USD','GBP','CHF','CAD','AUD','JPY','AED','SEK','PLN'].map(x=>[x,x]);
function field(parent,label,{options,value='',step='0.01',max=1e9,min=0}={}){
 const l=make('label',label,'tools-field'),i=make(options?'select':'input');if(options){for(const [v,t] of options){const o=make('option',t);o.value=v;i.append(o)}}else{i.type='number';i.inputMode='decimal';i.min=String(min);i.max=String(max);i.step=String(step)}i.value=String(value);l.append(i);parent.append(l);return i;
}
function action(text,fn){const b=make('button',text,'button outline tools-action');b.type='button';b.addEventListener('click',fn);return b}
function source(text,url){const a=make('a',text,'tools-source');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
function card(grid,title,description,icon){const c=make('section',null,'tools-card'),head=make('div',null,'tools-card-head'),mark=make('span',icon,'tools-icon');mark.setAttribute('aria-hidden','true');head.append(mark,make('h3',title));c.append(head,make('p',description,'tools-description'));const f=make('div',null,'tools-fields'),out=make('div',null,'tools-result');out.setAttribute('aria-live','polite');c.append(f,out);grid.append(c);return {c,f,out}}
function results(out,title,total,rows=[]){const h=make('div',null,'tools-total');h.append(make('span',title),make('strong',total));out.replaceChildren(h);for(const [k,v] of rows){const line=make('div',null,'tools-result-row');line.append(make('span',k),make('b',v));out.append(line)}}
function warning(out){out.replaceChildren(make('p','Renseignez des valeurs valides pour obtenir une estimation.','tools-note'))}
function num(i){return i.value.trim()===''||!i.checkValidity()?null:amount(i.value)}
function watch(f,fn){f.addEventListener('input',fn);f.addEventListener('change',fn);fn()}
function note(c,text){c.append(make('p',text,'tools-note'))}
export function renderMemberTools(root,{tier='classic',onContact=()=>{}}={}){
 const shell=make('section',null,'member-tools'),hero=make('div',null,'tools-hero');hero.append(make('span','MÉCASCOPE PRESTIGE','tools-eyebrow'),make('h2','Vos outils automobiles'),make('p','Anticipez vos coûts, comparez vos scénarios et préparez vos projets en toute confidentialité.'));shell.append(hero);
 const grid=make('div',null,'tools-grid');shell.append(grid);root.append(shell);
 {
  const {c,f,out}=card(grid,'Honoraires de transaction','Simulez les commissions selon votre carte et le type de projet.','%');
  const status=field(f,'Carte Privilège',{options:cardData,value:String(tier).startsWith('vip')?'vip':String(tier).startsWith('gold')?'gold':String(tier).startsWith('black')?'black':'classic'}),mode=field(f,'Votre projet',{options:modes,value:'achat'}),price=field(f,'Prix du véhicule (€)',{value:100000,step:'0.01'});
  watch(f,()=>{let p=num(price);if(p===null)return warning(out);let {rate,fee}=feeEstimate(p,status.value,mode.value),sale=mode.value==='exclusive'||mode.value.startsWith('vente');results(out,'Commission indicative',euro(fee),[['Taux',fmt(rate)+' %'],[sale?'Net vendeur hors autres frais':'Prix + commission',euro(sale?p-fee:p+fee)]])});
  note(c,'Par partie. Le taux de 1 % Off Market est réservé au vendeur après vérification de l’exclusivité. Signature : contrat valide requis. Autres prestations sur devis.');c.append(action('Confier mon projet à Éric',onContact));
 }
 {
  const {c,f,out}=card(grid,'Convertisseur de devises','Comparez un prix étranger avec son équivalent en euros ou dans une autre devise.','€');
  const price=field(f,'Montant',{value:100000}),from=field(f,'Devise de départ',{options:currencies,value:'GBP'}),to=field(f,'Devise d’arrivée',{options:currencies,value:'EUR'}),rate=field(f,'Taux : 1 unité de départ = … unités d’arrivée',{value:'',step:'any',max:1000000});
  let run=0,origin=make('p','Chargement du taux de référence…','tools-note');c.append(origin);const refresh=action('Actualiser le taux',fetchRate);c.append(refresh);
  const recalc=()=>{const p=num(price),r=num(rate);if(p===null||r===null||r===0)return warning(out);results(out,'Montant converti',new Intl.NumberFormat('fr-FR',{style:'currency',currency:to.value}).format(p*r),[['Taux utilisé','1 '+from.value+' = '+fmt(r,8)+' '+to.value]])};
  async function fetchRate(){const turn=++run,base=from.value,quote=to.value;rate.value='';recalc();if(base===quote){refresh.disabled=false;rate.value='1';origin.textContent='Devise identique.';recalc();return;}origin.textContent='Chargement du dernier taux de référence…';refresh.disabled=true;try{const resp=await fetch('https://api.frankfurter.dev/v2/rates?base='+encodeURIComponent(base)+'&quotes='+encodeURIComponent(quote),{signal:AbortSignal.timeout(8000),credentials:'omit'});if(!resp.ok)throw Error();const data=await resp.json();const x=data.find(v=>v.base===base&&v.quote===quote&&Number.isFinite(v.rate)&&v.rate>0);if(!x)throw Error();if(turn!==run)return;rate.value=String(x.rate);origin.textContent='Taux de référence Frankfurter du '+x.date+' · hors frais bancaires.';recalc()}catch{if(turn===run)origin.textContent='Taux automatique indisponible. Saisissez votre propre taux.'}finally{if(turn===run)refresh.disabled=false}}
  from.addEventListener('change',fetchRate);to.addEventListener('change',fetchRate);price.addEventListener('input',recalc);rate.addEventListener('input',()=>{run++;refresh.disabled=false;origin.textContent='Taux renseigné manuellement · hors frais bancaires.';recalc()});fetchRate();c.append(source('Source des taux de référence','https://frankfurter.dev/fr/'));
 }
 {
  const {c,f,out}=card(grid,'Carte grise française','Estimez le certificat d’immatriculation d’une voiture particulière.','▤');
  const regions=[['','Tarif manuel / autre cas'],['43','Auvergne-Rhône-Alpes'],['60','Bourgogne-Franche-Comté'],['60','Bretagne'],['60','Centre-Val de Loire'],['53','Corse'],['60','Grand Est'],['43','Hauts-de-France'],['60','Normandie'],['58','Nouvelle-Aquitaine'],['59.5','Occitanie'],['51','Pays de la Loire'],['60','Provence-Alpes-Côte d’Azur']];
  const region=field(f,'Région (barème indicatif 2026)',{options:regions.map(([v,t],i)=>[String(i),t]),value:'0'}),cv=field(f,'Puissance fiscale P.6 (CV)',{value:20,step:1,max:500,min:1}),tariff=field(f,'Prix du cheval fiscal (€)',{value:''}),red=field(f,'Réduction de taxe régionale si applicable',{options:[['0','Aucune'],['50','50 % (si éligible)'],['100','Exonération (si éligible)']],value:'0'}),malus=field(f,'Malus CO₂ / masse à confirmer (€)',{value:0}),extra=field(f,'Autres taxes et majorations (€)',{value:0});
  region.addEventListener('change',()=>{tariff.value=regions[Number(region.value)][0];calc()});
  function calc(){const vals=[cv,tariff,red,malus,extra].map(num);if(vals.some(x=>x===null))return warning(out);const [v,t,r,m,e]=vals,{regional,total}=registrationEstimate({cv:v,tariff:t,reduction:r,malus:m,extra:e});results(out,'Estimation carte grise',euro(total),[['Taxe régionale',euro(regional)],['Taxe fixe et acheminement',euro(13.76)],['Malus et autres taxes renseignés',euro(m+e)]])}
  watch(f,calc);note(c,'Barème régional indicatif 2026, modifiable. Île-de-France et outre-mer : tarif manuel. Vérifiez les réductions, majorations, malus et règles à la date d’immatriculation. Zéro malus n’est pas une confirmation d’exonération.');c.append(source('Calcul officiel et règles Service Public','https://www.service-public.gouv.fr/particuliers/vosdroits/F19211'),source('Tarifs régionaux 2026','https://www.service-public.gouv.fr/particuliers/actualites/A18021?lang=fr'),action('Demander une estimation à Éric',onContact));
 }
 {
  const {c,f,out}=card(grid,'Budget importation','Chiffrez une acquisition à l’étranger, en euros, jusqu’à son immatriculation.','◎');
  const regime=field(f,'Situation fiscale (particulier en France métropolitaine)',{options:[['used','UE · occasion : > 6 mois et > 6 000 km'],['new','UE · véhicule neuf fiscalement'],['outside','Hors UE · taux de droit usuel indicatif'],['custom','Autre cas · taux à préciser']],value:'used'}),price=field(f,'Prix à payer (€) · TTC UE occasion, HT sinon',{value:80000}),transport=field(f,'Transport et assurance (€)',{value:1500}),taxTransport=field(f,'Dont frais entrant dans l’assiette fiscale (€)',{value:0}),duty=field(f,'Droits de douane (%)',{value:0,max:100}),vat=field(f,'TVA française (%)',{value:0,max:100}),registration=field(f,'Carte grise + malus estimés (€)',{value:0}),other=field(f,'Homologation, COC, plaques, honoraires et autres (€)',{value:0});
  function setRegime(){if(regime.value==='used'){duty.value=0;vat.value=0;taxTransport.value=0}else if(regime.value==='new'){duty.value=0;vat.value=20;taxTransport.value=transport.value}else if(regime.value==='outside'){duty.value=10;vat.value=20;taxTransport.value=transport.value}calc()}
  function calc(){let values=[price,transport,taxTransport,duty,vat,registration,other].map(num);if(values.some(x=>x===null)||values[2]>values[1])return warning(out);let [p,t,tt,d,v,r,o]=values;const x=importEstimate({price:p,transport:t,taxTransport:tt,dutyRate:d,taxRate:v,registration:r,other:o});results(out,'Budget total indicatif',euro(x.total),[['Frais en plus du véhicule',euro(x.expenses)],['Droits de douane',euro(x.duty)],['TVA française',euro(x.vat)],['Transport & assurance',euro(t)],['Immatriculation & autres frais',euro(r+o)]])}
  regime.addEventListener('change',setRegime);watch(f,calc);note(c,'Simulation budgétaire, pas un dédouanement. Origine préférentielle, collection, valeur en douane, TVA et malus peuvent changer le résultat. Saisissez tous les frais connus ; aucun malus n’est calculé automatiquement.');c.append(source('Douanes françaises · import hors UE','https://www.douane.gouv.fr/fiche/achat-dun-vehicule-letranger-ou-dans-un-dom-com'),source('Service Public · achat en UE','https://www.service-public.gouv.fr/particuliers/vosdroits/F2991'),action('Confier mon importation à Éric',onContact));
 }
 {
  const {c,f,out}=card(grid,'Coût d’un trajet','Anticipez le carburant et les péages d’une sortie ou d’un rallye.','↗');
  const km=field(f,'Distance totale aller-retour (km)',{value:400}),cons=field(f,'Consommation moyenne (L/100 km)',{value:12}),litre=field(f,'Prix du litre (€)',{value:1.9}),tolls=field(f,'Péages et stationnement (€)',{value:40});
  watch(f,()=>{const d=[km,cons,litre,tolls].map(num);if(d.some(x=>x===null))return warning(out);const x=tripEstimate(...d);results(out,'Budget du trajet',euro(x.total),[['Carburant estimé',fmt(x.fuel)+' L'],['Carburant',euro(x.fuel*d[2])],['Péages et stationnement',euro(d[3])]])});note(c,'Ne comprend pas l’usure ni l’hébergement.');
 }
 {
  const {c,f,out}=card(grid,'Budget annuel automobile','Regroupez assurance, entretien, carburant, garage et autres dépenses.','◷');
  const values=[['Assurance annuelle (€)',1500],['Entretien et réparations annuels (€)',2500],['Carburant annuel (€)',2000],['Gardiennage annuel (€)',0],['Autres dépenses annuelles (€)',0]].map(([label,value])=>field(f,label,{value}));
  watch(f,()=>{const n=values.map(num);if(n.some(x=>x===null))return warning(out);const total=n.reduce((a,b)=>a+b,0);results(out,'Budget annuel',euro(total),[['Équivalent mensuel',euro(total/12)]])});note(c,'Hors décote, financement et coûts non renseignés.');
 }
 {
  const {c,f,out}=card(grid,'Conversions automobiles','Convertissez puissance, distance et couple.','↔');
  const types=[['kw','kW → ch (DIN)',1.3596216173,'ch'],['ch','ch (DIN) → kW',0.73549875,'kW'],['miles','Miles → km',1.609344,'km'],['km','km → miles',1/1.609344,'mi'],['lb','lb-ft → Nm',1.3558179483,'Nm'],['nm','Nm → lb-ft',1/1.3558179483,'lb-ft']];
  const type=field(f,'Conversion',{options:types.map(x=>[x[0],x[1]]),value:'kw'}),v=field(f,'Valeur à convertir',{value:300});
  watch(f,()=>{const n=num(v),x=types.find(x=>x[0]===type.value);if(n===null)return warning(out);results(out,'Résultat',fmt(n*x[2],3)+' '+x[3])});
 }
 note(shell,'Les calculs sont des estimations réalisées sur votre appareil, sans enregistrement des montants ni engagement. Le taux de change est demandé à un service externe sans transmettre le montant saisi.');
}
