import {isPresident} from './prestige-member.mjs';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const clean=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
export const sectors=['Automobile','Immobilier','Finance et assurances','Artisanat et bâtiment','Commerce','Conseil et services','Hôtellerie et restauration','Santé et bien-être','Technologie','Voyages et loisirs','Autre'];
export function normalizeDirectory(b){
 const result=Object.fromEntries(Object.entries({company:150,profession:150,sector:100,city:150,description:2000,website:500,keywords:300}).map(([k,n])=>[k,clean(b[k],n)]));
 if(result.company.length<2||result.profession.length<2||!sectors.includes(result.sector)||!result.city||result.description.length<10||b.consent!==true)throw fail(400,'Complétez la fiche et confirmez sa publication dans le Cercle.');
 if(result.website){try{const u=new URL(/^https?:\/\//i.test(result.website)?result.website:'https://'+result.website);if(!['http:','https:'].includes(u.protocol)||!u.hostname.includes('.')||u.username||u.password||u.href.length>500)throw Error();result.website=u.href}catch{throw fail(400,'Adresse de site internet invalide.')}}
 return result;
}
const publicRow=r=>Object.fromEntries(['company','profession','sector','city','description','website','keywords','status'].map(k=>[k,r[k]]));
export async function handleDirectory({db,uid,m,a,b,req,res}){
 const own='?owner_id=eq.'+encodeURIComponent(uid), president=isPresident(m);
 if(a==='directory-list'&&req.method==='GET'){
  const [rows,members,ownRows]=await Promise.all([db('directory','?status=eq.published&order=company.asc&limit=1000'),db('members','?status=eq.approved&select=user_id,pseudo&limit=1000'),db('directory',own)]);
  const active=new Map(members.map(x=>[x.user_id,x.pseudo]));
  const list=rows.filter(x=>active.has(x.owner_id)).map(x=>({...publicRow(x),pseudo:active.get(x.owner_id)}));
  const pending=president?(await db('directory','?status=eq.pending&order=updated_at.desc&limit=1000')).filter(x=>active.has(x.owner_id)).map(x=>({...publicRow(x),id:x.owner_id,pseudo:active.get(x.owner_id),updated_at:x.updated_at})):[];
  return res.status(200).json({list,own:ownRows[0]?publicRow(ownRows[0]):null,pending});
 }
 if(a==='directory-save'&&req.method==='POST'){
  const data={...normalizeDirectory(b),status:'pending',updated_at:new Date().toISOString()};
  if((await db('directory',own)).length)await db('directory',own,'PATCH',data);else await db('directory','','POST',{owner_id:uid,...data});
  return res.status(200).json({ok:true});
 }
 if(a==='directory-remove'&&req.method==='POST'){await db('directory',own,'DELETE');return res.status(200).json({ok:true})}
 if(a==='directory-review'&&req.method==='POST'){
  if(!president)throw fail(403,'Réservé au président.');
  if(b.status==='published'&&b.billingConfirmed!==true)throw fail(400,'Confirmez le règlement ou le partenariat incluant l’annuaire avant publication.');
  if(!/^[a-f0-9-]{36}$/i.test(b.id||'')||!['published','rejected'].includes(b.status)||typeof b.updated_at!=='string')throw fail(400,'Décision invalide.');
  const q='?owner_id=eq.'+encodeURIComponent(b.id)+'&status=eq.pending&updated_at=eq.'+encodeURIComponent(b.updated_at);
  if(!(await db('directory',q,'PATCH',{status:b.status})).length)throw fail(409,'Fiche modifiée ou déjà examinée. Actualisez.');
  return res.status(200).json({ok:true});
 }
 throw fail(404,'Action introuvable.');
}
