const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function dreamMatch(dream,car){
 const d=dream?.details||{},v=car?.details||car?.public_details||{};
 if(d.priority!=='dream'||dream.status==='withdrawn'||car.status!=='published'||car.intent!=='sale'||dream.owner_id===car.owner_id)return false;
 const a=Date.parse(d.match_eligible_since),b=Date.parse(car.first_sale_published_at||car.published_at);if(!Number.isFinite(a)||!Number.isFinite(b)||a>=b)return false;
 if(!norm(d.brand)||!norm(d.model)||norm(d.brand)!==norm(v.brand)||norm(d.model)!==norm(v.model))return false;
 for(const k of ['version','engine','gearbox','exterior','interior'])if(norm(d[k])&&norm(d[k])!==norm(v[k]))return false;
 const y=Number(v.year);if(d.yearFrom&&(!y||y<Number(d.yearFrom))||d.yearTo&&(!y||y>Number(d.yearTo)))return false;
 if(d.budget&&(!Number(v.price)||Number(v.price)>Number(d.budget)))return false;
 if(d.mileage&&(!v.mileage||Number(v.mileage)>Number(d.mileage)))return false;
 // Free-text options/history always require human verification before contractual discount.
 return true;
}
export function dreamRate(tier){return /^(gold|vip)/.test(tier||'')?2:tier?.startsWith('black')?3:4}
