export function checkoutUrl(value){
 try{const u=new URL(String(value||''));
  return u.protocol==='https:'&&u.hostname==='checkout.stripe.com'&&!u.username&&!u.password ?u.href:null;
 }catch{return null;}
}
export function classifyAutoCheckout(session,pending,recherche,uid){
 if(!session||session.id!==pending.session_id||session.livemode!==true||session.mode!=='payment'
  ||session.currency!=='eur'||session.amount_total!==pending.montant_centimes)return {state:'invalid'};
 const m=session.metadata||{};
 if(m.recherche_id!==recherche||m.utilisateur!==uid||m.commande_id!==pending.commande_id
  ||m.service!==(pending.panier_id?'mecascope_auto_panier':'mecascope_auto')
  ||(pending.panier_id&&m.panier_id!==pending.panier_id)
  ||m.montant_centimes!==String(pending.montant_centimes))return {state:'invalid'};
 if(session.status==='complete'||session.payment_status==='paid')return {state:'pending'};
 if(session.status==='expired'&&session.payment_status==='unpaid')return {state:'expired'};
 const url=checkoutUrl(session.url);
 return session.status==='open'&&session.payment_status==='unpaid'&&url?{state:'open',url}:{state:'invalid'};
}
export function autoCheckoutKey(commande,revision,amount,panier=null){
 return 'meca-web-v3-'+commande+'-'+revision+'-'+amount+'-'+(panier||'simple');
}
export function classifyConditionalCheckout(session,pending,service,human,uid){
 if(!session||session.id!==pending.stripe_session_id||session.livemode!==true||session.mode!=='payment'
  ||session.currency!=='eur'||session.amount_total!==Number(pending.montant_centimes))return {state:'invalid'};
 const m=session.metadata||{};
 if(m.service!==service||m.commande_id!==pending.commande_id||m.utilisateur!==uid
  ||m.recherche_humaine_id!==human||m.montant_centimes!==String(pending.montant_centimes))return {state:'invalid'};
 if(session.status==='complete'||session.payment_status==='paid')return {state:'pending'};
 if(session.status==='expired'&&session.payment_status==='unpaid')return {state:'expired'};
 const url=checkoutUrl(session.url);
 return session.status==='open'&&session.payment_status==='unpaid'&&url?{state:'open',url}:{state:'invalid'};
}
