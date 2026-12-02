import test from 'node:test';
import assert from 'node:assert/strict';
import {validateAutoContact} from '../lib/auto-contact.mjs';
test('un nom et une adresse e-mail validés sans téléphone',()=>{
 assert.deepEqual(validateAutoContact({contact:' Client de recette  ',email:' TEST@EXAMPLE.INVALID '}),{
  nom:'Client de recette',email:'test@example.invalid',telephone:''
 });
});
test('refuse les coordonnées manquantes, une adresse mal formée ou interne',()=>{
 for(const data of [{},{contact:'X',email:'test@example.invalid'},{contact:'Test',email:'x@x'},
  {contact:'Test',email:'visiteur-123@sessions.mecascope.fr'}])assert.ok(validateAutoContact(data).error);
});
test('conserve le numéro si le client le renseigne',()=>{
 const data={contact:'Test',email:'test@example.invalid'};
 assert.equal(validateAutoContact({...data,phone:'+33 6 00 00 00 00'}).telephone,'+33 6 00 00 00 00');
 assert.ok(validateAutoContact({...data,phone:'123&23'}).error);
});
