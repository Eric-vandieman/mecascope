import {randomUUID} from 'node:crypto';
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import {activeTier} from './concierge-catalog.mjs';
import {isPresident,publicMember} from './prestige-member.mjs';
import {parisDay} from './prestige-daily.mjs';
import {aiJSON} from './prestige-social.mjs';
const bucket='meca-prestige-private',max=2621440;
const err=(status,message)=>Object.assign(Error(message),{status});
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const idq=id=>'?id=eq.'+encodeURIComponent(id);
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export const documentKinds={kbis:'Kbis / justificatif d’immatriculation',insurance:'Attestation d’assurance professionnelle',rates:'Grille tarifaire et prestations',other:'Autre justificatif'};
function bytes(data){if(typeof data!=='string'||data.length>Math.ceil(max*4/3)+4||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))throw err(400,'Fichier invalide ou trop volumineux (2,5 Mio).');const b=Buffer.from(data,'base64');if(!b.length||b.length>max)throw err(400,'Fichier trop volumineux.');return b}
const pathOf=(partner,id)=>'partners/'+partner+'/'+id;
const upload=async(s,path,b,mime,upsert=false)=>{const r=await s.request('/storage/v1/object/'+bucket+'/'+path,{method:'POST',headers:{'Content-Type':mime,'x-upsert':String(upsert)},body:b});if(!r.ok)throw err(503,'Enregistrement privé indisponible.');};
const download=async(s,path)=>{const r=await s.request('/storage/v1/object/authenticated/'+bucket+'/'+path);if(!r.ok)throw err(404,'Document indisponible.');return Buffer.from(await r.arrayBuffer())};
const remove=async(s,path)=>s.request('/storage/v1/object/'+bucket,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefixes:[path]})});
export async function uploadPartner(s,b,identify){
 if(!uuid(b.id)||!Object.hasOwn(documentKinds,b.kind))throw err(400,'Prestataire ou justificatif invalide.');
 const [p]=await s.db('partners',idq(b.id));if(!p)throw err(404,'Prestataire introuvable.');
 const docs=Array.isArray(p.details.documents)?p.details.documents:[];if(docs.length>=30)throw err(400,'Maximum de 30 pièces par dossier.');
 const file=bytes(b.data),mime=identify(file);if(!mime)throw err(400,'Format accepté : PDF, JPEG, PNG ou WebP.');
 const id=randomUUID(),doc={id,kind:b.kind,name:clean(b.name,100)||documentKinds[b.kind],mime,date:new Date().toISOString()};
 await upload(s,pathOf(p.id,id),file,mime);
 try{const rows=await s.db('partners',idq(p.id)+'&updated_at=eq.'+encodeURIComponent(p.updated_at),'PATCH',{details:{...p.details,documents:[...docs,doc]},updated_at:new Date().toISOString()});if(!rows.length)throw err(409,'Dossier modifié. Réessayez.');}catch(e){await remove(s,pathOf(p.id,id)).catch(()=>{});throw e}return {ok:true};
}
export async function readPartner(s,id,docId,res){
 if(!uuid(id)||!uuid(docId))throw err(400,'Référence invalide.');const [p]=await s.db('partners',idq(id));const f=p?.details?.documents?.find(x=>x.id===docId);if(!f)throw err(404,'Justificatif introuvable.');
 const b=await download(s,pathOf(id,docId));res.setHeader('Content-Type',f.mime);res.setHeader('Content-Disposition','attachment; filename="justificatif.'+({'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[f.mime]||'bin')+'"');return res.status(200).send(b);
}
export function financeSummary(d,now=new Date()){
 const month=parisDay(now).slice(0,7);const paid=(d.concierge||[]).filter(x=>x.payment?.status==='paid'&&x.payment.paidAt&&parisDay(new Date(x.payment.paidAt)).startsWith(month));
 const sum=arr=>arr.reduce((n,x)=>n+Number(x.payment.amount||0),0);
 const prices={black_founder:4900,black:6900,gold_founder:9900,gold:11900,vip_founder:39900,vip:49900};const rights=(d.members||[]).filter(m=>!isPresident(m));const monthly=rights.reduce((n,m)=>n+(prices[activeTier(m,+now)]||0),0);
 const work=new Map((d.work||[]).map(w=>[w.id,w]));
 const due=(d.concierge||[]).filter(x=>x.status!=='closed'&&(!x.payment||['pending','failed'].includes(x.payment.status))&&work.get(x.id)?.stage==='client_wait'&&work.get(x.id)?.quote?.payment_confirmed===true);
 const dueSum=x=>due.filter(x).reduce((n,r)=>n+Number(work.get(r.id).quote.payment_amount||0),0);
 const monthlyPaid=(d.monthlyInvoices||[]).filter(x=>x.status==='paid'&&parisDay(new Date(x.paid_at)).startsWith(month)),monthlyReceived=monthlyPaid.reduce((n,x)=>n+x.amount,0);return {month,received:sum(paid)+monthlyReceived,membershipReceived:sum(paid.filter(x=>x.service_key==='membership'))+monthlyReceived,subscriptionDue:dueSum(x=>x.service_key==='membership')+(d.monthly||[]).filter(x=>['pending','past_due'].includes(x.status)).reduce((n,x)=>n+x.amount,0),serviceDue:dueSum(x=>x.service_key!=='membership'),monthlyEquivalent:monthly,paidCount:paid.length+monthlyPaid.length,review:(d.concierge||[]).filter(x=>x.payment?.status==='review').length+(d.monthly||[]).filter(x=>x.status==='review').length};
}
export const sections=[['editorial','Édito du président'],['club','La vie du Cercle'],['news','Actualités automobiles'],['paddock','Le Paddock des passionnés'],['events','Les rendez-vous Prestige'],['market','Marché & Radar Prestige'],['concierge','Conciergerie & privilèges']];
const marker='GAZETTE-V1\n';
export function parseGazette(body){try{if(body.startsWith(marker))return JSON.parse(body.slice(marker.length))}catch{}return null}
export function readableGazette(body){const g=parseGazette(body);return g?sections.map(([key,label])=>g.sections[key]?label+'\n'+g.sections[key]:'').filter(Boolean).join('\n\n'):body}
export function normalizeGazette(b){const title=clean(b.title,150),date=clean(b.date,10);if(!title||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date)))throw err(400,'Titre et date de la Gazette requis.');const content={date,imageKeys:sections.map(([key])=>key).filter(key=>typeof b.images?.[key]==='string'&&b.images[key].length>0),sections:Object.fromEntries(sections.map(([key])=>[key,clean(b.sections?.[key],690)]))};if(!Object.values(content.sections).some(Boolean))throw err(400,'Complétez la Gazette.');const body=marker+JSON.stringify(content);if(body.length>6000)throw err(400,'Gazette trop longue.');return {title,body,...content}}
async function completeRows(db,table,query){const rows=[];for(let offset=0;offset<20000;offset+=1000){const batch=await db(table,query+'&limit=1000&offset='+offset);rows.push(...batch);if(batch.length<1000)return rows}throw err(503,'Volume de données trop important pour un classement fiable.')}
export async function gazettePrefill(db,now=new Date()){
 const day=parisDay(now),start=new Date(Date.parse(day)-((new Date(day+'T12:00:00Z').getUTCDay()+6)%7+7)*86400000).toISOString().slice(0,10),end=new Date(Date.parse(start)+7*86400000).toISOString().slice(0,10);
 const [members,events,games,news,cars]=await Promise.all([db('members','?status=eq.approved&select=user_id,pseudo,status,full_name,privilege_tier,privilege_until&limit=1000'),db('events','?status=eq.published&event_date=gte.'+day+'&order=event_date.asc&limit=10'),completeRows(db,'daily_games','?day=gte.'+start+'&day=lt.'+end+'&select=owner_id,points&order=day.asc,owner_id.asc,kind.asc'),db('editorial','?kind=eq.gazette&status=eq.draft&order=created_at.desc&limit=1'),db('cars','?status=eq.published&select=id&limit=1000')]);
 const eligible=new Map(members.filter(m=>!isPresident(m)).map(m=>[m.user_id,m]));const scores={};for(const x of games)if(eligible.has(x.owner_id)&&x.points>0)scores[x.owner_id]=(scores[x.owner_id]||0)+x.points;const ranked=Object.entries(scores).sort((a,b)=>b[1]-a[1]);const leaders=ranked.length?ranked.filter(x=>x[1]===ranked[0][1]):[];
 const facts={club:members.length+' membres approuvés · '+cars.length+' véhicules publiés. Les échanges se poursuivent dans le Cercle privé.',paddock:'10 jeux quotidiens. Semaine clôturée du '+start+' au '+new Date(Date.parse(end)-86400000).toISOString().slice(0,10)+' : '+(leaders.length?leaders.map(([id,n])=>publicMember(eligible.get(id)).pseudo+' ('+n+' pts)').join(', '):'aucun score enregistré')+'. Le championnat reste mensuel.',events:events.length?events.map(e=>e.event_date+' — '+e.title).join('\n'):'Aucun rendez-vous publié à ce jour.',news:news[0]&&!parseGazette(news[0].body)?news[0].body.slice(0,690):'À compléter avec des actualités sourcées et vérifiées.',market:'Les projets de rêve peuvent activer une veille Radar. Toute mise en relation passe par Éric.',concierge:'Les membres peuvent demander une prestation ou un devis personnalisé depuis le téléphone Prestige.'};
 const draft=await aiJSON('Rédige uniquement un court édito de bienvenue en français pour la Gazette Mécascope Prestige, sans inventer ni dates ni chiffres ni événement. Réponds {"editorial":"..."}', {club:facts.club,paddock:facts.paddock,events:facts.events},160);
 return {title:'La Gazette Mécascope Prestige',date:day,sections:{editorial:clean(draft?.editorial,690)||'Bienvenue dans cette édition de la Gazette Prestige. Retrouvez la vie du Cercle, les prochains rendez-vous et les nouvelles de votre passion automobile.',...facts}};
}
const ink=rgb(.13,.14,.13),gold=rgb(.68,.48,.21),paper=rgb(.98,.97,.94),white=rgb(.99,.98,.95);
const safe=s=>String(s||'').replace(/[\u2011\u2013\u2014]/g,'-').replace(/\u202f/g,' ').replace(/[^\u0020-\u007e\u00a0-\u00ff\n’‘“”€…•œŒ]/g,' ');
function wrap(text,font,size,width){const lines=[];for(const p of safe(text).split('\n')){let line='';for(const w of p.split(/\s+/)){const candidate=line?line+' '+w:w;if(font.widthOfTextAtSize(candidate,size)>width&&line){lines.push(line);line=''}if(font.widthOfTextAtSize(w,size)>width){for(const c of w){if(font.widthOfTextAtSize(line+c,size)>width){lines.push(line);line=''}line+=c}}else line=line?line+' '+w:w;}lines.push(line)}return lines}
export async function gazettePDF(g,images={}){
 const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold),serif=await doc.embedFont(StandardFonts.TimesRomanBold);
 let page,y,n=0;
 function addPage(){page=doc.addPage([595,842]);n++;page.drawRectangle({x:0,y:0,width:595,height:842,color:paper});page.drawRectangle({x:0,y:755,width:595,height:87,color:ink});page.drawText('MÉCASCOPE PRESTIGE',{x:40,y:811,font:bold,size:11,color:rgb(.9,.76,.48)});page.drawText('LA GAZETTE',{x:40,y:775,font:serif,size:30,color:white});page.drawText(g.date+'  |  Cercle privé',{x:372,y:812,font,size:10,color:white});page.drawText('Mécascope Prestige  •  Édition réservée aux membres',{x:40,y:24,font,size:9,color:gold});page.drawText(String(n),{x:545,y:24,font,size:9,color:gold});y=730;}
 addPage();for(const line of wrap(g.title,serif,22,510)){page.drawText(line,{x:40,y,font:serif,size:22,color:ink});y-=27;}
 for(const [key,label] of sections){const content=g.sections[key];if(!content)continue;const lines=wrap(content,font,11,515);if(y<115+(images[key]?145:0))addPage();page.drawLine({start:{x:40,y:y-1},end:{x:555,y:y-1},thickness:1,color:gold});y-=22;page.drawText(safe(label),{x:40,y,font:bold,size:14,color:gold});y-=20;
  if(images[key]){const raw=bytes(images[key]);let image;try{image=await doc.embedJpg(raw)}catch{try{image=await doc.embedPng(raw)}catch{throw err(400,'Image de la Gazette invalide.')}}const dims=image.scaleToFit(515,135);page.drawImage(image,{x:40,y:y-dims.height,width:dims.width,height:dims.height});y-=dims.height+12;}
  for(const line of lines){if(y<59)addPage();page.drawText(line,{x:40,y,font,size:11,color:ink});y-=15}y-=18;
 }
 const result=Buffer.from(await doc.save());if(result.length>max)throw err(400,'PDF trop volumineux : réduisez les images.');return result;
}
const pdfPath=id=>'gazette/'+id+'.pdf';
export async function previewGazette(b){const g=normalizeGazette(b);return {pdf:(await gazettePDF(g,b.images)).toString('base64')}}
export async function saveGazette(s,b){
 const g=normalizeGazette(b);if(b.id&&!uuid(b.id))throw err(400,'Référence invalide.');let existing=b.id?(await s.db('editorial',idq(b.id)))[0]:null;if(b.id&&(!existing||existing.kind!=='gazette'||existing.status!=='draft'))throw err(409,'Seul un brouillon peut être modifié.');
 const pdf=await gazettePDF(g,b.images);let row=existing;if(!row){[row]=await s.db('editorial','','POST',{title:g.title,body:g.body,kind:'gazette',status:'draft'})}
 for(const key of g.imageKeys){const img=bytes(b.images[key]);if(img[0]!==255||img[1]!==216||img[2]!==255)throw err(400,'Illustrations JPEG requises.');await upload(s,'gazette/'+row.id+'/images/'+key+'.jpg',img,'image/jpeg',true)}
 await upload(s,pdfPath(row.id),pdf,'application/pdf',true);
 const changed=await s.db('editorial',idq(row.id)+'&status=eq.draft','PATCH',{title:g.title,body:g.body,...(b.publish===true?{status:'published',published_at:new Date().toISOString()}:{})});if(!changed.length)throw err(409,'Édition modifiée. Actualisez.');
 let recipients=[];if(b.publish===true){await s.db('rpc/meca_prestige_editorial_notify','','POST',{p_id:row.id});const [subs,members]=await Promise.all([s.db('newsletter_subscribers','?subscribed=eq.true&select=owner_id&limit=1000'),s.db('members','?status=eq.approved&select=user_id&limit=1000')]);const ids=new Set(members.map(m=>m.user_id));recipients=subs.map(x=>x.owner_id).filter(id=>ids.has(id));}
 return {id:row.id,recipients,published:b.publish===true};
}
export async function serveGazette(s,id,res,admin=false){if(!uuid(id))throw err(400,'Référence invalide.');const [row]=await s.db('editorial',idq(id)+'&kind=eq.gazette'+(admin?'':'&status=eq.published'));if(!row||!parseGazette(row.body))throw err(404,'Gazette indisponible.');const pdf=await download(s,pdfPath(id));res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','inline; filename="Gazette-Mecascope-Prestige.pdf"');return res.status(200).send(pdf);}
export async function emailGazette(s,b,fetcher=fetch){
 if(!uuid(b.id)||!Array.isArray(b.recipients)||b.recipients.length>2||!b.recipients.every(uuid))throw err(400,'Lot invalide.');
 if(!process.env.RESEND_API_KEY||!process.env.MECASCOPE_MAIL_FROM)throw err(503,'Expédition par e-mail non configurée.');
 const [row]=await s.db('editorial',idq(b.id)+'&kind=eq.gazette&status=eq.published');if(!row||!parseGazette(row.body))throw err(404,'Édition indisponible.');
 const pdf=await download(s,pdfPath(row.id)),ids=[...new Set(b.recipients)];if(!ids.length)return {sent:0,failed:0};
 const [subs,members]=await Promise.all([s.db('newsletter_subscribers','?subscribed=eq.true&owner_id=in.('+ids.join(',')+')'),s.db('members','?status=eq.approved&user_id=in.('+ids.join(',')+')&select=user_id,email')]);const allowed=new Set(subs.map(x=>x.owner_id));let sent=0,failed=0;
 for(const m of members.filter(x=>allowed.has(x.user_id))){
  const stamp='gazette/'+row.id+'/sent/'+m.user_id+'.pdf'; // tiny private marker, never exposed in member API
  const prior=await s.request('/storage/v1/object/authenticated/'+bucket+'/'+stamp);if(prior.ok){sent++;continue}
  try{const r=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'prestige-gazette-'+row.id+'-'+m.user_id},body:JSON.stringify({from:process.env.MECASCOPE_MAIL_FROM,to:[m.email],subject:row.title,text:'Bonjour, retrouvez en pièce jointe votre Gazette Mécascope Prestige. Vous pouvez gérer votre abonnement à la lettre depuis votre espace membre : https://xn--mcascope-b1a.fr/prestige/espace.html',attachments:[{filename:'Gazette-Mecascope-Prestige.pdf',content:pdf.toString('base64')}]}),signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error('Envoi non confirmé');const receipt=await PDFDocument.create();receipt.addPage([72,72]);await upload(s,stamp,Buffer.from(await receipt.save()),'application/pdf',true);sent++;}catch{failed++}
 }
 return {sent,failed};
}

export async function serveGazetteImage(s,id,key,res){if(!uuid(id)||!sections.some(([k])=>k===key))throw err(400,'Référence invalide.');const [row]=await s.db('editorial',idq(id)+'&kind=eq.gazette');if(!row||!parseGazette(row.body)?.imageKeys?.includes(key))throw err(404,'Image indisponible.');const b=await download(s,'gazette/'+id+'/images/'+key+'.jpg');res.setHeader('Content-Type','image/jpeg');return res.status(200).send(b);}
