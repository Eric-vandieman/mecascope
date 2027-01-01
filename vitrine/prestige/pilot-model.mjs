export const stages={new:'À qualifier',sourcing:'Recherche prestataire',partner_wait:'Attente du partenaire',quote_ready:'Devis à valider',client_wait:'Attente client',scheduled:'Rendez-vous planifié',in_progress:'Mission en cours',done:'Terminé'};
export const partnerStatus={listed:'Référencé · à vérifier',verified:'Prestige vérifié',excellent:'Prestige Excellence',inactive:'Inactif'};
export const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
export const parisDate=(d=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
export const ageHours=(s,now=Date.now())=>Math.max(0,(now-Date.parse(s))/3600000)||0;
export const workFor=(data,id)=>data.work?.find(w=>w.id===id)||{id,stage:'new',quote:{}};
export function requestLocation(r){return r?.details?.location||r?.details?.area||r?.details?.pickup||''}
export function rankPartners(r,partners=[],today=parisDate()){
 const loc=norm(requestLocation(r)),post=loc.match(/\b(\d{5})\b/)?.[1]||'',dep=post.slice(0,2);
 return partners.filter(p=>p.status!=='inactive'&&p.details?.services?.includes(r.service_key)).map(p=>{
 const d=p.details||{},country=norm(d.country),postal=String(d.postal||''),city=norm(d.city),fr=country==='france'||country==='fr';
 const sameCity=!!city&&loc.includes(city),covered=fr&&!!dep&&Array.isArray(d.departments)&&d.departments.includes(dep),samePost=fr&&!!post&&post===postal;
 const geographic=samePost?'Code postal identique':sameCity?'Ville correspondante':covered?'Département couvert':'Zone à confirmer';
 const verified=['verified','excellent'].includes(p.status)&&!!d.insurance_until&&d.insurance_until>=today;
 const score=(samePost?80:sameCity?65:covered?45:0)+(verified?25:0)+(p.status==='excellent'&&verified?5:0)+(Number(d.rating)||0);
 return {...p,geographic,verified,score};
 }).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'fr'));
}
export function queue(data,now=Date.now()){
 const today=parisDate(new Date(now)),items=[];
 for(const r of data.concierge||[]){if(r.status==='closed')continue;const w=workFor(data,r.id),age=ageHours(r.created_at,now),due=!!w.followup&&w.followup<=today;const tier=r.pricing?.tier||'classic';let action=w.stage==='new'?'Qualifier la demande':w.stage==='sourcing'?'Sélectionner un prestataire':w.stage==='partner_wait'?'Vérifier le retour du prestataire':w.stage==='quote_ready'?'Contrôler le devis préparé':w.stage==='client_wait'?'Vérifier le retour du client':w.stage==='scheduled'?'Contrôler le rendez-vous':w.stage==='in_progress'?'Suivre la mission':w.stage==='done'?'Confirmer la clôture':'Contrôler le dossier';
 if(w.stage==='new'&&r.status==='contacted')action='Définir la prochaine action';
 if(r.monthly&&['active','ended'].includes(r.monthly.status))continue;if(r.details?.urgent==='yes')action='URGENCE · '+action;
 const priority=(r.details?.urgent==='yes'?1000:0)+(due?100:0)+(w.stage==='quote_ready'?35:0)+(w.stage==='new'?25:0)+(tier.startsWith('vip')?18:tier.startsWith('gold')?12:tier.startsWith('black')?6:0)+Math.min(48,age)/4;
 items.push({id:r.id,section:'concierge',title:r.service,action:due?'Relance échue · '+action:action,priority,due,age,tier,owner:r.owner_id});
 }
 for(const [section,label] of [['members','Valider la candidature'],['cars','Contrôler le dossier véhicule'],['searches','Valider la recherche'],['posts','Modérer le contenu'],['interests','Traiter la mise en relation']])for(const x of data[section]||[]){const exclusive=section==='cars'&&['pending','published'].includes(x.status)&&['sale','considering'].includes(x.intent)&&x.details?.market_distribution==='exclusive'&&!x.details?.market_exclusive_verified_at;const proof=section==='cars'&&!x.ownership_ended_at&&!x.ownership_verified_at&&x.details?.market_origin!=='external'&&(data.files||[]).some(f=>f.car_id===x.id&&f.kind==='registration');const transition=section==='members'&&x.status==='approved'&&!!x.ownership_grace_until&&Date.parse(x.ownership_grace_until)<=now;if(section==='members'&&!transition&&(x.status!=='pending'||!x.avatar_key||!x.admission_phone||!x.admission_car_id||!x.charter_version))continue;if((x.status!=='pending'&&!exclusive&&!proof&&!transition)||(section==='searches'&&x.details?.priority!=='active'&&x.details?.admin_reviewed_at))continue;items.push({id:x.id||x.user_id,section,title:x.full_name||[x.details?.brand,x.details?.model].filter(Boolean).join(' ')||x.category||(section==='interests'?[...(data.cars||[]).filter(c=>c.id===x.car_id).map(c=>[c.details?.brand,c.details?.model].filter(Boolean).join(' '))][0]:'')||'Demande confidentielle',action:transition?'Décider du maintien de l’adhésion · transition expirée':proof?'Vérifier la propriété du véhicule':exclusive?'Vérifier l’exclusivité Off Market':section==='searches'&&x.details?.priority!=='active'?'Consulter le nouveau projet VDR':label,priority:20+Math.min(48,ageHours(x.created_at,now))/4,age:ageHours(x.created_at,now),owner:x.owner_id||x.user_id})}
 return items.sort((a,b)=>b.priority-a.priority);
}
export function matchVehicles(data){
 const rows=[];for(const q of data.searches||[]){if(!['published','pending'].includes(q.status))continue;for(const c of data.cars||[]){if(c.details?.market_origin==='external'||(c.details?.market_distribution==='exclusive'&&!c.details?.market_exclusive_verified_at)||c.status!=='published'||!['considering','sale'].includes(c.intent)||c.owner_id===q.owner_id)continue;if(!norm(q.details?.brand)||!norm(q.details?.model)||norm(q.details.brand)!==norm(c.details?.brand)||norm(q.details.model)!==norm(c.details?.model))continue;if(q.details.budget&&c.details.price&&Number(c.details.price)>Number(q.details.budget))continue;rows.push({q,c})}}return rows;
}
