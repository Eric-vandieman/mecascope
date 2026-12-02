import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateAutoOffer,autoPricingFromConfirmedPiecePrice,HUMAN_PRICE_PLANS} from '../lib/auto-eligibility.mjs';
import {collectAutoEvidence,summarizeAutoEvidence} from '../lib/auto-evidence.mjs';

const request={brand:'Alfa Romeo',model:'Giulietta',year:'2011',engine:'1.6 JTDM',part:'moteur complet',ref:''};
test('moteur seul plausible mais pas automatiquement certifié',()=>{
 const r=evaluateAutoOffer(request,{titre:'Moteur complet Alfa Romeo Giulietta 2011 1.6 JTDM',extrait:'Moteur vendu seul et démonté',url:'https://exemple.fr/moteur'});
 assert.equal(r.plausible,true);
 assert.equal(r.compatibilite_confirmee,false);
 assert.equal(r.stock_confirme,false);
 assert.equal(r.variante,true);
});
test('véhicule complet, moteur HS et pièce périphérique exclus',()=>{
 for(const title of ['Voiture complète Alfa Romeo Giulietta 2011 moteur HS','Support moteur Alfa Romeo Giulietta 2011 1.6 JTDM']){
  assert.equal(evaluateAutoOffer(request,{titre:title,extrait:''}).plausible,false,title);
 }
});
test('années différentes ne sont pas déclarées compatibles',()=>{
 assert.equal(evaluateAutoOffer(request,{titre:'Moteur Alfa Romeo Giulietta 2015',extrait:''}).plausible,false);
});
test('règle du seuil de 200 euros et des deux tarifs',()=>{
 assert.equal(autoPricingFromConfirmedPiecePrice(100).prix_centimes,990);
 assert.equal(autoPricingFromConfirmedPiecePrice(200).prix_centimes,990);
 assert.equal(autoPricingFromConfirmedPiecePrice(200.01).prix_centimes,1990);
 assert.equal(autoPricingFromConfirmedPiecePrice(1200).prix_centimes,1990);
 for(const invalid of [null,NaN,0,-1])assert.equal(autoPricingFromConfirmedPiecePrice(invalid),null);
 assert.equal(HUMAN_PRICE_PLANS.recherche_humaine.prix_centimes,3990);
 assert.equal(HUMAN_PRICE_PLANS.investigation_expert.prix_centimes,6990);
});
test('prix unique relevé mais non considéré comme prix vérifié',()=>{
 const r=collectAutoEvidence({titre:'Moteur Alfa Romeo Giulietta',extrait:'Prix : 1 450,00 € en stock'},request);
 assert.equal(r.prix_annonce_eur,1450);
 assert.equal(r.stock_confirme,false);
 assert.equal(r.compatibilite_confirmee,false);
 assert.equal(r.disponibilite,'stock_declare_par_la_page');
});
test('prix contradictoires signalés sans montant inventé',()=>{
 const r=collectAutoEvidence({titre:'Alternateur',extrait:'Prix 140 € ; second prix 170 €'},request);
 assert.equal(r.prix_annonce_eur,null);
 assert.ok(r.erreurs.length>0);
});
test('annonce en rupture exclue du stock déclaré',()=>{
 const r=collectAutoEvidence({titre:'Radiateur',extrait:'Rupture de stock, prix 250 €'},request);
 assert.equal(r.disponibilite,'annonce_indisponible');
 assert.equal(r.stock_confirme,false);
});
test('une référence constructeur est une piste documentaire, pas une homologation',()=>{
 const r=collectAutoEvidence({titre:'Alternateur',extrait:'Référence OEM: 12345678. Prix 159 €'},request);
 assert.ok(r.references_oem.length>=1);
 assert.equal(r.compatibilite_confirmee,false);
});
test('synthèse conserve les déclarations sans inventer confirmation',()=>{
 const e=collectAutoEvidence({titre:'Moteur Alfa Romeo Giulietta',extrait:'En stock, prix 500 €'},request);
 const r=summarizeAutoEvidence([{titre:'Moteur Alfa Romeo Giulietta',url:'https://exemple.fr/1',preuves:e}],request);
 assert.equal(r.pistes_analysees,1);
 assert.equal(r.aucun_stock_confirme,true);
});
