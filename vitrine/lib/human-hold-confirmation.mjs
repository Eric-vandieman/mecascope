import {holdToken} from './human-hold-intake.mjs';
const money=amount=>(amount/100).toLocaleString('fr-FR',{style:'currency',currency:'EUR'});
const home='https://xn--mcascope-b1a.fr';
export function humanConfirmationText(d,maximum){
 const details=d.details||{};
 const lines=[
  'Confirmation de votre commande Mécascope '+d.reference,
  (d.offre==='expert'?'Investigation Expert':'Recherche humaine France')+' : '+money(d.devis_total_personnalise_centimes),
  'Véhicule : '+[details.brand,details.model,details.year].filter(Boolean).join(' '),
  'Pièce : '+details.part,
  'Budget de la pièce : '+(details.budget?details.budget+' €':'sans plafond, expressément confirmé'),
  d.express_option?'Express '+d.express_option+' : '+money(d.express_option==='24h'?5000:2000)+' uniquement si le délai est respecté':null,
  d.reservation_option?'Réservation : 5,00 € uniquement si le fournisseur la confirme':null,
  details._meca_livraison_souhaitee?'Gestion de livraison : 20,00 € uniquement si la coordination convenue est effectuée':null,
  details._meca_web_credit_centimes?'Forfait web déjà payé déduit : '+money(details._meca_web_credit_centimes):null,
  'Empreinte maximale : '+money(maximum)+'. Aucun débit au démarrage.',
  'La prestation de recherche est due si une pièce disponible conforme aux critères et au budget convenus est vérifiée dans le délai. Vous êtes libre de ne pas acheter la pièce. Les options non dues ne sont pas débitées. Sans résultat conforme, la recherche n’est pas débitée.',
  'À votre demande expresse, le service commence avant la fin du délai de rétractation. Vous conservez vos droits pendant ce délai selon les conditions applicables, et vous avez reconnu leur perte après exécution complète de la prestation.',
  'Conditions de vente et rétractation : '+home+'/legal.html#cgv',
  'Dossier et signalement d’un écart : '+home+'/mission.html?t='+holdToken(process.env.STRIPE_WEBHOOK_SECRET,d.id),
  'Ne communiquez pas ce lien personnel. Pour contester un résultat ou exercer vos droits, utilisez le dossier ou la rubrique Réclamations.'
 ];
 return lines.filter(Boolean).join('\n');
}
export async function confirmHumanHoldOnDurableMedium(d,maximum,{base,headers}){
 if(d?.details?._meca_human_hold_v1!==true||d.devis_email_envoye_le)return true;
 const key=process.env.RESEND_API_KEY, from=process.env.MECASCOPE_MAIL_FROM, tokenKey=process.env.STRIPE_WEBHOOK_SECRET;
 if(!key||!from||!tokenKey||!d.email||!d.reference)return false;
 const reply=await fetch('https://api.resend.com/emails',{
  method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'meca-hold-contract/'+d.id},
  body:JSON.stringify({from,to:[d.email],subject:'Mécascope '+d.reference+' — confirmation de l’empreinte, sans débit',
   reply_to:'contact@xn--mcascope-b1a.fr',text:humanConfirmationText(d,maximum)}),signal:AbortSignal.timeout(9000)
 });
 const receipt=reply.ok?await reply.json().catch(()=>({})):{};
 if(!receipt.id)return false;
 const now=new Date().toISOString();
 const saved=await fetch(base+'/rest/v1/meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id)+'&devis_email_envoye_le=is.null',{
  method:'PATCH',headers:{...headers,Prefer:'return=minimal'},body:JSON.stringify({devis_email_envoye_le:now,devis_email_resend_id:receipt.id,modifie_le:now}),
  signal:AbortSignal.timeout(9000)
 });
 return saved.ok;
}
