import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDraft,missionPreviewToken,missionPreviewConfirmed} from '../lib/ordre-mission.mjs';
import {acceptedVehicleOptions,chooseVehicleOptions,vehicleOptionsOffered} from '../lib/vehicle-quote-options.mjs';
import {vehicleInvoiceTerms} from '../lib/factures-directes.mjs';
const request={id:'11111111-abcd-4567-8111-abcdef123456',email:'test@example.fr',contact:'Exemple',statut:'deposee',details:{_meca_intake_kind:'vehicle',_meca_brouillon_options_vehicule:['carte_grise_ue']}};
const options=vehicleOptionsOffered(['carte_grise_ue','livraison_fr','livraison_europe','carte_grise_fr']);
const stored={details:{_meca_devis_options_vehicule:options}};
test('preselected drafting option appears in the secure preview at unchanged 79 € deposit',()=>{
 const draft=missionDraft(request,{});
 assert.equal(draft.amount,7900);
 assert.match(draft.text,/importé de l’Union européenne : 49,00 € TTC/);
 assert.match(draft.text,/uniquement si vous achetez/);
 assert.doesNotMatch(draft.text,/Gestion de la livraison en Europe/);
 const revised=missionDraft(request,{vehicleOptions:['carte_grise_us','livraison_fr']});
 assert.match(revised.text,/États-Unis : 69,00 € TTC/);
 assert.match(revised.text,/livraison en France : 29,00 € TTC/);
 const key='fake-test-key';
 assert.equal(missionPreviewConfirmed(request,revised,missionPreviewToken(request,draft,key),key),false);
 const staged={...request,statut:'devis_envoye',proposition_texte:draft.text,details:{...request.details,_meca_devis_taux_vehicule:3,_meca_devis_options_vehicule:draft.vehicleOptions}};
 assert.deepEqual(missionDraft(staged,{vehicleOptions:['carte_grise_us']}).vehicleOptions,draft.vehicleOptions);
});
test('client can opt out; cannot add an unoffered option or combine two versions of one service',()=>{
 assert.deepEqual(chooseVehicleOptions(stored,[]),[]);
 assert.throws(()=>chooseVehicleOptions(stored,undefined),/options/);
 assert.throws(()=>chooseVehicleOptions(stored,['carte_grise_us']),/options/);
 assert.throws(()=>chooseVehicleOptions(stored,['livraison_fr','livraison_europe']),/options/);
 assert.throws(()=>chooseVehicleOptions(stored,['carte_grise_ue','carte_grise_ue']),/options/);
 assert.deepEqual(acceptedVehicleOptions({...stored,devis_decision:'en_attente'}),[]);
 assert.equal(chooseVehicleOptions(stored,['carte_grise_ue','livraison_fr']).length,2);
});
test('accepted options are added only after purchase, even when base complement is zero',()=>{
 const d={...stored,devis_decision:'accepte',details:{...stored.details,_meca_devis_options_vehicule_acceptees:['carte_grise_ue','livraison_fr']}};
 const accepted=acceptedVehicleOptions(d);
 const invoice={plan:'vehicule_solde',prix_vehicule:'10000',achat_vehicule:true};
 const success=vehicleInvoiceTerms(invoice,3,accepted);
 assert.equal(success.amount,29900); // €221 search + €49 registration + €29 delivery
 assert.equal(success.lines.length,3);
 assert.match(success.lines.join('\n'),/49,00 € TTC/);
 assert.equal(vehicleInvoiceTerms({...invoice,prix_vehicule:'2500'},3,accepted).amount,7800);
 assert.throws(()=>vehicleInvoiceTerms({...invoice,achat_vehicule:false},3,accepted),/Confirmez l’achat/);
 assert.equal(vehicleInvoiceTerms({plan:'vehicule_depart',accord_vehicule:true},3,accepted).amount,7900);
});
