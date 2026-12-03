// Confirmation d'une prestation passive de 7,90 € depuis le webhook Stripe signé.
export default async function handlePassivePayment(event,res,{key,url,admin}){
 const service=event.data?.object?.metadata?.service;
 if(service!=='mecascope_passif_790')return false;
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)){
  res.status(200).json({ignored:true});return true;
 }
 try{
  const raw=event.data?.object,sessionId=String(raw?.id||'');
  if(!/^cs_live_[A-Za-z0-9_]+$/.test(sessionId))throw Error('Session non valide');
  const response=await fetch('https://api.stripe.com/v1/checkout/sessions/'+encodeURIComponent(sessionId),{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(12000)});
  const session=await response.json().catch(()=>null);
  if(!response.ok||session?.livemode!==true||session?.id!==sessionId||session?.mode!=='payment'||session?.payment_status!=='paid'
   ||session?.currency!=='eur'||Number(session?.amount_total)!==790
   ||session?.metadata?.service!=='mecascope_passif_790'
   ||session?.metadata?.passif_id!==raw.metadata?.passif_id)throw Error('Paiement non confirmé à 7,90 €');
  const id=String(session.metadata.passif_id||'');
  if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('Identifiant invalide');
  const headers={apikey:admin,...(admin.startsWith('eyJ')?{Authorization:'Bearer '+admin}:{}),'Content-Type':'application/json'};
  const r=await fetch(url.replace(/\/$/,'')+'/rest/v1/meca_clients_passifs?id=eq.'+encodeURIComponent(id)+'&stripe_session_id=eq.'+encodeURIComponent(sessionId)+'&paiement_confirme_le=is.null&statut=eq.offre_envoyee',{
   method:'PATCH',headers:{...headers,Prefer:'return=representation'},body:JSON.stringify({statut:'paye',paiement_confirme_le:new Date().toISOString(),modifie_le:new Date().toISOString()}),signal:AbortSignal.timeout(10000)});
  const result=await r.json().catch(()=>null);
  if(!r.ok)throw Error('Impossible de confirmer le paiement en base');
  if(!Array.isArray(result)||!result.length){
   const check=await fetch(url.replace(/\/$/,'')+'/rest/v1/meca_clients_passifs?id=eq.'+id+'&stripe_session_id=eq.'+encodeURIComponent(sessionId)+'&select=paiement_confirme_le',{
    headers,signal:AbortSignal.timeout(8000)});
   const found=await check.json().catch(()=>[]);
   if(!check.ok||!found?.[0]?.paiement_confirme_le)throw Error('Paiement non rapproché du bon dossier');
  }
  if(Array.isArray(result)&&result.length&&process.env.RESEND_API_KEY&&process.env.MECASCOPE_MAIL_FROM){
   // La confirmation Stripe signée est la seule condition autorisant l'envoi du lien.
   const paid=result[0];
   const safe=v=>String(v||'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
   try{
    const html='<div style="font-family:Arial,sans-serif;background:#edf2f6;padding:25px"><div style="max-width:620px;margin:auto;background:#fff;border-radius:12px;overflow:hidden"><div style="background:#172d40;color:#ffbe72;font-size:23px;font-weight:bold;padding:23px">MÉCASCOPE</div><div style="padding:28px;line-height:1.75;color:#263a49"><h2>Paiement de 7,90 € confirmé</h2><p>Bonjour '+safe(paid.prenom)+',</p><p>Votre paiement de la prestation de recherche passive est confirmé. Voici le lien fournisseur vérifié pour votre pièce :</p><p><strong>'+safe(paid.titre_piece)+'</strong></p><p><a href="'+safe(paid.fournisseur_url)+'" style="color:#144d78;font-weight:bold;word-break:break-all">'+safe(paid.fournisseur_url)+'</a></p><p>'+safe(paid.fournisseur_note||'Vérifiez la compatibilité et le stock auprès du vendeur avant commande.')+'</p><p>Le paiement de 7,90 € couvre la transmission de cette piste et non l’achat de la pièce chez le fournisseur.</p></div><div style="background:#172d40;color:#c5d5e0;font-size:12px;text-align:center;padding:17px">Mécascope · Service de recherche de pièces</div></div></div>';
    const msg=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.MECASCOPE_MAIL_FROM,to:[paid.email],subject:'Mécascope — votre lien fournisseur après paiement confirmé',html}),signal:AbortSignal.timeout(10000)});
    if(!msg.ok)console.error('passif: notification après paiement non confirmée',msg.status);
   }catch(e){console.error('passif: email post-paiement',String(e.message||e))}
  }
  res.status(200).json({received:true,passif:true});return true;
 }catch(error){console.error('webhook passif',String(error.message||error));res.status(503).json({message:'Paiement passif à synchroniser'});return true;}
}