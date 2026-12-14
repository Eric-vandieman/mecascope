import {readFileSync} from 'node:fs';
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';

export const issuer=Object.freeze({
 name:'Eric Van Dieman (EI)',trade:'Mécascope',street:'35 impasse Victor Hugo',
 city:'72230 Mulsanne, France',siret:'518 613 617 00035',site:'mécascope.fr',
 email:'contact@mécascope.fr',phone:'07 69 53 16 85',tax:'TVA non applicable, art. 293 B du CGI'
});
const image=readFileSync(new URL('./logo-factures-mecascope.jpg',import.meta.url));
const euro=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
export const invoiceEuro=cents=>euro.format(cents/100).replace(/[\u00a0\u202f]/g,' ');
const zone='Europe/Paris';
const dateFr=new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeZone:zone});
export const parisDate=()=>new Intl.DateTimeFormat('fr-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const clean=(value,max=500)=>typeof value==='string'?value.trim().replace(/[\x00-\x1f\x7f]+/g,' ').slice(0,max):'';
export const taskText=(value)=>typeof value==='string'?value.slice(0,800).split('\n').map(s=>clean(s,180)).filter(Boolean).slice(0,6):[];
export function documentInput(body,{name,address},advance,{preview=false}={}){
 const lines=taskText(body?.includes);
 const date=clean(body?.serviceDate,10);
 const parsed=/^\d{4}-\d{2}-\d{2}$/.test(date)?new Date(date+'T12:00:00Z'):null;
 if(date&&(!parsed||!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date||date>parisDate()))
  throw Object.assign(Error('Indiquez une date de prestation valide qui ne soit pas dans le futur.'),{status:400,publicMessage:'Indiquez une date de prestation valide qui ne soit pas dans le futur.'});
 if(!preview&&(!lines.length||!advance&&!date))
  throw Object.assign(Error('Précisez le détail et la date réelle de la prestation avant l’envoi.'),{status:400,publicMessage:'Précisez le détail et la date réelle de la prestation avant l’envoi.'});
 return {version:1,lines,date:advance?null:date||null,advance:Boolean(advance),name,address};
}
const ink=rgb(.08,.095,.13),muted=rgb(.29,.33,.40),pale=rgb(.95,.96,.98),border=rgb(.87,.89,.92),orange=rgb(1,.61,.20),white=rgb(1,1,1);
const statusGreen=rgb(.075,.35,.23);
function dateLabel(date){
 try{return dateFr.format(new Date(date.length===10?date+'T12:00:00Z':date))}catch{return 'Non renseignée'}
}
export async function makeInvoicePDF(data){
 const pdf=await PDFDocument.create({updateMetadata:false});
 const bold=await pdf.embedFont(StandardFonts.HelveticaBold),regular=await pdf.embedFont(StandardFonts.Helvetica);
 const logo=await pdf.embedJpg(image);
 pdf.setTitle(data.paid?'Facture acquittée Mécascope':'Aperçu de facture Mécascope');
 pdf.setAuthor('Mécascope');
 let page=pdf.addPage([595.28,841.89]);
 const W=595.28,H=841.89,left=42,right=W-42,width=right-left;
 const normalize=(text,font)=>Array.from(String(text??'').normalize('NFC').replace(/[\u00a0\u202f]/g,' ')).map(c=>{
  try{font.encodeText(c);return c}catch{return '?'}
 }).join('');
 const words=(text,font,size,max)=>{
  const lines=[];let current='';
  for(const word of normalize(text,font).split(/\s+/).filter(Boolean)){
   if(font.widthOfTextAtSize(word,size)>max){
    if(current){lines.push(current);current='';}
    for(const c of word){if(font.widthOfTextAtSize(current+c,size)>max){lines.push(current);current='';}current+=c;}
   }else if(!current||font.widthOfTextAtSize(current+' '+word,size)<=max){current+=(current?' ':'')+word;}
   else{lines.push(current);current=word;}
  }
  if(current)lines.push(current);return lines;
 };
 const rect=(top,h,color,x=0,w=W)=>page.drawRectangle({x,y:H-top-h,width:w,height:h,color});
 const line=(t,x=left,x2=right)=>page.drawLine({start:{x,y:H-t},end:{x:x2,y:H-t},color:border,thickness:.8});
 const write=(text,x,t,font=regular,size=10,color=ink)=>page.drawText(normalize(text,font),{x,y:H-t-size,font,size,color});
 const align=(text,x,t,font=regular,size=10,color=ink)=>write(text,x-font.widthOfTextAtSize(normalize(text,font),size),t,font,size,color);
 const wrap=(text,x,t,max,{font=regular,size=10,color=ink,step=14}={})=>{
  for(const value of words(text,font,size,max)){write(value,x,t,font,size,color);t+=step;}
  return t;
 };
 const {document:d,paid}=data,a=d.address||{};
 const header=()=>{
 rect(0,112,ink);rect(112,3,orange);
 page.drawImage(logo,{x:left,y:H-83,width:249,height:249*logo.height/logo.width});
 align(paid?'FACTURE ACQUITTÉE':'APERÇU DE FACTURE',right,40,bold,13,white);
 align(paid?data.number:'Brouillon · non émis',right,62,regular,10,orange);
 if(paid&&data.trackingReference)align('Réf. facture : '+data.trackingReference,right,80,regular,9,white);
 if(paid&&/^MS-D[0-9]{7,}$/.test(d.quote_reference||''))align('Devis correspondant : '+d.quote_reference,right,94,regular,9,white);
 };
 header();
 write('ÉMETTEUR',left,138,bold,9,muted);
 write('FACTURÉ À',left+274,138,bold,9,muted);
 write(issuer.name+' · '+issuer.trade,left,156,bold,12);
 [issuer.street,issuer.city,'SIRET '+issuer.siret,issuer.email,issuer.phone].forEach((v,i)=>write(v,left,177+i*14));
 let top=wrap(d.name||'Nom à renseigner',left+274,156,225,{font:bold,size:11,step:14});
 for(const v of [a.line1,[a.postal_code,a.city].filter(Boolean).join(' '),a.country])if(v)top=wrap(v,left+274,top+2,225);
 if(!a.line1)write('Adresse de facturation à compléter',left+274,top+2,regular,10,muted);
 top=Math.max(254,top+30);
 line(top);top+=13;
 write('DOSSIER',left,top,bold,8,muted);write('ÉMISSION',left+161,top,bold,8,muted);write('PRESTATION',left+331,top,bold,8,muted);
 top+=16;
 let refEnd=wrap(data.ref,left,top,153,{size:9,step:12});
 const issueEnd=wrap(paid?dateLabel(data.issued):'À l’émission',left+161,top,149,{size:10});
 const serviceEnd=wrap(d.advance?'Acompte / démarrage':d.date?dateLabel(d.date):'Date à renseigner',left+331,top,178,{size:10});
 top=Math.max(refEnd,issueEnd,serviceEnd)+16;
 const heightNeeded=40+14*words(data.label,bold,11,width-233).length+
  (d.lines.length?d.lines.reduce((h,v)=>h+3+12*words('• '+v,regular,9.5,width-70).length,0):18)+110;
 if(top+heightNeeded>778){
  page=pdf.addPage([595.28,841.89]);header();
  write('Dossier : '+data.ref,left,143,regular,10,muted);top=171;
 }
 rect(top,27,ink,left,width);
 write('DÉSIGNATION',left+13,top+7,bold,9,white);
 align('QTÉ',right-185,top+7,bold,9,white);
 align('P.U. HT',right-95,top+7,bold,9,white);
 align('TOTAL',right-13,top+7,bold,9,white);
 top+=40;
 const itemTop=top;
 top=wrap(data.label,left+13,top,width-233,{font:bold,size:11,step:14});
 align('1',right-185,itemTop);
 align(invoiceEuro(data.amount),right-95,itemTop,regular,10);
 align(invoiceEuro(data.amount),right-13,itemTop,bold,11);
 if(d.lines.length)for(const value of d.lines)top=wrap('• '+value,left+13,top+3,width-70,{size:9.5,step:12});
 else top=wrap('Détail de la prestation à renseigner.',left+13,top+4,width-50,{size:9,step:12,color:muted});
 top+=8;line(top);top+=14;
 write(issuer.tax,left+4,top,regular,9,muted);
 write('Escompte pour paiement anticipé : aucun.',left+4,top+16,regular,9,muted);
 const totalTop=top-3;
 rect(totalTop,44,pale,right-210,210);
 write(paid?'TOTAL RÉGLÉ':'TOTAL À RÉGLER',right-198,totalTop+14,bold,8,paid?statusGreen:ink);
 align(invoiceEuro(data.amount),right-12,totalTop+12,bold,15,paid?statusGreen:ink);
 top=totalTop+56;
 if(paid){
  const payDate=dateLabel(data.paid);
  write('Règlement Stripe confirmé le '+payDate+'.',left+4,top,bold,10,statusGreen);
  write('Reste à payer : 0,00 €',left+4,top+16,regular,9,muted);
 }else write('Document de prévisualisation. Aucun numéro de facture attribué.',left+4,top,regular,9,muted);
 const pages=pdf.getPages();
 for(const [index,p] of pages.entries()){
  page=p;line(792);
  write('MÉCASCOPE  |  '+issuer.site+'  |  '+issuer.email,left,806,bold,8,muted);
  align((index+1)+' / '+pages.length,right,806,regular,8,muted);
 }
 return Buffer.from(await pdf.save());
}
