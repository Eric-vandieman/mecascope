import test from 'node:test';
import assert from 'node:assert/strict';
import {diversifyEqualRatings,merchantGroup} from '../vitrine/lib/auto-supplier-diversity.mjs';
import {rankMxQuadCandidates,readMxQuadProduct} from '../vitrine/lib/auto-mxquad-product.mjs';
const url=new URL('https://mx-quad.fr/cardans/13759-cardan-arriere-droit-outlander-650-arriere-1924.html');
const c={brand:'Can-Am',model:'Outlander 650',year:'2019',part:'Cardan arrière droit',vehicleType:'quad',zone:'france'};
const product={'@type':'Product',name:'Cardan arrière droit Can-Am Outlander 650 arrière 2019/24',description:'Pour Can-Am Outlander 650 de 2019 à 2024',offers:{'@type':'Offer',priceCurrency:'EUR',price:'208.36',url:url.href,availability:'https://schema.org/InStock',seller:{name:'MX-QUAD'}}};
const html=(o,badge='Produits expédiés depuis la <strong>France</strong>')=>'<script type="application/ld+json">'+JSON.stringify(o)+'</script><span class="product-payment-text">'+badge+'</span>';
test('la fiche produit exige modèle, année, côté, stock et départ de France',()=>{
 assert.equal(readMxQuadProduct(html(product),url,c)?.price,208.36);
 assert.equal(readMxQuadProduct(html(product,'Livraison en France'),url,c),null);
 assert.equal(readMxQuadProduct(html(product),url,{...c,year:'2018'}),null);
 assert.equal(readMxQuadProduct(html(product),url,{...c,part:'Cardan arrière gauche'}),null);
 assert.equal(readMxQuadProduct(html(product),url,{...c,model:'Outlander 850'}),null);
 assert.equal(readMxQuadProduct(html(product),url,{...c,ref:'123456789'}),null);
 assert.equal(readMxQuadProduct(html({...product,offers:{...product.offers,availability:'https://schema.org/OutOfStock'}}),url,c)?.unavailable,true);
 assert.equal(readMxQuadProduct(html({...product,offers:{...product.offers,url:'https://autre.fr/'}}),url,c),null);
});
test('les sites alternent à note égale, jamais aux dépens d’une meilleure note',()=>{
 const rows=[[1,'careco.fr',5],[2,'careco.fr',4],[3,'careconord-pieces-occasion.fr',4],[4,'gpa26.com',4],[5,'c.fr',3]].map(([i,domaine,pertinence_etoiles])=>({i,domaine,pertinence_etoiles}));
 assert.deepEqual(diversifyEqualRatings(rows).map(x=>x.i),[1,2,4,3,5]);
 assert.equal(merchantGroup({domaine:'boutique.francecasse.fr'}),'francecasse.fr');
});

test('la fiche par année et côté passe avant les anciens modèles dans le lot à vérifier',()=>{
 const ranked=rankMxQuadCandidates([
  {url:'https://mx-quad.fr/cardans/6307-cardan-outlander-0815.html',titre:'Cardan Outlander 650 arrière droit 08/15'},
  {url:'https://mx-quad.fr/cardans/6342-cardan-outlander-1315.html',titre:'Cardan Outlander 650 arrière 13/15'},
  {url:url.href,titre:'Cardan Can-Am Outlander 650 arrière droit 2019/24 | MX-Quad'}
 ],c);
 assert.equal(ranked.length,1);assert.equal(ranked[0].url.href,url.href);
});
