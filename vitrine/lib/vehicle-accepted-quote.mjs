import {readFileSync} from 'node:fs';
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import {issuer,invoiceEuro} from './facture-document.mjs';
import {agreedVehicleRate,vehicleQuoteTextWithoutNegotiation} from './ordre-mission.mjs';
import {acceptedVehicleOptions,vehicleOptionLines,vehicleOptionsTotal} from './vehicle-quote-options.mjs';

const logo=readFileSync(new URL('./logo-factures-mecascope.jpg',import.meta.url));
const paris=new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeStyle:'short',timeZone:'Europe/Paris'});
const text=(font,value)=>[...String(value||'').replace(/[\u00a0\u202f]/g,' ')].map(char=>{
 try{font.encodeText(char);return char;}catch{return char==='\t'?' ':'?';}
}).join('');
const wrap=(font,value,width,size)=>{
 const result=[];let line='';
 for(let word of text(font,value).trim().split(/\s+/)){
  for(;;){
   const next=line?line+' '+word:word;
   if(font.widthOfTextAtSize(next,size)<=width){line=next;break;}
   if(line){result.push(line);line='';continue;}
   let end=1;while(end<word.length&&font.widthOfTextAtSize(word.slice(0,end+1),size)<=width)end++;
   result.push(word.slice(0,end));word=word.slice(end);
  }
 }
 if(line)result.push(line);return result;
};
export async function vehicleAcceptedQuotePDF(d,reference,cgv){
 const options=acceptedVehicleOptions(d),extra=vehicleOptionsTotal(options),rate=agreedVehicleRate(d);
 const doc=await PDFDocument.create();
 doc.setTitle('Mécascope · Devis accepté '+reference);
 doc.setAuthor(issuer.trade);
 const font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
 const image=await doc.embedJpg(logo),navy=rgb(.08,.15,.22),grey=rgb(.24,.29,.34),light=rgb(.86,.88,.90);
 let page,y;
 const add=()=>{
  page=doc.addPage([595.28,841.89]);y=692;
  page.drawRectangle({x:0,y:746,width:595.28,height:96,color:navy});
  const w=148,h=Math.min(60,w*image.height/image.width);
  page.drawImage(image,{x:42,y:768,width:w,height:h});
  page.drawText(text(bold,'DEVIS ACCEPTÉ · '+reference),{x:223,y:785,font:bold,size:16,color:rgb(1,1,1)});
  page.drawText('Recherche de véhicule · Mécascope',{x:223,y:765,font,size:10.5,color:rgb(1,1,1)});
 };
 add();
 function para(value,{heading=false,size=11,spacing=7}={}){
  const face=heading?bold:font, step=size+4;
  for(const line of wrap(face,value,505,size)){
   if(y<90)add();
   page.drawText(line,{x:45,y,font:face,size,color:heading?navy:grey});y-=step;
  }
  y-=spacing;
 }
 const date=val=>paris.format(new Date(val))+' (heure de Paris)';
 para('Émis par '+issuer.name+' · '+issuer.trade,{heading:true});
 para(issuer.street+' · '+issuer.city+' · SIRET '+issuer.siret+' · '+issuer.email);
 para('Client : '+d.contact+' · Dossier '+d.reference);
 para('Acceptation en ligne : '+date(d.devis_accepte_le));
 para('Paiement de démarrage confirmé : 79,00 € TTC, le '+date(d.initial_paid_at),{heading:true});
 para('Vos options acceptées · à régler seulement en cas d’achat',{heading:true});
 for(const line of options.length?vehicleOptionLines(options):['Aucune option choisie.'])para(line,{spacing:3});
 para('Total des options à l’achat : '+invoiceEuro(extra)+' TTC',{heading:true});
 para('Solde éventuel = complément des honoraires ('+rate+' % du prix d’achat final, minimum de 79 € dont les 79 € déjà réglés sont déduits) + '+invoiceEuro(extra)+' d’options. Sans achat, le solde est de 0 €. Aucun prélèvement automatique.');
 para('Les tarifs d’options couvrent la gestion ou l’accompagnement Mécascope, hors transport, taxes, droits, plaques, homologation et frais de tiers. Ce document est le récapitulatif du devis accepté, pas une facture acquittée.');
 if(cgv?.url)para('CGV applicables : https://xn--mcascope-b1a.fr'+cgv.url,{size:9});
 para('Contenu du devis d’origine',{heading:true,spacing:9});
 for(const line of vehicleQuoteTextWithoutNegotiation(d.proposition_texte).split('\n')){
  if(line.trim())para(line,{spacing:3});else y-=6;
 }
 const pages=doc.getPages();
 pages.forEach((p,i)=>{
  p.drawLine({start:{x:45,y:52},end:{x:550,y:52},color:light,thickness:1});
  p.drawText('Mécascope · '+reference,{x:45,y:35,font,size:9,color:grey});
  p.drawText((i+1)+' / '+pages.length,{x:515,y:35,font,size:9,color:grey});
 });
 return Buffer.from(await doc.save());
}
