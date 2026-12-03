import test from 'node:test';
import assert from 'node:assert/strict';
import {attachFranceOrigin,listingYearStatus,franceProductSource} from '../vitrine/lib/auto-france-proof.mjs';
import {readDeliveryEvidence as read} from '../vitrine/lib/auto-delivery-evidence.mjs';
import {scoreAutoResult} from '../vitrine/lib/auto-ranking.mjs';
const url=new URL('https://careco.fr/compresseur-air-conditionne/284205-compresseur-air-conditionne-peugeot-308-2018.html');
const product='Pièce démontée et contrôlée en France. En stock. 159,84 € TTC.';
test('les preuves documentées du réseau ne s’appliquent qu’à une fiche précise et en stock',()=>{
 assert.ok(franceProductSource(url));
 assert.equal(attachFranceOrigin(read(''),url,product).dispatchFrance,true);
 assert.equal(attachFranceOrigin(read(''),url,'En stock. Livraison en France.').dispatchFrance,false);
 assert.equal(attachFranceOrigin(read(''),url,'Pièce démontée et contrôlée en France. Pas en stock.').dispatchFrance,false);
 assert.equal(attachFranceOrigin(read('Shipped from Germany'),url,product).dispatchFrance,false);
 assert.equal(attachFranceOrigin(read(''),new URL('https://fake-careco.fr/compresseur/284205-x.html'),product).dispatchFrance,false);
 assert.equal(attachFranceOrigin(read(''),new URL('https://careco.fr/compresseur/'),product).dispatchFrance,false);
});
test('les intervalles d’années n’écartent plus le milieu de la plage et restent bornés',()=>{
 assert.equal(listingYearStatus('Yamaha MT-07 2014-2019',2017),'documentee');
 assert.equal(listingYearStatus('Yamaha MT-07 (14-19)',2017),'documentee');
 assert.equal(listingYearStatus('Yamaha MT-07 (14-19)',2020),'contradictoire');
 assert.equal(listingYearStatus('Yamaha MT-07 réf. RGU-243',2017),'inconnue');
});
test('une fiche dédiée, en stock, avec prix et preuve du départ France peut être admissible sans OEM',()=>{
 const criteria={brand:'Yamaha',model:'MT-07',vehicleType:'moto',year:'2019',part:'Régulateur-redresseur',zone:'france'};
 const offer={titre:'Régulateur pour Yamaha MT-07 (14-19)',extrait:'En stock',annee_coherente:true,
 fiche_fr_identifiee:true,prix_eur:92,stock_declare:'stock_declare_par_la_page',preuves:{port:read('Expédié depuis la France')}};
 assert.equal(scoreAutoResult(criteria,offer).etoiles,4);
 assert.equal(scoreAutoResult(criteria,{...offer,preuves:{port:read('Livraison en France')}}).etoiles,3);
 assert.equal(scoreAutoResult(criteria,{...offer,stock_declare:'inconnue'}).etoiles,3);
 assert.equal(scoreAutoResult({...criteria,year:'2020'},{...offer,annee_coherente:false}).etoiles,1);
 assert.equal(scoreAutoResult({...criteria,vehicleType:'automobile'},offer).etoiles,3);
});

test('la Drôme est une preuve annoncée sur une fiche GPA, pas ailleurs',()=>{
 const gpa=new URL('https://www.gpa26.com/fr/reference/2551192');
 assert.equal(attachFranceOrigin(read(''),gpa,'Expédié depuis la Drôme (26)').dispatchFrance,true);
 assert.equal(attachFranceOrigin(read(''),gpa,'Livraison dans la Drôme (26)').dispatchFrance,false);
 assert.equal(attachFranceOrigin(read(''),new URL('https://autre.fr/fr/reference/2551192'),'Expédié depuis la Drôme (26)').dispatchFrance,false);
});

test('gazole et gasoil activent la même recherche du circuit et la poire seule ne suffit pas',async()=>{
 const {partIntent,partRelationship}=await import('../vitrine/lib/auto-part-terms.mjs');
 const part='Circuit gazole, poire amorçage, OEM 8200612519';
 assert.equal(partIntent(part).kind,'diesel-low-pressure');
 assert.equal(partRelationship({part},'Poire amorçage Renault Scénic').componentOnly,true);
});

test('fiche Caréco structurée : vérifie référence, vendeur, stock et modèle au lieu du texte des suggestions',async()=>{
 const {readCarecoProduct}=await import('../vitrine/lib/auto-careco-product.mjs');
 const criteria={brand:'Peugeot',model:'308',year:'2018',part:'Compresseur air conditionné',ref:'9827529180'};
 const product={'@type':'Product',name:'Compresseur air conditionne PEUGEOT 308 2018 occasion',description:'Compresseur PEUGEOT 308 2018 référence 9827529180',sku:'9827529180',offers:{'@type':'Offer',priceCurrency:'EUR',price:'159.84',url:url.href,availability:'https://schema.org/InStock'}};
 const html=p=>'<script type="application/ld+json">'+JSON.stringify(p)+'</script><img alt="Pièce démontée et contrôlée en France">';
 const exact=readCarecoProduct(html(product),url,criteria);
 assert.equal(exact.price,159.84);assert.equal(exact.origin.dispatchFrance,true);assert.equal(exact.oem.reference,criteria.ref);
 assert.equal(readCarecoProduct(html(product),url,{...criteria,ref:'9827529181'}).oem,null);
 assert.equal(readCarecoProduct(html({...product,name:'Compresseur DACIA Duster 2018'}),url,criteria),null);
 assert.equal(readCarecoProduct(html({...product,offers:{...product.offers,availability:'https://schema.org/OutOfStock'}}),url,criteria).origin.dispatchFrance,false);
 assert.equal(readCarecoProduct(html({...product,offers:{...product.offers,url:'https://autre.fr/compresseur'}}),url,criteria),null);
});
