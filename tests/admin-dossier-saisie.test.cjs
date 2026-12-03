const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const moduleContext={exports:{}};
vm.runInThisContext('(function(module){'+fs.readFileSync(require.resolve('../administration/dossier-saisie.js'),'utf8')+'\n})')(moduleContext);
const {searchInfo,contactInfo}=moduleContext.exports;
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
