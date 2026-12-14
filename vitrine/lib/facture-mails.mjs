import {invoiceEuro} from './facture-document.mjs';

const escapeHtml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const logoUrl='https://xn--mcascope-b1a.fr/logo-horizontal-metallic.webp';
const defaultsBody=(label,d,part='')=>{
 const action=d.advance?'Comme convenu, voici le lien pour régler le démarrage de la prestation suivante :':'La prestation suivante a été réalisée :';
 const summary=d.lines.length?'\n\n'+(d.advance?'Ce que prévoit la mission :':'Ce que la prestation a inclus :')+'\n'+d.lines.map(v=>'• '+v).join('\n'):'';
 return 'Bonjour,\n\n'+action+'\n'+label+'.'+(part?'\nVotre demande portait sur : '+part+'.':'')+summary+'\n\nMerci de régler le montant indiqué ci-dessous.';
};
const defaultReceipt='Bonjour,\n\nNous avons bien reçu votre règlement. Merci de votre confiance.';
function validate(value,fallback,max,bytes,singleLine){
 if(value!==undefined&&typeof value!=='string')throw invalid();
 const clean=typeof value==='string'?value.replace(/\r\n?/g,'\n').replace(/[\x00-\x09\x0b-\x1f\x7f]/g,'').trim():'';
 const result=(clean||fallback);
 if(result.length>max||Buffer.byteLength(result)>bytes||singleLine&&result.includes('\n'))throw invalid();
 return result;
}
const invalid=()=>Object.assign(Error('Vérifiez la longueur des objets et des messages.'),{status:400,publicMessage:'Vérifiez la longueur des objets et des messages.'});
export function invoiceMessages(document,label,input,part){
 return {
  payment:{subject:validate(input?.payment?.subject,'Votre facture Mécascope à régler',112,310,true),body:validate(input?.payment?.body,defaultsBody(label,document,part),1500,2200,false)},
  receipt:{subject:validate(input?.receipt?.subject,'Votre facture acquittée Mécascope',112,310,true),body:validate(input?.receipt?.body,defaultReceipt,1500,2200,false)}
 };
}
export function attachInvoiceMessages(document,label,input,part){
 if(input===undefined)return document;
 const next={...document,messages:invoiceMessages(document,label,input,part)};
 if(Buffer.byteLength(JSON.stringify(next))>7900)throw invalid();
 return next;
}
export function renderInvoiceMail(type,message,{amount,number,url}){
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
 const summary=paid?(number?'Facture n° '+number+' · '+price+' réglés.':'Montant réglé : '+price+'.')+' Votre facture acquittée est jointe en PDF.':
  'Le règlement s’effectue sur Stripe. Après confirmation du paiement, nous vous envoyons la facture acquittée en PDF.';
 const html='<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#edf0f5;font:16px Arial,sans-serif;color:#161922">'+
  '<div style="max-width:640px;margin:auto;padding:16px"><div style="background:#171a22;padding:16px"><img src="'+logoUrl+'" alt="Mécascope" width="220" style="max-width:100%;height:auto"></div>'+
  '<div style="background:#fff;padding:22px"><h1 style="font-size:22px;margin:0 0 18px">'+title+'</h1>'+paragraph+(paid?'':'<p style="margin:18px 0">'+cta+'</p>')+
  '<p style="margin:16px 0;line-height:1.5;color:#404955;overflow-wrap:anywhere">'+escapeHtml(summary)+'</p><p style="margin-bottom:0;font-weight:bold">Mécascope</p></div></div></body></html>';
 return {subject:message.subject,body:message.body,html,text:[message.body,...(paid?[]:[buttonTitle,...(url?[url]:[])]),summary,'Mécascope'].join('\n\n')};
}
