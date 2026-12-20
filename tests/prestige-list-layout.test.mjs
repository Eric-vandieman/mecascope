import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync(new URL('../vitrine/prestige/club.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../vitrine/prestige/club.css',import.meta.url),'utf8');
test('dream projects and off-market offers share precisely the same row template',()=>{
 const template=js.slice(js.indexOf('function dreamStyleRow('),js.indexOf('function showSearch('));
 assert.match(template,/tile garage-list-row dream-list-row/);
 assert.match(template,/row\.append\(info\);if\(middle\)row\.append\(middle\);actions\(row,buttons\)/);
 const dreams=js.slice(js.indexOf('function showSearch('),js.indexOf('function dreamShowcase('));
 const market=js.slice(js.indexOf('function marketTile('),js.indexOf('async function manageExternal('));
 assert.match(dreams,/dreamStyleRow\(/);assert.match(market,/dreamStyleRow\(/);
 assert.match(dreams,/garage-list dream-list/);assert.match(market,/garage-list dream-list/);
 assert.match(market,/middle:marketListCommission\(c\)/);assert.match(market,/vehicleShowcase\(c,group/);
 assert.doesNotMatch(css,/\.market-list-row/);
});
