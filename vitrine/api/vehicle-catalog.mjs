import {localBrands,localModels} from '../vehicle-models-europe.mjs';
import {globalVehicleModels} from '../vehicle-models-global.mjs';
import {supplementalModels} from '../vehicle-models-special.mjs';

// Catalogue multi-sources : VehiclesDB CC-BY 4.0 (2026.11.15), Mécascope,
// puis vPIC NHTSA en complément pour les catégories quads et agricoles.
// Aucune liste ne garantit toutes les variantes de toutes les époques.
// Le formulaire conserve la saisie libre.
const VEHICLE_TYPES={
 automobile:['car','van','truck'],
 moto:['motorcycle'],
 scooter:['moped'],
 quad:[],
 agricole:[],
 collection:['car','van','motorcycle','moped']
};
const NHTSA_TYPES={quad:'off-road vehicle',agricole:'tractor'};
const normalize=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]/g,'').toLowerCase();
const alphabet=(a,b)=>a.localeCompare(b,'fr',{numeric:true,sensitivity:'base'});
const catalog={};
for(const [type,kinds] of Object.entries(VEHICLE_TYPES)){
 const brands=new Map();
 const add=(brand,models)=>{
  if(!brand||!models?.length)return;
  const key=normalize(brand);
  if(!key)return;
  if(!brands.has(key))brands.set(key,{name:brand,models:new Map()});
  const entry=brands.get(key);
  for(const name of models){
   const n=String(name||'').trim(),modelKey=normalize(n);
   if(modelKey&&!entry.models.has(modelKey))entry.models.set(modelKey,n);
  }
 };
 for(const kind of kinds){
  for(const [brand,models] of Object.entries(globalVehicleModels[kind]||{}))add(brand,models);
 }
 if(type==='automobile'||type==='collection'){
  for(const brand of localBrands)add(brand,localModels(brand));
 }
 if(type==='moto'||type==='collection')for(const [brand,models] of Object.entries(supplementalModels.scooter||{}))add(brand,models);
 for(const [brand,models] of Object.entries(supplementalModels[type]||{}))add(brand,models);
 catalog[type]=brands;
}
// Les nouveaux formulaires proposent aussi Utilitaire et Autre.
const utilitaires=new Map();
for(const kind of ['van','truck'])for(const [brand,models] of Object.entries(globalVehicleModels[kind]||{})){
 const key=normalize(brand);
 if(!utilitaires.has(key))utilitaires.set(key,{name:brand,models:new Map()});
 for(const name of models)utilitaires.get(key).models.set(normalize(name),name);
}
catalog.utilitaire=utilitaires;
// Suggestions de marques uniquement : la saisie libre reste disponible pour chaque modèle.
const camperBrands=['Adria','Autostar','Bavaria','Benimar','Burstner','Carado','Carthago','Challenger','Chausson','Concorde','Dethleffs','Eura Mobil','Fleurette','Frankia','Hobby','Hymer','Itineo','Knaus','Laika','Le Voyageur','MC Louis','Niesmann + Bischoff','Pilote','Rapido','Roller Team','Sunlight','Weinsberg','Westfalia'];
catalog.camping=new Map(camperBrands.map(name=>[normalize(name),{name,models:new Map()}]));
const toutesMarques=new Map();
for(const brands of Object.values(catalog))for(const [key,entry] of brands){
 if(!toutesMarques.has(key))toutesMarques.set(key,{name:entry.name,models:new Map()});
 for(const [model,name] of entry.models)toutesMarques.get(key).models.set(model,name);
}
catalog.autre=toutesMarques;
const dedupe=items=>[...new Map(items.filter(x=>x.name).map(x=>[normalize(x.name),x])).values()].sort((a,b)=>alphabet(a.name,b.name));
async function remoteVpic(action,type,make){
 const vehicleType=NHTSA_TYPES[type];
 if(!vehicleType)return [];
 const path=action==='makes'
  ?'GetMakesForVehicleType/'+encodeURIComponent(vehicleType)
  :'GetModelsForMakeIdYear/makeId/'+encodeURIComponent(make)+'/vehicletype/'+encodeURIComponent(vehicleType);
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),3000);
 try{
  const response=await fetch('https://vpic.nhtsa.dot.gov/api/vehicles/'+path+'?format=json',{signal:controller.signal});
  if(!response.ok)throw Error('Catalogue distant indisponible');
  const data=await response.json();
  return (Array.isArray(data.Results)?data.Results:[]).map(m=>action==='makes'
   ?{id:String(m.MakeId??m.Make_ID??''),name:String(m.MakeName??m.Make_Name??'')}
   :{id:String(m.Model_ID??m.ModelId??''),name:String(m.Model_Name??m.ModelName??'')})
   .filter(x=>x.name&&(action==='models'||/^[0-9]{1,7}$/.test(x.id)));
 }finally{clearTimeout(timeout)}
}

