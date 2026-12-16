import {invoiceEuro} from './facture-document.mjs';

const escapeHtml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const logoUrl='https://xn--mcascope-b1a.fr/logo-horizontal-metallic.webp';
const salut=s=>s?'Bonjour '+s+',':'Bonjour,';
const defaultsBody=(label,d,part='',greeting='')=>{
 const action=d.advance?'Comme convenu, voici le règlement prévu pour démarrer la prestation suivante :':'Nous avons réalisé pour vous la prestation suivante :';
 const summary=d.lines.length?'\n\n'+(d.advance?'Ce que prévoit la mission :':'Ce que la prestation a inclus :')+'\n'+d.lines.map(v=>'• '+v).join('\n'):'';
 return salut(greeting)+'\n\nMerci d’avoir fait appel à Mécascope. '+(d.advance?'Nous sommes ravis de vous accompagner.':'Nous espérons que notre accompagnement vous a pleinement satisfait.')+'\n\n'+action+'\n'+label+'.'+(part?'\nVotre demande portait sur : '+part+'.':'')+summary+'\n\nMerci de régler le montant indiqué ci-dessous.';
};
const defaultReceipt=greeting=>salut(greeting)+'\n\nNous avons bien reçu votre règlement. Merci de votre confiance.';
function validate(value,fallback,max,bytes,singleLine){
 if(value!==undefined&&typeof value!=='string')throw invalid();
 const clean=typeof value==='string'?value.replace(/\r\n?/g,'\n').replace(/[\x00-\x09\x0b-\x1f\x7f]/g,'').trim():'';
 const result=(clean||fallback);
 if(result.length>max||Buffer.byteLength(result)>bytes||singleLine&&result.includes('\n'))throw invalid();
 return result;
}
const invalid=()=>Object.assign(Error('Vérifiez la longueur des objets et des messages.'),{status:400,publicMessage:'Vérifiez la longueur des objets et des messages.'});
export function invoiceMessages(document,label,input,part,greeting){
 return {
  payment:{subject:validate(input?.payment?.subject,'Votre facture Mécascope à régler',112,310,true),body:validate(input?.payment?.body,defaultsBody(label,document,part,greeting),1500,2200,false)},
  receipt:{subject:validate(input?.receipt?.subject,'Votre facture acquittée Mécascope',112,310,true),body:validate(input?.receipt?.body,defaultReceipt(greeting),1500,2200,false)}
 };
}
export function attachInvoiceMessages(document,label,input,part,greeting){
 if(input===undefined)return document;
 const next={...document,messages:invoiceMessages(document,label,input,part,greeting)};
 if(Buffer.byteLength(JSON.stringify(next))>7900)throw invalid();
 return next;
}
export function renderInvoiceMail(type,message,{amount,number,url,trackingReference,reviewUrl,reviewPreview=false,paidUrl,attached=true,pdfUrl}){
 const paid=type==='receipt',price=invoiceEuro(amount);
 const title=paid?'Facture acquittée':'Votre facture Mécascope';
 const buttonTitle='Payer la facture · '+price;
 const paragraph=message.body.split(/\n{2,}/g).map(t=>'<p style="margin:0 0 16px;line-height:1.55;overflow-wrap:anywhere">'+escapeHtml(t).replaceAll('\n','<br>')+'</p>').join('');
 const styles='display:inline-block;background:#ffb74c;color:#171a22;border-radius:8px;font-weight:bold;padding:13px 20px;text-decoration:none;line-height:1.3';
 if(url){
  const u=new URL(url);
  if(paid||u.protocol!=='https:'||!['invoice.stripe.com','pay.stripe.com'].includes(u.hostname)||u.username||u.password||u.port)throw Error('Lien Stripe non valide.');
 }
 const cta=url?'<a href="'+escapeHtml(url)+'" style="'+styles+'">'+escapeHtml(buttonTitle)+'</a>':'<span style="'+styles+'">'+escapeHtml(buttonTitle)+'</span>';
 const includeReview=reviewPreview||Boolean(reviewUrl);
 const reviewLabel='Laisser un avis sur Mécascope';
 const reviewText='Pour nous aider à améliorer nos services, parlez-nous de votre expérience avec Mécascope. Cela prend environ une minute.';
 const reviewButton=reviewUrl?'<a href="'+escapeHtml(reviewUrl)+'" style="'+styles+'">'+reviewLabel+'</a>':'<span style="'+styles+'">'+reviewLabel+'</span>';
 const reviewBlock=includeReview?'<div style="border-top:1px solid #dfe3e9;margin-top:24px;padding-top:18px"><h2 style="margin:0 0 8px;font-size:18px">Votre avis compte</h2><p style="line-height:1.55">'+reviewText+'</p><p>'+reviewButton+'</p></div>':'';
 const paidLabel='Voir le règlement sur Mécascope';
 const paidBlock=paid&&paidUrl?'<p><a href="'+escapeHtml(paidUrl)+'" style="'+styles+'">'+paidLabel+'</a></p>':'';
 const pdfBlock=paid&&pdfUrl?'<p><a href="'+escapeHtml(pdfUrl)+'" style="'+styles+'">Télécharger la facture PDF</a></p>':'';
 const summary=paid?(number?'Facture n° '+number+' · '+price+' réglés.':'Montant réglé : '+price+'.')+(attached?' Votre facture acquittée est jointe en PDF.':pdfUrl?' Vous pouvez télécharger votre facture acquittée.':' Votre facture est accessible depuis le courriel de Stripe.'):
  'Le règlement s’effectue sur Stripe. Après confirmation du paiement, nous vous envoyons la facture acquittée en PDF.';
 const tracking=trackingReference?'Référence de suivi Mécascope : '+trackingReference:'';
 const html='<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#edf0f5;font:16px Arial,sans-serif;color:#161922">'+
  '<div style="max-width:640px;margin:auto;padding:16px"><div style="background:#171a22;padding:16px"><img src="'+logoUrl+'" alt="Mécascope" width="220" style="max-width:100%;height:auto"></div>'+
  '<div style="background:#fff;padding:22px"><h1 style="font-size:22px;margin:0 0 18px">'+title+'</h1>'+paragraph+(paid?'':'<p style="margin:18px 0">'+cta+'</p>')+
  '<p style="margin:16px 0;line-height:1.5;color:#404955;overflow-wrap:anywhere">'+escapeHtml(summary)+'</p>'+(tracking?'<p style="font-size:14px">'+escapeHtml(tracking)+'</p>':'')+paidBlock+pdfBlock+reviewBlock+'<p style="margin-bottom:0;font-weight:bold">Mécascope</p></div></div></body></html>';
 return {subject:message.subject,body:message.body,html,text:[message.body,...(paid?[]:[buttonTitle,...(url?[url]:[])]),summary,...(tracking?[tracking]:[]),...(paid&&paidUrl?[paidLabel,paidUrl]:[]),...(paid&&pdfUrl?['Télécharger la facture PDF',pdfUrl]:[]),...(includeReview?[reviewText,reviewLabel,...(reviewUrl?[reviewUrl]:[])]:[]),'Mécascope'].join('\n\n')};
}
