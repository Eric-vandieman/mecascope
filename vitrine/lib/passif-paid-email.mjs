import {createHmac} from 'node:crypto';
// Courriel transactionnel après paiement confirmé, commun au webhook et à l'aperçu administrateur.
const esc=v=>String(v||'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export const PASSIF_LOGO='https://xn--mcascope-b1a.fr/logo-ms-officiel.webp';
export function passiveMailHeader(){
 return '<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;background:#ffffff;border-bottom:2px solid #e6ebef"><tr><td style="width:92px;padding:22px 10px 22px 28px;vertical-align:middle"><img src="'+PASSIF_LOGO+'" alt="Logo officiel Mécascope" width="84" height="84" style="display:block;width:84px;max-width:84px;height:auto;object-fit:contain;background:transparent"></td><td style="padding:22px 28px 22px 3px;vertical-align:middle"><div style="font-family:Arial,sans-serif;font-size:27px;font-weight:800;letter-spacing:.5px;color:#183a50">Mécascope</div><div style="font-family:Arial,sans-serif;font-size:12px;color:#527084;padding-top:5px">Mécascope 2.0 · Recherche de pièces mécaniques</div></td></tr></table>';
}
export function passiveMailFooter(){
 return '<div style="background:#f4f7f9;border-top:1px solid #e4ecf1;color:#527084;font-size:12px;text-align:center;padding:17px">Mécascope · Service de recherche de pièces mécaniques</div>';
}

export function passiveClaimProof(id,session,secret){
 if(!id||!session||!secret)return '';
 return createHmac('sha256',secret).update('mecascope-passif-contestation-v1:'+id+':'+session).digest('hex');
}
export function renderPassivePaidMail(p,{preview=false,claimUrl='',reviewUrl=''}={}){
 const provider=esc(p.fournisseur_url||'');
 const piece=esc(p.titre_piece||p.criteres?.part||'Votre pièce');
 const greeting=p.civilite==='madame'&&p.nom?'Bonjour Madame '+esc(p.nom)+',':p.civilite==='monsieur'&&p.nom?'Bonjour Monsieur '+esc(p.nom)+',':'Bonjour '+esc(p.prenom||'')+',';
 const contact=claimUrl?'<div style="text-align:center;margin:24px 0"><a href="'+esc(claimUrl)+'" style="padding:14px 18px;border-radius:8px;background:#d7e8f4;color:#164267;font-size:14px;text-decoration:none;font-weight:bold;display:inline-block">Contester ou répondre à Mécascope</a></div><p style="font-size:13px;color:#6b7988">Ce bouton ouvre un formulaire sécurisé : votre réponse est directement ajoutée à votre dossier.</p>':'<p style="font-size:13px;color:#6b7988">Pour une contestation ou question, utilisez la page de confirmation du paiement : votre message sera ajouté à votre dossier.</p>';
 const review=reviewUrl?'<div style="background:#fff5e7;padding:15px 18px;border-radius:9px;margin:20px 0"><strong>Comment s’est passée votre recherche ?</strong><p>Votre retour nous aide à améliorer Mécascope. Le formulaire est facultatif.</p><a href="'+esc(reviewUrl)+'" style="padding:12px 16px;border-radius:7px;background:#edae58;color:#172331;font-weight:bold;text-decoration:none;display:inline-block">Laisser un avis sur Mécascope</a></div>':'';
 return '<div style="font-family:Arial,sans-serif;background:#edf2f6;padding:25px 8px"><div style="max-width:620px;margin:auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #d5e0e9">'+passiveMailHeader()+'<div style="padding:28px;line-height:1.75;color:#263a49"><div style="font-weight:750;color:#237451;background:#e8f5ed;border-radius:9px;padding:12px 15px">✓ Paiement de 7,90 € TTC confirmé</div><h2 style="margin-top:22px;color:#173b57">Merci pour votre paiement !</h2><p>'+greeting+'</p><p>Nous vous remercions d’avoir utilisé Mécascope. Votre prestation de transmission du lien fournisseur a bien été réglée.</p><div style="background:#f1f5f8;border-radius:10px;padding:17px"><strong>Pièce recherchée :</strong><p>'+piece+'</p><strong>Lien de l’annonce :</strong><p><a href="'+provider+'" style="color:#145c92;word-break:break-all">'+provider+'</a></p>'+(p.fournisseur_note?'<p>'+esc(p.fournisseur_note)+'</p>':'')+'</div><p style="font-size:14px">Avant toute commande, vérifiez directement auprès du fournisseur la disponibilité, les conditions de livraison et la compatibilité exacte de la pièce avec votre véhicule.</p>'+contact+review+'<p>Cordialement,<br><strong>L’équipe Mécascope</strong></p></div>'+passiveMailFooter()+'</div></div>';
}