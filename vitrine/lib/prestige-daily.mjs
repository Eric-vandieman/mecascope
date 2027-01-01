import { createHash } from 'node:crypto';
import {marques,architecture,circuit,lexique} from './prestige-games-extra.mjs';
import { publicMember, memberColumns } from './prestige-member.mjs';
const DAY=86400000, epoch=Date.parse('2026-12-19');
const mod=(n,m)=>((n%m)+m)%m;
const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
export const parisDay=(now=new Date())=>{const p=Object.fromEntries(fmt.formatToParts(now).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day};
const cars=[
 ['Porsche 911 GT3 (991.2)','gt3',2017,'Flat-six 4,0 L atmosphérique','500 ch','Une 911 de circuit homologuée pour la route','Moteur six cylindres à plat atmosphérique','Génération 991.2'],
 ['Ferrari 458 Italia','458',2009,'V8 4,5 L atmosphérique','570 ch','Une berlinette italienne à moteur central','V8 atmosphérique','Son nom évoque 4,5 litres et huit cylindres'],
 ['Mercedes-Benz 190 SL','190sl',1955,'4 cylindres 1,9 L','105 ch','Un roadster allemand classique','Quatre cylindres en ligne','Son nom contient le nombre 190'],
 ['Jaguar E-Type Série 1 3.8','etype',1961,'6 cylindres en ligne 3,8 L','265 hp SAE annoncés','Une sportive britannique des années 1960','Long capot et moteur six cylindres en ligne','Présentée en 1961'],
 ['Ferrari F355 Berlinetta','f355',1994,'V8 3,5 L atmosphérique','380 ch','Une berlinette italienne des années 1990','V8 de 3,5 litres','Phares escamotables'],
 ['Porsche 911 Turbo (993)','993',1995,'Flat-six 3,6 L biturbo','408 ch','Une sportive allemande des années 1990','Six cylindres à plat biturbo','Dernière génération de 911 Turbo refroidie par air'],
 ['Alpine A110 1600S','demo-alpine',1972,'4 cylindres en ligne','Version 1600S','Une berlinette française très légère','Moteur arrière','Un modèle associé à l’histoire du rallye'],
 ['Lamborghini Gallardo LP560-4','demo-gallardo',2010,'V10','Version LP560-4','Une sportive italienne à moteur central','Dix cylindres','Transmission intégrale'],
 ['BMW M3 E30','demo-m3',1989,'4 cylindres en ligne','Génération E30','Une sportive allemande dérivée d’une berline','Quatre cylindres','Première génération de M3'],
 ['Aston Martin V8 Vantage 4.3','demo-vantage',2008,'V8 4,3 L','Version 4.3','Une GT britannique','Huit cylindres','Moteur avant'],
].map(([name,asset,year,engine,power,...clues])=>({name,asset,year,engine,power,clues,explanation:name+' : '+engine+'. '+clues[0]+'.'}));
const mechanics=[
 ['À quoi sert un différentiel ?','Permettre aux roues motrices de tourner à des vitesses différentes','À augmenter la cylindrée','À refroidir les freins','En virage, la roue extérieure parcourt une distance supérieure à la roue intérieure.'],
 ['Qu’est-ce qu’un moteur atmosphérique ?','Un moteur sans suralimentation','Un moteur électrique','Un moteur sans échappement','L’air entre sans compresseur ni turbocompresseur.'],
 ['Que désigne un flat-six ?','Six cylindres disposés à plat','Six cylindres en ligne','Six rapports de boîte','Les cylindres sont répartis horizontalement de part et d’autre du moteur.'],
 ['Quel est le rôle d’un turbocompresseur ?','Comprimer l’air admis grâce aux gaz d’échappement','Réduire le nombre de cylindres','Commander les freins','Une turbine entraînée par les gaz d’échappement actionne un compresseur d’air.'],
 ['Qu’est-ce que le couple moteur ?','Un effort de rotation','Une vitesse maximale','Le poids du moteur','Le couple exprime un moment de force, généralement en newtons-mètres.'],
 ['À quoi sert l’ABS ?','Limiter le blocage des roues au freinage','Augmenter la puissance','Supprimer le différentiel','Il module la pression de freinage pour limiter le blocage des roues.'],
 ['Quel est l’intérêt d’un centre de gravité bas ?','Limiter le roulis et les transferts de charge','Augmenter la hauteur du véhicule','Allonger la distance entre les essieux','Un centre de gravité plus bas réduit le moment qui tend à faire basculer la caisse.'],
 ['Quelle est la définition de l’empattement ?','Distance entre les axes avant et arrière','Largeur entre deux roues','Longueur du capot','L’empattement influence notamment l’habitabilité et le comportement dynamique.'],
 ['Qu’est-ce qu’une transmission intégrale ?','Une transmission pouvant entraîner les deux essieux','Une propulsion uniquement','Une boîte sans embrayage','Elle transmet du couple aux roues avant et arrière selon son architecture.'],
 ['Pourquoi utilise-t-on un intercooler ?','Refroidir l’air d’admission comprimé','Chauffer le carburant','Refroidir les pneus','Un air refroidi est plus dense à pression comparable.'],
 ['À quoi correspond la cylindrée ?','Au volume balayé par les pistons','Au volume du réservoir','Au diamètre des jantes','Elle est généralement exprimée en litres ou en centimètres cubes.'],
 ['Qu’est-ce que le sous-virage ?','Le véhicule tourne moins que souhaité','Le véhicule tourne davantage que souhaité','Le moteur coupe automatiquement','Il correspond à une perte relative de capacité directionnelle du train avant.'],
 ['Quel est le rôle d’un amortisseur ?','Contrôler les oscillations de la suspension','Supporter seul tout le poids','Faire tourner les roues','Il dissipe l’énergie des oscillations causées par les mouvements de suspension.'],
 ['Qu’est-ce qu’un frein à disque ?','Un système où des plaquettes serrent un disque','Un frein commandé par le moteur uniquement','Un pneu à gomme dure','Le frottement entre plaquettes et disque ralentit la roue.'],
 ['Qu’est-ce qu’une boîte à double embrayage ?','Une boîte avec deux embrayages pour des trains de rapports distincts','Deux boîtes manuelles indépendantes','Une transmission sans rapports','Cette architecture permet de présélectionner le rapport suivant.'],
 ['À quoi sert un aileron aérodynamique ?','Générer de l’appui selon sa conception','Alléger mécaniquement la voiture','Augmenter la cylindrée','L’appui peut améliorer l’adhérence à vitesse élevée, avec un compromis de traînée.'],
 ['Que mesure le coefficient de traînée Cx ?','Une grandeur caractérisant la résistance aérodynamique','La pression des pneus','La puissance fiscale','La force de traînée dépend aussi de la surface frontale et de la vitesse.'],
 ['Qu’est-ce qu’une carrosserie monocoque ?','Une structure où la coque porte les efforts','Une voiture sans châssis ni structure','Une carrosserie en un seul matériau','La coque contribue à la rigidité structurelle du véhicule.'],
 ['Quel est le principe du freinage régénératif ?','Convertir une partie de l’énergie cinétique en énergie électrique','Transformer le carburant en liquide de frein','Recharger les pneus en air','Le moteur électrique peut fonctionner comme générateur lors du ralentissement.'],
 ['Que signifie une motorisation hybride ?','Associer plusieurs sources de propulsion, généralement thermique et électrique','Utiliser deux carburateurs','Utiliser uniquement un moteur diesel','Les architectures hybrides combinent différentes sources d’énergie pour déplacer le véhicule.'],
];
const pairs=[];for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++)pairs.push([cars[i],cars[j]]);
const triples=[];for(let i=0;i<6;i++)for(let j=i+1;j<6;j++)for(let k=j+1;k<6;k++)triples.push([cars[i],cars[j],cars[k]]);
function question(title,prompt,answer,wrong,explanation,n,extra={}){
 const choices=[...wrong];const correct=mod(n,choices.length+1);choices.splice(correct,0,answer);return {title,question:prompt,choices,correct,explanation,...extra};
}
function alternatives(index,n){const out=[];for(let k=1;out.length<2;k++){const x=cars[mod(index+k*(1+mod(n,3)),cars.length)];if(x!==cars[index]&&!out.includes(x.name))out.push(x.name)}return out}
const shuffleSeed=(day,kind)=>createHash('sha256').update('mecascope-paddock-v1:'+day+':'+kind).digest().readUInt32BE(0);
const bank=(title,rows,n,day,kind)=>{const q=rows[mod(n,rows.length)];return question(title,q[0],q[1],[q[2],q[3]],q[4],shuffleSeed(day,kind))};
const cylinders=[6,8,4,6,8,6,4,10,4,8];
const motorSets=[];for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++)for(let k=j+1;k<cars.length;k++){let a=[i,j,k].sort((a,b)=>cylinders[b]-cylinders[a]);if(cylinders[a[0]]>cylinders[a[1]])motorSets.push(a)}
export function dailyContent(day){
 const n=Math.round((Date.parse(day)-epoch)/DAY),pair=pairs[mod(n*17,pairs.length)].map(({name,asset,engine,power,year})=>({name,asset,engine,power,year}));if(mod(n,2))pair.reverse();
 const mi=mod(n*3,cars.length),m=cars[mi],di=mod(n*7+4,cars.length),detective=cars[di],mech=mechanics[mod(n*7,mechanics.length)],triple=triples[mod(n*7,triples.length)].slice().sort((a,b)=>a.year-b.year);
 const brand=marques[mod(n*7,marques.length)],countries=[...new Set(marques.map(x=>x[1]))].filter(c=>c!==brand[1]),countryIndex=mod(n,countries.length),motor=motorSets[mod(n*7,motorSets.length)];
 return {pair,games:{
 mystery:question('Le détail mystère','Quel modèle se cache derrière ce détail ?',m.name,alternatives(mi,n),m.explanation,n,{asset:'daily-detail-'+(mi+10*mod(Math.floor(n/10),2))}),
 mechanics:question('L’Atelier du connaisseur',mech[0],mech[1],[mech[2],mech[3]],mech[4],n+1),
 chronology:question('La Frise des légendes','Laquelle de ces versions a été présentée ou produite en premier ?',triple[0].name,triple.slice(1).map(x=>x.name),triple.map(x=>x.name+' : '+x.year).join(' · ')+'. Dates de référence des versions représentées.',n+2),
 detective:question('L’Enquête automobile','Identifiez la voiture grâce à ces trois indices.',detective.name,alternatives(di,n+1),detective.explanation,n+3,{clues:detective.clues}),
 engines:question('Le Match des moteurs','Laquelle de ces versions possède le plus de cylindres ?',cars[motor[0]].name,motor.slice(1).map(i=>cars[i].name),motor.map(i=>cars[i].name+' : '+cylinders[i]+' cylindres').join(' · ')+'.',shuffleSeed(day,'engines')),
 brands:question('Le Passeport des marques','Dans quel pays la marque '+brand[0]+' a-t-elle été fondée ?',brand[1],[countries[countryIndex],countries[(countryIndex+1)%countries.length]],brand[0]+' trouve ses origines en '+brand[1]+'.',shuffleSeed(day,'brands')),
 circuit:bank('Le Stratège du circuit',circuit,n,day,'circuit'),
 lexique:bank('Le Langage des passionnés',lexique,n,day,'lexique'),
 design:bank('L’Œil du designer',architecture,n,day,'design')
 }};
}
const kinds=['duel','mystery','mechanics','chronology','detective','engines','brands','circuit','lexique','design'];
const err=(status,message)=>Object.assign(Error(message),{status});
export async function dailyGames(db,uid,now=new Date()){
 const day=parisDay(now),prev=new Date(Date.parse(day)-DAY).toISOString().slice(0,10),data=dailyContent(day);
 const [mine,duels,old]=await Promise.all([db('daily_games','?day=eq.'+day+'&owner_id=eq.'+uid+'&select=kind,choice'),db('daily_games','?day=eq.'+day+'&kind=eq.duel&select=choice&limit=10000'),db('daily_games','?day=eq.'+prev+'&kind=eq.duel&select=choice&limit=10000')]);
 const own=Object.fromEntries(mine.map(x=>[x.kind,x.choice])),counts=rows=>[0,1].map(i=>rows.filter(x=>x.choice===i).length);
 const games=Object.fromEntries(Object.entries(data.games).map(([k,{correct,explanation,...q}])=>[k,{...q,...(own[k]!==undefined?{correct,explanation,choice:own[k]}:{})}]));
 return {day,pair:data.pair,own,games,duelCounts:counts(duels),yesterday:{day:prev,pair:dailyContent(prev).pair,counts:counts(old)},completed:Object.keys(own).filter(k=>kinds.includes(k)).length,score:Object.entries(data.games).filter(([k,q])=>own[k]===q.correct).length};
}
export async function dailyPlay(db,uid,b,now=new Date()){
 const day=parisDay(now);
 if(b.day!==day)throw err(409,'Ce défi est terminé. Actualisez pour découvrir celui du jour.');
 if(!kinds.includes(b.kind)||!Number.isInteger(b.choice)||b.choice<0||b.choice>(b.kind==='duel'?1:2))throw err(400,'Choix invalide.');
 const query='?day=eq.'+day+'&kind=eq.'+b.kind+'&owner_id=eq.'+uid+'&limit=1';
 if((await db('daily_games',query)).length)throw err(409,'Votre participation est déjà enregistrée.');
 try{await db('daily_games','','POST',{day,kind:b.kind,owner_id:uid,choice:b.choice,points:b.kind!=='duel'&&dailyContent(day).games[b.kind].correct===b.choice?10:0})}catch(e){if((await db('daily_games',query)).length)throw err(409,'Votre participation est déjà enregistrée.');throw e}
 return {ok:true};
}

