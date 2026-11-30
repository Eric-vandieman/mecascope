// Mécascope: non-regression checks for the canonical production branch.
// Run: node scripts/check-production-invariants.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const site=read('vitrine/index.html'),tarifs=read('vitrine/tarifs.html');
const admin=read('administration/admin-live.js'),adminPage=read('administration/index.html');
const clientsAdmin=read('administration/clients-live.js');
const api=read('vitrine/api/unitaire.mjs'),reporting=read('administration/api/reporting.mjs');
const mission=read('vitrine/mission.html');
const priceApi=read('administration/api/prix-piece.mjs');
const resendWebhook=read('vitrine/api/resend-webhook.mjs');
const checks=[
 ['4 tarifs publics 19 / 39 / 79 / 149', [19,39,79,149].every(n=>tarifs.includes('class="amount">'+n+' €'))],
 ['Formule Web visible dans devis administrateur',admin.includes("'web_mondiale','Recherche Web uniquement")],
 ['Empreinte bancaire sans acompte',tarifs.includes('empreinte bancaire')&&api.includes("payment_intent_data[capture_method]")],
 ['Accord client obligatoire pour encaissement',api.includes('!record.resultat_accepte_client_le')&&mission.includes('id="meca-resultat-accepter"')],
 ['Zone de recherche France/Europe/Monde',site.includes('name="searchZone"')],
 ['Encart accueil : ne payer que si la pièce est trouvée',site.includes('meca-showcase-result-cta')&&site.includes('Ne payez que si nous trouvons votre pièce !')&&site.includes('Hors abonnements professionnels.')&&!site.includes('Découvrir nos tarifs')],
 ['VIN, couleur et code peinture conservés',['name="vin"','name="colourType"','name="colourCode"'].every(x=>site.includes(x))],
 ['Formulaire téléphonique conservé',clientsAdmin.includes('create_phone_request')],
 ['Moteur de prix V7 multi-sources restauré',priceApi.includes("moteur_version:'v7'")&&priceApi.includes('rotated.map(search)')&&priceApi.includes('const withoutRef=!target')&&priceApi.includes('if(wantedBlock&&/culasse')],
 ['Actualisation du prix dans le bilan IA',admin.includes("fetch('/api/prix-piece'")&&admin.includes('↻ Actualiser les prix du marché')],
 ['Suivi e-mail Resend signé et en temps réel',resendWebhook.includes("'svix-signature'")&&resendWebhook.includes("RESEND_WEBHOOK_SIGNING_SECRET")&&resendWebhook.includes("devis_email_resend_id=eq.")&&resendWebhook.includes("devis_email_ouverture_detectee_le")],
 ['Modèle e-mail logo et image',api.includes('function renderProposalEmail')&&api.includes('logo-horizontal-metallic.webp')&&api.includes('PIÈCE RECHERCHÉE')],
 ['Aperçu HTML disponible côté serveur',api.includes("if(action==='admin-preview-quote')")&&reporting.includes("preview_quote:'admin-preview-quote'")],
 ['Aperçu du devis utilise variable offer correctement',admin.includes("action:'preview_quote',id:row.id,offre:offer,proposal")],
 ['Aperçu accessible dans le tableau de bord',admin.includes('Voir la proposition complète avant envoi')],
 ['Mémos historiques privés des six dossiers convertis',admin.includes("action:'initial_offer_memos'")&&admin.includes('firstOfferNotice.hidden=!memo')&&reporting.includes("initial_offer_memos:'meca_admin_lister_memos_offres_initiales'")],
 ['Envoi du vrai HTML client',api.includes('renderProposalEmail({d,heading,intro,text,reviseCta,questionButton,button})')],
 ['Version asset admin actualisée pour le moteur de prix V7',adminPage.includes('admin-live.js?v=20261130-prix-marche-v7')]
];
for(const [name,ok] of checks){console.log((ok?'OK':'ECHEC')+' — '+name)}
assert.equal(checks.every(x=>x[1]),true,'Une fonctionnalité de production serait perdue');
for(const file of ['administration/admin-live.js','administration/clients-live.js','vitrine/demande.js']){
 execFileSync(process.execPath,['--check',new URL('../'+file,import.meta.url).pathname],{stdio:'pipe'});
}
console.log('Contrôles Mécascope réussis.');
