const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const moduleContext={exports:{}};
vm.runInThisContext('(function(module){'+fs.readFileSync(require.resolve('../administration/dossier-saisie.js'),'utf8')+'\n})')(moduleContext);
const {searchInfo,contactInfo,summarizePart}=moduleContext.exports;
test('reads actual typed criteria, full multiline description and vehicle reference without private metadata',()=>{
 const rows=searchInfo({details:{
  part:'Aile gauche',brand:'Renault',model:'Kangoo',year:'2008',gearbox_ref:'JR5',colourCode:'TEKNG',
  searchZone:'france',acceptCompatible:false,recoveryMethod:'pickup',pickupCity:'Le Mans',budget:0,
  _meca_internal_note:'À protéger',notes:'Long paragraphe ligne 1\nLigne 2',
  description_precise:'Déformation côté gauche',saisie_formulaire:{year:'2009'},
 }});
 const result=Object.fromEntries(rows.map(x=>[x.label,x.value]));
 assert.equal(result['Année'],'2009');
 assert.equal(result['Référence de boîte'],'JR5');
 assert.equal(result['Zone de recherche'],'France');
 assert.equal(result['Pièces compatibles acceptées'],'Non');
 assert.equal(result['Budget maximal pour la pièce'],'0');
 assert.equal(result['Précisions du client'],'Long paragraphe ligne 1\nLigne 2');
 assert.equal(result['Description de la pièce'],'Déformation côté gauche');
 assert.equal(JSON.stringify(rows).includes('À protéger'),false);
});
test('does not infer details from fabrication and keeps the pickup location out of contact details',()=>{
 assert.deepEqual(searchInfo({details:{}}),[]);
 assert.deepEqual(contactInfo({contact:'Dossier démo',email:'client@example.fr',telephone:'+33 (0)1 23 45 67 89',details:{pickupCity:'Tours'}}),
 {name:'Dossier démo',tel:'+33 (0)1 23 45 67 89',email:'client@example.fr',address:''});
 assert.equal(searchInfo({marque:'Yamaha',modele:'XT',piece:'Carter'}).find(x=>x.label==='Pièce recherchée').value,'Carter');
});

test('shows a real engine as Moteur but preserves accessory motors and other part families',()=>{
 assert.deepEqual(summarizePart({details:{part:'Moteur complet Renault 1.5 dCi avec pompe à injection'}}),
   {short:'Moteur',full:'Moteur complet Renault 1.5 dCi avec pompe à injection'});
 assert.equal(summarizePart({details:{part:'Moteur + boîte de vitesses'}}).short,'Moteur + boîte');
 assert.equal(summarizePart({details:{part:'Moteur d’essuie-glace arrière'}}).short,'Moteur d’essuie-glace arrière');
 assert.equal(summarizePart({details:{part:'Support moteur avant'}}).short,'Support moteur avant');
 assert.equal(summarizePart({piece:'Radiateur de chauffage'}).short,'Radiateur de chauffage');
});
test('retains the original text for details and shortens the list at natural boundaries',()=>{
 const full='Panneau d’aile avant gauche pour Renault Kangoo première génération carrosserie utilitaire';
 assert.deepEqual(summarizePart({details:{part:full}}),{short:'Panneau d’aile avant gauche',full});
 assert.equal(summarizePart({details:{}}).short,'—');
 assert.deepEqual(searchInfo({details:{part:'Pièce',vin:'VIN-EXEMPLE',brand:'Peugeot',ref:'OEM-EXEMPLE'}}).slice(0,3).map(x=>x.label),
  ['Pièce recherchée','Référence de la pièce / OEM','VIN / numéro de châssis']);
});

test('Le dossier véhicule restitue la finition et la motorisation du formulaire',()=>{
 const facts=moduleContext.exports.searchInfo({details:{_meca_intake_kind:'vehicle',trim:'Allure',engine:'1.5 BlueHDi 130'}});
 assert.ok(facts.some(row=>row.label==='Finition'&&row.value==='Allure'));
 assert.ok(facts.some(row=>row.label==='Motorisation'&&row.value==='1.5 BlueHDi 130'));
});

test('admin criteria keeps original values and submits only nonempty differences',()=>{
 const {editFields,changedCriteria}=moduleContext.exports;
 const row={details:{saisie_formulaire:{brand:'Renault',model:'Kadjar',part:'Connecteur'},vin:'FAUX-VIN'}};
 const original=JSON.stringify(row);
 const fields=editFields(row);
 assert.equal(fields.find(f=>f.key==='brand').initial,'Renault');
 assert.equal(fields.find(f=>f.key==='registration').initial,'');
 const values=Object.fromEntries(fields.map(f=>[f.key,f.initial]));
 assert.deepEqual(changedCriteria(fields,values),{});
 values.registration='  AB-123-CD  ';values.ref='OEM-EXEMPLE';values.colourCode='   ';
 assert.deepEqual(changedCriteria(fields,values),{ref:'OEM-EXEMPLE',registration:'AB-123-CD'});
 assert.equal(JSON.stringify(row),original);
 assert.ok(editFields({details:{_meca_intake_kind:'vehicle'}}).some(f=>f.key==='requiredOptions'));
 assert.ok(editFields({details:{_meca_intake_kind:'inspection'}}).some(f=>f.key==='preferred_date'));
});

test('la plaque est le premier champ dans tous les formulaires Modifier',()=>{
 const {editFields}=moduleContext.exports;
 for(const kind of ['part','vehicle','inspection']){
  const [plate]=editFields({details:{_meca_intake_kind:kind,saisie_formulaire:{plate:'AB-123-CD'}}});
  assert.equal(plate.key,'registration');
  assert.equal(plate.label,'Numéro de plaque d’immatriculation');
  assert.equal(plate.initial,'AB-123-CD');
 }
});

test('contact preferences keep location, delivery and the two different scopes separate',()=>{
 const {contactPreferenceFields,changedCriteria}=moduleContext.exports;
 const row={details:{_meca_intake_kind:'vehicle',postalCode:'72000',searchZone:'international',budgetMax:'5000',coordonnees:{adresse:'8 rue des Fleurs',ville:'Angers',code_postal:'49000'},recoveryMethod:'delivery'}};
 const fields=contactPreferenceFields(row);
 const initial=Object.fromEntries(fields.map(f=>[f.key,f.initial]));
 assert.deepEqual(initial,{street:'8 rue des Fleurs',city:'Angers',postal:'49000',budget:'5000',delivery:'oui',webZone:'',manualZone:''});
 assert.deepEqual(changedCriteria(fields,{...initial,street:'2 rue Exemple',webZone:'france',manualZone:'international'}),{street:'2 rue Exemple',webZone:'france',manualZone:'international'});
 assert.equal(contactPreferenceFields({details:{postalCode:'72000',searchZone:'international'}})[1].initial,'');
});