// Motorisations documentées via CarQuery (catalogue tiers non exhaustif).
// Pas de proposition supposée compatible : l'année et le modèle sont revérifiés.
const safeValue=(v,n=85)=>String(v||'').trim().slice(0,n);
const legitYear=v=>/^((18|19|20)\d{2})$/.test(String(v||''));
const engineCompare=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const engineLabel=row=>{
 const cc=Number(row.model_engine_cc||0),liters=cc>=200?cc/1000:Number(row.model_engine_l||0);
 const modelTrim=safeValue(row.model_trim,75);
 const displacement=liters>=0.2&&liters<=12?(Math.round(liters*100)/100).toLocaleString('fr-FR',{maximumFractionDigits:2})+' L':'';
 const fuel=safeValue(row.model_engine_fuel,30);
 const horsepower=Number(row.model_engine_power_ps||0);
 const detail=[modelTrim,displacement,fuel,horsepower>=15&&horsepower<=2000?Math.round(horsepower)+' ch':''].filter(Boolean).join(' · ');
 return safeValue(detail,140);
};
async function carqueryEngines(type,brand,model,year){
 if(!['automobile','collection','moto','scooter','quad','agricole'].includes(type)||!brand||!model||!legitYear(year))return [];
 const u=new URL('https://www.carqueryapi.com/api/0.3/');
 u.searchParams.set('cmd','getTrims');u.searchParams.set('make',brand);u.searchParams.set('model',model);
 u.searchParams.set('year',year);u.searchParams.set('full_results','1');
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),6500);
 try{
  const response=await fetch(u,{signal:controller.signal,headers:{Accept:'application/json'},cache:'no-store'});
  if(!response.ok)return [];
  const raw=await response.text();
  if(raw.length>1500000)return [];
  const data=JSON.parse(raw.replace(/^\s*[a-zA-Z_$][a-zA-Z0-9_$]*\s*\(/,'').replace(/\);?\s*$/,''));
  const trims=Array.isArray(data.Trims)?data.Trims:[];
  const known=new Map();
  for(const row of trims){
   if(String(row.model_year||'')!==String(year))continue;
   const sourceModel=engineCompare(row.model_name);
   const targetModel=engineCompare(model);
   if(!sourceModel||!(sourceModel===targetModel||sourceModel.startsWith(targetModel+'ii')||sourceModel.startsWith(targetModel+'iii')))continue;
   const label=engineLabel(row);
   const displacement=Number(row.model_engine_cc||0)>0||Number(row.model_engine_l||0)>0;
   const engineInTrim=/\b(?:dci|hdi|tdi|tsi|tce|jtd|jtdm|multijet|bluehdi|diesel|essence|turbo|cm3|cc|\d[.,]\d\s*l)\b/i.test(String(row.model_trim||''));
   if(!label||(!displacement&&!engineInTrim))continue;
   const key=engineCompare(label);
   if(!known.has(key)){
    const rawTransmission=safeValue(row.model_transmission_type,40);
    known.set(key,{id:label,name:label,transmission:rawTransmission,year:Number(year)});
   }
  }
  return [...known.values()].sort((a,b)=>alphabet(a.name,b.name)).slice(0,120);
 }catch{return []}
 finally{clearTimeout(timeout)}
}
export default async function handler(req,res){
 // Catalogue public en lecture seule, partagé avec le tableau de bord.
 res.setHeader('Access-Control-Allow-Origin','https://mecascope-administration.vercel.app');
 res.setHeader('Cache-Control','public, s-maxage=86400, stale-while-revalidate=86400');
 if(req.method!=='GET')return res.status(405).json({error:'Méthode interdite'});
 const type=String(req.query.type||'automobile'),action=String(req.query.action||'makes');
 const make=String(req.query.make||'');
 const model=safeValue(req.query.model,85),year=safeValue(req.query.year,4);
 if(!Object.hasOwn(catalog,type)||!['makes','models','engines','model-search'].includes(action))return res.status(400).json({error:'Catégorie ou action inconnue'});
 if(action==='engines'){
  const brand=safeValue(make,85).replace(/^local:/,'');
  if(!brand||!model||!legitYear(year))return res.status(200).json({items:[],source:'Catalogue moteur',complete:false,manualEntryAllowed:true,reason:'Choisissez marque, modèle et année pour les suggestions de motorisations.'});
  const items=await carqueryEngines(type,brand,model,year);
  return res.status(200).json({items,source:items.length?'CarQuery : fiches techniques documentées':'Aucune fiche moteur vérifiable pour cette sélection',complete:false,manualEntryAllowed:true});
 }
 if(action==='model-search'){
  const query=normalize(safeValue(req.query.q,100));
  if(query.length<2)return res.status(200).json({items:[],complete:false,manualEntryAllowed:true});
  const found=new Map();
  for(const entry of catalog[type].values())for(const [key,name] of entry.models)if(query.length===2?key===query:key.includes(query)){
   if(!found.has(key))found.set(key,{id:name,name,brand:entry.name});
   else if(found.get(key).brand!==entry.name)found.get(key).brand='';
  }
  const items=[...found.values()].sort((a,b)=>Number(normalize(b.name).startsWith(query))-Number(normalize(a.name).startsWith(query))||alphabet(a.name,b.name)).slice(0,120);
  return res.status(200).json({items,source:'VehiclesDB + Mécascope',complete:false,manualEntryAllowed:true});
 }
 if(action==='makes'){
  const local=[...catalog[type].values()].map(x=>({id:'local:'+x.name,name:x.name}));
  if(!NHTSA_TYPES[type]){
   return res.status(200).json({items:dedupe(local),source:type==='camping'?'Sélection de marques Mécascope':'VehiclesDB 2026.11.15 + Mécascope',complete:false,manualEntryAllowed:true});
  }
  let remote=[];
  try{remote=await remoteVpic('makes',type,'')}catch{}
  return res.status(200).json({items:dedupe([...remote,...local]),source:'Mécascope + NHTSA vPIC',complete:false,manualEntryAllowed:true});
 }
 if(make.startsWith('local:')){
  const brand=make.slice(6);
  if(brand.length>120)return res.status(400).json({error:'Marque invalide'});
  const data=catalog[type].get(normalize(brand));
  if(!data)return res.status(404).json({error:'Marque non trouvée, utilisez la saisie libre',items:[],manualEntryAllowed:true});
  const items=[...data.models.values()].sort(alphabet).map(name=>({id:name,name}));
  return res.status(200).json({items,source:'VehiclesDB + Mécascope',complete:false,manualEntryAllowed:true});
 }
 if(!NHTSA_TYPES[type]||!/^[0-9]{1,7}$/.test(make))return res.status(400).json({error:'Marque invalide, utilisez la saisie libre',items:[],manualEntryAllowed:true});
 try{
  const remote=await remoteVpic('models',type,make);
  return res.status(200).json({items:dedupe(remote.map(x=>({id:x.name,name:x.name}))),source:'NHTSA vPIC',complete:false,manualEntryAllowed:true});
 }catch{return res.status(503).json({error:'Catalogue temporairement indisponible, saisissez votre modèle',items:[],manualEntryAllowed:true})}
}
