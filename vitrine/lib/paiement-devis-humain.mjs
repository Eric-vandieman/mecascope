import {vehicleQuote} from './ordre-mission.mjs';
import {sendVehicleAccountInvite,vehicleReturnPath} from './vehicle-account.mjs';
export const modeDirect='paiement_direct';
export const serviceDirect='mecascope_devis_humain_v1';
const sessionRe=/^cs_live_[A-Za-z0-9_]+$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const stripeUrl=/^https:\/\/checkout\.stripe\.com\//;
const obj=r=>r.json().catch(()=>null);
export const devisDirect=d=>d?.mode_paiement===modeDirect;
export function prixDevisDirect(d){
 const base=d?.devis_total_personnalise_centimes;
 return devisDirect(d)&&Number.isSafeInteger(base)&&base>=50&&base<=200000&&(!vehicleQuote(d)||base===7900)?base:null;
}
const jour=86400000;
const calendrierParis=new Intl.DateTimeFormat('fr-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
const joursFeries=new Set(['01-01','05-01','05-08','07-14','08-15','11-01','11-11','12-25','12-26']);
const fmtOffset=new Intl.DateTimeFormat('en',{timeZone:'Europe/Paris',timeZoneName:'shortOffset'});
function paques(y){
 // Calendrier grégorien de Pâques, afin d’inclure les jours fériés mobiles.
 const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3);
 const h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
 const z=h+l-7*m+114;return Date.UTC(y,Math.floor(z/31)-1,z%31+1);
}
function estFerie(day){
 const d=new Date(day),e=paques(d.getUTCFullYear());
 return d.getUTCDay()===0||d.getUTCDay()===6||joursFeries.has(d.toISOString().slice(5,10))||
  [1,39,50,-2].some(n=>day===e+n*jour);
}
export function debutApresRetractation(acceptedAt) {
 if(!acceptedAt||!Number.isFinite(Date.parse(acceptedAt)))return null;
 const parts=Object.fromEntries(calendrierParis.formatToParts(new Date(acceptedAt)).map(({type,value})=>[type,Number(value)]));
 let deadline=Date.UTC(parts.year,parts.month-1,parts.day)+14*jour;
 while(estFerie(deadline))deadline+=jour;
 const start=deadline+jour;
 const offset=Number(fmtOffset.formatToParts(new Date(start)).find(x=>x.type==='timeZoneName').value.replace('GMT',''));
 return new Date(start-offset*3600000).toISOString();
}
export const executionAnticipee=d=>d?.details?._meca_devis_execution_anticipee===true&&d?.details?._meca_devis_retractation_reconnue===true;
const version=d=>String(d.devis_version||1);
const sameSession=(session,d,amount)=>session?.livemode===true&&session?.mode==='payment'&&
 session?.metadata?.service===serviceDirect&&session.metadata.dossier_id===d.id&&
 session.metadata.devis_version===version(d)&&session.client_reference_id===d.id&&
 session.amount_total===amount&&session.currency==='eur';
const path=d=>'meca_demandes_unitaires?id=eq.'+encodeURIComponent(d.id);
const guard=d=>'&mode_paiement=eq.'+modeDirect+'&devis_version=eq.'+version(d)+
 '&devis_decision=eq.accepte&statut=eq.devis_envoye&revision_demandee_le=is.null&cloture_admin_le=is.null&supprime_admin_le=is.null&initial_paid_at=is.null';
