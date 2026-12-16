import {acceptedVehicleOptions,optionMoney,vehicleOptionLines,vehicleOptionsTotal} from './vehicle-quote-options.mjs';
import {telephoneDecision} from './devis-telephone.mjs';
import {vehicleQuote,agreedVehicleRate,vehicleRateNew,vehicleRateLegacy} from './ordre-mission.mjs';
import {isPaidVehicleDeparture} from './paiement-devis-humain.mjs';
import {issuer,documentInput,invoiceEuro,makeInvoicePDF} from './facture-document.mjs';
import {attachInvoiceMessages,renderInvoiceMail} from './facture-mails.mjs';
import {adminInvoiceReview,reviewSecret,paidInvoiceLink,finalInvoiceForReview} from './avis-facture.mjs';
const service='mecascope_facture_directe_v1';
const table='meca_factures_directes';
export const formats={
 france:{amount:3990,label:'Recherche manuelle de pièces · France'},
 expert:{amount:6990,label:'Investigation Expert'}
};
const inspectionPlans=new Map([['inspection_acompte','acompte'],['inspection_solde','solde']]);
export function inspectionAmounts(total){
 if(!Number.isSafeInteger(total)||total<34900||total>99999999)throw stop(400,'Saisissez le montant accepté (à partir de 349 €).');
 const deposit=Math.floor((total*70+50)/100);
 return {total,deposit,balance:total-deposit};
}
const stages=new Set(['vehicule_depart','vehicule_solde']);
const storedVehicleRate=row=>row?.vehicule_taux_pct===vehicleRateNew?vehicleRateNew:vehicleRateLegacy;
export function vehicleInvoiceTerms(b,rate=vehicleRateNew,options=[]){
 if(b.plan==='vehicule_depart'){
  if(b.accord_vehicule!==true)throw stop(400,'Confirmez que le client a accepté le devis de recherche de véhicule.');
  return {stage:b.plan,amount:7900,rate,label:'Recherche de véhicule · démarrage (déduit des honoraires éventuels à l’achat)',price:null};
 }
 if(b.plan!=='vehicule_solde'||b.achat_vehicule!==true)throw stop(400,'Confirmez l’achat avant de facturer le complément.');
 const value=typeof b.prix_vehicule==='string'?b.prix_vehicule.trim().replace(',','.'):'';
 if(!/^[1-9]\d{0,7}(?:\.\d{1,2})?$/.test(value))throw stop(400,'Indiquez le prix d’achat final du véhicule en euros.');
 const [euros,cents='']=value.split('.');
 const price=Number(euros)*100+Number(cents.padEnd(2,'0'));
 if(price>1000000000)throw stop(400,'Prix d’achat hors limite de facturation.');
 const base=Math.max(0,Math.floor((price*rate+50)/100)-7900);
 const amount=base+vehicleOptionsTotal(options);
 if(amount<50)throw stop(400,amount===0?'Aucun complément à facturer pour cet achat.':'Complément inférieur à 0,50 € : aucun complément ne sera facturé.');
 return {stage:b.plan,amount,rate,label:'Recherche de véhicule · complément à l’achat ('+rate+' % moins les 79 € réglés)'+(options.length?' et options convenues':''),price,...(options.length?{lines:['Complément des honoraires de recherche : '+optionMoney(base),...vehicleOptionLines(options)]}:{})};
}
function withVehicleInvoiceLines(doc,terms){
 if(!terms?.lines?.length)return doc;
 return {...doc,lines:[...terms.lines,...doc.lines.filter(line=>!terms.lines.includes(line))].slice(0,6)};
}
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validInvoice=/^in_[A-Za-z0-9]+$/;
const validCustomer=/^cus_[A-Za-z0-9]+$/;
const emailFormat=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const first=rows=>Array.isArray(rows)?rows[0]:null;
const clean=(input,max)=>typeof input==='string'?input.trim().replace(/[\x00-\x1f\x7f]+/g,' ').slice(0,max):'';
const stop=(status,message)=>Object.assign(Error(message),{status,publicMessage:message});
const active=['preparation','open'];
const cutoff=20*3600000;
const stamp=()=>new Date().toISOString();
const eql=id=>encodeURIComponent(id);
const dbHeaders=key=>({apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{}),'Content-Type':'application/json'});
function status(invoice){
 if(invoice.status==='paid'&&invoice.amount_paid===invoice.total)return 'paid';
 if(['void','uncollectible'].includes(invoice.status))return invoice.status;
 return invoice.status==='open'?'open':null;
}
function invoiceMatch(inv,row,requireAmount=true){
 if(!inv?.livemode||!validInvoice.test(inv.id)||inv.customer!==row.stripe_customer_id||
  (row.stripe_invoice_id&&inv.id!==row.stripe_invoice_id)||inv.collection_method!=='send_invoice'||inv.currency!=='eur'||
  inv.metadata?.service!==service||inv.metadata?.facture_id!==row.id||inv.metadata?.dossier_id!==row.dossier_id||
  (row.document_data&&((Array.isArray(inv.total_taxes)&&inv.total_taxes.some(t=>t.amount!==0))||(typeof inv.tax==='number'&&inv.tax!==0)))||
  (requireAmount&&inv.total!==row.montant_centimes))throw Error('Stripe invoice mismatch');
 return inv;
}
const safeLink=(value,hosts)=>{
 try{const u=new URL(value);return u.protocol==='https:'&&hosts.includes(u.hostname)&&!u.port&&!u.username&&!u.password?u.href:null}catch{return null}
};
function visible(row,inv=null){
 return {id:row.id,requestId:row.demande_id,status:row.statut,amount:row.montant_centimes,label:row.libelle,email:row.destinataire,
  created:row.cree_le,sentAt:row.envoye_le,paidAt:row.regle_le,
  inspectionStage:row.inspection_etape||null,inspectionTotal:row.inspection_total_centimes??null,inspectionLocation:row.inspection_lieu||null,
  vehicleStage:row.vehicule_etape||null,vehicleRate:row.vehicule_etape?storedVehicleRate(row):null,purchasePriceCents:row.vehicule_prix_centimes??null,
  hostedUrl:inv?safeLink(inv.hosted_invoice_url,['invoice.stripe.com','pay.stripe.com']):null,
  pdfUrl:inv&&!row.document_data?safeLink(inv.invoice_pdf,['invoice.stripe.com','pay.stripe.com','files.stripe.com']):null,
  stripeNumber:inv?.number||row.numero_stripe||null,trackingReference:row.reference_mensuelle||null,quoteReference:row.document_data?.quote_reference||null,branded:row.document_data?.version===1,pdfSentAt:row.pdf_envoye_le||null};
}
export function normalizeInvoice(b){
 const plan=Object.hasOwn(formats,b.plan)?formats[b.plan]:null;
 if(!plan&&b.plan!=='custom')throw stop(400,'Choisissez une formule ou un montant libre.');
 const amount=plan?.amount??b.amount;
 const label=plan?.label??clean(b.label,160);
 const name=clean(b.name,120),line1=clean(b.line1,180),postal=clean(b.postal,20),city=clean(b.city,100),country=clean(b.country,2).toUpperCase();
 if(!Number.isSafeInteger(amount)||amount<50||amount>99999999||label.length<3)
  throw stop(400,'Renseignez un montant valide (minimum 0,50 €) et un libellé de prestation.');
 if(!name||!line1||!postal||!city||!/^[A-Z]{2}$/.test(country))throw stop(400,'Complétez le nom et l’adresse de facturation.');
 return {amount,label,name,address:{line1,postal_code:postal,city,country}};
}
function api({key,url,admin,fetcher=fetch}){
 const database=async(path,{method='GET',body,prefer}={})=>{
  const r=await fetcher(url.replace(/\/$/,'')+'/rest/v1/'+path,{method,headers:{...dbHeaders(admin),...(prefer?{Prefer:prefer}:{})},
   body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(6500)});
  if(!r.ok)throw Object.assign(Error('Database '+r.status),{code:r.status});
  return r.status===204?null:r.json();
 };
 const stripe=async(path,{fields,idem}={})=>{
  const r=await fetcher('https://api.stripe.com/v1/'+path,{method:fields?'POST':'GET',headers:{
   Authorization:'Bearer '+key,'Stripe-Version':'2026-11-18.endive',...(fields?{'Content-Type':'application/x-www-form-urlencoded'}:{}),...(idem?{'Idempotency-Key':idem}:{})},
   body:fields?new URLSearchParams(Object.entries(fields).filter(([,v])=>v!==undefined)):undefined,signal:AbortSignal.timeout(8500)});
  if(!r.ok)throw Object.assign(Error('Stripe '+r.status),{code:r.status});
  return r.json();
 };
 const patch=async(row,body,more='')=>first(await database(table+'?id=eq.'+eql(row.id)+more,{method:'PATCH',body,prefer:'return=representation'}));
 return {database,stripe,patch,fetcher};
}
const rowById=(database,id)=>database(table+'?id=eq.'+eql(id)+'&limit=1').then(first);
const listRows=(database,id)=>database(table+'?dossier_id=eq.'+eql(id)+'&order=cree_le.desc&limit=30');
async function sync(row,inv,patch){
 const next=status(inv),issued=inv.status_transitions?.finalized_at;
 if(next&&!row.numero_stripe&&typeof inv.number==='string'&&inv.number.trim()&&Number.isSafeInteger(issued)&&issued>0){
  row=await patch(row,{numero_stripe:inv.number,emission_stripe_le:new Date(issued*1000).toISOString()})||row;
 }
 if(!next||row.statut===next||row.statut==='paid')return row;
 return await patch(row,{statut:next,...(next==='paid'?{regle_le:inv.status_transitions?.paid_at?new Date(inv.status_transitions.paid_at*1000).toISOString():stamp()}:{} )},'&statut=neq.paid')||row;
}
const escapeHtml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const logoUrl='https://xn--mcascope-b1a.fr/logo-horizontal-metallic.webp';
const mailShell=(title,body)=>'<div style="background:#edf0f5;padding:20px;font:16px Arial;color:#161922"><div style="background:#171a22;padding:16px"><img src="'+logoUrl+'" alt="Mécascope" width="220"></div><div style="background:white;padding:22px"><h1 style="font-size:22px">'+title+'</h1>'+body+'<p>Mécascope</p></div></div>';
const pdfName=n=>'Mecascope-Facture-'+String(n).replace(/[^a-zA-Z0-9._-]/g,'-')+'.pdf';
function invoiceDocument(row,inv){
 const paid=inv.status_transitions?.paid_at,issued=inv.status_transitions?.finalized_at;
 if(!row.document_data||status(inv)!=='paid'||!inv.number||!paid||!issued)throw Error('Document de règlement non confirmé');
 return {document:row.document_data,ref:row.reference_dossier,label:row.libelle,amount:row.montant_centimes,number:inv.number,trackingReference:row.reference_mensuelle||null,
  issued:new Date(issued*1000).toISOString(),paid:new Date(paid*1000).toISOString()};
}
async function sendDocumentEmail(fetcher,row,type,subject,html,plain,attachment){
 if(!process.env.RESEND_API_KEY)throw Error('Service e-mail indisponible');
 const response=await fetcher('https://api.resend.com/emails',{
  method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'meca-direct-v2-'+type+'-'+row.id},
  body:JSON.stringify({from:'Mécascope <contact@xn--mcascope-b1a.fr>',reply_to:'contact@xn--mcascope-b1a.fr',to:[row.destinataire],subject,html,text:plain,...(attachment?{attachments:[attachment]}:{})}),
  signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('Envoi du document non confirmé');
 const received=await response.json();
 if(typeof received?.id!=='string'||!uuid.test(received.id))throw Error('Envoi du document non confirmé');
 return received.id;
}
async function deliverPaidPdf(row,inv,{patch,database,fetcher}){
 if(row.pdf_envoye_le)return row;
 const doc=row.document_data?invoiceDocument(row,inv):null;
 const paidUrl=paidInvoiceLink(row,reviewSecret());
 const canAsk=paidUrl&&row.document_data?.review_invite!==false&&finalInvoiceForReview(row)&&await database(
  'meca_avis_facturation?dossier_id=eq.'+eql(row.dossier_id)+'&select=recu_le&limit=1'
 ).then(result=>Array.isArray(result)&&result.length===0).catch(()=>false);
 if(!doc&&(!canAsk||!process.env.RESEND_API_KEY))return row;
 if(row.pdf_envoi_tente_le&&Date.now()-Date.parse(row.pdf_envoi_tente_le)>cutoff)return row;
 if(!row.pdf_envoi_tente_le){
  row=await patch(row,{pdf_envoi_tente_le:stamp()},'&pdf_envoi_tente_le=is.null')||await rowById(database,row.id);
  if(!row||row.pdf_envoye_le)return row;
 }
 const officialPdf=safeLink(inv.invoice_pdf,['invoice.stripe.com','pay.stripe.com','files.stripe.com']);
 const attachment=doc?{filename:pdfName(doc.number),content:(await makeInvoicePDF(doc)).toString('base64')}:null;
 const number=doc?.number||inv.number||null,amount=row.montant_centimes;
 const subject='Votre facture acquittée Mécascope'+(number?' · '+number:'');
 const msg='Nous avons reçu votre règlement de '+invoiceEuro(amount)+'.';
 const message=doc?.document.messages?.receipt||{subject,body:'Bonjour,\n\n'+msg};
 const mail=renderInvoiceMail('receipt',message,{amount,number,
  trackingReference:row.reference_mensuelle,paidUrl,reviewUrl:canAsk?paidUrl:null,attached:Boolean(doc),pdfUrl:doc?null:officialPdf});
 const id=await sendDocumentEmail(fetcher,row,'facture-acquittee',mail.subject,mail.html,mail.text,attachment);
 return await patch(row,{pdf_envoye_le:stamp(),pdf_resend_id:id},'&pdf_envoye_le=is.null')||await rowById(database,row.id);
}
async function issue(initial,dossier,{stripe,patch,database,fetcher=fetch}){
 let row=initial;
 if(row.envoye_le){
  const inv=invoiceMatch(await stripe('invoices/'+row.stripe_invoice_id),row);
  return visible(await sync(row,inv,patch),inv);
 }
 if(!active.includes(row.statut))throw stop(409,'Cette facture n’est plus ouverte à l’envoi.');
 if(row.destinataire!==String(dossier.email||'').trim().toLowerCase())throw stop(409,'L’adresse du dossier a changé. Vérifiez la facture avant de poursuivre.');
 if(row.envoi_tente_le&&Date.now()-Date.parse(row.envoi_tente_le)>cutoff)throw stop(409,'Envoi incertain. Vérifiez l’historique Stripe avant de renvoyer.');
 if(row.statut==='preparation'&&Date.now()-Date.parse(row.cree_le)>cutoff)throw stop(409,'Préparation ancienne. Vérifiez la facture dans Stripe avant de refaire un envoi.');
 const idem=part=>'meca-facture-'+row.id+'-'+part;
 if(!row.stripe_customer_id){
  const customer=await stripe('customers',{fields:{email:row.destinataire,name:row.nom_facturation,
   ...Object.fromEntries(Object.entries(row.adresse||{}).map(([k,v])=>['address['+k+']',v])),
   'metadata[service]':service,'metadata[facture_id]':row.id},idem:idem('customer')});
  if(customer.livemode!==true||!validCustomer.test(customer.id))throw Error('Stripe customer mismatch');
  row=await patch(row,{stripe_customer_id:customer.id,adresse:null});
 }
 if(!row.stripe_invoice_id){
  const invoice=invoiceMatch(await stripe('invoices',{fields:{customer:row.stripe_customer_id,collection_method:'send_invoice',
   ...(row.document_data?{'custom_fields[0][name]':'SIRET','custom_fields[0][value]':issuer.siret,footer:[issuer.name+' · '+issuer.trade,issuer.street+', '+issuer.city,issuer.tax].join(' · ')}:{}),
   days_until_due:'14',auto_advance:'false',currency:'eur',pending_invoice_items_behavior:'exclude',
   description:row.inspection_etape?'Option inspection préachat · '+row.inspection_lieu+' · dossier '+row.reference_dossier+' · Total convenu '+new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(row.inspection_total_centimes/100)+' · 70 % avant déplacement, 30 % à la fin de la mission, avec ou sans achat.':'Prestation Mécascope · dossier '+row.reference_dossier,
   'metadata[service]':service,'metadata[facture_id]':row.id,'metadata[dossier_id]':row.dossier_id},idem:idem('invoice')}),row,false);
  row=await patch(row,{stripe_invoice_id:invoice.id});
 }
 let invoice=invoiceMatch(await stripe('invoices/'+row.stripe_invoice_id),row,false);
 if(invoice.status==='draft'){
  const item=await stripe('invoiceitems',{fields:{customer:row.stripe_customer_id,invoice:row.stripe_invoice_id,
   amount:String(row.montant_centimes),currency:'eur',description:row.document_data?[row.libelle,...(row.document_data.date?['Date de prestation : '+row.document_data.date]:[]),...row.document_data.lines].join('\n'):row.libelle},idem:idem('item')});
  if(item.livemode!==true||item.invoice!==row.stripe_invoice_id||item.amount!==row.montant_centimes)throw Error('Stripe invoice item mismatch');
  invoiceMatch(await stripe('invoices/'+row.stripe_invoice_id),row);
  invoice=invoiceMatch(await stripe('invoices/'+row.stripe_invoice_id+'/finalize',{fields:{auto_advance:'false'},idem:idem('finalize')}),row);
 }else invoiceMatch(invoice,row);
 if(invoice.status!=='open')return visible(await sync(row,invoice,patch),invoice);
 row=await sync(row,invoice,patch);
 if(!safeLink(invoice.hosted_invoice_url,['invoice.stripe.com','pay.stripe.com']))throw Error('Stripe invoice link missing');
 if(!row.envoi_tente_le){
  row=await patch(row,{envoi_tente_le:stamp()},'&envoi_tente_le=is.null')||await rowById(database,row.id);
  if(!row||row.statut!=='open')throw Error('Invoice no longer open');
 }
 if(!row.envoye_le){
  let paymentMailId;
  if(row.document_data){
   const url=safeLink(invoice.hosted_invoice_url,['invoice.stripe.com','pay.stripe.com']);
   const msg='Vous pouvez régler '+invoiceEuro(row.montant_centimes)+' pour la prestation « '+row.libelle+' » via le lien Stripe ci-dessous. La facture PDF vous sera envoyée après confirmation de votre règlement.';
   const tracking=row.reference_mensuelle?'Référence de suivi Mécascope : '+row.reference_mensuelle:'';
   const message=row.document_data.messages?.payment;
   const mail=message?renderInvoiceMail('payment',message,{amount:row.montant_centimes,url,trackingReference:row.reference_mensuelle,reviewUrl:null}):{
    subject:'Votre lien de paiement Mécascope',
    html:mailShell('Votre lien de paiement','<p>Bonjour,</p><p>'+escapeHtml(msg)+'</p><p><a style="color:#823c00;font-weight:bold" href="'+escapeHtml(url)+'">Régler sur Stripe</a></p>'+(tracking?'<p>'+escapeHtml(tracking)+'</p>':'')),
    text:'Bonjour,\n\n'+msg+'\n\n'+url+(tracking?'\n\n'+tracking:'')+'\n\nMécascope'
   };
   paymentMailId=await sendDocumentEmail(fetcher,row,'lien-paiement',mail.subject,mail.html,mail.text);
  }else invoice=invoiceMatch(await stripe('invoices/'+row.stripe_invoice_id+'/send',{fields:{},idem:idem('send')}),row);
  row=await patch(row,{envoye_le:stamp(),...(paymentMailId?{paiement_resend_id:paymentMailId}:{})},'&envoye_le=is.null')||await rowById(database,row.id);
 }
 return visible(await sync(row,invoice,patch),invoice);
}
export function invoiceConflict(d){
 if(d.initial_paid_at||d.solde_paid_at||['capturee','capture_en_cours'].includes(d.empreinte_statut))
  return {code:'deja_regle',message:'Un règlement existe déjà dans ce dossier. Vérifiez le paiement avant toute nouvelle facture.'};
 if(d.initial_session||['autorisee','validee','en_cours','renouvellement_en_cours'].includes(d.empreinte_statut))
  return {code:'paiement_en_cours',message:'Un paiement ou une autorisation est déjà en cours dans ce dossier. Ne facturez pas deux fois la même prestation.'};
 const answer=telephoneDecision(d);
 if(answer?.decision==='refuse')return {code:'devis_refuse_telephone',message:'Le devis a été refusé par téléphone. Proposez un nouveau devis avant de facturer cette prestation.'};
 if(answer?.decision==='accepte'){
  if(d.solde_session||d.empreinte_payment_intent||d.empreinte_statut)return {code:'paiement_en_cours',message:'Un paiement ou une empreinte est déjà associé au devis. Vérifiez le dossier avant de poursuivre.'};
  return null;
 }
 if(d.devis_envoye_le&&!d.cloture_admin_le&&!['refuse','annule','expire'].includes(d.devis_decision))
  return {code:'devis_actif',message:'Un devis déjà envoyé est encore actif. Clôturez-le avant de facturer la même prestation en direct.'};
 return null;
}
export async function pendingDirectInvoices(config){
 const {database,stripe}=api(config);
 const rows=await database(table+'?envoye_le=not.is.null&stripe_invoice_id=not.is.null&statut=not.in.(paid,void)&select=id,dossier_id,stripe_invoice_id,stripe_customer_id,montant_centimes&limit=201');
 if(!Array.isArray(rows)||rows.length>200)throw Error('Pending invoice reconciliation unavailable');
 let amount=0,count=0;
 const deadline=Date.now()+32000;
 for(let i=0;i<rows.length;i+=12){
  if(Date.now()>deadline)throw Error('Pending invoice reconciliation timed out');
  const invoices=await Promise.all(rows.slice(i,i+12).map(async row=>{
   if(!validInvoice.test(row.stripe_invoice_id))throw Error('Invalid invoice register entry');
   return invoiceMatch(await stripe('invoices/'+row.stripe_invoice_id),row);
  }));
  for(const inv of invoices){
   if(['paid','void','uncollectible'].includes(inv.status))continue;
   if(inv.status!=='open'||!Number.isSafeInteger(inv.amount_remaining)||inv.amount_remaining<0||inv.amount_remaining>inv.total)
    throw Error('Pending invoice balance could not be verified');
   if(inv.amount_remaining>0){amount+=inv.amount_remaining;count++;}
  }
 }
 return {amount,count};
}
export async function administerInvoice(body,config){
 const {database,stripe,patch,fetcher}=api(config);
 if(body.operation==='pending_summary')return pendingDirectInvoices(config);
 const dossierId=String(body.id||'');
 if(!uuid.test(dossierId))throw stop(400,'Dossier invalide.');
 const d=first(await database('meca_demandes_unitaires?id=eq.'+eql(dossierId)+'&supprime_admin_le=is.null&select=id,reference,contact,email,details,statut,initial_paid_at,initial_session,solde_paid_at,solde_session,empreinte_payment_intent,offre,mode_paiement,devis_version,devis_total_personnalise_centimes,empreinte_statut,devis_envoye_le,devis_decision,cloture_admin_le&limit=1'));
 if(!d)throw stop(404,'Dossier introuvable.');
 if(d.statut==='prospect'&&body.operation==='send')throw stop(409,'Convertissez le prospect en demande avant de facturer.');
 const recipient=String(d.email||'').trim().toLowerCase();
 const vehicle=d.details?._meca_intake_kind==='vehicle';
 const optionsAccepted=vehicle&&vehicleQuote(d)?acceptedVehicleOptions(d):[];
 const inspectionStage=inspectionPlans.get(body.plan);
 const inspection=d.details?._meca_intake_kind==='inspection';
 if(body.operation==='avis')return adminInvoiceReview(database,d);
 if(body.operation==='preview_pdf'){
  const plan=body.plan;
  const entry=Object.hasOwn(formats,plan)?formats[plan]:null;
  const terms=vehicle&&plan==='vehicule_solde'?vehicleInvoiceTerms({...body,achat_vehicule:true},vehicleQuote(d)?agreedVehicleRate(d):(body.vehicleRate===1?1:3),optionsAccepted):null;
  const label=terms?.label||entry?.label||clean(body.label,160);
  const amount=terms?.amount??entry?.amount??body.amount;
  if(terms&&amount!==body.amount)throw stop(409,'Le montant du complément a changé. Rechargez le dossier.');
  if(!Number.isSafeInteger(amount)||amount<50||amount>99999999||label.length<3)
   throw stop(400,'Vérifiez le montant et la prestation à prévisualiser.');
  const document=documentInput(body.document,{name:clean(body.name,120)||d.contact,address:{
   line1:clean(body.line1,180),postal_code:clean(body.postal,20),city:clean(body.city,100),country:clean(body.country,2).toUpperCase()
  }},!finalInvoiceForReview({inspection_etape:plan==='inspection_acompte'?'acompte':plan==='inspection_solde'?'solde':null,vehicule_etape:vehicle?plan:null,libelle:label}),{preview:true});
  const part=entry&&!(vehicle||inspection)?clean(d.details?.part||d.details?.piece,120):'';
  const specific=(await database('meca_formules_appel_facture?dossier_id=eq.'+eql(d.id)+'&select=formule&limit=1'))?.[0]?.formule;
  const last=clean(d.details?.last_name||d.details?.lastName||d.details?.coordonnees?.nom,75);
  const title=String(d.details?.civilite||d.details?.coordonnees?.civilite||'').trim().toLowerCase();
  const civilite=['monsieur','m','m.'].includes(title)?'Monsieur':['madame','mme','mme.'].includes(title)?'Madame':'';
  const displayName=clean(d.contact,100);
  const greeting=clean(specific,100)||(civilite&&last?civilite+' '+last:displayName.includes('@')?'':displayName);
  const prepared=attachInvoiceMessages(withVehicleInvoiceLines(document,terms),label,body.document?.messages??{},part,greeting);
  const mails=prepared.messages;
  const emails={payment:renderInvoiceMail('payment',mails.payment,{amount}),receipt:renderInvoiceMail('receipt',mails.receipt,{amount,reviewPreview:!document.advance})};
  if(body.emailOnly===true)return {emails};
  const pdf=await makeInvoicePDF({document:prepared,ref:d.reference,label,amount});
  return {pdf:pdf.toString('base64'),filename:'Mecascope-Apercu-Facture.pdf',emails};
 }
 if(body.operation==='paid_pdf'){
  const row=uuid.test(String(body.invoiceId||''))?await rowById(database,body.invoiceId):null;
  if(!row||row.dossier_id!==d.id||!row.document_data||row.statut!=='paid'||!row.stripe_invoice_id)
   throw stop(404,'Facture acquittée indisponible.');
  const inv=invoiceMatch(await stripe('invoices/'+row.stripe_invoice_id),row);
  const doc=invoiceDocument(row,inv);
  return {pdf:(await makeInvoicePDF(doc)).toString('base64'),filename:pdfName(doc.number)};
 }
 if(body.operation==='list'){
  const rows=await listRows(database,d.id);
  const invoices=await Promise.all(rows.map(async row=>{
   if(!row.stripe_invoice_id)return visible(row);
   try{
    const invoice=invoiceMatch(await stripe('invoices/'+row.stripe_invoice_id),row,row.statut!=='preparation');
    return visible(await sync(row,invoice,patch),invoice);
   }catch{return visible(row)}
  }));
  const [feedback,tracking]=await Promise.all([
   adminInvoiceReview(database,d),
   rows.some(row=>row.envoye_le||row.pdf_envoye_le)
    ?database('rpc/meca_service_factures_courriels',{method:'POST',body:{p_dossier:d.id}}).catch(()=>null)
    :Promise.resolve({})
  ]);
  for(const invoice of invoices){
   invoice.mailTracking=tracking?.[invoice.id]??null;
   invoice.mailTrackingUnavailable=tracking===null;
  }
  const departure=rows.find(row=>row.vehicule_etape==='vehicule_depart'&&!['void','uncollectible'].includes(row.statut));
  const vehicleRate=vehicleQuote(d)?agreedVehicleRate(d):departure?storedVehicleRate(departure):vehicleRateNew;
  const phone=telephoneDecision(d);
  return {telephoneAmount:phone?.decision==='accepte'?phone.montant_centimes:null,telephoneOffer:phone?.decision==='accepte'?d.offre:null,recipient:emailFormat.test(recipient)?recipient:'',name:d.contact||'',invoices,review:feedback.review,vehicleRate:vehicle?vehicleRate:null,vehicleQuote:vehicleQuote(d),vehicleOptionsAccepted:optionsAccepted,startAt:vehicleQuote(d)?d.details?._meca_devis_debut_prevu_le||null:null,vehicleCheckoutPaid:vehicleQuote(d)&&Boolean(d.initial_paid_at)&&!d.details?._meca_devis_rembourse_verrou&&!d.details?._meca_devis_rembourse_le,conflict:vehicle?null:invoiceConflict(d),customConflict:invoiceConflict(d)};
 }
 if(body.operation!=='send'||body.confirmed!==true||!uuid.test(String(body.requestId||'')))throw stop(400,'Confirmez l’envoi après avoir vérifié l’aperçu.');
 if(!emailFormat.test(recipient)||recipient.length>254||body.recipient!==recipient)throw stop(409,'Vérifiez l’adresse e-mail du dossier, puis générez un nouvel aperçu.');
 if(body.document&&!process.env.RESEND_API_KEY)throw stop(503,'Envoi de la facture PDF indisponible. Aucun lien n’a été créé.');
 if(inspectionStage){
  let row=first(await database(table+'?demande_id=eq.'+eql(body.requestId)+'&limit=1'));
  if(row){
   if(row.dossier_id!==d.id||row.inspection_etape!==inspectionStage)throw stop(409,'Identifiant d’envoi déjà utilisé.');
   return {invoice:await issue(row,d,{database,stripe,patch,fetcher})};
  }
  let location=clean(body.inspectionLocation,120),total=body.inspectionTotal;
  if(inspectionStage==='acompte'){
   if(body.accord_inspection!==true||location.length<2)throw stop(400,'Renseignez le lieu et confirmez que le client a accepté le devis d’inspection.');
  }else{
   if(body.inspection_terminee!==true)throw stop(400,'Confirmez que la mission est terminée et le rapport remis.');
   const departure=first(await database(table+'?dossier_id=eq.'+eql(d.id)+'&inspection_etape=eq.acompte&statut=neq.void&limit=1'));
   if(!departure?.stripe_invoice_id)throw stop(409,'L’acompte de 70 % doit être réglé avant le solde.');
   const latest=invoiceMatch(await stripe('invoices/'+departure.stripe_invoice_id),departure);
   if(status(latest)!=='paid')throw stop(409,'Le règlement de l’acompte de 70 % n’est pas confirmé par Stripe.');
   await sync(departure,latest,patch);
   total=departure.inspection_total_centimes;location=departure.inspection_lieu;
  }
  const split=inspectionAmounts(total);
  const label=inspectionStage==='acompte'?'Inspection préachat · acompte de 70 %':'Inspection préachat · solde de 30 %';
  const data=normalizeInvoice({...body,plan:'custom',amount:inspectionStage==='acompte'?split.deposit:split.balance,label});
  try{
   row=first(await database(table,{method:'POST',prefer:'return=representation',body:{dossier_id:d.id,demande_id:body.requestId,
    montant_centimes:data.amount,libelle:data.label,destinataire:recipient,nom_facturation:data.name,adresse:data.address,reference_dossier:d.reference,
    ...(body.document?{document_data:{...attachInvoiceMessages(documentInput(body.document,data,inspectionStage==='acompte'),data.label,body.document.messages),review_invite:inspectionStage==='solde',review_after_payment_only:true}}:{}),
    inspection_etape:inspectionStage,inspection_total_centimes:total,inspection_lieu:location,inspection_fin_confirmee_le:inspectionStage==='solde'?stamp():null}}));
  }catch(error){
   if(error.code!==409)throw error;
   row=first(await database(table+'?demande_id=eq.'+eql(body.requestId)+'&dossier_id=eq.'+eql(d.id)+'&inspection_etape=eq.'+inspectionStage+'&limit=1'));
   if(!row)throw stop(409,'Une facture existe déjà pour cette étape. Si elle doit être remplacée, annulez-la d’abord dans Stripe.');
  }
  if(!row)throw Error('Inspection invoice register unavailable');
  return {invoice:await issue(row,d,{database,stripe,patch,fetcher})};
 }
 const vehicleStage=vehicle&&stages.has(body.plan);
 if(inspection&&body.plan!=='custom')throw stop(400,'Pour l’inspection, utilisez les échéances dédiées. Le tarif libre est réservé à une autre prestation.');
 const conflict=vehicleStage?null:invoiceConflict(d);
 if(conflict)throw stop(409,conflict.message);
 if((!vehicle&&stages.has(body.plan))||(vehicle&&!vehicleStage&&body.plan!=='custom'))throw stop(400,'Choisissez une prestation compatible avec le dossier.');
 if(vehicleQuote(d)&&body.plan==='vehicule_depart')throw stop(409,'Le démarrage se paie depuis le devis interactif, pas par une seconde facture.');
 let row=first(await database(table+'?demande_id=eq.'+eql(body.requestId)+'&limit=1'));
 const vehicleBalance=vehicle&&body.plan==='vehicule_solde';
 if(vehicleBalance&&d.details?._meca_vehicule_retractation_le)throw stop(409,'Rétractation enregistrée : aucun nouveau complément ne peut être demandé.');
 const departure=vehicleBalance&&!row&&!vehicleQuote(d)?first(await database(table+'?dossier_id=eq.'+eql(d.id)+'&vehicule_etape=eq.vehicule_depart&statut=not.in.(void,uncollectible)&limit=1')):null;
 if(vehicleBalance&&!row&&!vehicleQuote(d)&&!departure?.stripe_invoice_id)throw stop(409,'Le paiement de démarrage de 79 € doit être confirmé avant le complément.');
 const rate=row?storedVehicleRate(row):vehicleQuote(d)?agreedVehicleRate(d):departure?storedVehicleRate(departure):vehicleRateNew;
 const terms=vehicleStage?vehicleInvoiceTerms(body,rate,optionsAccepted):null;
 if(vehicleStage&&!row&&(body.vehicleRate!==rate||(vehicleBalance&&body.amount!==terms.amount)))
  throw stop(409,'Les conditions de la mission ont changé ou l’aperçu n’est plus valide. Régénérez l’aperçu avant de facturer.');
 if(row&&(row.dossier_id!==d.id||row.inspection_etape||(!vehicleStage&&row.vehicule_etape)||(vehicleStage&&(row.vehicule_etape!==terms.stage||row.montant_centimes!==terms.amount||Number(row.vehicule_prix_centimes??0)!==(terms.price??0)))))throw stop(409,'Identifiant d’envoi déjà utilisé.');
 if(!row){
  if(vehicleStage&&vehicleQuote(d)&&terms.stage==='vehicule_solde'){
   if(!d.initial_paid_at||!/^cs_live_[A-Za-z0-9_]+$/.test(d.initial_session||''))
    throw stop(409,'Le règlement de démarrage de 79 € doit être confirmé avant le complément.');
   const session=await stripe('checkout/sessions/'+d.initial_session);
   if(!isPaidVehicleDeparture(d,session))throw stop(409,'Le règlement Stripe de démarrage de 79 € n’a pas été rapproché.');
  }else if(vehicleStage&&terms.stage==='vehicule_solde'){
   const latest=invoiceMatch(await stripe('invoices/'+departure.stripe_invoice_id),departure);
   if(status(latest)!=='paid')throw stop(409,'Le paiement de démarrage de 79 € doit être confirmé avant le complément.');
   await sync(departure,latest,patch);
  }
  const data=normalizeInvoice(vehicleStage?{...body,plan:'custom',amount:terms.amount,label:terms.label}:body);
  const phone=telephoneDecision(d);
  if(!vehicleStage&&phone?.decision==='accepte'){
   if(data.amount!==phone.montant_centimes)throw stop(409,'Le montant de la facture doit correspondre au montant confirmé par téléphone.');
   if((await database(table+'?dossier_id=eq.'+eql(d.id)+'&inspection_etape=is.null&statut=neq.void&select=id&limit=1'))?.length)throw stop(409,'Une facture existe déjà pour cet accord. Consultez son suivi.');
  }
  try{
   row=first(await database(table,{method:'POST',prefer:'return=representation',body:{dossier_id:d.id,demande_id:body.requestId,
    montant_centimes:data.amount,libelle:data.label,destinataire:recipient,nom_facturation:data.name,adresse:data.address,reference_dossier:d.reference,
    ...(body.document?{document_data:{...attachInvoiceMessages(withVehicleInvoiceLines(documentInput(body.document,data,!finalInvoiceForReview({vehicule_etape:terms?.stage,libelle:data.label})),terms),data.label,body.document.messages),review_invite:finalInvoiceForReview({vehicule_etape:terms?.stage,libelle:data.label}),review_after_payment_only:true}}:{}),...(vehicleStage?{vehicule_etape:terms.stage,vehicule_taux_pct:terms.rate,vehicule_prix_centimes:terms.price,vehicule_accord_confirme_le:stamp()}:{})}}));
  }catch(error){
   if(error.code!==409)throw error;
   row=first(await database(table+'?demande_id=eq.'+eql(body.requestId)+'&dossier_id=eq.'+eql(d.id)+'&limit=1'));
   if(!row)throw stop(409,vehicle?'Une facture de cette étape a déjà été créée ou une facture est encore ouverte pour ce dossier.':'Une facture est déjà ouverte pour ce dossier. Vérifiez-la avant d’en créer une autre.');
  }
 }
 if(!row)throw Error('Invoice register unavailable');
 return {invoice:await issue(row,d,{database,stripe,patch,fetcher})};
}
export async function handleDirectInvoiceWebhook(event,res,config){
 const raw=event.data?.object;
 if(raw?.metadata?.service!==service)return false;
 if(event.type!=='invoice.paid'){
  res.status(200).json({ignored:true});return true;
 }
 try{
  if(!uuid.test(String(raw.metadata.facture_id||''))||!validInvoice.test(raw.id))throw Error('Stripe invoice identifier mismatch');
  const {database,stripe,patch,fetcher}=api(config);
  const row=await rowById(database,raw.metadata.facture_id);
  if(!row?.stripe_invoice_id||row.stripe_invoice_id!==raw.id)throw Error('Invoice not recorded');
  const inv=invoiceMatch(await stripe('invoices/'+raw.id),row);
  if(status(inv)!=='paid')throw Error('Payment not confirmed');
  const paid=await sync(row,inv,patch);
  if(inv.paid_out_of_band!==true)await deliverPaidPdf(paid,inv,{database,patch,fetcher});
  res.status(200).json({received:true,directInvoice:true});
 }catch{res.status(500).json({message:'Facture à resynchroniser'});}
 return true;
}
