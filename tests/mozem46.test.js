/* „Môžem si to dať?“ (4.6) */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../analysis.js');
const H = 3600e3, NOW = new Date(2026, 5, 20, 12).getTime();
let id = 0;
const at = d => NOW - d * 24 * H;
const food = (d, desc, o) => Object.assign({ id: 'f' + id++, type: 'food', ts: at(d), desc, tv: 2 }, o);
const sym = (d, h, s) => ({ id: 's' + id++, type: 'symptom', ts: at(d) + h * H, desc: 'kŕč', severity: s || 5 });
const chk = (q, E, o, D) => A.foodCheck(typeof q === 'string' ? { desc: q, place: 'doma' } : q, E, D || {}, Object.assign({ now: NOW }, o));

test('neznáme jedlo: nevieme, nie „v poriadku“', () => {
  const r = chk('ryža s kuraťom', [], { risk: ['mliecne'] });
  assert.equal(r.level, 'new');
  assert.equal(r.same.last, null);
  assert.equal(chk('', [food(1, 'chlieb')], {}).same.n, 0);
});
test('intolerancia = opatrne, gramy laktózy a prekročená hranica = radšej nie', () => {
  assert.equal(chk('pizza', [], { risk: ['mliecne'] }).level, 'care');
  assert.equal(chk('pizza', [], { risk: ['mliecne'] }).g, 2);
  assert.equal(chk('kakao', [], { risk: ['mliecne'], limitG: 3 }).level, 'bad');
  assert.equal(chk('pizza', [], { risk: ['mliecne'], limitG: 3 }).level, 'care');
  assert.equal(chk('pizza bez syra', [], { risk: ['mliecne'] }).level, 'new');
});
test('história: dobrá, zlá a posledný raz', () => {
  const good = [10, 8, 6, 4].map(d => food(d, 'Pizza'));
  assert.equal(chk('pizza', good, { risk: ['mliecne'] }).level, 'ok');
  assert.equal(chk({ desc: 'pizza', place: 'doma', portion: 'velka' }, good, { risk: ['mliecne'] }).level, 'care');
  assert.equal(chk('pizza', good, { risk: ['mliecne'], testTag: 'mliecne' }).level, 'care');
  assert.equal(chk('pizza', good.map(e => Object.assign({}, e, { enzyme: true })), { risk: ['mliecne'] }).level, 'care', 's enzýmom to nie je dôkaz');
  const bad = [];
  for (let d = 3; d < 23; d++) bad.push(food(d, d % 4 ? 'ryža' : 'fazuľa'));
  [4, 8, 12, 16].forEach(d => bad.push(sym(d, 2)));
  const r = chk('fazuľa', bad, {});
  assert.equal(r.level, 'bad');
  assert.deepEqual([r.same.n, r.same.hit], [5, 4]);
  assert.equal(chk('ryža', bad, {}).level, 'ok');
  assert.equal(r.same.last.sym.severity, 5);
});
test('„bez syra“ a „so syrom“ sa nemiešajú', () => {
  const E = [food(9, 'pizza'), sym(9, 1), food(7, 'pizza'), sym(7, 1), food(5, 'pizza'), sym(5, 1), food(3, 'pizza bez syra')];
  const a = chk('pizza bez syra', E, {}), b = chk('pizza', E, {});
  assert.deepEqual([a.same.n, a.same.hit, a.within.n], [1, 0, 0]);
  assert.deepEqual([b.same.n, b.same.hit], [3, 3]);
});
test('jedlo spolu s iným sa ráta zvlášť, slepý test vôbec', () => {
  const E = [food(5, 'ryža, kuracie'), food(4, 'ryža'), food(3, 'ryža', { blind: true }), food(0, 'ryža', { ts: NOW - H })];
  const r = chk('ryža', E, {});
  assert.deepEqual([r.same.n, r.within.n], [1, 1]);
  assert.equal(r.same.last.ripe, false);
});
test('deň bez informácie nie je dobrý deň', () => {
  const E = [food(9, 'ryža'), food(8, 'ryža'), food(7, 'ryža'), food(6, 'ryža')], D = {};
  [9, 8, 7].forEach(d => { const k = A.localDate(at(d)); D[k] = { date: k, noSymptoms: true }; });
  assert.equal(chk('ryža', E, {}, D).same.n, 3);
});
test('zistenia a podozrenia', () => {
  const f = (text, status) => ({ findings: [{ text, status }], risk: ['mliecne'], label: t => ({ mliecne: 'mliečne' }[t] || t) });
  assert.equal(chk('kura na smotane', [], f('smotana', 'bad')).level, 'bad');
  assert.equal(chk('kura na bezlaktózovej smotane', [], f('smotana', 'bad')).level, 'new');
  assert.equal(chk('jogurt', [], f('mliečne', 'bad')).level, 'bad');
  assert.equal(chk('maslo', [], f('maslo', 'ok')).level, 'ok');
  assert.equal(chk('maslo, jogurt', [], f('maslo', 'ok')).level, 'care');
  assert.equal(chk('jogurt', [], { suspects: [{ id: 'tag:mliecne', name: 'mliečne', verdict: 'strong' }] }).level, 'bad');
  assert.equal(chk('jogurt', [], { suspects: [{ id: 'place:doma', name: 'x', verdict: 'strong' }] }).level, 'new');
});