const paidOrCheckoutGuard=d=>guard(d)+'&details->>_meca_vehicule_retractation_le=is.null';
async function stripe(method,last,key,params,idempotencyKey){
 const r=await fetch('https://api.stripe.com/v1/'+last,{method,headers:{Authorization:'Bearer '+key,
  ...(params?{'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':idempotencyKey}:{})},
  ...(params?{body:params.toString()}:{}),signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('Stripe indisponible');
 return obj(r);
}
export async function expireRetiredVehicleCheckout(d,id,key){
 if(!sessionRe.test(id||''))return;
 const session=await stripe('GET','checkout/sessions/'+encodeURIComponent(id),key);
 if(session?.id===id&&sameSession(session,d,7900)&&session.status==='open'&&session.payment_status==='unpaid')
  await stripe('POST','checkout/sessions/'+encodeURIComponent(id)+'/expire',key,new URLSearchParams(),'meca-retrait-'+id);
}
export function isPaidVehicleDeparture(d,session){
 return vehicleQuote(d)&&Boolean(d.initial_paid_at)&&prixDevisDirect(d)===7900&&session?.id===d.initial_session&&
  sameSession(session,d,7900)&&session.status==='complete'&&session.payment_status==='paid'&&
  !d.details?._meca_devis_rembourse_le&&!d.details?._meca_devis_rembourse_verrou;
}
export async function checkoutDevisDirect(d,token,{key,query}){
 const amount=prixDevisDirect(d);
 if(amount===null||!uuid.test(d.id)||d.statut!=='devis_envoye'||d.devis_decision!=='accepte'||
 d.details?._meca_vehicule_retractation_le||d.revision_demandee_le||d.cloture_admin_le||d.supprime_admin_le||d.empreinte_payment_intent||d.initial_paid_at||d.solde_paid_at||
 !d.details?._meca_devis_direct_cgv_le||(!executionAnticipee(d)&&!debutApresRetractation(d.devis_accepte_le)))
  return {status:409,message:'Paiement indisponible pour cette version du devis.'};
 const prior=d.initial_session;
 if(prior){
  if(!sessionRe.test(prior))throw Error('Session non valide');
  const existing=await stripe('GET','checkout/sessions/'+encodeURIComponent(prior),key);
  if(existing?.id!==prior||!sameSession(existing,d,amount))throw Error('Session non concordante');
  if(existing.status==='open'&&existing.payment_status==='unpaid'&&stripeUrl.test(existing.url||''))return {status:200,checkoutUrl:existing.url};
  if(existing.status!=='expired'||existing.payment_status!=='unpaid')return {status:409,message:'La confirmation Stripe est en cours. Aucun nouveau paiement n’a été créé.'};
 }
 const ret='https://xn--mcascope-b1a.fr/mission.html?t='+encodeURIComponent(token);
 const label=vehicleQuote(d)?'Recherche de véhicule · démarrage':'Recherche humaine';
 const params=new URLSearchParams({mode:'payment','payment_method_types[0]':'card','billing_address_collection':'required',
  'invoice_creation[enabled]':'true','invoice_creation[invoice_data][description]':'Devis Mécascope '+d.reference+' · '+label+'. '+(executionAnticipee(d)?'Démarrage anticipé expressément demandé ; droit de rétractation perdu seulement après exécution complète.':'Démarrage après expiration du délai de rétractation.'),
  'line_items[0][price_data][currency]':'eur','line_items[0][price_data][unit_amount]':String(amount),
  'line_items[0][price_data][product_data][name]':'Mécascope — '+label+' '+d.reference,'line_items[0][quantity]':'1',
  customer_email:d.email,client_reference_id:d.id,success_url:vehicleQuote(d)?'https://xn--mcascope-b1a.fr'+vehicleReturnPath(token):ret+'&paiement=retour&etape=initial',cancel_url:ret+'&paiement=annule&etape=initial',
  'metadata[service]':serviceDirect,'metadata[dossier_id]':d.id,'metadata[devis_version]':version(d),
  'payment_intent_data[metadata][service]':serviceDirect,'payment_intent_data[metadata][dossier_id]':d.id,
  'payment_intent_data[metadata][devis_version]':version(d)});
 const next=await stripe('POST','checkout/sessions',key,params,'meca-devis-direct-'+d.id+'-v'+version(d)+'-'+(prior||'initial'));
 if(!sessionRe.test(next?.id||'')||!sameSession(next,d,amount)||next.status!=='open'||!stripeUrl.test(next.url||''))throw Error('Session non valide');
 const changed=await query(path(d)+paidOrCheckoutGuard(d)+'&initial_session='+(prior?'eq.'+encodeURIComponent(prior):'is.null'),{
  method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({initial_session:next.id,modifie_le:new Date().toISOString()})});
 if(changed?.[0]?.initial_session!==next.id){
  const current=(await query(path(d)+'&select=initial_session,initial_paid_at,details&limit=1'))?.[0];
  if(current?.initial_session!==next.id||current.initial_paid_at||current.details?._meca_vehicule_retractation_le)return {status:409,message:'Le dossier a changé. Aucun nouveau lien de paiement n’a été ouvert.'};
 }
 return {status:200,checkoutUrl:next.url};
}

export async function webhookDevisDirect(event,res,{key,url,admin,vehicleInvite=sendVehicleAccountInvite}){
 const raw=event.data?.object;
 if(raw?.metadata?.service!==serviceDirect)return false;
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)){
  res.status(200).json({ignored:true});return true;
 }
 try{
  const id=raw.metadata.dossier_id;
  if(!uuid.test(id||'')||!sessionRe.test(raw.id||''))throw Error('Session non valide');
  const session=await stripe('GET','checkout/sessions/'+encodeURIComponent(raw.id),key);
  const headers={apikey:admin,...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{}),'Content-Type':'application/json'};
  const ref=url.replace(/\/$/,'')+'/rest/v1/'+path({id});
  const read=async(suffix,body)=>{
   const r=await fetch(ref+suffix,{headers:{...headers,...(body?{Prefer:'return=representation'}:{})},
    ...(body?{method:'PATCH',body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});
   const rows=await obj(r);
   if(!r.ok||!Array.isArray(rows))throw Error('Dossier indisponible');
   return rows[0]||null;
  };
  const attached='&initial_session=eq.'+encodeURIComponent(raw.id);
  const load=()=>read(attached+'&select=id,mode_paiement,devis_version,devis_total_personnalise_centimes,statut,devis_decision,devis_accepte_le,initial_paid_at,details&limit=1');
  const d=await load(),amount=prixDevisDirect(d);
  if(!d||amount===null||session?.id!==raw.id||raw.metadata.devis_version!==version(d)||!sameSession(session,d,amount)||session.status!=='complete')
   throw Error('Paiement non concordant');
  if(session.payment_status==='unpaid'&&event.type==='checkout.session.completed'){
   res.status(200).json({received:true,pending:true});return true;
  }
  if(session.payment_status!=='paid'||!/^pi_[a-zA-Z0-9_]+$/.test(session.payment_intent||''))throw Error('Paiement non confirmé');
  if(!d.initial_paid_at){
   const now=new Date().toISOString(), early=executionAnticipee(d);
   if(!d.details?._meca_devis_direct_cgv_le||!debutApresRetractation(d.devis_accepte_le))throw Error('Conditions ou démarrage non enregistrés');
   // Si l’acceptation et le règlement ne sont pas le même jour, ne jamais
   // raccourcir la protection : le plus tardif est le point de départ retenu.
   const expires=debutApresRetractation(Date.parse(d.devis_accepte_le)>Date.parse(now)?d.devis_accepte_le:now);
   const withdrawal=Boolean(d.details?._meca_vehicule_retractation_le);
   const start=early&&!withdrawal?now:null;
   const updated=await read(attached+(withdrawal?guard(d)+'&details->>_meca_vehicule_retractation_le=not.is.null':paidOrCheckoutGuard(d))+'&select=initial_paid_at',{initial_paid_at:now,statut:'acompte_paye',recherche_debut_le:start,
    details:{...d.details,_meca_devis_debut_prevu_le:withdrawal?null:start||expires},modifie_le:now});
   if(!updated?.initial_paid_at&&!(await load())?.initial_paid_at)throw Error('Paiement à rapprocher');
  }
  if(vehicleQuote(d))await vehicleInvite(d.id);
  res.status(200).json({received:true});return true;
 }catch(error){console.error('webhook devis humain',error.message);res.status(503).json({message:'Paiement humain à synchroniser'});return true;}
}

export async function remboursementDevisDirect(d,reason,{key,query}){
 const amount=prixDevisDirect(d);
 if(amount===null||!uuid.test(d.id)||!d.initial_paid_at||!sessionRe.test(d.initial_session||''))return {status:409,message:'Aucun règlement direct confirmé.'};
 if(d.details?._meca_devis_rembourse_le)return {status:200,already:true,message:'Remboursement déjà confirmé.'};
 if(d.statut!=='acompte_paye')return {status:409,message:'Remboursement réservé à une recherche infructueuse documentée.'};
 const session=await stripe('GET','checkout/sessions/'+encodeURIComponent(d.initial_session),key);
 if(session?.id!==d.initial_session||!sameSession(session,d,amount)||session.payment_status!=='paid'||!/^pi_[a-zA-Z0-9_]+$/.test(session.payment_intent||''))
  throw Error('Règlement non rapproché');
 const filters=path(d)+'&mode_paiement=eq.'+modeDirect+'&statut=eq.acompte_paye&initial_session=eq.'+encodeURIComponent(d.initial_session);
 let details=d.details||{};
 if(!details._meca_devis_rembourse_verrou){
  const stamp=new Date().toISOString();
  const locked=await query(filters+'&details->>_meca_devis_rembourse_verrou=is.null',{method:'PATCH',headers:{Prefer:'return=representation'},
   body:JSON.stringify({details:{...details,_meca_devis_rembourse_verrou:stamp,_meca_devis_motif_echec:reason},modifie_le:stamp})});
  if(!locked?.length)return {status:409,message:'Le dossier a changé. Rechargez-le avant de reprendre.'};
  details=locked[0].details;
 }
 const params=new URLSearchParams({payment_intent:session.payment_intent,amount:String(amount),
  'metadata[service]':serviceDirect,'metadata[dossier_id]':d.id});
 const known=details._meca_devis_rembourse_id;
 const refund=/^re_[a-zA-Z0-9_]+$/.test(known||'')?await stripe('GET','refunds/'+encodeURIComponent(known),key):
  await stripe('POST','refunds',key,params,'meca-remboursement-devis-direct-'+session.payment_intent);
 if(!/^re_[a-zA-Z0-9_]+$/.test(refund?.id||'')||refund.amount!==amount||refund.currency!=='eur'||refund.payment_intent!==session.payment_intent)
  throw Error('Remboursement non concordant');
 if(['pending','requires_action'].includes(refund.status)){
  if(!known)await query(filters,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({details:{...details,_meca_devis_rembourse_id:refund.id}})});
  return {status:202,pending:true,message:'Remboursement demandé à Stripe, confirmation en attente.'};
 }
 if(!/^re_[a-zA-Z0-9_]+$/.test(refund?.id||'')||refund.status!=='succeeded'||refund.amount!==amount||refund.currency!=='eur'||refund.payment_intent!==session.payment_intent)
  throw Error('Remboursement non confirmé');
 const now=new Date().toISOString();
 const updated=await query(filters,{
  method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({statut:'echec',modifie_le:now,
   details:{...details,_meca_devis_rembourse_le:now,_meca_devis_rembourse_id:refund.id}})});
 if(!updated?.length)throw Error('Remboursement à rapprocher');
 return {status:200,message:'Recherche infructueuse clôturée et remboursement intégral confirmé.'};
}
