import assert from 'node:assert/strict';
import test from 'node:test';
import handler from '../vitrine/lib/recherche-autonome-task.mjs';

test('le public ne peut créer ni recherche automatique ni nouvelle empreinte',async t=>{
 const network=t.mock.method(globalThis,'fetch',async()=>{throw Error('No external call expected')});
 for(const action of ['search','human-hold','human-hold-preview','human-direct','human-select','cart-add','auto-select-links']){
  const res={setHeader(){},status(n){this.code=n;return this;},json(x){this.data=x;return this;}};
  await handler({method:'POST',headers:{host:'mecascope.test',origin:'https://mecascope.test'},body:{action}},res);
  assert.equal(res.code,410,action);
  assert.match(res.data.demande_url,/^\/demande-recherche\.html/);
 }
 assert.equal(network.mock.callCount(),0);
});
