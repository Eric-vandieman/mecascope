// Catalogue indicatif : aucune absence ne prouve qu'un véhicule n'existe pas.
import {localBrands,localModels} from './vehicle-models-europe.mjs';
import {globalVehicleModels} from './vehicle-models-global.mjs';
import {supplementalModels} from './vehicle-models-special.mjs';
export const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const digits=s=>String(s).match(/\d+/g)?.join('|')||'';
const map=new Map();
function add(brand,models){const k=norm(brand);if(!map.has(k))map.set(k,{brand,models:new Map()});const e=map.get(k);for(const m of models||[])if(norm(m))e.models.set(norm(m),m);}
for(const group of [...Object.values(globalVehicleModels),...Object.values(supplementalModels)])for(const [brand,models] of Object.entries(group))add(brand,models);
for(const brand of localBrands)add(brand,localModels(brand));
export function distance(a,b){const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=0;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+Number(a[i-1]!==b[j-1]));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1)}return d[a.length][b.length]}
function match(value,entries,{fuzzy=true}={}){const k=norm(value);if(!k)return null;if(entries.has(k))return entries.get(k);if(!fuzzy||k.length<5||k.length>80)return null;const matches=[...entries].filter(([key])=>Math.abs(key.length-k.length)<=1&&digits(key)===digits(k)&&distance(key,k)===1);return matches.length===1?matches[0][1]:null}
const brands=new Map([...map].map(([k,v])=>[k,v.brand]));
export function vehicleIdentity(input={},options={}){const brand=match(input.brand,brands,options);const models=map.get(norm(brand))?.models;let model=models?match(input.model,models,options):null;const raw=String(input.model||'').trim();if(!model&&models){const prefix=[...models].filter(([k])=>k.length>=3&&norm(raw).startsWith(k)&&norm(raw)!==k).sort((a,b)=>b[0].length-a[0].length)[0];if(prefix&&raw.toLowerCase().startsWith(prefix[1].toLowerCase()+' '))model=prefix[1]+raw.slice(prefix[1].length);}
return {brand:brand||String(input.brand||'').trim(),model:model||raw,brandKnown:!!brand,modelKnown:!!model,models:models?[...models.values()].sort((a,b)=>a.localeCompare(b,'fr',{numeric:true})):[]};}
export function normalizeIdentity(d){const v=vehicleIdentity(d);return {...d,brand:v.brand,model:v.model};}
export function matchesVehicle(query,details){const src=normalizeIdentity(details||{}),hay=Object.values(src).map(String).join(' ');const tokens=hay.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().match(/[a-z0-9]+/g)||[];const wanted=String(query||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().match(/[a-z0-9]+/g)||[];return wanted.every(q=>tokens.some(t=>t.includes(q)||(q.length>=5&&digits(q)===digits(t)&&Math.abs(q.length-t.length)<=1&&distance(q,t)<=1)));}
export function engineEvidence(engine,items){if(!String(engine||'').trim()||!items?.length)return 'unknown';const n=norm(engine);if(items.some(x=>norm(x.name)===n||norm(x.name).includes(n)))return 'known';const liters=s=>String(s).match(/\b(\d[.,]\d{1,2})\s*(?:l\b|litres?\b)?/i)?.[1]?.replace(',','.');const l=liters(engine),known=items.map(x=>liters(x.name)).filter(Boolean);if(l&&known.length&&known.length===items.length&&!known.some(x=>Math.abs(Number(x)-Number(l))<0.06))return 'mismatch';return 'unknown';}