// The monthly rank is aggregated in Postgres; no private fields leave the server.
export async function monthlyRanking(db,uid,now=new Date()){
 const day=parisDay(now),month=day.slice(0,7)+'-01';
 const previousMonth=new Date(Date.parse(month)-DAY).toISOString().slice(0,7)+'-01';
 const end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);
 const [ranking,awards]=await Promise.all([
  db('rpc/meca_prestige_game_ranking','','POST',{p_month:month}),
  db('rpc/meca_prestige_game_close','','POST',{})
 ]);
 const ids=[...new Set([...ranking.map(x=>x.owner_id),...awards.map(x=>x.owner_id),uid])];
 const members=[];
 for(let i=0;i<ids.length;i+=75)members.push(...await db('members','?user_id=in.('+ids.slice(i,i+75).join(',')+')&status=eq.approved&select='+memberColumns+',admission_review'));
 const people=new Map(members.map(x=>[x.user_id,publicMember(x)]));
 const entries=ranking.filter(x=>people.has(x.owner_id)).map(x=>({...people.get(x.owner_id),rank:Number(x.rank),points:Number(x.points),days:Number(x.days),mine:x.owner_id===uid}));
 const past=awards.filter(x=>people.has(x.owner_id)).map(x=>({month:x.month,...people.get(x.owner_id),points:x.points,mine:x.owner_id===uid,claimed:!!x.claimed}));
 return {month,end,previousMonth,previousChampion:past.find(x=>x.month===previousMonth)||null,leaders:entries.slice(0,30),me:entries.find(x=>x.mine)||null,awards:past.filter((x,i)=>i===0||x.mine)};
}
export async function claimGameAward(db,uid,month){
 if(typeof month!=='string'||!/^\d{4}-\d{2}-01$/.test(month))throw err(400,'Mois invalide.');
 const result=await db('rpc/meca_prestige_game_claim','','POST',{p_owner:uid,p_month:month});
 if(!result?.length)throw err(403,'Aucun avantage disponible pour ce mois.');
 return {ok:true};
}
