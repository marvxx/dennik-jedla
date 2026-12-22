/* Opravy vo verzii 4.3: rastlinné mlieka, „bez …“, skupiny starých záznamov, dni bez ťažkostí, kontrola zálohy. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const A = require('../analysis.js');
const { makeData } = require('./fixtures.js');

const src = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const has = (d, t) => A.detectTags(d).includes(t);

test('rastlinné náhrady nie sú mliečne', () => {
  for (const d of ['mandľové mlieko', 'káva s ovseným mliekom', 'latte s mandľovým mliekom', 'mlieko ovsené', 'kokosové mlieko',
    'sójový jogurt', 'vegánsky syr', 'arašidové maslo', 'kakaové maslo']) assert.ok(!has(d, 'mliecne'), d);
  for (const d of ['káva s mliekom', 'latte', 'kokosový jogurt', 'ryžová kaša s mliekom', 'mlieko, ovsené vločky', 'vegánsky burger so syrom', 'kakaové mlieko'])
    assert.ok(has(d, 'mliecne'), d);
  assert.ok(!has('ryžové cestoviny', 'lepok') && has('cestoviny', 'lepok'));
  assert.ok(!has('mangold', 'fruktoza') && !has('kaviár', 'kava') && !has('kelímok jogurtu', 'surova'));
});

test('„bez …“ sa neráta ako zjedené', () => {
  assert.ok(!has('ryža bez cibule', 'cesnak'));
  assert.ok(!has('polievka bez kravského mlieka', 'mliecne'));
  assert.ok(!has('šalát bez cibule a cesnaku', 'cesnak'));
  assert.ok(has('šalát bez cibule a syr', 'mliecne'), 'syr v jedle je');
  assert.deepEqual(A.tokenize('ryža bez cibule').map(x => x[1]), ['ryža']);
  A.setRecipes([{ name: 'segedín', ingredients: 'bravčové mäso, smotana, cibuľa' }]);
  try {
    const t = A.mealTags({ desc: 'segedín bez smotany' });
    assert.ok(!t.includes('mliecne') && t.includes('cesnak'));
  } finally { A.setRecipes([]); }
});

test('staré záznamy: automaticky uložené skupiny sa rozpoznajú nanovo, ručné ostanú', () => {
  assert.deepEqual(A.mealTags({ desc: 'mandľové mlieko', tags: ['mliecne'] }), []);
  assert.ok(A.mealTags({ desc: 'zapekané zemiaky', tags: ['mliecne'] }).includes('mliecne'), 'ručne pridané');
  assert.ok(A.mealTags({ desc: 'chlieb s maslom', tags: ['mliecne', 'lepok'] }).includes('mliecne'));
  assert.ok(A.mealTags({ desc: 'mandľové mlieko', tags: ['mliecne'], product: { allergens: ['mlieko'] } }).includes('mliecne'), 'alergén z obalu');
  assert.ok(A.mealTags({ desc: 'mandľové mlieko', tags: ['mliecne'], tv: 2 }).includes('mliecne'), 'nový záznam: ručne');
});

const now = new Date(2026, 10, 21, 12).getTime();
const opts = { fromH: 0, toH: 6, minN: 5, now };
function unmarked() {
  const { entries, days } = makeData(now, { days: 60 });
  const clean = Object.keys(days).filter(d => days[d].noSymptoms);
  for (const d of clean) delete days[d].noSymptoms;
  return { entries, days, clean };
}

test('jeden označený „Deň bez ťažkostí“ nezahodí ostatné dni', () => {
  const { entries, days, clean } = unmarked();
  const base = A.analyze(entries, days, opts);
  days[clean[0]].noSymptoms = true;
  const one = A.analyze(entries, days, opts);
  assert.equal(one.skipped, 0);
  assert.equal(one.baseRate, base.baseRate);
  // pri poctivom označovaní sa neoznačené dni ďalej vynechávajú
  clean.slice(0, -3).forEach(d => { days[d].noSymptoms = true; });
  assert.ok(A.analyze(entries, days, opts).skipped > 0);
});

test('zameranie na druh ťažkostí ráta aj dni bez ťažkostí', () => {
  const { entries, days } = unmarked();
  const focus = new Function('Analysis', 'entries', 'days', 'meta', 'riskTags', 'dayOf', 'esc', src('06a-zameranie.js') + ';return focusData;')(
    A, entries, days, {}, () => [], A.localDate, x => x);
  const f = focus('kind:nadúvanie');
  assert.equal(A.analyze(f.E, f.D, Object.assign({}, f.opts, { now })).skipped, 0);
  assert.equal(focus('stool:loose').D._strict, true);
});

test('záloha: poškodené a podvrhnuté polia neprejdú, dobré ostanú nezmenené', () => {
  const Clean = new Function('TYPES', src('00b-cistenie.js') + ';return Clean;')({ food: 1, symptom: 1, stool: 1, med: 1 });
  const evil = '<img src=x onerror=alert(1)>';
  const good = { id: 'a-1', type: 'symptom', ts: 5, desc: 'kŕč <5 min', severity: 4, kinds: ['kŕč'], location: 'dolna', note: '', tv: 2 };
  assert.deepEqual(Clean.entry(good), Object.assign({ product: null }, good));
  assert.equal(Clean.entry({ id: 'b', type: 'symptom', ts: 5, severity: evil }).severity, null);
  assert.equal(Clean.entry({ id: '"' + evil, type: 'food', ts: 5 }), null);
  assert.equal(Clean.entry({ id: 'c', type: 'constructor', ts: 5 }), null);
  assert.deepEqual(Clean.entry({ id: 'd', type: 'food', ts: 5, tags: 'x' }).tags, []);
  assert.equal(Clean.day({ date: evil }), null);
  assert.deepEqual(Clean.setting('customTags', [{ id: 'c_1', label: 'kivi', words: ['kivi'] }, { id: evil, label: 'x' }]), [{ id: 'c_1', label: 'kivi', words: ['kivi'] }]);
  assert.equal(Clean.setting('aiKey', 'x'), undefined);
  assert.equal(Clean.setting('minN', 5), 5);
});

test('AI: nečitateľná odpoveď sa rozdelí a neúspešné jedlo sa skúsi znova', async () => {
  const meta = { aiOn: true, aiKey: 'k' };
  const fakeFetch = async (u, o) => {
    const c = JSON.parse(o.body).messages[0].content;
    const bad = c.includes('zlé jedlo');
    return { ok: true, json: async () => ({ stop_reason: bad ? 'max_tokens' : 'end_turn',
      content: [{ type: 'text', text: JSON.stringify({ dishes: [{ name: 'segedín', ingredients: ['smotana'] }] }) }] }) };
  };
  const run = new Function('Analysis', 'meta', 'recipes', 'setMeta', 'fetch', 'navigator', 'render', src('03e-ai.js') + ';return aiRun;')(
    A, meta, () => meta.recipes || [], async (k, v) => { meta[k] = v; }, fakeFetch, {}, () => {});
  try {
    const r = await run(['segedín', 'zlé jedlo']);
    assert.equal(r.added.length, 1);
    assert.deepEqual(meta.aiSeen, ['segedín']);
    await run(['zlé jedlo']);
    assert.ok(!meta.aiSeen.includes('zlé jedlo'));
    await run(['zlé jedlo']);
    assert.ok(meta.aiSeen.includes('zlé jedlo'), 'po treťom pokuse sa už neposiela');
  } finally { A.setRecipes([]); }
});
