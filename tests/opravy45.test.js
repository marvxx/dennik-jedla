/* Opravy vo verzii 4.5: skryté mliečne v hotových jedlách, gramy pri káve, spájanie nastavení zo zálohy. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const A = require('../analysis.js');
const milk = (d, o) => A.mealTags(Object.assign({ desc: d }, o)).includes('mliecne');
const g = (d, o) => A.lactoseOf(Object.assign({ desc: d }, o));

test('hotové jedlá s mliečnym sa rozpoznajú', () => {
  for (const d of ['pizza margherita', 'lasagne', 'cheesecake', 'tiramisu', 'panna cotta', 'parenica', 'korbáčiky', 'oštiepok', 'flat white',
    'horúca čokoláda', 'biela káva', 'nutella', 'chlieb s nutellou', 'palacinky', 'zemiaková kaša', 'carbonara', 'activia'])
    assert.ok(milk(d), d);
  for (const d of ['čokoláda', 'káva', 'biely chlieb', 'biele víno', 'ryžová kaša', 'zemiaky', 'horúci čaj', 'kuracie prsia', 'brokolica', 'panna'])
    assert.ok(!milk(d), d);
});

test('bez syra, vegánske a rastlinné varianty mliečne nie sú', () => {
  for (const d of ['pizza bez syra', 'pizza bez mozzarelly', 'palacinky bez kravského mlieka', 'vegánska pizza', 'vegánsky cheesecake', 'bezlaktózová pizza',
    'pizza bez laktózy', 'palacinky z ovseného mlieka', 'flat white s ovseným mliekom', 'biela káva s mandľovým mliekom', 'horúca čokoláda s ovseným mliekom'])
    assert.ok(!milk(d), d);
  assert.ok(milk('palacinky bez cukru'));
  assert.ok(!milk('pizza', { noTags: ['mliecne'], tv: 2 }), 'ručné vypnutie platí');
});

test('rozpísané Moje jedlo má prednosť pred odhadom z názvu', () => {
  A.setRecipes([{ name: 'palacinky', ingredients: 'múka, vajce, voda' }, { name: 'domáca pizza', ingredients: 'cesto, mozzarella' }]);
  try {
    assert.ok(!milk('palacinky s džemom'));
    assert.equal(g('palacinky s džemom'), 0);
    assert.ok(milk('domáca pizza'));
    assert.ok(milk('lasagne'));
  } finally { A.setRecipes([]); }
});

test('gramy: prísada, celý nápoj a dvojité rátanie', () => {
  assert.ok(Math.abs(g('káva s mliekom 200 ml') - 2.4) < 0.01);
  assert.ok(Math.abs(g('káva s mliekom', { amount: '200 ml' }) - 2.4) < 0.01);
  assert.ok(Math.abs(g('káva s 50 ml mlieka') - 2.4) < 0.01);
  assert.equal(g('mlieko 250 ml'), 12);
  assert.equal(g('kakao s mliekom'), 12);
  assert.equal(g('pizza so syrom'), g('pizza'));
  assert.equal(g('jogurt a mlieko'), 17);
  assert.ok(g('lasagne') > 0.5 && g('cheesecake') > 0.5);
});

test('nastavenia zo zálohy sa spoja, telefón má prednosť', () => {
  const C = new Function('TYPES', fs.readFileSync(path.join(__dirname, '..', 'src', '00b-cistenie.js'), 'utf8') + '; return Clean;')({ food: 1 });
  assert.deepEqual(C.merge('intol', ['mliecne'], ['mliecne', 'lepok']), ['mliecne', 'lepok']);
  assert.deepEqual(C.merge('findings', [{ id: 'a', text: 'nové' }], [{ id: 'a', text: 'staré' }, { id: 'b', text: 'x' }]), [{ id: 'a', text: 'nové' }, { id: 'b', text: 'x' }]);
  assert.deepEqual(C.merge('recipes', [{ name: 'Guláš' }], [{ name: 'guláš' }]), undefined);
  assert.deepEqual(C.merge('products', { 1: 'nový' }, { 1: 'starý', 2: 'b' }), { 1: 'nový', 2: 'b' });
  assert.deepEqual(C.merge('history', [{ ts: 5, txt: 'b' }], [{ ts: 1, txt: 'a' }]), [{ ts: 1, txt: 'a' }, { ts: 5, txt: 'b' }]);
  assert.equal(C.merge('minN', 8, 3), undefined);
  assert.equal(C.merge('minN', undefined, 3), 3);
  assert.equal(C.merge('test', null, { start: 1 }), undefined, 'zrušený test sa nevráti');
  assert.equal(C.merge('intol', ['a'], undefined), undefined, 'poškodené nastavenie nič nemení');
});
