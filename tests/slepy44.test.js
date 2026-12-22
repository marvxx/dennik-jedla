/* Verzia 4.4: slepý test mlieka a odhad laktózy v gramoch. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const A = require('../analysis.js');
const H = 3600e3, DAY = 24 * H;
const src = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');

test('odhad laktózy v gramoch', () => {
  const g = (desc, o) => A.lactoseOf(Object.assign({ desc }, o));
  assert.equal(g('mlieko 250 ml'), 12);
  assert.ok(Math.abs(g('mlieko', { amount: '2 dl' }) - 9.6) < 0.01);
  assert.equal(g('jogurt', { portion: 'velka' }), 7.5);
  for (const d of ['bezlaktózové mlieko', 'mandľové mlieko', 'ryža s kuraťom', 'káva bez mlieka']) assert.equal(g(d), 0, d);
  assert.ok(g('syr eidam') < 0.5 && g('chlieb s maslom') < 0.5);
  assert.ok(g('káva s mliekom') < 4);
  assert.equal(g('zapekané zemiaky', { tags: ['mliecne'], tv: 2 }), null, 'mliečne, ale nevie sa koľko');
});

test('hranica laktózy sa nájde, len keď je v údajoch', () => {
  const make = bad => {
    const E = [], t0 = Date.UTC(2026, 0, 5, 11);
    for (let i = 0; i < 48; i++) {
      const ts = t0 + i * DAY, desc = ['ryža', 'káva s mliekom', 'mlieko 250 ml'][i % 3];
      E.push({ id: 'f' + i, type: 'food', ts, desc });
      if (bad ? desc === 'mlieko 250 ml' && i % 5 : i % 7 === 0) E.push({ id: 's' + i, type: 'symptom', ts: ts + 2 * H, severity: 5 });
    }
    return A.lactoseStats(E, {}, { now: t0 + 60 * DAY });
  };
  const r = make(true);
  assert.equal(r.limit, r.bands[3]);
  assert.equal(r.fine, r.bands[1]);
  assert.equal(make(false).limit, null);
});

test('žrebovanie je vyvážené a bez dlhých sérií', () => {
  const seen = new Set();
  for (let i = 0; i < 300; i++) {
    const p = A.blindPlan(10);
    assert.equal(p.filter(x => x === 'b').length, 5);
    assert.ok(!/bbbb|zzzz/.test(p.join('')));
    seen.add(p.join(''));
  }
  assert.ok(seen.size > 80);
});

test('výsledok slepého testu', () => {
  const mk = (b, z, gs) => A.blindResult([...b.map((sev, i) => ({ type: 'b', sev, guess: gs ? 'b' : '?' })), ...z.map(sev => ({ type: 'z', sev, guess: gs ? 'z' : '?' }))]);
  const r = mk([6, 5, 7, 4, 6], [0, 0, 1, 0, 0]);
  assert.equal(r.verdict, 'reacts');
  assert.ok(Math.abs(r.p - 1 / 252) < 1e-9, 'presný výpočet: 1 z 252 poradí');
  assert.equal(mk([0, 0, 1, 0, 0], [0, 2, 0, 0, 0]).verdict, 'fine');
  assert.equal(mk([5, 6, 4, 5, 0], [6, 5, 5, 4, 0]).verdict, 'both');
  assert.equal(mk([6, 7], [0, 0]).verdict, 'few');
  assert.equal(mk([6, 5, 7, 4, 6], [0, 0, 1, 0, 0], true).seen, true, 'uhádla všetko, test nebol slepý');
});

test('neodkrytý nápoj sa do vyhodnotenia nedostane', () => {
  const E = [], t0 = Date.UTC(2026, 0, 5, 11);
  for (let i = 0; i < 12; i++) {
    E.push({ id: 'b' + i, type: 'food', ts: t0 + i * DAY, desc: 'skúšobný pohár ' + (i + 1), blind: true });
    E.push({ id: 's' + i, type: 'symptom', ts: t0 + i * DAY + 2 * H, severity: 5 });
  }
  const r = A.analyze(E, {}, { fromH: 0, toH: 6, minN: 3, now: t0 + 30 * DAY });
  assert.equal(r.totalN, 0);
  assert.equal(A.lactoseStats(E, {}, { now: t0 + 30 * DAY }).bands.reduce((s, b) => s + b.n, 0), 0);
});

test('záloha: poškodený slepý test sa neobnoví', () => {
  const Clean = new Function('TYPES', src('00b-cistenie.js') + '; return Clean;')({ food: 1, symptom: 1 });
  const ok = { ml: 250, start: 1, plan: ['b', 'z'], items: [{ ts: 1, id: 'a1', guess: 'b', done: true }], ended: null };
  assert.equal(Clean.setting('blind', ok).plan.length, 2);
  for (const bad of [{ plan: ['<img>'] }, { ml: '<b>' }, { items: 'x' }]) assert.equal(Clean.setting('blind', Object.assign({}, ok, bad)), undefined);
});
