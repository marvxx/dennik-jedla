/* Denník jedla a trávenia – celá aplikácia. Údaje zostávajú len v telefóne (IndexedDB).
   NEUPRAVOVAŤ PRIAMO: súbor sa skladá zo súborov v src/ príkazom  node tools/build.js */
(function () {
  'use strict';

  const APP_VERSION = '4.6';

  // Vzhľad: automaticky podľa telefónu, alebo ručne svetlý/tmavý (pamätá si ho tento prehliadač)
  const THEME_BG = { light: '#edf2f1', dark: '#0d1719' };
  function applyTheme(t) {
    const root = document.documentElement;
    if (t === 'light' || t === 'dark') root.dataset.theme = t; else delete root.dataset.theme;
    // farba stavového riadku
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
      const dark = /dark/.test(m.media || '');
      m.content = t === 'light' || t === 'dark' ? THEME_BG[t] : THEME_BG[dark ? 'dark' : 'light'];
    });
  }
  const savedTheme = () => { try { return localStorage.getItem('dennik-theme') || 'auto'; } catch (_) { return 'auto'; } };
  applyTheme(savedTheme());

  // Vlastné čiarové ikony (namiesto emoji)
  const IC = {
    food: '<path d="M6 3v6a2 2 0 0 0 4 0V3M8 11v10M17 3c-2 1.500-3 4-3 7 0 1.600 1.200 2.500 3 2.500V21"/>',
    symptom: '<path d="M13 2 5 13h6l-1 9 8-11h-6z"/>',
    stool: '<circle cx="8" cy="9" r="5"/><circle cx="8" cy="9" r="1.500"/><path d="M8 4h9c1.700 0 3 2.200 3 5v11h-9V9"/>',
    med: '<path d="M10.500 20.500a5 5 0 0 1-7-7l9-9a5 5 0 0 1 7 7zM8 8l8 8"/>',
    warn: '<path d="M12 4 2.500 20h19zM12 10v5M12 17.500v.500"/>',
    check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    q: '<path d="M9 9a3 3 0 1 1 4.500 2.600c-1 .600-1.500 1.200-1.500 2.400M12 17.500v.500"/>',
    star: '<path d="M12 3.500l2.600 5.400 5.900.800-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.800z"/>',
    save: '<path d="M12 4v11M7.500 10.500 12 15l4.500-4.500M5 19h14"/>',
    open: '<path d="M12 15V4M7.500 8.500 12 4l4.500 4.500M5 19h14"/>',
    doc: '<path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"/>',
    table: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M4 14.500h16M10 5v14"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4"/>',
    phone: '<rect x="7" y="3" width="10" height="18" rx="2.500"/><path d="M11 18h2"/>',
    trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
    scan: '<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M14 9v6M17 9v6"/>',
    drop: '<path d="M12 3.500c3 3.700 6 7.200 6 10.500a6 6 0 0 1-12 0c0-3.300 3-6.800 6-10.500z"/>',
    cup: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.500h1.500a2.500 2.500 0 0 1 0 5H16M8 3.500c-.700 1 .700 2 0 3M12 3.500c-.700 1 .700 2 0 3"/>',
  };
  const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
  const DAY = 864e5;

  // ---------- Číselníky ----------
  const TYPES = {
    food:    { label: 'Jedlo / pitie', csv: 'Jedlo/pitie', ico: '' },
    symptom: { label: 'Ťažkosti',      csv: 'Ťažkosti',    ico: '' },
    stool:   { label: 'Stolica',       csv: 'Stolica',     ico: '' },
    med:     { label: 'Lieky / iné',   csv: 'Lieky/iné',   ico: '' },
  };
  TYPES.food.ico = ic('food'); TYPES.symptom.ico = ic('symptom'); TYPES.stool.ico = ic('stool'); TYPES.med.ico = ic('med');
  TYPES.food.short = 'Jedlo'; TYPES.symptom.short = 'Ťažkosti'; TYPES.stool.short = 'Stolica'; TYPES.med.short = 'Lieky';
  // Bristolská škála; staršie záznamy (tvrdá…hnačka) sa zobrazujú ďalej
  const BRISTOL = [['b1', '1 – tvrdé hrudky'], ['b2', '2 – tvrdá, hrudkovitá'], ['b3', '3 – s prasklinami na povrchu'],
    ['b4', '4 – hladká a mäkká'], ['b5', '5 – mäkké kúsky'], ['b6', '6 – kašovitá'], ['b7', '7 – vodnatá']];
  const STOOL = BRISTOL.concat([['tvrda', 'tvrdá'], ['normalna', 'normálna'], ['makka', 'mäkká'], ['hnacka', 'hnačka']]);
  const PORTION = [['mala', 'malá'], ['normalna', 'normálna'], ['velka', 'veľká']];
  const TAGS = [
    ['mliecne', '', 'mliečne / laktóza'], ['lepok', '', 'lepok / pečivo'], ['fruktoza', '', 'fruktóza / ovocie, med'],
    ['cesnak', '', 'cibuľa / cesnak'], ['strukoviny', '', 'strukoviny'], ['histamin', '', 'histamín / zrejúce, údené'],
    ['kava', '', 'káva'], ['alkohol', '', 'alkohol'], ['sycene', '', 'sýtené nápoje'],
    ['sladidla', '', 'sladidlá / light'], ['pikantne', '', 'pikantné'], ['mastne', '', 'mastné / vyprážané'],
    ['surova', '', 'surová zelenina'], ['kvasnice', '', 'kvasnice / droždie'], ['bezlakt', '', 'bezlaktózové mliečne'],
  ];
  // odkiaľ je jedlo (kto ho pripravil), nie kde sa jedlo
  const PLACES = [['doma', 'uvarené doma'], ['restauracia', 'reštaurácia, jedáleň'], ['niekto', 'u niekoho na návšteve'], ['kupovane', 'kúpené hotové (obchod, bufet)']];
  // krátke názvy na tlačidlá vo formulári (v prehľadoch ostávajú dlhšie)
  const PLACES_SHORT = [['doma', 'doma'], ['restauracia', 'reštaurácia'], ['niekto', 'na návšteve'], ['kupovane', 'kúpené hotové']];
  const KINDS = ['kŕč', 'nadúvanie', 'plynatosť', 'nevoľnosť', 'pálenie záhy', 'nutkanie na stolicu'];
  // zobrazenie v dvoch riadkoch (dĺžky vyvážené, nič sa nezalamuje)
  const KIND_ROWS = [['kŕč', 'nutkanie na stolicu', 'nevoľnosť'], ['nadúvanie', 'plynatosť', 'pálenie záhy']];
  const LOCATION = [['horna', 'hore'], ['pupok', 'okolo pupka'], ['dolna', 'dole'], ['lava', 'ľavá strana'], ['prava', 'pravá strana'], ['cele', 'celé brucho']];
  const DURATIONS = ['5 min', '15 min', '30 min', '1 h', '2 h', 'viac hodín'];
  const MOODS = [[1, '😣'], [2, '🙁'], [3, '😐'], [4, '🙂'], [5, '😄']];
  const MOOD_TXT = { 1: 'veľmi zlá', 2: 'zlá', 3: 'neutrálna', 4: 'dobrá', 5: 'veľmi dobrá' };
  const MED_DEFAULTS = ['ibuprofén', 'paralen', 'No-Spa', 'antibiotiká', 'probiotiká', 'antikoncepcia'];
  const SLEEP = [['zle', 'zle'], ['ok', 'ok'], ['dobre', 'dobre']];
  const PERIOD = [[false, 'nie'], [true, 'áno']];
  const ACTIVITY = [['ziadny', 'žiadny'], ['trochu', 'trochu'], ['vela', 'veľa']];
  const WATER = [['malo', 'málo'], ['ok', 'dosť']];
  const DAY_FIELDS = [
    ['sleep', 'Spánok', SLEEP, 'str'], ['period', 'Menštruácia', PERIOD, 'bool'],
    ['activity', 'Pohyb', ACTIVITY, 'str'],
  ];   // pitie sa počíta pohármi vody (karta Voda a káva); staré „málo/dosť“ ostáva v údajoch
  const CTX_LABELS = {
    'rushed': 'jedlo v zhone', 'portion:velka': 'veľká porcia',
    'stress:high': 'stres 4–5 pri jedle', 'mood:low': 'zlá nálada pri jedle',
    'sleep:zle': 'zlý spánok', 'period': 'menštruácia',
    'cyc:lut': 'dni pred menštruáciou (luteálna fáza)', 'cyc:fol': 'dni po menštruácii (folikulárna fáza)',
    'activity:ziadny': 'deň bez pohybu', 'water:malo': 'málo pitia',
    'risk': 'obsahuje moje rizikové suroviny',
    'risk&enzyme': 's enzýmom (laktáza…)', 'risk&away': 'jedlo nie z domu', 'risk&stress': 'pri strese 4–5',
    'risk&period': 'počas menštruácie', 'risk&sleep': 'po zlom spánku', 'risk&rushed': 'v zhone',
  };
  TAGS.forEach(([v, e, t]) => { CTX_LABELS['tag:' + v] = t; CTX_LABELS['stack:' + v] = t; CTX_LABELS['load:' + v] = t + ' – 2 a viac porcií za deň'; });
  Object.assign(CTX_LABELS, { 'late': 'jedlo po 20:00', 'gap:long': 'jedlo po dlhej pauze (5 h a viac)', 'first:kava': 'káva ako prvé v daný deň' });
  PLACES.forEach(([v, l]) => { CTX_LABELS['place:' + v] = 'jedlo: ' + l; });
  const tagLabel = t => { const x = TAGS.find(y => y[0] === t); return x ? x[2] : t; };

  // ---------- Pomocné ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const dateStr = ts => { const d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  // Deň sa začína o 4:00: neskorá večera po polnoci patrí ešte k predošlému dňu
  const DAY_START_H = 4;
  const dayOf = ts => dateStr(ts - DAY_START_H * 3600e3);
  const todayStr = () => dayOf(Date.now());
  const fmtTime = ts => { const d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const toLocalInput = ts => dateStr(ts) + 'T' + fmtTime(ts);
  const lab = (list, v) => { const f = list.find(x => x[0] === v); return f ? f[1] : ''; };
  const pct = x => Math.round(x * 100) + ' %';
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const WEEKDAYS = ['nedeľa', 'pondelok', 'utorok', 'streda', 'štvrtok', 'piatok', 'sobota'];

  function fmtDayHead(ds) {
    const [y, m, d] = ds.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (ds === todayStr()) return 'Dnes';
    if (ds === dayOf(Date.now() - DAY)) return 'Včera';
    const yr = y !== new Date().getFullYear() ? ' ' + y : '';
    const wd = WEEKDAYS[dt.getDay()];
    return wd.charAt(0).toUpperCase() + wd.slice(1) + ' ' + d + '. ' + m + '.' + yr;
  }
  function fmtDateLong(ds) {
    const [y, m, d] = ds.split('-').map(Number);
    return WEEKDAYS[new Date(y, m - 1, d).getDay()] + ' ' + d + '. ' + m + '. ' + y;
  }
  function daysAgoText(n) {
    if (n <= 0) return 'dnes';
    if (n === 1) return 'včera';
    if (n < 5) return 'pred ' + n + ' dňami';
    return 'pred ' + n + ' dňami';
  }

  // Oznam dole; s akciou (napr. „Späť“) ostane dlhšie a dá sa naň ťuknúť
  let toastTimer;
  function toast(msg, action) {
    const t = $('#toast');
    t.textContent = '';
    const s = document.createElement('span');
    s.textContent = msg;
    t.appendChild(s);
    t.classList.toggle('has-act', !!action);
    if (action) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'toast-act';
      b.textContent = action.label || 'Späť';
      b.addEventListener('click', ev => {
        ev.stopPropagation();
        clearTimeout(toastTimer);
        t.classList.remove('show');
        action.run();
      });
      t.appendChild(b);
    }
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), action ? 5000 : msg.length > 40 ? 4500 : 2200);
  }

  // Krátka vibrácia len pri dôležitých chvíľach (iPhone v Safari ju nepodporuje, nič sa nestane)
  function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 10); } catch (_) { /* nič */ } }

  // ---------- Pohyb: pružiny ako v iOS ----------
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  // damping 1 = bez prekmitu, < 1 = jemne pruží; response = ako rýchlo dorazí (s)
  const SPRING_OPEN = { damping: 1, response: 0.38 };
  const SPRING_BACK = { damping: 0.85, response: 0.32 };   // po pustení prsta: trochu pruží
  const SPRING_CLOSE = { damping: 1, response: 0.3 };

  // Pružina vždy začína z aktuálnej polohy a rýchlosti, takže sa dá kedykoľvek prerušiť
  function spring(st, target, cfg, onFrame, onRest) {
    const k = Math.pow(2 * Math.PI / cfg.response, 2), c = 4 * Math.PI * cfg.damping / cfg.response;
    cancelAnimationFrame(st.raf);
    let last = performance.now();
    const step = now => {
      const dt = Math.min(0.032, Math.max(0, (now - last) / 1000));
      last = now;
      const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
      for (let i = 0; i < n; i++) {
        st.v += (-k * (st.x - target) - c * st.v) * h;
        st.x += st.v * h;
      }
      if (Math.abs(st.v) < 4 && Math.abs(st.x - target) < 0.5) {
        st.x = target; st.v = 0; st.raf = 0;
        onFrame();
        if (onRest) onRest();
        return;
      }
      onFrame();
      st.raf = requestAnimationFrame(step);
    };
    st.raf = requestAnimationFrame(step);
  }
  // Pri obmedzenom pohybe: len prelínanie priehľadnosti
  function fadeTo(st, target, ms, onFrame, onRest) {
    cancelAnimationFrame(st.raf);
    const from = st.o, t0 = performance.now();
    const step = now => {
      const p = Math.min(1, (now - t0) / ms);
      st.o = from + (target - from) * p;
      onFrame();
      if (p < 1) st.raf = requestAnimationFrame(step);
      else { st.raf = 0; if (onRest) onRest(); }
    };
    st.raf = requestAnimationFrame(step);
  }
  // Za okrajom ide prvok za prstom čoraz menej (ako guma)
  const rubberband = (over, dim) => (over * dim * 0.55) / (dim + 0.55 * Math.abs(over));
  // Kam by prvok dobehol po švihnutí (rýchlosť v px/s)
  const project = v => (v / 1000) * 0.998 / (1 - 0.998);

  // Stav panelov: x = posun nadol v px (0 = otvorený), v = rýchlosť, o = priehľadnosť
  const SM = {};
  const sheetSt = id => SM[id] || (SM[id] = { x: 0, v: 0, o: 1, raf: 0, vis: false });
  const sheetH = el => el.offsetHeight + 24;
  function paintSheet(el, st) {
    el.style.transform = `translate3d(0, ${st.x.toFixed(2)}px, 0)`;
    el.style.opacity = st.o < 1 ? st.o.toFixed(3) : '';
    st.level = st.vis ? st.o * Math.max(0, Math.min(1, 1 - st.x / sheetH(el))) : 0;
    const lv = Math.max(0, ...Object.values(SM).map(s => s.level || 0));
    $('#scrim').style.opacity = lv.toFixed(3);
  }
  function moveSheet(id, open, v, cfg) {
    const el = document.getElementById(id), st = sheetSt(id);
    const H = sheetH(el);
    if (!st.vis) {
      if (!open) return;
      st.vis = true; st.v = 0;
      st.x = reduceMotion.matches ? 0 : H;
      st.o = reduceMotion.matches ? 0 : 1;
      el.style.visibility = 'visible';
    }
    if (typeof v === 'number') st.v = v;
    const done = () => {
      if (open) return;
      st.vis = false; st.level = 0;
      el.style.visibility = '';
      el.style.opacity = '';
      paintSheet(el, st);
    };
    const frame = () => paintSheet(el, st);
    if (reduceMotion.matches) {
      // posun nechá tam, kde ho prst nechal, a len zmizne alebo sa vráti
      if (open) { st.x = 0; fadeTo(st, 1, 180, frame, done); }
      else fadeTo(st, 0, 180, frame, done);
      return;
    }
    st.o = 1;
    spring(st, open ? 0 : H, cfg || (open ? SPRING_OPEN : SPRING_CLOSE), frame, done);
  }

  // ---------- Pamäť výpočtov ----------
  // Vyhodnotenie pri rokoch záznamov trvá desiatky ms; rovnaký výpočet sa preto pamätá,
  // kým sa údaje nezmenia (dataVer) a najviac 10 minút (časové okná jedál sa posúvajú).
  let dataVer = 0;
  const MEMO = new Map();
  function memo(key, fn) {
    const k = dataVer + '|' + Math.floor(Date.now() / 600000) + '|' + key;
    if (MEMO.has(k)) return MEMO.get(k);
    if (MEMO.size > 30) MEMO.clear();
    const v = fn();
    MEMO.set(k, v);
    return v;
  }
  // scope = čo je v údajoch (všetko, alebo zameranie ako „kind:nadúvanie“)
  const anz = (scope, E, D, o) => memo('a|' + scope + '|' + JSON.stringify(o), () => Analysis.analyze(E, D, o));
  const bwz = (scope, E, D) => memo('b|' + scope, () => Analysis.bestWorst ? Analysis.bestWorst(E, D) : null);

  // ---------- Databáza ----------
  const DB = (() => {
    let dbp;
    function open() {
      if (!dbp) dbp = new Promise((res, rej) => {
        const r = indexedDB.open('dennik-jedla', 1);
        r.onupgradeneeded = () => {
          const db = r.result;
          if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('days')) db.createObjectStore('days', { keyPath: 'date' });
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
        };
        r.onsuccess = () => {
          r.result.onclose = () => { dbp = null; };   // iPhone vie spojenie na pozadí zavrieť
          res(r.result);
        };
        r.onerror = () => { dbp = null; rej(r.error); };
      });
      return dbp;
    }
    // prerušené spojenie sa raz otvorí nanovo; ak to nepomôže, chyba sa ohlási (pozri unhandledrejection)
    async function tx(store, mode, fn) {
      try { return await tx1(store, mode, fn); } catch (_) { dbp = null; }
      try { return await tx1(store, mode, fn); } catch (ex) {
        dbp = null;
        const err = new Error('Úložisko: ' + (ex && ex.message));
        err.dbFail = true;
        throw err;
      }
    }
    async function tx1(store, mode, fn) {
      const db = await open();
      return new Promise((res, rej) => {
        const t = db.transaction(store, mode);
        const s = t.objectStore(store);
        let result;
        const r = fn(s);
        if (r && 'onsuccess' in r) r.onsuccess = () => { result = r.result; };
        t.oncomplete = () => res(result);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error);
      });
    }
    // každý zápis zvýši verziu údajov, aby sa zapamätané výpočty prepočítali
    const w = fn => { dataVer++; return fn().then(r => { dataVer++; return r; }); };
    return {
      all: store => tx(store, 'readonly', s => s.getAll()),
      put: (store, v) => w(() => tx(store, 'readwrite', s => s.put(v))),
      putMany: (store, arr) => w(() => tx(store, 'readwrite', s => { arr.forEach(v => s.put(v)); })),
      del: (store, k) => w(() => tx(store, 'readwrite', s => s.delete(k))),
      clear: store => w(() => tx(store, 'readwrite', s => s.clear())),
    };
  })();

  // ---------- Kontrola údajov zo zálohy ----------
  // Záloha je obyčajný súbor, ktorý mohol niekto upraviť. Každé pole preto musí mať správny typ,
  // inak by sa cudzí text mohol dostať do stránky ako kód alebo zhodiť vykreslenie.
  const Clean = (() => {
    const ID = /^[\w.:-]{1,80}$/;
    const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
    const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
    const text = v => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
    const code = v => (typeof v === 'string' && /^[\w-]{1,60}$/.test(v) ? v : null);
    const codes = v => (Array.isArray(v) ? v.filter(x => code(x)) : []);
    const texts = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string') : []);
    const FIELD = {
      id: v => (typeof v === 'string' && ID.test(v) ? v : null),
      desc: text, note: text, amount: text, duration: text, name: text, brand: text, quantity: text, ingredients: text, ingLang: text,
      label: text, text, what: text,
      ts: num, created: num, updated: num, durAsk: num, severity: num, stress: num, mood: num, h: num, m: num, tv: num, start: num,
      glasses: num, fromH: num, toH: num, minN: num,
      portion: code, place: code, location: code, stool: code, tag: code, status: code, sleep: code, activity: code, water: code,
      tags: codes, noTags: codes, intol: codes, home: codes,
      kinds: texts, allergens: texts, traces: texts, words: texts,
    };
    const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    // prejde celú štruktúru; známe polia skontroluje podľa typu
    function deep(v, lvl) {
      if (lvl > 6) return null;
      if (Array.isArray(v)) return v.map(x => deep(x, lvl + 1)).filter(x => x !== null);
      if (isObj(v)) {
        const o = {};
        for (const k of Object.keys(v)) {
          if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
          o[k] = has(FIELD, k) ? FIELD[k](v[k]) : deep(v[k], lvl + 1);
        }
        return 'id' in o && o.id === null ? null : o;
      }
      return ['string', 'number', 'boolean'].includes(typeof v) ? v : null;
    }
    function entry(e) {
      if (!isObj(e) || !has(TYPES, e.type) || num(e.ts) === null || !FIELD.id(e.id)) return null;
      const o = deep(e, 0);
      if (o) { o.type = e.type; o.product = isObj(o.product) ? o.product : null; }
      return o;
    }
    function day(d) {
      if (!isObj(d) || !/^\d{4}-\d\d-\d\d$/.test(d.date)) return null;
      return deep(d, 0);
    }
    // čo má byť zoznam, čo objekt a čo číslo
    const SHAPE = { products: isObj, reintro: isObj, test: isObj, blind: isObj, customTags: Array.isArray, intol: Array.isArray, favorites: Array.isArray,
      findings: Array.isArray, recipes: Array.isArray, recurring: Array.isArray, history: Array.isArray, home: Array.isArray,
      fromH: isFinite, toH: isFinite, minN: isFinite };
    function setting(k, v) {
      if (v == null || !has(SHAPE, k) || !SHAPE[k](v)) return undefined;
      const o = has(FIELD, k) ? FIELD[k](v) : deep(v, 0);
      if (k === 'customTags') return o.filter(c => isObj(c) && /^c_[\w-]+$/.test(c.id || ''));
      if (k === 'recurring') return o.filter(r => isObj(r) && r.id && has(TYPES, r.type) && r.h != null && r.m != null);
      if (k === 'reintro' && !(Array.isArray(o.doses) && o.doses.length === 3 && o.start != null)) return undefined;
      if (k === 'blind' && !(Array.isArray(o.plan) && o.plan.length && o.plan.every(x => x === 'b' || x === 'z') && Array.isArray(o.items)
        && o.items.length <= o.plan.length && o.items.every(x => isObj(x) && x.id && x.ts != null) && (o.ml === 125 || o.ml === 250))) return undefined;
      if (k === 'test' && (o.start == null || num(o.days) === null)) return undefined;
      return o === null ? undefined : o;
    }
    // Spojenie nastavenia v telefóne so zálohou: zoznamy sa doplnia o chýbajúce, pri rovnakom platí telefón.
    // undefined = nič sa nemení
    const low = v => String(v || '').trim().toLowerCase();
    const KEY = { findings: x => x.id, recurring: x => low(x.type + '|' + x.desc), customTags: x => x.id, recipes: x => low(x.name),
      favorites: x => low(x.desc), history: x => x.ts + '|' + x.txt, intol: x => x };
    function merge(k, cur, bak) {
      if (bak === undefined) return undefined;
      if (cur === undefined) return bak;
      if (k === 'products') return isObj(cur) ? Object.assign({}, bak, cur) : bak;
      if (k === 'home' && Array.isArray(cur) && !cur.length) return bak;
      if (!has(KEY, k) || !Array.isArray(cur)) return undefined;
      const seen = new Set(cur.map(KEY[k])), add = bak.filter(x => x && !seen.has(KEY[k](x)));
      if (!add.length) return undefined;
      const all = cur.concat(add);
      if (k === 'favorites') return all.slice(0, 20);
      return k === 'history' ? all.sort((a, b) => a.ts - b.ts).slice(-50) : all;
    }
    return { entry, day, setting, merge };
  })();
  // ---------- Stav ----------
  let entries = [];
  let days = {};
  let meta = {};
  let draft = newDraft();
  let editingId = null;
  let todayExpanded = false;
  let listDays = 14;
  let currentView = 'today';
  let selDay = dayOf(Date.now());   // deň zobrazený na obrazovke Dnes
  let followToday = true;             // po polnoci preskočí na nový deň
  let flashId = null;                 // práve uložený záznam (krátko sa zvýrazní)
  let openSheets = [];

  function newDraft(type) {
    return {
      type: type || null, ts: Date.now(), tsTouched: false, desc: '', severity: null, duration: '',
      stool: null, stress: null, mood: null, note: '', portion: null, rushed: false,
      tags: [], noTags: [], kinds: [], location: null, place: null, enzyme: false, tsOff: 0, tsCustom: false, tagsAll: false, amount: '', product: null, rec: false,
    };
  }

  // Skupiny jedla v rozpracovanom zázname: ručne + automaticky rozpoznané – ručne vypnuté
  function autoTags() { return Analysis.mealTags({ desc: draft.desc, place: draft.place }); }
  function effectiveTags() {
    const s = new Set(draft.tags.concat(autoTags()));
    draft.noTags.forEach(t => s.delete(t));
    return [...s];
  }
  const riskTags = () => meta.intol || [];
  const favorites = () => meta.favorites || [];

  async function setMeta(key, value) {
    const prev = meta[key];
    meta[key] = value;
    try { await DB.put('meta', { key, value }); } catch (ex) { meta[key] = prev; throw ex; }
  }

  async function load() {
    const [e, d, m] = await Promise.all([DB.all('entries'), DB.all('days'), DB.all('meta')]);
    // záznam bez známeho typu (napr. z prerušeného uloženia) by zhodil vykreslenie
    entries = e.filter(x => TYPES[x.type]);
    days = {};
    d.forEach(x => { days[x.date] = x; });
    meta = {};
    m.forEach(x => { meta[x.key] = x.value; });
    syncCustomTags();
    Analysis.setRecipes(recipes());
    Analysis.setHome(meta.home);
  }

  // Vlastné intolerancie sa správajú ako ostatné skupiny: rozpoznanie z popisu, štítky, výpočty
  const customTags = () => meta.customTags || [];
  const recipes = () => meta.recipes || [];
  function syncCustomTags() {
    for (let i = TAGS.length - 1; i >= 0; i--) if (TAGS[i][0].startsWith('c_')) TAGS.splice(i, 1);
    customTags().forEach(c => {
      TAGS.push([c.id, '', c.label]);
      CTX_LABELS['tag:' + c.id] = c.label;
      CTX_LABELS['stack:' + c.id] = c.label;
      CTX_LABELS['load:' + c.id] = c.label + ' – 2 a viac porcií za deň';
    });
    if (Analysis.setCustomTags) Analysis.setCustomTags(customTags());
  }

  // ---------- Prepínanie obrazoviek ----------
  const ICON = {
    today: '<path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/><circle cx="12" cy="12" r="4"/>',
    list: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    insights: '<path d="M5 20V11M12 20V5M19 20v-6"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  };

  // Celú kostru obrazovky stavia skript, aby vždy sedela s touto verziou
  function buildShell() {
    let app = document.getElementById('app');
    if (!app) {
      [...document.body.children].forEach(el => { if (el.tagName !== 'SCRIPT') el.remove(); });
      app = document.createElement('div');
      app.id = 'app';
      document.body.prepend(app);
    }
    const tab = (v, label) => `<button type="button" class="tab" data-view="${v}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[v]}</svg><span>${label}</span></button>`;
    app.innerHTML = `
      <main>
        <section id="view-today" class="view" aria-label="Dnes"></section>
        <section id="view-list" class="view" aria-label="Kalendár"></section>
        <section id="view-insights" class="view" aria-label="Súvislosti"></section>
        <section id="view-settings" class="view" aria-label="Nastavenia"></section>
      </main>
      <nav class="tabbar" aria-label="Hlavné menu">
        ${tab('today', 'Dnes')}${tab('list', 'Kalendár')}
        <button type="button" class="fab" data-act="add" aria-label="Nový záznam"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>
        ${tab('insights', 'Súvislosti')}${tab('settings', 'Nastavenia')}
      </nav>
      <div id="navbar" aria-hidden="true"><span></span></div>
      <div id="done" aria-hidden="true"><span>${ic('check')}</span></div>
      <div id="scrim"></div>
      <div class="sheet tall" id="entry-sheet" role="dialog" aria-label="Záznam"><form id="entry-form" autocomplete="off" novalidate></form></div>
      <div class="sheet tall" id="trace-dialog" role="dialog" aria-label="Čo predchádzalo"></div>
      <div class="sheet tall" id="check-sheet" role="dialog" aria-label="Môžem si to dať?"></div>
      <div class="sheet tall" id="scan-sheet" role="dialog" aria-label="Skenovať výrobok"></div>
      <div class="sheet" id="mini-sheet" role="dialog"></div>
      <div class="sheet tall" id="report-sheet" role="dialog" aria-label="Prehľad pre lekára"></div>
      <div class="sheet tall" id="help-sheet" role="dialog" aria-label="Pomocník"></div>
      <div id="toast" role="status" aria-live="polite"></div>
      <input type="file" id="import-file" accept=".json,application/json" hidden>`;
  }

  function openSheet(id) {
    const s = document.getElementById(id);
    s.classList.add('open');
    s.scrollTop = 0;
    if (!openSheets.includes(id)) openSheets.push(id);
    syncScrim();
    moveSheet(id, true);
  }
  function closeSheet(id, v) {
    document.getElementById(id).classList.remove('open');
    moveSheet(id, false, v);
    openSheets = openSheets.filter(x => x !== id);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (id === 'mini-sheet' && currentView === 'settings') renderSettings();
    if (id === 'scan-sheet' && window.Scan) Scan.stop();
    syncScrim();
  }
  function syncScrim() {
    $('#scrim').classList.toggle('show', openSheets.length > 0);
    document.documentElement.classList.toggle('locked', openSheets.length > 0);
  }
  // Zatvorenie vrchného panela (ťuknutím mimo, klávesou Esc alebo stiahnutím prstom)
  function dismissTop(v) {
    const top = openSheets[openSheets.length - 1];
    if (top === 'entry-sheet') cancelEntry(v); else if (top) closeSheet(top, v);
  }

  // ---------- Panel sa dá stiahnuť prstom ----------
  // Ide za prstom 1:1, nad horným okrajom pruží, po pustení rozhodne rýchlosť švihnutia.
  let drag = null;
  function dragBegin(target, x, y, mouse) {
    const el = target.closest && target.closest('.sheet');
    if (!el || el.id !== openSheets[openSheets.length - 1]) return;
    const head = !!target.closest('.sheet-head');
    if (mouse && !head) return;   // myšou sa ťahá len za hlavičku, inak by to rušilo označovanie textu
    drag = { el, id: el.id, x0: x, y0: y, head, mode: null, hist: [] };
  }
  function dragMove(x, y, ev) {
    if (!drag) return;
    const dx = x - drag.x0, dy = y - drag.y0;
    const atTop = drag.el.scrollTop <= 0;
    if (!drag.mode) {
      // pri vrchu panela potiahnutie nadol nemá čo posúvať, tak ho hneď zachytíme
      if (ev && ev.cancelable && dy > 0 && dy >= Math.abs(dx) && (drag.head || atTop)) ev.preventDefault();
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;   // malý pohyb ešte nie je ťahanie
      if (dy > 0 && Math.abs(dy) > Math.abs(dx) && (drag.head || atTop)) {
        const st = sheetSt(drag.id);
        cancelAnimationFrame(st.raf);   // chytený aj počas animácie: pokračuje z aktuálnej polohy
        drag.mode = 'sheet';
        drag.base = st.x;
        drag.ys = y;
        drag.H = sheetH(drag.el);
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      } else { drag = null; return; }
    }
    if (ev && ev.cancelable) ev.preventDefault();
    const st = sheetSt(drag.id);
    let ny = drag.base + (y - drag.ys);
    if (ny < 0) ny = -rubberband(-ny, drag.H);
    st.x = ny; st.v = 0; st.o = 1;
    paintSheet(drag.el, st);
    const now = performance.now();
    drag.hist.push({ y, t: now });
    while (drag.hist.length > 2 && now - drag.hist[0].t > 100) drag.hist.shift();
  }
  function dragEnd() {
    const d = drag;
    drag = null;
    if (!d || d.mode !== 'sheet') return;
    const h = d.hist, a = h[0], b = h[h.length - 1];
    const v = h.length > 1 && b.t > a.t ? (b.y - a.y) / ((b.t - a.t) / 1000) : 0;
    const st = sheetSt(d.id);
    // rozhoduje miesto, kam by panel dobehol, nie kde ho prst pustil
    if (st.x + project(v) > d.H * 0.5 && v > -200) dismissTop(v);
    else moveSheet(d.id, true, v, SPRING_BACK);
  }
  document.addEventListener('touchstart', ev => {
    if (ev.touches.length !== 1) { drag = null; return; }
    dragBegin(ev.target, ev.touches[0].clientX, ev.touches[0].clientY, false);
  }, { passive: true });
  document.addEventListener('touchmove', ev => {
    if (drag && ev.touches.length === 1) dragMove(ev.touches[0].clientX, ev.touches[0].clientY, ev);
  }, { passive: false });
  document.addEventListener('touchend', dragEnd);
  document.addEventListener('touchcancel', dragEnd);
  document.addEventListener('pointerdown', ev => { if (ev.pointerType === 'mouse' && ev.button === 0) dragBegin(ev.target, ev.clientX, ev.clientY, true); });
  document.addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse' && drag) dragMove(ev.clientX, ev.clientY, ev); });
  document.addEventListener('pointerup', ev => {
    if (ev.pointerType !== 'mouse' || !drag) return;
    // po ťahaní myšou nesmie klik zavrieť panel cez tlačidlo pod kurzorom
    if (drag.mode === 'sheet') {
      const swallow = e => { e.stopPropagation(); e.preventDefault(); };
      addEventListener('click', swallow, true);
      setTimeout(() => removeEventListener('click', swallow, true), 0);
    }
    dragEnd();
  });

  function render() {
    const v = currentView;
    if (v === 'today') renderToday();
    if (v === 'list') renderList();
    if (v === 'insights') renderInsights();
    if (v === 'settings') renderSettings();
    syncNavbar();
  }

  // Pri posúvaní sa veľký nadpis schová a hore ostane úzka lišta s názvom
  function syncNavbar() {
    const bar = document.getElementById('navbar');
    if (!bar) return;
    const h1 = $('.view.active .lt h1');
    bar.firstElementChild.textContent = h1 ? h1.textContent : '';
    bar.classList.toggle('show', window.scrollY > 46);
  }

  let doneTimer;
  function showDone() {
    const d = document.getElementById('done');
    d.classList.remove('show');
    void d.offsetWidth;   // znovu spustí animáciu
    d.classList.add('show');
    buzz(12);   // v tom istom okamihu ako fajka
    clearTimeout(doneTimer);
    doneTimer = setTimeout(() => d.classList.remove('show'), 800);
  }

  function switchView(v) {
    currentView = v;
    $$('.view').forEach(el => el.classList.toggle('active', el.id === 'view-' + v));
    $$('.tab').forEach(el => el.classList.toggle('active', el.dataset.view === v));
    render();
    window.scrollTo(0, 0);
  }

  // Obsah dňa prichádza zo strany, kde ten deň leží v pásiku
  let dayAnimTimer;
  function goDay(d) {
    const prev = selDay;
    selDay = d;
    followToday = d === todayStr();
    if (currentView !== 'today') { switchView('today'); return; }
    renderToday();
    syncNavbar();
    if (d === prev) return;
    const v = $('#view-today');
    v.classList.remove('go-next', 'go-prev');
    void v.offsetWidth;
    v.classList.add(d > prev ? 'go-next' : 'go-prev');
    clearTimeout(dayAnimTimer);
    dayAnimTimer = setTimeout(() => v.classList.remove('go-next', 'go-prev'), 400);
  }

  // ---------- Čipy (tlačidlá na výber) ----------
  function chipGroup(field, options, opts) {
    opts = opts || {};
    const cur = opts.value !== undefined ? opts.value : draft[field];
    const kind = opts.kind || 'str';
    const multi = !!opts.multi;
    const attrs = opts.day ? ` data-day="${opts.day}"` : '';
    return `<div class="chips ${opts.cls || ''}" data-field="${field}" data-kind="${kind}"${multi ? ' data-multi="1"' : ''}${attrs}>` +
      options.map(o => {
        const v = Array.isArray(o) ? o[0] : o;
        const label = Array.isArray(o) ? o[1] : o;
        const on = multi ? (cur || []).includes(v) : cur === v;
        const extra = opts.chipCls ? ' ' + opts.chipCls(v) : '';
        return `<button type="button" class="chip${on ? ' on' : ''}${extra}" data-v="${esc(String(v))}">${esc(label)}</button>`;
      }).join('') + '</div>';
  }

  function parseChip(group, raw) {
    const k = group.dataset.kind;
    if (k === 'num') return Number(raw);
    if (k === 'bool') return raw === 'true';
    return raw;
  }

  function refreshGroup(group, cur) {
    const multi = !!group.dataset.multi;
    $$('.chip', group).forEach(c => {
      const v = parseChip(group, c.dataset.v);
      c.classList.toggle('on', multi ? (cur || []).includes(v) : cur === v);
    });
  }

  // ---------- Dnes ----------
  function needsBackup() {
    if (!entries.length) return null;
    const ref = meta.lastBackup || meta.firstUse;
    if (!ref) return null;
    const n = Math.floor((Date.now() - ref) / DAY);
    return n >= 7 ? n : null;
  }

  function bannerHtml() {
    const n = needsBackup();
    if (n == null) return '';
    const when = meta.lastBackup ? 'Posledná záloha ' + daysAgoText(n) + '.' : 'Zatiaľ si zálohu neurobila.';
    return `<div class="banner"><div><b>Čas na zálohu</b>${when}</div>
      <button type="button" class="btn small primary" data-act="backup">Zálohovať</button></div>`;
  }

  function dayRows(date, v) {
    return DAY_FIELDS.map(([f, l, list, kind]) =>
      `<div class="row"><span class="k">${l}</span>${chipGroup(f, list, { value: v[f], kind, cls: 'seg', day: date })}</div>`
    ).join('');
  }

  function noSymBtn(d) {
    if (entries.some(e => e.type === 'symptom' && dayOf(e.ts) === d)) return '';
    const on = days[d] && days[d].noSymptoms;
    const lbl = d === todayStr() ? 'Dnes bez ťažkostí' : 'Deň bez ťažkostí';
    return `<button type="button" class="btn block nosym${on ? ' on' : ''}" data-act="no-sym" data-date="${d}">${lbl}${on ? ' ✓' : ''}</button>`;
  }

  function dayText(v) {
    if (!v) return '';
    const parts = [];
    if (v.noSymptoms) parts.push('bez ťažkostí');
    if (v.sleep != null) parts.push('spánok ' + lab(SLEEP, v.sleep));
    if (v.period != null) parts.push(v.period ? 'menštruácia' : 'bez menštruácie');
    if (v.activity != null) parts.push('pohyb ' + lab(ACTIVITY, v.activity));
    if (v.glasses) parts.push('voda ' + liters(v.glasses));
    else if (v.water != null) parts.push('pitie ' + lab(WATER, v.water));
    return parts.join(' · ');
  }

  function dayFilled(v) { return v ? DAY_FIELDS.filter(([f]) => v[f] != null).length : 0; }

  function dayIndex() {
    const sev = {}, has = new Set();
    entries.forEach(e => {
      const d = dayOf(e.ts);
      has.add(d);
      if (e.type === 'symptom') sev[d] = Math.max(sev[d] || 0, e.severity || 1);
    });
    return { sev, has };
  }
  function dayLevel(d, ix) {
    const s = ix.sev[d];
    if (s) return s >= 7 ? 'high' : s >= 4 ? 'mid' : 'low';
    if (days[d] && days[d].noSymptoms) return 'ok';
    return ix.has.has(d) ? 'none' : 'empty';
  }
  const parseDay = ds => { const [y, m, d] = ds.split('-').map(Number); return new Date(y, m - 1, d); };
  const WD_SHORT = ['Ne', 'Po', 'Ut', 'St', 'Št', 'Pi', 'So'];
  const MONTHS_GEN = ['januára', 'februára', 'marca', 'apríla', 'mája', 'júna', 'júla', 'augusta', 'septembra', 'októbra', 'novembra', 'decembra'];

  function dayTitle(d) {
    const dt = parseDay(d);
    const date = dt.getDate() + '. ' + MONTHS_GEN[dt.getMonth()];
    const yr = dt.getFullYear() !== new Date().getFullYear() ? ' ' + dt.getFullYear() : '';
    const wd = WEEKDAYS[dt.getDay()];
    if (d === todayStr()) return ['Dnes', wd + ' ' + date];
    if (d === dayOf(Date.now() - DAY)) return ['Včera', wd + ' ' + date];
    return [wd.charAt(0).toUpperCase() + wd.slice(1), date + yr];
  }

  function stripHtml() {
    const ix = dayIndex(), today = todayStr();
    let end = parseDay(today);
    const sel = parseDay(selDay);
    if ((end - sel) / DAY > 29) end = new Date(sel.getFullYear(), sel.getMonth(), sel.getDate() + 14);
    let h = '<div class="strip" id="strip">';
    for (let i = 29; i >= 0; i--) {
      const dt = new Date(end.getFullYear(), end.getMonth(), end.getDate() - i);
      const d = dateStr(dt.getTime());
      h += `<button type="button" class="ds d-${dayLevel(d, ix)}${d === selDay ? ' sel' : ''}${d === today ? ' today' : ''}" data-pick="${d}" aria-label="${fmtDateLong(d)}">
        <span>${WD_SHORT[dt.getDay()]}</span><b>${dt.getDate()}</b><i></i></button>`;
    }
    return h + '</div>';
  }

  function daySummary(list, d, short) {
    const n = t => list.filter(e => e.type === t).length;
    const sym = list.filter(e => e.type === 'symptom');
    const p = [];
    if (n('food')) p.push(n('food') + '× jedlo');
    if (sym.length) p.push(short ? sym.length + '× ťažkosti' : sym.length + '× ťažkosti (najviac ' + Math.max(...sym.map(e => e.severity || 1)) + '/10)');
    else if (days[d] && days[d].noSymptoms) p.push('bez ťažkostí');
    if (n('stool')) p.push(n('stool') + '× stolica');
    if (n('med')) p.push(n('med') + '× lieky');
    return p.join(', ');
  }

  // Stuha dňa: jedlá hore, ťažkosti dole, na spoločnej časovej osi
  function ribbonHtml(list, d) {
    const base = parseDay(d).getTime();
    // deň trvá do 4:00 rána nasledujúceho dátumu
    const minOf = ts => Math.max(0, Math.min(1440 + DAY_START_H * 60, (ts - base) / 60000));
    let startH = 6, endH = 24;
    list.forEach(e => { startH = Math.min(startH, Math.floor(minOf(e.ts) / 60)); endH = Math.max(endH, Math.ceil(minOf(e.ts) / 60)); });
    const span = endH * 60 - startH * 60;
    const x = m => ((m - startH * 60) / span * 100).toFixed(1);
    let marks = '<div class="rb-line"></div>';
    list.forEach(e => {
      const left = x(minOf(e.ts));
      if (e.type === 'symptom') {
        const s = e.severity || 3, size = 12 + s * 2;
        marks += `<div class="rb-s" style="left:${left}%;width:${size}px;height:${size}px;background:${sevColor(s)}"></div>`;
      } else {
        marks += `<div class="rb-m${e.type === 'food' ? '' : ' ' + e.type}" style="left:${left}%"></div>`;
      }
    });
    const isToday = d === todayStr();
    const nowM = minOf(Date.now());
    if (isToday && nowM >= startH * 60) marks += `<div class="rb-now" style="left:${x(nowM)}%"></div>`;
    const hours = [startH].concat([6, 12, 18, 24].filter(h => h > startH + 2));
    const ticks = hours.map(h => `<span style="left:${x(h * 60)}%">${h}:00</span>`).join('');
    return `<div class="card ribbon-card"><h3>${esc(daySummary(list, d, true))}</h3>
      <div class="ribbon" aria-hidden="true">${marks}</div><div class="rb-ticks" aria-hidden="true">${ticks}</div>
      ${dayIndex().has.size > 4 ? '' : `<div class="rb-legend"><span><i></i>jedlo</span><span><i class="s"></i>ťažkosti (väčší kruh = silnejšie)</span>${isToday ? '<span><i class="n"></i>teraz</span>' : ''}</div>`}${riskLineHtml(list)}</div>`;
  }

  function riskLineHtml(list) {
    const risk = riskTags();
    if (!risk.length) return '';
    const cnt = {};
    list.filter(e => e.type === 'food').forEach(e => Analysis.mealTags(e).forEach(t => { if (risk.includes(t)) cnt[t] = (cnt[t] || 0) + 1; }));
    const keys = Object.keys(cnt);
    if (!keys.length) return '';
    return `<p class="risk-line">Rizikové suroviny v tento deň: ${keys.map(t => `<b>${esc(tagLabel(t))} ${cnt[t]}×</b>`).join(', ')}</p>`;
  }

  function entryRow(e) {
    const sev = e.type === 'symptom' && e.severity ? ` <span class="sev-pill" style="background:${sevColor(e.severity)}">${esc(e.severity)}/10</span>` : '';
    return `<div role="button" tabindex="0" class="entry ${e.type}${e.id === flashId ? ' flash' : ''}" data-id="${esc(e.id)}">
      <span class="time">${fmtTime(e.ts)}</span><span class="node"></span>
      <span class="ecard"><span class="desc">${e.type === 'food' ? '' : `<span class="tico ${e.type}">${TYPES[e.type].ico}</span> `}${esc(e.desc)}${sev}</span>${metaText(e)}${
        e.type === 'symptom' ? `<button type="button" class="trace-in" data-trace="${e.id}">Čo predchádzalo? ›</button>` : ''}</span></div>`;
  }

  function dayCardHtml(d) {
    const v = days[d] || {};
    const isToday = d === todayStr();
    const ns = noSymBtn(d);
    const nsHtml = ns ? `<div style="margin-top:10px">${ns}${isToday ? '<p class="tiny" style="margin:6px 0 0;text-align:center">Ťukni večer, ak dnes nebolo nič. Spresní to vyhodnotenie.</p>' : ''}</div>` : '';
    if (dayFilled(v) === DAY_FIELDS.length && !todayExpanded) {
      return `<div class="card"><div class="today-summary"><span class="txt">${esc(dayText(v))}</span>
        <button type="button" class="btn ghost small" data-act="today-edit">Upraviť</button></div>${nsHtml}</div>`;
    }
    return `<div class="card today"><h3>${isToday ? 'Aký bol dnešný deň?' : 'Aký bol tento deň?'}</h3>
      <p class="tiny" style="margin:-4px 0 12px">Stačí raz za deň, nepovinné.</p>
      ${dayRows(d, v)}
      ${todayExpanded ? '<div class="sheet-actions" style="text-align:right"><button type="button" class="btn small" data-act="today-done">Hotovo</button></div>' : ''}
      ${nsHtml}
    </div>`;
  }

  function renderToday() {
    const el = $('#view-today');
    const d = selDay, isToday = d === todayStr();
    const list = entries.filter(e => dayOf(e.ts) === d).sort((a, b) => a.ts - b.ts);
    const [title, sub] = dayTitle(d);
    let h = `<header class="lt"><div><h1>${title}</h1><p>${sub}</p></div><button type="button" class="help-q" data-act="help" data-sec="today" aria-label="Pomocník">?</button>
      ${isToday ? '' : '<button type="button" class="btn small" data-act="go-today">Späť na dnes</button>'}</header>`;
    h += stripHtml();
    if (isToday) h += nudgeHtml(d, list) + bannerHtml() + testBannerHtml() + reintroBannerHtml() + blindBannerHtml();
    h += quickCardHtml(d, list);
    if (isToday) h += checkCardHtml();
    if (list.length) {
      h += ribbonHtml(list, d);
      h += '<div class="tl">' + list.map(entryRow).join('') + '</div>';
    } else {
      h += `<div class="card empty"><div class="big"></div>
        <p><b>${isToday ? 'Dnes zatiaľ nič zapísané' : 'V tento deň nie je nič zapísané'}</b><br>Ťukni dole na ＋ a zapíš jedlo alebo ťažkosti.</p></div>`;
    }
    h += ideasHtml(d, list);
    if (isToday) h += weekHtml();
    h += missHtml(d, list);
    h += dayCardHtml(d);
    el.innerHTML = h;
    flashId = null;
    const strip = $('#strip'), cur = strip && $('.ds.sel', strip);
    if (cur) strip.scrollLeft = cur.offsetLeft - strip.clientWidth / 2 + cur.offsetWidth / 2;
  }

  // minúty od polnoci; rozdiel dvoch časov dňa (cez polnoc tiež)
  const minOfDay = ts => { const d = new Date(ts); return d.getHours() * 60 + d.getMinutes(); };
  const clockGap = (a, b) => { const x = Math.abs(minOfDay(a) - minOfDay(b)); return Math.min(x, 1440 - x); };

  // Návrhy: čo sa jedáva často, nedávno a hlavne v túto dennú dobu (ráno raňajky, na obed obed)
  // ---------- Rýchly zápis na obrazovke Dnes ----------
  const recurring = () => meta.recurring || [];
  const recKey = (type, desc) => type + ':' + String(desc || '').trim().toLowerCase();
  const isRecurring = (type, desc) => recurring().some(r => recKey(r.type, r.desc) === recKey(type, desc));
  // čas v danom dni (h = hodina s desatinami)
  const atHour = (d, h) => parseDay(d).getTime() + h * 3600e3;
  const MEAL_SLOTS = [['raňajky', 4, 10.5, 7.5], ['obed', 10.5, 15.5, 12.5], ['večera', 16.5, 22, 18.5]];

  // Čo chýba: hneď po otvorení navrchu obrazovky Dnes
  function missingMeals(d, list) {
    const food = list.filter(e => e.type === 'food' && !e.blind && !e.blindTest);
    const nowH = d === todayStr() ? (Date.now() - parseDay(d).getTime()) / 3600e3 : 99;
    return MEAL_SLOTS.filter(([, a, b]) => nowH >= b && !food.some(e => {
      const x = (e.ts - parseDay(d).getTime()) / 3600e3;
      return x >= a && x < b;
    }));
  }
  function nudgeHtml(d, list) {
    let h = durAskHtml();
    // dnes: chýba jedlo, ktorého čas už prešiel (len ak sa dnes už niečo zapisovalo alebo je po 10:00)
    const nowH = (Date.now() - parseDay(d).getTime()) / 3600e3;
    // nový používateľ bez záznamov za posledné dni sa nemá cítiť napomínaný
    if (list.length || (nowH >= 10 && entries.some(e => e.ts > Date.now() - 3 * DAY))) {
      const miss = missingMeals(d, list);
      if (miss.length) {
        const names = miss.map(m => m[0]);
        h += `<div class="banner nudge"><div><b>Nezapísala si ${names.length > 1 ? names.slice(0, -1).join(', ') + ' a ' + names[names.length - 1] : names[0]}</b>Ak si jedla, zapíš to teraz. Ak nie, nič nerob.</div>
          <div class="nudge-btns">${miss.map(([n, , , at]) => `<button type="button" class="btn small primary" data-act="add-at" data-h="${at}">＋ ${n}</button>`).join('')}</div></div>`;
      }
    }
    // včera: niečo zapísané, ale nevieme, či boli ťažkosti
    const y = dayOf(Date.now() - DAY);
    const yList = entries.filter(e => dayOf(e.ts) === y);
    if (yList.some(e => e.type === 'food') && !yList.some(e => e.type === 'symptom') && !(days[y] && days[y].noSymptoms)) {
      h += `<div class="banner nudge"><div><b>Včera bez ťažkostí?</b>Včera nie sú zapísané ťažkosti ani „Deň bez ťažkostí“.</div>
        <div class="nudge-btns"><button type="button" class="btn small primary" data-act="no-sym" data-date="${y}">Áno, bez ťažkostí</button>
        <button type="button" class="btn small" data-act="sym-at" data-date="${y}">Zapísať ťažkosti</button></div></div>`;
    }
    return h;
  }

  // Jedna karta na dosah palca hneď pod pásikom dní: ťažkosti, pravidelné, voda a káva
  function quickCardHtml(d, list) {
    const isToday = d === todayStr();
    const now = Date.now();
    let h = '';
    if (isToday) {
      h += `<div class="qz-part"><h3>Máš teraz ťažkosti?</h3><div class="chips sevrow">` +
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button type="button" class="chip sev-${n}" data-act="quick-sym" data-v="${n}" style="--sc:${sevColor(n)}">${n}</button>`).join('') +
        '</div><div class="scale-ends"><span>slabé</span><span>neznesiteľné</span></div>' + quickKindHtml() + '</div>';
      h += quickStoolHtml();
      // pravidelné záznamy, ktoré dnes ešte nie sú zapísané a ich čas sa blíži alebo prešiel
      const todayKeys = new Set(list.map(e => recKey(e.type, e.desc)));
      const due = recurring().filter(r => !todayKeys.has(recKey(r.type, r.desc)) && now >= atHour(d, r.h + r.m / 60) - 30 * 60e3);
      if (due.length) {
        h += `<div class="qz-part"><h3>Pravidelné <span class="tiny">ťuknutím zapíšeš</span></h3><div class="chips">` + due.map(r =>
          `<button type="button" class="chip rec" data-act="rec-log" data-id="${esc(r.id)}"><span class="tico ${r.type}">${TYPES[r.type].ico}</span> ${esc(r.desc)} <span class="tiny">${pad(r.h)}:${pad(r.m)}</span></button>`).join('') +
          '</div></div>';
      }
    }
    h += `<div class="qz-part">${drinkHtml(d, list)}</div>`;
    return `<div class="card quick qz">${h}</div>`;
  }

  // zabudnuté jedlo v minulých dňoch (dnešok má upozornenie navrchu obrazovky)
  function missHtml(d, list) {
    const food = list.filter(e => e.type === 'food');
    if (d === todayStr() || !food.length) return '';
    const miss = MEAL_SLOTS.filter(([, a, b]) => !food.some(e => {
      const x = (e.ts - parseDay(d).getTime()) / 3600e3;
      return x >= a && x < b;
    }));
    if (!miss.length || miss.length >= 3) return '';
    return `<div class="card quick miss"><span>${miss.length === 1 ? 'Chýba ' + miss[0][0] + '?' : 'Chýbajú ' + miss.map(m => m[0]).join(' a ') + '?'}</span><div class="chips">` +
      miss.map(([n, , , at]) => `<button type="button" class="chip" data-act="add-at" data-h="${at}">＋ ${n}</button>`).join('') + '</div></div>';
  }

  function quickFor(type) {
    const m = new Map();
    const now = Date.now();
    const at = draft && draft.ts ? draft.ts : now;
    for (const e of entries) {
      if (e.type !== type || !e.desc || e.blind || e.blindTest) continue;
      const text = e.desc.trim();
      const k = text.toLowerCase();
      const r = m.get(k) || { text, n: 0, last: 0, near: 0 };
      r.n++;
      if (clockGap(e.ts, at) <= 120) r.near++;
      r.last = Math.max(r.last, e.ts);
      m.set(k, r);
    }
    const list = [...m.values()]
      .map(r => ({ ...r, score: r.n + r.near * 2 + (now - r.last < 3 * DAY ? 2 : 0) }))
      .sort((a, b) => b.score - a.score || b.last - a.last)
      .map(r => r.text);
    if (type === 'med') MED_DEFAULTS.forEach(d => { if (!list.some(x => x.toLowerCase() === d.toLowerCase())) list.push(d); });
    return list.slice(0, 12);
  }

  function field(label, inner, opt) {
    return `<div class="field"><span class="label">${label}${opt ? ' <span class="opt">(nepovinné)</span>' : ''}</span>${inner}</div>`;
  }

  const grp = (title, inner, extra) => `<section class="grp"${extra || ''}>${title ? `<h4>${title}</h4>` : ''}${inner}</section>`;
  const sw = (id, label, on) => `<label class="sw"><span>${label}</span><input type="checkbox" id="${id}"${on ? ' checked' : ''}></label>`;

  function descField(placeholder) {
    const isFood = draft.type === 'food';
    const favs = isFood ? favorites() : [];
    const favSet = new Set(favs.map(f => f.desc.toLowerCase()));
    const q = quickFor(draft.type).filter(t => !favSet.has(t.toLowerCase()));
    const chipsHtml = favs.map((f, i) => `<button type="button" class="chip fav" data-fav="${i}">★ ${esc(f.desc)}</button>`).join('') +
      q.map(t => `<button type="button" class="chip" data-q="${esc(t)}">${esc(t)}</button>`).join('');
    const n = favs.length + q.length;
    // „Ako včera“: čo bolo zapísané včera v podobnom čase (±2,5 h)
    const yd = dayOf(draft.ts - DAY);
    const yest = editingId ? null : entries.filter(e => e.type === draft.type && e.desc && !e.blind && !e.blindTest && dayOf(e.ts) === yd && clockGap(e.ts, draft.ts) <= 150)
      .sort((a, b) => clockGap(a.ts, draft.ts) - clockGap(b.ts, draft.ts))[0];
    const again = yest && !draft.desc ? `<button type="button" class="chip again" data-q="${esc(yest.desc.trim())}"><span class="tiny">Ako včera</span> ${esc(yest.desc.trim())}</button>` : '';
    const quick = (again ? `<div class="again-row">${again}</div>` : '') + (chipsHtml ? `<details class="quick-dd"${draft.quickOpen ? ' open' : ''}><summary>Naposledy ${isFood ? 'jedené' : 'zapísané'} <span>${n}</span></summary>
      <div class="chips quick">${chipsHtml}</div><p class="tiny" style="margin:8px 0 0">Ťukni na viac položiek, pridajú sa za seba. Opätovným ťuknutím položku odoberieš.</p></details>` : '');
    const star = isFood ? `<button type="button" class="star${isFav(draft.desc) ? ' on' : ''}" id="fav-btn" data-act="fav" aria-label="Uložiť medzi obľúbené">${favBtnText()}</button>` : '';
    return grp('', `<div class="desc-row"><textarea id="f-desc" class="big" rows="1" placeholder="${esc(placeholder)}" enterkeyhint="done">${esc(draft.desc)}</textarea>${isFood ? `<span class="desc-btns">${star}<button type="button" class="star" data-act="scan" aria-label="Skenovať čiarový kód">${ic('scan')}</button></span>` : ''}</div>${quick}`);
  }


  // ---------- Pitie: voda a káva jedným ťuknutím ----------
  // Voda sa počíta v pohároch za deň (days[d].glasses). Káva sa zapisuje ako jedlo s časom,
  // aby sa dala vyhodnotiť ako ostatné jedlá (napr. „káva ako prvé v daný deň“).
  const WATER_GOAL = 6;
  const GLASS_L = 0.25;   // jeden dielik = pohár 2,5 dl
  const liters = g => String(Math.round(g * GLASS_L * 100) / 100).replace('.', ',') + ' l';
  const isCoffee = e => e.type === 'food' && Analysis.mealTags(e).includes('kava');

  // najčastejšie zapisovaná káva (napr. „káva s mliekom“), inak len „káva“
  function usualCoffee() {
    const m = new Map();
    entries.filter(isCoffee).forEach(e => { const k = e.desc.trim(); m.set(k, (m.get(k) || 0) + 1); });
    const top = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
    return top ? top[0] : 'káva';
  }

  let waterBump = false;   // číslo krátko poskočí po ťuknutí
  function drinkHtml(d, list) {
    const g = (days[d] && days[d].glasses) || 0;
    const cups = list.filter(isCoffee).length;
    const drops = [...Array(Math.max(WATER_GOAL, g))].map((_, i) => `<i class="${i < g ? 'on' : ''}"></i>`).join('');
    return `<div class="drink">
      <div class="dr-row"><span class="dr-ico water">${ic('drop')}</span>
        <span class="dr-txt"><b>Voda</b><small><span class="w-l${waterBump ? ' bump' : ''}">${liters(g)}</span>${g < WATER_GOAL ? ' · cieľ ' + liters(WATER_GOAL) : ' ✓'}</small><span class="drops">${drops}</span></span>
        <button type="button" class="dr-btn minus" data-act="water" data-v="-1" data-date="${d}" aria-label="Ubrať 0,25 l"${g ? '' : ' disabled'}>−</button>
        <button type="button" class="dr-btn" data-act="water" data-v="1" data-date="${d}" aria-label="Pridať 0,25 l">＋</button></div>
      <div class="dr-row"><span class="dr-ico coffee">${ic('cup')}</span>
        <span class="dr-txt"><b>Káva</b><small>${cups ? cups + '× · ' : ''}${esc(usualCoffee())}</small></span>
        <button type="button" class="dr-btn" data-act="coffee" data-date="${d}" aria-label="Zapísať kávu">＋</button></div></div>`;
  }

  async function addWater(d, step) {
    const v = days[d] || { date: d };
    v.glasses = Math.max(0, (v.glasses || 0) + step);
    if (!v.glasses) delete v.glasses;
    days[d] = v;
    await DB.put('days', v);
    if (!meta.firstUse) await setMeta('firstUse', Date.now());
    if (step > 0) buzz(8);
  }

  async function addCoffee(d) {
    const now = Date.now();
    const ts = d === todayStr() ? now : atHour(d, 10);
    const desc = usualCoffee();
    const src = entries.filter(e => isCoffee(e) && e.desc.trim() === desc).sort((a, b) => b.ts - a.ts)[0];
    const e = { id: uid(), type: 'food', ts, desc, stress: null, mood: null, note: '', created: now, updated: now,
      portion: (src && src.portion) || null, rushed: false, tv: 2, tags: src ? Analysis.manualTags(src) : [], noTags: (src && src.noTags) || [],
      amount: '', product: null, place: (src && src.place) || null, enzyme: false };
    await DB.put('entries', e);
    entries.push(e);
    if (!meta.firstUse) await setMeta('firstUse', now);
    buzz(8);
    return e;
  }

  // ---------- Čo si dať: jedlá, po ktorých neboli ťažkosti ----------
  // Celé jedlá tak, ako boli zapísané (nie jednotlivé suroviny). Rátajú sa len dni, o ktorých vieme,
  // či boli ťažkosti (zapísané ťažkosti alebo „Deň bez ťažkostí“).
  const slotOf = ts => {
    const h = (ts - parseDay(dayOf(ts)).getTime()) / 3600e3;
    const s = MEAL_SLOTS.findIndex(([, a, b]) => h >= a && h < b);
    return s;
  };

  function safeMeals() {
    return memo('safeMeals', () => {
      const toH = meta.toH != null ? meta.toH : 6;
      const symTs = entries.filter(e => e.type === 'symptom').map(e => e.ts).sort((a, b) => a - b);
      const ix = dayIndex(), strict = Analysis.usesMarks(entries, days);
      const risk = riskTags();
      // je ťažkosť v okne (ts, ts + toH]? binárne vyhľadanie prvej ťažkosti po jedle
      const hitAfter = ts => {
        let lo = 0, hi = symTs.length;
        while (lo < hi) { const m = (lo + hi) >> 1; if (symTs[m] <= ts) lo = m + 1; else hi = m; }
        return lo < symTs.length && symTs[lo] <= ts + toH * 3600e3;
      };
      const M = new Map();
      for (const e of entries) {
        if (e.type !== 'food' || !e.desc || e.blind || e.blindTest || isCoffee(e)) continue;
        if (e.ts + toH * 3600e3 > Date.now()) continue;   // ešte sa čaká
        const d = dayOf(e.ts);
        if (strict && !ix.sev[d] && !(days[d] && days[d].noSymptoms)) continue;   // deň bez informácie o ťažkostiach
        const k = e.desc.trim().toLowerCase();
        let m = M.get(k);
        if (!m) { m = { desc: e.desc.trim(), ok: 0, bad: 0, last: 0, slots: [0, 0, 0], risky: false }; M.set(k, m); }
        if (hitAfter(e.ts)) m.bad++; else m.ok++;
        if (e.ts > m.last) { m.last = e.ts; m.desc = e.desc.trim(); }
        const s = slotOf(e.ts);
        if (s >= 0) m.slots[s]++;
        if (Analysis.mealTags(e).some(t => risk.includes(t))) m.risky = true;
      }
      return [...M.values()]
        .filter(m => !m.risky && ((m.ok >= 2 && !m.bad) || (m.ok >= 4 && m.bad / (m.ok + m.bad) <= 0.15)))
        .sort((a, b) => b.ok - a.ok || b.last - a.last);
    });
  }

  // Na obrazovke Dnes: návrh na najbližšie jedlo, ktoré ešte nie je zapísané
  function ideasHtml(d, list) {
    if (d !== todayStr()) return '';
    const nowH = (Date.now() - parseDay(d).getTime()) / 3600e3;
    const food = list.filter(e => e.type === 'food' && !isCoffee(e));
    const si = MEAL_SLOTS.findIndex(([, a, b]) => nowH < b && !food.some(e => {
      const x = (e.ts - parseDay(d).getTime()) / 3600e3;
      return x >= a && x < b;
    }));
    if (si < 0) return '';
    const picks = safeMeals().filter(m => m.slots[si] > 0).slice(0, 5);
    if (picks.length < 2) return '';
    const word = ['Na raňajky', 'Na obed', 'Na večeru'][si];
    return `<div class="card quick ideas"><h3>${word} ti sedelo</h3><div class="chips">` +
      picks.map(m => `<button type="button" class="chip" data-act="eat-idea" data-idea="${esc(m.desc)}">${esc(m.desc)} <span class="tiny">${m.ok}×</span></button>`).join('') +
      '</div><p class="tiny" style="margin:8px 0 0">Jedlá, po ktorých si nemala ťažkosti. Ťuknutím zapíšeš.</p></div>';
  }

  // ---------- Rýchle doplnenia na obrazovke Dnes ----------

  // 1) Po ťuknutí na číslo ťažkostí: druh jedným ťuknutím (bez neho ich nevidí vyhodnotenie podľa druhu)
  let quickSymId = null;
  function quickKindHtml() {
    const e = quickSymId && entries.find(x => x.id === quickSymId);
    if (!e || Date.now() - e.created > 15 * 60e3) { quickSymId = null; return ''; }
    const on = e.kinds || [];
    // dva riadky, dĺžky slov vyvážené tak, aby sa nič nezalamovalo; Hotovo v hlavičke
    const chip = k => `<button type="button" class="chip${on.includes(k) ? ' on' : ''}" data-act="qs-kind" data-v="${esc(k)}">${esc(k)}</button>`;
    return `<div class="qk"><div class="qk-top"><span class="qk-h">Aké? <span class="tiny">môžeš viac</span></span>` +
      `<button type="button" class="linkbtn qk-done" data-act="qs-done">Hotovo</button></div>` +
      KIND_ROWS.map(r => `<div class="qk-row">${r.filter(k => KINDS.includes(k)).map(chip).join('')}</div>`).join('') +
      `</div>`;
  }
  async function toggleQuickKind(k) {
    const e = entries.find(x => x.id === quickSymId);
    if (!e) return;
    const s = new Set(e.kinds || []);
    if (s.has(k)) s.delete(k); else s.add(k);
    e.kinds = KINDS.filter(x => s.has(x));
    e.desc = e.kinds.length ? e.kinds.join(', ') : 'ťažkosti';
    e.updated = Date.now();
    await DB.put('entries', e);
  }

  // 2) „Ako je teraz?“ – ako dlho ťažkosti trvali, jedným ťuknutím
  const DUR_MIN = { '5 min': 5, '15 min': 15, '30 min': 30, '1 h': 60, '2 h': 120, 'viac hodín': 240 };
  function durAskEntry() {
    const now = Date.now();
    const sym = entries.filter(e => e.type === 'symptom' && !e.duration && !e.durSkip && dayOf(e.ts) === todayStr()
      && now - e.ts >= 90 * 60e3 && now - e.ts <= 12 * 3600e3 && (!e.durAsk || now - e.durAsk >= 2 * 3600e3))
      .sort((a, b) => b.ts - a.ts);
    const e = sym[0];
    // ak po nich prišli ďalšie ťažkosti, otázka už nedáva zmysel
    if (!e || entries.some(x => x.type === 'symptom' && x.ts > e.ts)) return null;
    return e;
  }
  function durAskHtml() {
    const e = durAskEntry();
    if (!e) return '';
    const mins = (Date.now() - e.ts) / 60000;
    const opts = Object.keys(DUR_MIN).filter(k => DUR_MIN[k] <= mins && k !== 'viac hodín');
    return `<div class="banner nudge dur"><div><b>Ako je teraz?</b>Ťažkosti o ${fmtTime(e.ts)}${e.severity ? ' (' + esc(e.severity) + '/10)' : ''}. Ak prešli, ťukni, ako dlho trvali.</div>
      <div class="nudge-btns">${opts.map(k => `<button type="button" class="btn small" data-act="dur-set" data-id="${esc(e.id)}" data-v="${k}">${k}</button>`).join('')}
        <button type="button" class="btn small primary" data-act="dur-set" data-id="${esc(e.id)}" data-v="">Ešte trvá</button>
        <button type="button" class="btn small ghost" data-act="dur-skip" data-id="${esc(e.id)}" aria-label="Nepýtať sa">✕</button></div></div>`;
  }
  async function setDuration(id, v) {
    const e = entries.find(x => x.id === id);
    if (!e) return;
    if (v) e.duration = v;
    else if (Date.now() - e.ts >= 6 * 3600e3) e.duration = 'viac hodín';   // trvá dlho, ďalej sa nepýtať
    else e.durAsk = Date.now();   // opýta sa znova o 2 hodiny
    e.updated = Date.now();
    await DB.put('entries', e);
  }

  // 6) Stolica jedným ťuknutím; popis typov je vo formulári (odkaz pod číslami)
  function quickStoolHtml() {
    return `<div class="qz-part"><h3>Stolica</h3><div class="chips stoolrow">` +
      BRISTOL.map(([v], i) => `<button type="button" class="chip st-${i < 2 ? 'hard' : i < 4 ? 'ok' : 'loose'}" data-act="quick-stool" data-v="${v}" aria-label="${esc(lab(BRISTOL, v))}">${i + 1}</button>`).join('') +
      `</div><p class="st-legend">1–2 zápcha · 3–4 v poriadku · 5–7 riedka</p>
      <button type="button" class="linkbtn" data-act="stool-form">Čo znamenajú čísla? Otvoriť popis typov ›</button></div>`;
  }

  // 4) Jedlo zapísané len názvom (napr. „segedín“) sa oplatí rozpísať na suroviny
  function recipeAsk(e) {
    if (e.type !== 'food' || e.blind || e.blindTest || isCoffee(e) || aiOn()) return null;   // s AI sa rozpíše samo
    const desc = e.desc.trim(), k = desc.toLowerCase();
    if (/[,+]|\s(s|so|a|aj|na|z|zo|v|vo)\s/i.test(' ' + desc + ' ')) return null;   // už je rozpísané
    if (Analysis.recipeOf(desc).length || (meta.rcAsked || []).includes(k)) return null;
    const n = entries.filter(x => x.type === 'food' && (x.desc || '').trim().toLowerCase() === k).length;
    if (n < 3) return null;
    if (Analysis.detectTags(Analysis.expand(desc)).length && desc.split(/\s+/).length < 2) return null;   // napr. „banán“
    return desc;
  }
  async function offerRecipe(e) {
    const desc = recipeAsk(e);
    if (!desc) return;
    await setMeta('rcAsked', (meta.rcAsked || []).concat([desc.toLowerCase()]).slice(-200));
    toast(`„${desc}“ si zapísala už ${entries.filter(x => x.type === 'food' && x.desc.trim().toLowerCase() === desc.toLowerCase()).length}×. Rozpísať na suroviny?`, {
      label: 'Rozpísať', run: () => {
        openInfo('recipes');
        const n = $('#rc-name'), i = $('#rc-ing');
        if (n) n.value = desc;
        if (i) i.focus();
      },
    });
  }

  // 3) Posun medzi dňami potiahnutím prstom doľava a doprava
  let daySwipe = null;
  document.addEventListener('touchstart', ev => {
    daySwipe = null;
    if (currentView !== 'today' || openSheets.length || ev.touches.length !== 1) return;
    const t = ev.target;
    if (!t.closest || !t.closest('#view-today') || t.closest('.strip, .chips, input, textarea, .ribbon')) return;
    daySwipe = { x: ev.touches[0].clientX, y: ev.touches[0].clientY, t: Date.now() };
  }, { passive: true });
  document.addEventListener('touchend', ev => {
    const s = daySwipe;
    daySwipe = null;
    if (!s || !ev.changedTouches.length) return;
    const dx = ev.changedTouches[0].clientX - s.x, dy = ev.changedTouches[0].clientY - s.y;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8 || Date.now() - s.t > 700) return;
    const p = parseDay(selDay);
    const next = dateStr(new Date(p.getFullYear(), p.getMonth(), p.getDate() + (dx < 0 ? 1 : -1), 12).getTime());
    if (next > todayStr()) return;
    todayExpanded = false;
    goDay(next);
  }, { passive: true });

  // ---------- Rozpis jedla na suroviny cez AI (Claude) ----------
  // Do AI ide IBA text jedla (napr. „segedín s knedľou“). Žiadne ťažkosti, stolica, lieky ani dátumy.
  // Výsledok sa uloží do „Moje jedlá“, takže každé jedlo ide do AI len raz a potom to funguje aj bez internetu.
  // Apka nemá server, preto sa volá priamo z telefónu s vlastným API kľúčom (uložený len v tomto telefóne, nie v zálohe).
  const AI_MODEL = 'claude-opus-5-5';
  const AI_BATCH = 40;          // jedál v jednej požiadavke
  const AI_MAX_RUN = 160;       // najviac jedál naraz (pri zapnutí sa rozpíše aj história)
  const aiOn = () => !!(meta.aiOn && meta.aiKey);
  const aiSeen = () => meta.aiSeen || [];
  const aiKeyOf = d => String(d || '').trim().toLowerCase().replace(/\s+/g, ' ');

  const AI_SYSTEM = `Rozpisuješ jedlá zo slovenského denníka jedla a trávenia na suroviny. Denník hľadá potravinové intolerancie (mliečne, lepok, cibuľa a cesnak, strukoviny, fruktóza, histamín a pod.), preto sú dôležité aj skryté suroviny: smotana, maslo, mlieko, syr, múka, strúhanka, droždie, vajce, cibuľa, cesnak, med, ocot.
Pre každé zložené jedlo v texte vráť:
- name: názov jedla presne tak, ako je napísaný v texte (malými písmenami, rovnaké tvary slov, súvislá časť textu),
- ingredients: 3 až 10 typických surovín bežného slovenského receptu, v základnom tvare po slovensky (napr. „bravčové mäso“, „kyslá kapusta“, „smotana“, „cibuľa“, „hladká múka“).
Jeden riadok môže obsahovať viac jedál (napr. „segedín s knedľou“ → „segedín“ a „knedľa“). Vynechaj nápoje a veci, ktoré sú samé osebe jednou surovinou (jablko, rožok, jogurt). Ak jedlo nepoznáš, vynechaj ho. Ak je pri surovine v texte uvedený variant (bezlaktózová smotana, bezlepková múka, kváskový chlieb), zachovaj ho. Nič nevymýšľaj navyše.`;

  const AI_SCHEMA = {
    type: 'object',
    properties: {
      dishes: {
        type: 'array',
        items: {
          type: 'object',
          properties: { name: { type: 'string' }, ingredients: { type: 'array', items: { type: 'string' } } },
          required: ['name', 'ingredients'],
          additionalProperties: false,
        },
      },
    },
    required: ['dishes'],
    additionalProperties: false,
  };

  class AiError extends Error {
    constructor(msg, kind) { super(msg); this.kind = kind; }
  }

  // Jedno volanie API: zoznam textov jedál → [{name, ingredients[]}]
  async function aiAsk(lines, key) {
    let res;
    try {
      res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2026-10-21',
          'anthropic-dangerous-direct-browser-access': 'true',
          'anthropic-beta': 'server-side-fallback-2026-07-01',
        },
        body: JSON.stringify({
          model: AI_MODEL,
          max_tokens: 8000,
          output_config: { effort: 'low', format: { type: 'json_schema', schema: AI_SCHEMA } },
          fallbacks: 'default',
          system: AI_SYSTEM,
          messages: [{ role: 'user', content: 'Jedlá (jedno na riadok):\n' + lines.join('\n') }],
        }),
      });
    } catch (ex) {
      throw new AiError('Nedá sa spojiť s AI. Skontroluj internet.', 'net');
    }
    let data = null;
    try { data = await res.json(); } catch (ex) { /* prázdna odpoveď */ }
    if (!res.ok) {
      const msg = (data && data.error && data.error.message) || '';
      if (res.status === 401 || res.status === 403) throw new AiError('API kľúč nefunguje. Skontroluj, či je celý a platný.', 'key');
      if (/credit|balance|billing/i.test(msg)) throw new AiError('Na účte Anthropic nie je kredit. Dobi ho v platform.claude.com, časť Billing.', 'key');
      if (res.status === 429 || res.status >= 500) throw new AiError('AI je teraz zaneprázdnená. Skúsi sa to neskôr.', 'busy');
      throw new AiError('AI odmietla požiadavku (' + res.status + (msg ? ': ' + msg : '') + ').', 'other');
    }
    // odmietnutá, useknutá alebo nečitateľná odpoveď nie je „jedlo nemá suroviny“
    if (!data || data.stop_reason !== 'end_turn') throw new AiError('AI nevrátila použiteľnú odpoveď. Skúsi sa to neskôr.', 'bad');
    const txt = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    try {
      const out = JSON.parse(txt);
      if (Array.isArray(out.dishes)) return out.dishes;
    } catch (ex) { /* nižšie */ }
    throw new AiError('AI nevrátila použiteľnú odpoveď. Skúsi sa to neskôr.', 'bad');
  }

  // Pri nečitateľnej odpovedi sa dávka rozdelí na polovice, aby jedno jedlo nepokazilo ostatné.
  // Vráti { dishes, failed }: failed sú jedlá, na ktoré odpoveď neprišla.
  async function aiAskSafe(lines, key) {
    try {
      return { dishes: await aiAsk(lines, key), failed: [] };
    } catch (ex) {
      if (ex.kind !== 'bad') throw ex;
      if (lines.length === 1) return { dishes: [], failed: lines };
      const m = Math.ceil(lines.length / 2);
      const a = await aiAskSafe(lines.slice(0, m), key), b = await aiAskSafe(lines.slice(m), key);
      return { dishes: a.dishes.concat(b.dishes), failed: a.failed.concat(b.failed) };
    }
  }

  // Ktoré jedlo má zmysel poslať: nie je rozpísané v Moje jedlá, ešte nebolo v AI, nie je to jedna jasná surovina
  function aiCandidate(desc) {
    const d = String(desc || '').trim();
    if (d.length < 3) return false;
    if (aiSeen().includes(aiKeyOf(d))) return false;
    if (Analysis.recipeOf(d).length) return false;
    const words = d.split(/\s+/).filter(Boolean);
    if (words.length < 2 && Analysis.detectTags(d).length) return false;   // napr. „banán“, „jogurt“
    return true;
  }

  // Uloží len jedlá, ktoré niečo prezradia: suroviny majú skupinu, ktorú samotný názov nemá
  function aiUseful(name, ingredients) {
    const own = new Set(Analysis.detectTags(name));
    return Analysis.detectTags(ingredients.join(', ')).some(t => !own.has(t));
  }

  let aiBusy = false;
  async function aiRun(descs, opt) {
    opt = opt || {};
    if (!aiOn() || aiBusy || !descs.length) return { added: [], error: null };
    if (navigator.onLine === false) return { added: [], error: null };
    aiBusy = true;
    const added = [];
    let error = null;
    try {
      for (let i = 0; i < descs.length; i += AI_BATCH) {
        const batch = descs.slice(i, i + AI_BATCH);
        let dishes, failed;
        try {
          ({ dishes, failed } = await aiAskSafe(batch, meta.aiKey));
        } catch (ex) {
          error = ex;
          break;
        }
        const texts = batch.map(d => Analysis.norm(d.toLowerCase()));
        const list = recipes().slice();
        for (const x of dishes) {
          const name = String(x.name || '').trim().toLowerCase();
          const ing = (x.ingredients || []).map(s => String(s).trim().toLowerCase()).filter(Boolean).slice(0, 12);
          if (name.length < 3 || !ing.length) continue;
          const n = Analysis.norm(name);
          if (!texts.some(t => t.includes(n))) continue;   // názov musí byť naozaj v texte, inak by sa nikdy nespároval
          if (list.some(r => Analysis.norm(r.name.toLowerCase()) === n)) continue;
          if (!aiUseful(name, ing)) continue;
          const r = { name, ingredients: ing.join(', '), ai: true };
          list.push(r);
          added.push(r);
        }
        await setMeta('recipes', list);
        // neúspešné jedlo sa skúsi pri ďalších spusteniach, najviac trikrát (aby zbytočne nemíňalo kredit)
        const tries = Object.assign({}, meta.aiFail);
        const later = new Set();
        for (const k of failed.map(aiKeyOf)) {
          tries[k] = (tries[k] || 0) + 1;
          if (tries[k] < 3) later.add(k); else delete tries[k];
        }
        await setMeta('aiFail', tries);
        await setMeta('aiSeen', aiSeen().concat(batch.map(aiKeyOf).filter(k => !later.has(k))).slice(-3000));
        Analysis.setRecipes(recipes());
      }
    } finally {
      aiBusy = false;
    }
    if (error && error.kind === 'key') await setMeta('aiErr', error.message);
    else if (!error) await setMeta('aiErr', '');
    if (added.length && !opt.quiet) render();
    return { added, error };
  }

  // Nerozpísané jedlá z denníka, najčastejšie ako prvé
  function aiPending(limit) {
    const cnt = new Map();
    for (const e of entries) {
      if (e.type !== 'food' || e.blind || e.blindTest || isCoffee(e)) continue;
      const d = String(e.desc || '').trim();
      const k = aiKeyOf(d);
      if (!cnt.has(k)) { if (!aiCandidate(d)) continue; cnt.set(k, { d, n: 0 }); }
      cnt.get(k).n++;
    }
    return [...cnt.values()].sort((a, b) => b.n - a.n).slice(0, limit || AI_MAX_RUN).map(x => x.d);
  }

  // Po uložení jedla: rozpíše ho na pozadí a povie, čo našla
  async function aiAfterSave(e) {
    if (!aiOn() || e.type !== 'food' || e.blind || e.blindTest || isCoffee(e) || !aiCandidate(e.desc)) return;
    const { added, error } = await aiRun([e.desc.trim()]);
    if (added.length) {
      toast(added.map(r => cap(r.name) + ': ' + r.ingredients).join(' · '), { label: 'Upraviť', run: () => openInfo('recipes') });
    } else if (error && error.kind === 'key') {
      toast(error.message, { label: 'Nastaviť', run: () => openAi() });
    }
  }

  // Pri spustení apky doplní jedlá, ktoré sa nerozpísali (napr. bez internetu)
  function aiCatchUp() {
    if (!aiOn() || meta.aiErr) return;
    const list = aiPending();
    if (list.length) aiRun(list, { quiet: false }).catch(() => {});
  }

  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

  function openAi(note) {
    const nAi = recipes().filter(r => r.ai).length;
    const pending = meta.aiKey ? aiPending().length : 0;
    const has = !!meta.aiKey;
    const body = grp('', `<p class="small muted" style="margin:0">AI (Claude od firmy Anthropic) rozpíše jedlo na suroviny, aj tie skryté. Napríklad „segedín“ na bravčové mäso, kyslú kapustu, smotanu a cibuľu. Vyhodnotenie potom vidí aj mlieko či cibuľu v hotových jedlách.</p>`) +
      grp('Čo sa posiela', `<p class="small muted" style="margin:0"><b>Iba text jedla</b>, napríklad „segedín s knedľou“. Nikdy nie ťažkosti, stolica, lieky ani dátumy. Každé jedlo sa pošle len raz, potom sa pamätá v „Moje jedlá“ a dá sa tam upraviť alebo zmazať.</p>`) +
      grp('API kľúč', `<input type="password" id="ai-key" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${has ? 'Kľúč je uložený (••••' + esc(meta.aiKey.slice(-4)) + ')' : 'sk-ant-…'}">
        <p class="tiny" style="margin:8px 0 0">Kľúč ostáva len v tomto telefóne a nie je v zálohe.</p>
        ${sw('ai-on', 'Rozpisovať jedlá automaticky', meta.aiOn !== false)}
        <button type="button" class="btn block" style="margin-top:10px" data-act="ai-save">Uložiť a vyskúšať</button>
        ${has ? `<button type="button" class="btn ghost block" style="margin-top:8px" data-act="ai-del">Zmazať kľúč</button>` : ''}
        ${note ? `<p class="small" style="margin:10px 0 0">${note}</p>` : ''}
        ${meta.aiErr ? `<p class="small" style="margin:10px 0 0;color:var(--danger)">${esc(meta.aiErr)}</p>` : ''}`) +
      (has ? grp('Stav', `<p class="small muted" style="margin:0">Rozpísaných jedál cez AI: <b>${nAi}</b>${pending ? `<br>Čaká na rozpísanie: <b>${pending}</b>` : ''}</p>
        ${pending && aiOn() ? `<button type="button" class="btn block" style="margin-top:10px" data-act="ai-run">Rozpísať teraz</button>` : ''}`) : '') +
      grp('Ako získať kľúč', `<ol class="steps small"><li>Otvor <b>platform.claude.com</b> a prihlás sa (môže to byť rovnaký e-mail ako do Claude).</li>
        <li>V časti <b>Billing</b> si dobi kredit, stačí najmenšia suma. Predplatné Claude Pro ho neobsahuje, Max áno.</li>
        <li>V časti <b>API keys</b> ťukni na <b>Create key</b> a kľúč skopíruj.</li><li>Vlož ho sem a ťukni na Uložiť a vyskúšať.</li></ol>
        <p class="tiny" style="margin:8px 0 0">Jedno jedlo stojí zhruba pol centa. Pri bežnom používaní to vychádza na jednotky eur ročne. Firma Anthropic údaje z API nepoužíva na trénovanie.</p>`);
    $('#mini-sheet').innerHTML = `<div class="sheet-head"><h2>Rozpis jedál cez AI</h2><button type="button" class="x" data-act="mini-close" aria-label="Zavrieť">✕</button></div>${body}
      <div class="savebar"><button type="button" class="btn primary" data-act="mini-close">Hotovo</button></div>`;
    if (!openSheets.includes('mini-sheet')) openSheet('mini-sheet');
  }

  async function aiSave(btn) {
    const k = ($('#ai-key').value || '').trim();
    const on = $('#ai-on').checked;
    if (k) {
      if (!/^sk-ant-/.test(k)) { toast('Kľúč začína na sk-ant-'); return; }
      await setMeta('aiKey', k);
    }
    await setMeta('aiOn', on);
    if (!meta.aiKey) { toast('Vlož API kľúč'); return; }
    if (btn) { btn.disabled = true; btn.textContent = 'Skúšam…'; }
    try {
      const dishes = await aiAsk(['segedín s knedľou'], meta.aiKey);
      await setMeta('aiErr', '');
      const s = dishes.find(d => /seged/.test(d.name)) || dishes[0];
      openAi(s ? '✓ Funguje. Skúška: <b>' + esc(cap(s.name)) + '</b> = ' + esc(s.ingredients.join(', ')) : '✓ Spojenie funguje.');
      if (on) aiCatchUp();
    } catch (ex) {
      await setMeta('aiErr', ex.message);
      openAi();
    }
  }
  // ---------- „Môžem si to dať?“: čo o jedle vie denník ešte pred zjedením ----------
  let ck = null;          // { desc, portion, place, product }
  let scanFor = 'entry';  // komu patrí naskenovaný výrobok: 'entry' = zápis, 'check' = táto kontrola

  let ckTimer = 0;        // pri písaní sa prepočíta až po krátkej pauze

  const CK_TXT = {
    bad: ['Radšej nie', 'x', 'strong'], care: ['Opatrne', 'warn', 'sus'],
    ok: ['Doteraz ti sedelo', 'check', 'good'], new: ['Zatiaľ neviem', 'q', 'none'],
  };

  // skupiny, ktoré pri tomto jedle naposledy ručne pridala alebo vypla, platia aj tu
  function checkSource() {
    const d = ck.desc.trim().toLowerCase();
    return entries.filter(e => e.type === 'food' && !e.blind && (e.desc || '').trim().toLowerCase() === d).sort((a, b) => b.ts - a.ts)[0] || null;
  }
  function checkQuery() {
    const src = checkSource(), p = ck.product;
    const own = p ? (p.desc ? Analysis.manualTags({ desc: p.desc, tags: p.tags, tv: p.tv, product: p }) : p.tags || []) : [];
    const tags = new Set((src ? Analysis.manualTags(src) : []).concat(own));
    return { desc: ck.desc, tags: [...tags], tv: 2, noTags: ((src && src.noTags) || []).filter(t => !own.includes(t)),
      place: ck.place, portion: ck.portion };
  }

  function lastText(l) {
    const dh = fmtDayHead(dayOf(l.ts)), day = dh.charAt(0).toLowerCase() + dh.slice(1) + (l.enzyme ? ', s enzýmom' : '');
    if (l.sym) {
      const h = (l.sym.ts - l.ts) / 3600e3;
      return `Naposledy (${day}): o ${h < 1 ? Math.max(1, Math.round(h * 60)) + ' min' : Math.round(h) + ' h'} ${esc(l.sym.desc || 'ťažkosti')}${l.sym.severity ? ' ' + l.sym.severity + '/10' : ''}.`;
    }
    return `Naposledy (${day}): ${!l.ripe ? 'ešte sa čaká, či prídu ťažkosti' : l.sure ? 'bez ťažkostí' : 'o ťažkostiach v ten deň nič nie je zapísané'}.`;
  }

  function checkResultHtml() {
    if (ck.desc.trim().length < 3) return '<p class="small muted ck-wait">Napíš jedlo alebo naskenuj obal. Odpoveď sa ukáže hneď.</p>';
    const lim = ck.lim, ts = meta.test;
    const r = Analysis.foodCheck(checkQuery(), entries, days, {
      risk: riskTags(), findings: findings(), suspects: ck.sus, label: tagLabel,
      limitG: lim ? lim.from : 0, testTag: ts && ts.tag, toH: meta.toH != null ? meta.toH : 6,
    });
    const isRisk = s => s.id.startsWith('tag:') && r.risk.includes(s.id.slice(4));
    const why = [], add = (cls, t) => why.push(`<li class="${cls}">${t}</li>`);
    const names = l => l.map(t => esc(tagLabel(t))).join(', ');
    r.found.forEach(f => add(f.status === 'ok' ? 'good' : 'bad', `Tvoje zistenie: <b>${esc(f.text)}</b> ${FND_TXT[f.status]}.${f.note ? ' ' + esc(f.note) : ''}`));
    if (r.risk.length) add('bad', `Pravdepodobne obsahuje tvoje intolerancie: <b>${names(r.risk)}</b>.${r.sus.some(isRisk) ? ' Podozrenie na to je aj v denníku.' : ''}`);
    if (r.onTest) add('bad', `Toto máš počas testu vynechať: <b>${esc(ts.what)}</b>.`);
    if (r.tags.includes('mliecne')) {
      if (r.g == null) add('', 'Koľko je v tom laktózy, sa z názvu nedá odhadnúť.');
      else if (r.g >= 0.1) add(r.overLimit ? 'bad' : '', `Laktóza: asi <b>${r.g < 3 ? num1(r.g) : Math.round(r.g)}\u00a0g</b>.${r.overLimit ? ` Ťažkostí ti pribúda od ${num1(lim.from)}\u00a0g.` : ''}`);
    }
    // samotné jedlo má nižšie presné čísla, intolerancia je spomenutá vyššie
    r.sus.filter(s => !isRisk(s) && !(r.same.n && !s.id.includes(':'))).slice(0, 2)
      .forEach(s => add('bad', `<b>${esc(s.name)}</b>: ${VERDICT_TXT[s.verdict].toLowerCase()} podľa denníka.`));
    const h = (x, what) => `${what} ${x.n}×, ťažkosti prišli ${x.hit ? x.hit + '×' : 'ani raz'}.`;
    if (r.same.n) add(r.same.hit ? 'bad' : 'good', h(r.same, 'Toto isté si jedla'));
    if (r.same.last) add('', lastText(r.same.last));
    if (r.within.n && !r.goodSame) add('', h(r.within, 'Spolu s iným jedlom to bolo'));
    if (!r.same.last && !r.within.n) add('', 'V denníku to ešte nemáš.');
    const tr = ((ck.product && ck.product.traces) || []);
    if (tr.length) add('', `Na obale: môže obsahovať stopy (${esc(tr.join(', '))}).`);
    if (!r.risk.length) {
      add('', riskTags().length ? 'Z názvu nevidno nič z tvojich intolerancií. Zloženie si aj tak over, denník ho nemusí poznať celé.'
        : 'Intolerancie nemáš nastavené. Pridáš ich v Nastaveniach.');
    }
    const [txt, ico, cls] = CK_TXT[r.level];
    let out = `<div class="ck-res ck-${r.level}"><p class="verdict v-${cls}">${ic(ico)} ${txt}</p><ul class="why">${why.join('')}</ul></div>`;
    if (r.level === 'bad' || r.level === 'care') {
      const nowH = (Date.now() - parseDay(todayStr()).getTime()) / 3600e3;
      const si = MEAL_SLOTS.findIndex(([, a, b]) => nowH < b), d = ck.desc.trim().toLowerCase();
      const alt = safeMeals().filter(m => (si < 0 || m.slots[si] > 0) && m.desc.toLowerCase() !== d).slice(0, 3);
      if (alt.length) out += grp('Toto ti sedelo', '<div class="chips">' + alt.map(m => `<button type="button" class="chip" data-act="eat-idea" data-idea="${esc(m.desc)}">${esc(m.desc)} <span class="tiny">${m.ok}×</span></button>`).join('') +
        '</div><p class="tiny" style="margin:8px 0 0">Ťuknutím zapíšeš.</p>');
    }
    return out;
  }

  function refreshCheck() {
    const el = $('#ck-out');
    if (!el || !ck) return;
    el.innerHTML = checkResultHtml();
    $('#ck-log').disabled = !ck.desc.trim();
  }

  function renderCheck() {
    const chips = (f, list) => `<div class="chips seg">${list.map(([v, l]) => `<button type="button" class="chip${ck[f] === v ? ' on' : ''}" data-act="ck-set" data-f="${f}" data-v="${v}">${l}</button>`).join('')}</div>`;
    $('#check-sheet').innerHTML = `<div class="sheet-head"><h2>Môžem si to dať?</h2><button type="button" class="x" data-act="ck-close" aria-label="Zavrieť">✕</button></div>` +
      grp('', `<div class="desc-row"><input type="text" id="ck-desc" class="big" value="${esc(ck.desc)}" placeholder="napr. pizza, kapučíno" autocomplete="off" enterkeyhint="done" aria-label="Čo si chceš dať">
        <button type="button" class="star" data-act="ck-scan" aria-label="Skenovať čiarový kód">${ic('scan')}</button></div>`) +
      grp('Koľko?', chips('portion', PORTION)) +
      // miesto rozhoduje, len keď doma používa iné suroviny ako inde (napr. bezlaktózové mlieko)
      ((meta.home || []).length ? grp('Odkiaľ?', chips('place', [['doma', 'z domu'], ['restauracia', 'inde']])) : '') +
      `<div id="ck-out" aria-live="polite"></div>
      <p class="tiny" style="margin:0 4px 12px">Vychádza len z názvu jedla a tvojich zápisov. Pri alergii rozhoduje zloženie na obale a lekár.</p>
      <div class="savebar"><button type="button" class="btn primary" id="ck-log" data-act="ck-log">Dám si to, zapísať</button></div>`;
    refreshCheck();
  }

  function openCheck() {
    ck = { desc: '', portion: 'normalna', place: 'doma', product: null };
    // stačí vypočítať raz pri otvorení, pri písaní sa už nemení
    ck.sus = computeSuspects();
    ck.lim = memo('lact', () => Analysis.lactoseStats(entries, days, {})).limit;
    renderCheck();
    openSheet('check-sheet');
    const i = $('#ck-desc');
    if (i) i.focus({ preventScroll: true });
  }

  // výrobok zo skenera; null = databáza ho nepozná
  function checkProduct(p, code) {
    closeSheet('scan-sheet');
    if (!openSheets.includes('check-sheet')) return;
    ck.product = p || { code };
    ck.place = 'restauracia';   // balený výrobok: domáce náhrady preň neplatia
    if (p) ck.desc = productName(p);
    renderCheck();
    if (!p) { toast('Výrobok v databáze nie je. Napíš jeho názov.'); $('#ck-desc').focus(); }
  }

  function logChecked() {
    const c = ck, src = checkSource(), p = c.product;
    if (!c.desc.trim()) return;
    const q = checkQuery();
    closeSheet('check-sheet');
    openEntry();
    Object.assign(draft, { desc: c.desc.trim(), tags: q.tags, noTags: q.noTags, portion: c.portion,
      place: p ? 'kupovane' : src && src.place ? src.place : (meta.home || []).length && c.place === 'doma' ? 'doma' : null });
    if (p) draft.product = productFields(p);
    renderForm();
  }

  function checkCardHtml() {
    return `<button type="button" class="card ck-open" data-act="check"><span class="fi sus">${ic('q')}</span><span><b>Môžem si to dať?</b><small>Over si jedlo skôr, než ho zješ</small></span><span class="chev">›</span></button>`;
  }
  // ---------- Skenovanie balených výrobkov ----------
  const products = () => meta.products || {};

  function productHtml() {
    const p = draft.product;
    if (!p) return '';
    const al = (p.allergens || []).concat((p.traces || []).map(x => 'stopy: ' + x));
    return `<section class="grp prod"><div class="prod-top"><span class="tbadge food">${ic('scan')}</span>
        <span><b>${esc(p.name || 'Naskenovaný výrobok')}</b><small>${esc([p.brand, p.quantity, p.code].filter(Boolean).join(' · '))}</small></span>
        <button type="button" class="x" data-act="prod-clear" aria-label="Odpojiť výrobok">✕</button></div>
      ${al.length ? '<span class="pills">' + al.map(x => `<span class="pill">${esc(x)}</span>`).join('') + '</span>' : ''}
      ${p.ingredients ? `<details class="more" style="margin:8px 0 0"><summary>Zloženie z obalu</summary><p class="small muted" style="margin:0">${esc(p.ingredients)}</p></details>`
        : '<p class="tiny" style="margin:8px 0 0">Zloženie v databáze nie je. Skupiny v časti Obsahovalo doplň ručne.</p>'}</section>`;
  }

  function scanBody(msg, retry) {
    return `<div class="sheet-head"><h2>Skenovať výrobok</h2><button type="button" class="x" data-act="scan-close" aria-label="Zavrieť">✕</button></div>
      <div class="scanbox" id="scan-box"></div>
      <p class="small" id="scan-msg" style="text-align:center;margin:10px 0 14px">${msg}</p>
      ${retry ? '<button type="button" class="btn block" data-act="scan-retry" style="margin-bottom:12px">Skenovať znova</button>' : ''}` +
      grp('Nejde to?', `<div class="desc-row"><input type="text" id="scan-code" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="číslo pod čiarovým kódom">
          <button type="button" class="btn small primary" data-act="scan-manual">Hľadať</button></div>
        <label class="btn small" style="margin-top:10px">Odfotiť kód<input type="file" id="scan-photo" accept="image/*" capture="environment" hidden></label>`);
  }

  function scanStart() {
    if (!window.Scan) { $('#scan-msg').textContent = 'Skener sa nenačítal. Zadaj číslo ručne.'; return; }
    Scan.start($('#scan-box'), {
      onCode: handleCode,
      onError: m => { const el = $('#scan-msg'); if (el) el.textContent = m; },
    });
  }

  function openScan() {
    $('#scan-sheet').innerHTML = scanBody('Namier kameru na čiarový kód a chvíľu ju drž pokojne.');
    openSheet('scan-sheet');
    scanStart();
  }

  function scanFail(msg) {
    if (!openSheets.includes('scan-sheet')) return;
    $('#scan-sheet').innerHTML = scanBody(esc(msg), true);
  }

  async function handleCode(code) {
    const msg = $('#scan-msg');
    if (msg) msg.textContent = 'Hľadám výrobok ' + code + '…';
    const known = products()[code];
    if (known) { applyProduct(known, true); return; }
    const r = window.Scan ? await Scan.lookup(code) : { status: 'error', reason: 'network' };
    if (!openSheets.includes('scan-sheet')) return;   // medzitým zavreté
    if (r.status === 'found') { applyProduct(r.product, false); return; }
    if (r.status === 'notfound') {
      if (scanFor === 'check') { checkProduct(null, code); return; }
      draft.product = { code };
      if (!draft.place) draft.place = 'kupovane';
      closeSheet('scan-sheet');
      renderForm();
      toast('Výrobok v databáze nie je. Napíš názov, nabudúce ho už spoznám.');
      const inp = $('#f-desc');
      if (inp) inp.focus();
      return;
    }
    scanFail(r.reason === 'offline' ? 'Si bez internetu a tento výrobok ešte nepoznám. Zapíš ho ručne.'
      : r.reason === 'timeout' ? 'Databáza neodpovedá. Skús to o chvíľu znova.'
        : 'Výrobok sa nepodarilo vyhľadať. Skús to znova.');
  }

  const productName = p => (p.desc || [p.brand, p.name].filter((x, i, a) => x && !(i === 0 && a[1] && a[1].toLowerCase().includes(x.toLowerCase()))).join(' ')).trim();
  const productFields = p => ({ code: p.code, name: p.name || '', brand: p.brand || '', quantity: p.quantity || '',
    ingredients: p.ingredients || '', allergens: p.allergens || [], traces: p.traces || [] });

  function applyProduct(p, fromCache) {
    if (scanFor === 'check') { checkProduct(p); return; }
    const name = productName(p);
    if (name) draft.desc = name;
    const tags = new Set(draft.tags);
    // výrobok zapamätaný staršou verziou: skupiny len z názvu sa rozpoznajú nanovo
    const own = p.desc ? Analysis.manualTags({ desc: p.desc, tags: p.tags, tv: p.tv, product: p }) : p.tags || [];
    own.forEach(t => { if (TAGS.some(x => x[0] === t)) tags.add(t); });
    draft.tags = [...tags];
    draft.noTags = draft.noTags.filter(t => !tags.has(t));
    draft.product = productFields(p);
    if (!draft.place) draft.place = 'kupovane';
    closeSheet('scan-sheet');
    renderForm();
    toast(fromCache ? 'Známy výrobok, vyplnené' : 'Výrobok nájdený, vyplnené');
  }

  // Po uložení si výrobok zapamätáme aj s názvom a skupinami, ako ich používateľka nechala
  async function rememberProduct(e) {
    const p = e.product;
    if (!p || !p.code) return;
    const all = Object.assign({}, products());
    all[p.code] = Object.assign({}, p, { desc: e.desc, tags: e.tags || [], tv: 2 });
    await setMeta('products', all);
  }

  function isFav(desc) { const d = desc.trim().toLowerCase(); return !!d && favorites().some(f => f.desc.toLowerCase() === d); }
  function favBtnText() { return isFav(draft.desc) ? '★' : '☆'; }

  // Ukáže len rozpoznané, zvolené a rizikové skupiny; ostatné po ťuknutí na „ďalšie“
  function tagChips() {
    const eff = effectiveTags(), auto = autoTags(), risk = riskTags();
    const shown = TAGS.filter(([v]) => draft.tagsAll || eff.includes(v) || risk.includes(v));
    return '<div class="chips" id="tag-chips">' + shown.map(([v, e, tt]) => {
      const on = eff.includes(v);
      const isAuto = on && auto.includes(v) && !draft.tags.includes(v);
      return `<button type="button" class="chip${on ? ' on' : ''}${risk.includes(v) ? ' risk' : ''}" data-tag="${v}">${esc(tt)}${isAuto ? ' ✦' : ''}</button>`;
    }).join('') + (draft.tagsAll ? '' : '<button type="button" class="chip add" data-act="tags-all">＋ ďalšie</button>') + '</div>';
  }

  function riskWarnHtml() {
    const eff = effectiveTags();
    const r = eff.filter(t => riskTags().includes(t));
    let h = r.length ? `<div class="risk-warn">${ic('warn')} Pozor, pravdepodobne obsahuje: <b>${r.map(t => esc(tagLabel(t))).join(', ')}</b></div>` : '';
    const ts = meta.test;
    if (ts && ts.tag && eff.includes(ts.tag)) h += `<div class="risk-warn">Toto máš počas testu vynechať: <b>${esc(ts.what)}</b></div>`;
    return h;
  }

  // ak je popis jedno z Mojich jedál, ukáže jeho suroviny
  function recipeHint() {
    const r = Analysis.recipeOf(draft.desc);
    return r.length ? 'Z Mojich jedál: <b>' + esc(r.map(x => x.ing).join(', ')) + '</b>' : '';
  }
  // odhad laktózy podľa popisu, porcie a množstva
  function lactoseHint() {
    const g = Analysis.lactoseOf({ desc: draft.desc, tags: draft.tags, noTags: draft.noTags, tv: 2, place: draft.place, portion: draft.portion, amount: draft.amount });
    return g >= 0.5 ? `Laktóza: asi <b>${g < 3 ? num1(g) : Math.round(g)} g</b>` : '';
  }

  // Laktáza / enzým má zmysel len pri jedle s mliečnym alebo s mojou intoleranciou
  function enzymeHtml() {
    const eff = effectiveTags(), risk = riskTags();
    const show = draft.enzyme || eff.includes('mliecne') || eff.some(t => risk.includes(t));
    return show ? sw('f-enzyme', 'Užila som laktázu / enzým', draft.enzyme) : '';
  }
  // čo je v zbalených Podrobnostiach, vidno aj bez otvorenia
  function detSummary() {
    const p = effectiveTags().map(tagLabel).slice(0, 3);
    if (draft.place && draft.place !== 'doma') p.push(lab(PLACES_SHORT, draft.place));
    if (draft.rushed) p.push('v zhone');
    return esc(p.join(', '));
  }

  function refreshLactose() { const l = $('#lac-hint'); if (l) l.innerHTML = lactoseHint(); }
  function refreshFoodExtras() {
    if (draft.type !== 'food') return;
    const tc = $('#tag-chips');
    if (tc) tc.outerHTML = tagChips();
    const ew = $('#enz-wrap');
    if (ew && !$('#f-enzyme:focus')) ew.innerHTML = enzymeHtml();
    const ds = $('#fdet-sum');
    if (ds) ds.innerHTML = detSummary();
    const rw = $('#risk-warn');
    if (rw) rw.innerHTML = riskWarnHtml();
    const rh = $('#rc-hint');
    if (rh) rh.innerHTML = recipeHint();
    refreshLactose();
    const fb = $('#fav-btn');
    if (fb) { fb.textContent = favBtnText(); fb.classList.toggle('on', isFav(draft.desc)); }
  }

  async function toggleFav() {
    const d = draft.desc.trim();
    if (!d) { toast('Najprv napíš, čo to bolo'); return; }
    let list = favorites().slice();
    if (isFav(d)) {
      list = list.filter(f => f.desc.toLowerCase() !== d.toLowerCase());
      toast('Odobraté z obľúbených');
    } else {
      list.unshift({ desc: d, tv: 2, tags: draft.tags.slice(), noTags: draft.noTags.slice(), place: draft.place, portion: draft.portion });
      toast('Uložené medzi obľúbené ');
    }
    await setMeta('favorites', list.slice(0, 20));
    refreshFoodExtras();
  }

  // Pri rýchlom výbere prenesie aj skupiny a miesto z predchádzajúceho záznamu
  function applyQuick(desc, src) {
    const cur = draft.desc.trim();
    const append = draft.type === 'food' && cur && !cur.toLowerCase().includes(desc.toLowerCase());
    draft.desc = append ? cur + ', ' + desc : desc;
    if (draft.type === 'food' && src) {
      const tags = new Set(append ? draft.tags : []);
      Analysis.manualTags(src).forEach(t => tags.add(t));
      draft.tags = [...tags];
      draft.noTags = append ? draft.noTags.concat(src.noTags || []) : (src.noTags || []).slice();
      if (src.place && (!append || !draft.place)) { draft.place = src.place; const g = $('.chips[data-field="place"]'); if (g) refreshGroup(g, draft.place); }
      if (src.product && !append) draft.product = src.product;
      if (src.portion && !append) { draft.portion = src.portion; const g = $('.chips[data-field="portion"]'); if (g) refreshGroup(g, draft.portion); }
    }
    const inp = $('#f-desc');
    if (inp) { inp.value = draft.desc; inp.classList.remove('invalid'); growDesc(); }
    refreshFoodExtras();
  }

  function timeField() {
    if (!draft.tsTouched && !editingId) draft.ts = Date.now();
    const custom = !!(editingId || draft.tsCustom);
    const chip = (m, l) => `<button type="button" class="chip${!custom && draft.tsOff === m ? ' on' : ''}" data-time="${m}">${l}</button>`;
    return grp('Kedy?', `<div class="time-row">${chip(0, 'teraz')}${chip(30, '−30 min')}${chip(60, '−1 h')}${chip(120, '−2 h')}</div>
      <div class="dt-row">
        <label>Iný dátum<input type="date" id="f-date" value="${dateStr(draft.ts)}" max="${dateStr(Date.now())}"></label>
        <label>Iný čas<input type="time" id="f-time" value="${fmtTime(draft.ts)}"></label>
      </div>`);
  }

  // Pole s názvom jedla rastie podľa dĺžky textu
  // Rýchle voľby, ktoré už sú v popise, sú označené
  function descParts() { return draft.desc.split(/\s*,\s*/).map(x => x.trim().toLowerCase()).filter(Boolean); }
  function markQuick() {
    const parts = descParts();
    $$('.chips.quick .chip[data-q]').forEach(c => c.classList.toggle('on', parts.includes(c.dataset.q.toLowerCase())));
    $$('.chips.quick .chip[data-fav]').forEach(c => {
      const f = favorites()[Number(c.dataset.fav)];
      c.classList.toggle('on', !!f && parts.includes(f.desc.trim().toLowerCase()));
    });
  }
  // Ak je položka už v popise, odoberie ju a vráti true
  function quickOff(val) {
    const parts = draft.desc.split(/\s*,\s*/).map(x => x.trim()).filter(Boolean);
    const i = parts.findIndex(x => x.toLowerCase() === val.trim().toLowerCase());
    if (i < 0) return false;
    parts.splice(i, 1);
    draft.desc = parts.join(', ');
    const inp = $('#f-desc');
    if (inp) inp.value = draft.desc;
    growDesc();
    refreshFoodExtras();
    return true;
  }

  function growDesc() {
    markQuick();
    const t = document.getElementById('f-desc');
    if (!t) return;
    t.style.height = 'auto';
    t.style.height = t.scrollHeight + 'px';
  }

  function setTimeInputs() {
    const d = $('#f-date'), t = $('#f-time');
    if (d) d.value = dateStr(draft.ts);
    if (t) t.value = fmtTime(draft.ts);
  }

  function moreBlock() {
    const open = draft.stress != null || draft.mood != null || draft.note;
    return `<details class="grp more"${open ? ' open' : ''}><summary>Stres, nálada, poznámka</summary>` +
      field('Stres teraz', chipGroup('stress', [1, 2, 3, 4, 5].map(n => [n, String(n)]), { kind: 'num', cls: 'scale s5' }) +
        '<div class="scale-ends"><span>pokoj</span><span>veľký stres</span></div>') +
      field('Nálada', chipGroup('mood', MOODS, { kind: 'num', cls: 'scale s5 emoji' })) +
      `<div class="field" style="margin:0"><span class="label">Poznámka</span><textarea id="f-note" placeholder="napr. jedla som neskoro, cestovanie…">${esc(draft.note)}</textarea></div>` +
      '</details>';
  }

  const sevWord = n => n == null ? 'Ťukni na číslo: 1 je slabé, 10 neznesiteľné' : n + ' – ' + (n <= 3 ? 'slabé' : n <= 6 ? 'stredné' : n <= 8 ? 'silné' : 'neznesiteľné');

  // Úvodný krok: jedným ťuknutím zopakovať obľúbené alebo časté jedlo
  function againHtml() {
    const favs = favorites();
    const favSet = new Set(favs.map(f => f.desc.toLowerCase()));
    const q = quickFor('food').filter(t => !favSet.has(t.toLowerCase())).slice(0, 8);
    if (!favs.length && !q.length) return '';
    return `<h4 class="again-h">Zapísať znova</h4><div class="chips quick">` +
      favs.map((f, i) => `<button type="button" class="chip fav" data-af="${i}">★ ${esc(f.desc)}</button>`).join('') +
      q.map(t => `<button type="button" class="chip" data-aq="${esc(t)}">${esc(t)}</button>`).join('') + '</div>';
  }

  function renderForm() {
    const f = $('#entry-form');
    const t = draft.type;
    $('#entry-sheet').classList.toggle('tall', !!t);
    const close = '<button type="button" class="x" data-act="cancel-edit" aria-label="Zavrieť">✕</button>';

    if (!t) {
      const ns = currentView === 'today' && selDay === todayStr() ? noSymBtn(todayStr()) : '';
      f.innerHTML = `<div class="sheet-head"><h2>Čo chceš zapísať?</h2>${close}</div>
        <div class="acts">` + Object.entries(TYPES).map(([k, v]) =>
          `<button type="button" class="type-btn act" data-type="${k}"><span class="ico">${v.ico}</span><span>${v.short}</span></button>`).join('') + `</div>
        ${againHtml()}${ns ? `<div class="sheet-actions">${ns}</div>` : ''}`;
      return;
    }

    // nový záznam: typ sa prepína priamo hore, bez samostatného kroku výberu
    let h = editingId
      ? `<div class="sheet-head"><span class="tbadge ${t}">${TYPES[t].ico}</span><h2>Upraviť záznam</h2>${close}</div>`
      : `<div class="sheet-head"><h2>Nový záznam</h2>${close}</div>
        <div class="segbar typeseg" role="tablist" aria-label="Typ záznamu">` + Object.entries(TYPES).map(([k, v]) =>
          `<button type="button" role="tab" aria-selected="${k === t}" class="type-btn tseg ${k}${k === t ? ' on' : ''}" data-type="${k}">${v.ico}<span>${v.short}</span></button>`).join('') + '</div>';

    if (t === 'food') {
      h += descField('Čo si jedla alebo pila?');
      h += productHtml();
      h += `<div id="risk-warn">${riskWarnHtml()}</div>`;
      h += timeField();
      h += grp('Koľko?', chipGroup('portion', PORTION, { cls: 'seg' }) +
        `<input type="text" id="f-amount" style="margin-top:10px" value="${esc(draft.amount)}" placeholder="presnejšie, napr. 200 ml, 5 ks" enterkeyhint="done"><p class="tiny" id="lac-hint">${lactoseHint()}</p>` +
        (draft.product && draft.product.quantity ? `<p class="tiny" style="margin:6px 0 0">Celé balenie: ${esc(draft.product.quantity)}</p>` : ''));
      // menej častá časť formulára je zbalená; pri úprave sa otvorí, ak je v nej niečo vyplnené
      const detOpen = draft.detOpen != null ? draft.detOpen
        : !!(editingId && (draft.place || draft.rushed || draft.enzyme || draft.rec || draft.tags.length || draft.noTags.length));
      h += `<details class="grp more fdet" id="food-more"${detOpen ? ' open' : ''}><summary>Podrobnosti <span class="fdet-sum" id="fdet-sum">${detSummary()}</span></summary>` +
        field('Obsahovalo', tagChips() + `<p class="tiny" id="rc-hint" style="margin:8px 0 0">${recipeHint()}</p>` +
          '<p class="tiny" style="margin:8px 0 0">✦ = rozpoznané z popisu. Ťuknutím zrušíš alebo pridáš.</p>') +
        field('Odkiaľ je jedlo?', chipGroup('place', PLACES_SHORT, { cls: 'g2' }) +
          '<p class="tiny" style="margin:8px 0 0">Kto jedlo pripravil. Ukáže, či vadí skôr jedlo, ktoré nie je z domu.</p>') +
        `<div class="sws"><div id="enz-wrap">${enzymeHtml()}</div>${sw('f-rushed', 'Jedla som v zhone', draft.rushed)}` +
        sw('f-rec', 'Opakovať každý deň o ' + fmtTime(draft.ts), draft.rec) +
        '<p class="tiny" style="margin:6px 0 0">Pravidelné sa na obrazovke Dnes ukáže na zápis jedným ťuknutím.</p></div></details>';
    } else if (t === 'symptom') {
      h += grp('Aké ťažkosti?', KIND_ROWS.map(r => chipGroup('kinds', r, { multi: true, cls: 'qk-row' })).join(''));
      h += grp('Aké silné?', chipGroup('severity', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => [n, String(n)]),
        { kind: 'num', cls: 'sevrow', chipCls: v => 'sev-' + v }) + `<div class="sev-word" id="sev-word">${sevWord(draft.severity)}</div>`);
      h += timeField();
      h += grp('Kde to bolí?', chipGroup('location', LOCATION, {}));
      h += grp('Ako dlho to trvalo?', chipGroup('duration', DURATIONS, {}) +
        `<input type="text" id="f-duration" style="margin-top:10px" value="${esc(draft.duration)}" placeholder="alebo napíš, napr. 40 min" enterkeyhint="done">`);
      h += descField('Popis vlastnými slovami (nepovinné)');
    } else if (t === 'stool') {
      h += grp('Aká bola?', chipGroup('stool', BRISTOL, { cls: 'col' }) +
        '<p class="tiny" style="margin:8px 0 0">Bristolská škála, ktorú používajú lekári: 1–2 zápcha, 3–4 v poriadku, 5–7 riedka.</p>');
      h += timeField();
      h += descField('Popis (nepovinné), napr. s hlienom');
    } else if (t === 'med') {
      h += descField('Aký liek alebo čo iné?');
      h += timeField();
    }
    if (t === 'med') h += grp('', sw('f-rec', 'Opakovať každý deň o ' + fmtTime(draft.ts), draft.rec) +
      '<p class="tiny" style="margin:6px 0 0">Na obrazovke Dnes sa potom ukáže na zápis jedným ťuknutím.</p>');
    h += moreBlock();

    // pri úprave jedla či lieku: jedným ťuknutím zapísať to isté znova, teraz
    if (editingId && (t === 'food' || t === 'med')) {
      h += `<button type="button" class="btn block again-now" data-act="dup-now">${ic('open')} Zapísať znova teraz</button>`;
    }
    h += `<div class="savebar">
      ${editingId ? '<button type="button" class="btn danger" data-act="delete">Zmazať</button>' : ''}
      <button type="submit" class="btn primary">${editingId ? 'Uložiť zmeny' : 'Uložiť'}</button>
    </div>`;
    f.innerHTML = h;
    growDesc();
  }

  function validate() {
    const d = draft;
    const desc = d.desc.trim();
    if (d.type === 'food' || d.type === 'med') {
      if (!desc) return ['f-desc', 'Napíš, čo to bolo'];
    } else if (d.type === 'symptom') {
      if (!desc && !d.kinds.length) return [null, 'Vyber aspoň druh ťažkostí'];
    } else if (d.type === 'stool') {
      if (!desc && !d.stool) return [null, 'Vyber typ stolice'];
    }
    if (!d.ts || isNaN(d.ts)) return ['f-time', 'Skontroluj dátum a čas'];
    return null;
  }

  // dvojité ťuknutie na Uložiť nesmie zapísať záznam dvakrát
  let saving = false;
  async function saveDraft() {
    if (saving) return;
    saving = true;
    try { await saveDraftNow(); } finally { saving = false; }
  }
  async function saveDraftNow() {
    if (!draft.type || !openSheets.includes('entry-sheet')) return;   // ťuknutie počas zatvárania panela
    const err = validate();
    if (err) {
      if (err[0]) { const el = document.getElementById(err[0]); if (el) { el.classList.add('invalid'); el.focus(); } }
      toast(err[1]);
      return;
    }
    const d = draft;
    const type = d.type;
    let desc = d.desc.trim();
    if (!desc && type === 'symptom') desc = d.kinds.join(', ');
    if (!desc && type === 'stool') desc = lab(STOOL, d.stool);
    const ts = (d.tsTouched || editingId) ? d.ts : Date.now();
    const old = editingId ? entries.find(e => e.id === editingId) : null;
    const e = {
      id: editingId || uid(), type, ts, desc,
      stress: d.stress, mood: d.mood, note: d.note.trim(),
      created: old ? old.created : Date.now(), updated: Date.now(),
    };
    if (type === 'food') Object.assign(e, {
      portion: d.portion, rushed: !!d.rushed, tags: d.tags.slice(), tv: 2, noTags: d.noTags.slice(),   // len ručne pridané, ostatné sa rozpoznajú z popisu
      amount: (d.amount || '').trim(), product: d.product || null,
      place: d.place, enzyme: !!d.enzyme,
    });
    if (old && old.blind) e.blind = true;   // nápoj zo slepého testu ostáva neodkrytý aj po úprave
    if (old && old.blindTest) e.blindTest = true;
    if (type === 'symptom') Object.assign(e, { severity: d.severity, duration: d.duration.trim(), kinds: d.kinds.slice(), location: d.location });
    if (type === 'stool') Object.assign(e, { stool: d.stool });

    try {
      await DB.put('entries', e);
    } catch (ex) {
      toast('Nepodarilo sa uložiť. Skús to znova.');
      console.error(ex);
      return;
    }
    if (old) entries[entries.indexOf(old)] = e; else entries.push(e);
    if (!meta.firstUse) await setMeta('firstUse', Date.now());
    if (type === 'food') await rememberProduct(e);
    // pravidelný záznam: pridať, posunúť čas alebo (pri úprave) zrušiť
    if (type === 'food' || type === 'med') {
      const key = recKey(type, desc), dt = new Date(e.ts);
      const rest = recurring().filter(r => recKey(r.type, r.desc) !== key);
      if (d.rec) await setMeta('recurring', rest.concat([{ id: uid(), type, desc, h: dt.getHours(), m: dt.getMinutes(), portion: e.portion || null, tv: 2, tags: e.tags || [], noTags: e.noTags || [] }]));
      else if (editingId && rest.length !== recurring().length) await setMeta('recurring', rest);
    }
    // ťažkosti v deň označený „bez ťažkostí“ → zrušiť označenie
    const dd = days[dayOf(e.ts)];
    if (type === 'symptom' && dd && dd.noSymptoms) { delete dd.noSymptoms; await DB.put('days', dd); }

    const wasEditing = !!editingId;
    editingId = null;
    draft = newDraft();
    closeSheet('entry-sheet');
    flashId = e.id;
    showDone();
    if (currentView === 'today') { selDay = dayOf(e.ts); followToday = selDay === todayStr(); }
    render();
    const fresh = $('.entry.flash');
    if (fresh) fresh.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (!wasEditing) { offerRecipe(e); aiAfterSave(e); }
  }

  function openEntry() {
    editingId = null;
    draft = newDraft('food');   // najčastejší zápis je jedlo, otvorí sa rovno
    if (currentView === 'today' && selDay !== todayStr()) {
      draft.ts = parseDay(selDay).getTime() + 12 * 3600e3;
      draft.tsTouched = true;
      draft.tsCustom = true;
    }
    renderForm();
    openSheet('entry-sheet');
    // kurzor rovno do poľa (musí byť ešte v rámci ťuknutia, inak iPhone neukáže klávesnicu)
    const d = $('#f-desc');
    if (d) d.focus({ preventScroll: true });
  }

  function draftDirty() {
    const d = draft;
    return !!(d.desc.trim() || d.kinds.length || d.severity != null || d.stool || d.note.trim());
  }

  // Rozpracovaný záznam sa zahodí hneď, ale dá sa vrátiť tlačidlom Späť
  function cancelEntry(v) {
    const lost = !editingId && draftDirty() ? draft : null;
    editingId = null;
    draft = newDraft();
    closeSheet('entry-sheet', v);
    if (lost) toast('Rozpracovaný záznam zahodený', { run: () => {
      editingId = null;
      draft = lost;
      renderForm();
      openSheet('entry-sheet');
    } });
  }

  function startEdit(id) {
    const e = entries.find(x => x.id === id);
    if (!e) return;
    editingId = id;
    draft = Object.assign(newDraft(e.type), JSON.parse(JSON.stringify(e)), { tsTouched: true });
    draft.desc = draft.desc || '';
    draft.note = draft.note || '';
    draft.duration = draft.duration || '';
    draft.tags = Analysis.manualTags(e).slice();
    draft.noTags = draft.noTags || [];
    draft.kinds = draft.kinds || [];
    draft.enzyme = !!draft.enzyme;
    draft.amount = draft.amount || '';
    draft.product = draft.product || null;
    draft.rec = isRecurring(e.type, e.desc);
    renderForm();
    openSheet('entry-sheet');
  }

  async function deleteCurrent() {
    if (!editingId) return;
    const old = entries.find(e => e.id === editingId);
    await DB.del('entries', editingId);
    entries = entries.filter(e => e.id !== editingId);
    editingId = null;
    draft = newDraft();
    closeSheet('entry-sheet');
    buzz();
    render();
    if (old) toast('Záznam zmazaný', { run: async () => {
      await DB.put('entries', old);
      if (!entries.some(e => e.id === old.id)) entries.push(old);
      flashId = old.id;
      render();
    } });
  }

  async function setDayField(date, f, value) {
    const v = days[date] || { date };
    if (v[f] === value) delete v[f]; else v[f] = value;
    days[date] = v;
    await DB.put('days', v);
    if (!meta.firstUse) await setMeta('firstUse', Date.now());
    return v[f];
  }

  // ---------- Prehľad ----------
  function sevColor(s) { return s >= 7 ? '#d4483a' : s >= 4 ? '#e0a030' : '#5fa873'; }

  // Podrobnosti záznamu ako malé štítky; rizikové suroviny červenou
  function metaText(e) {
    const p = [];
    if (e.type === 'food') {
      if (e.place && e.place !== 'doma') p.push([lab(PLACES, e.place)]);
      if (e.portion && e.portion !== 'normalna') p.push([lab(PORTION, e.portion) + ' porcia']);
      const risk = riskTags();
      // ostatné skupiny sú vidno pri úprave záznamu; tu by len rušili
      Analysis.mealTags(e).forEach(t => { const x = TAGS.find(y => y[0] === t); if (x && risk.includes(t)) p.push([x[2], 'risk']); });
      if (e.enzyme) p.push(['enzým']);
      if (e.amount) p.push([e.amount]);
      if (e.rushed) p.push(['v zhone']);
    }
    if (e.type === 'symptom') {
      if (e.kinds && e.kinds.length && e.desc !== e.kinds.join(', ')) e.kinds.forEach(k => p.push([k]));
      if (e.location) p.push([lab(LOCATION, e.location)]);
      if (e.duration) p.push([e.duration]);
    }
    if (e.type === 'stool' && e.stool && e.desc !== lab(STOOL, e.stool)) p.push([lab(STOOL, e.stool)]);
    if (e.stress != null) p.push(['stres ' + e.stress]);
    if (e.mood != null) p.push(['nálada ' + MOODS.find(m => m[0] === e.mood)[1]]);
    let h = p.length ? '<span class="pills">' + p.map(([t, c]) => `<span class="pill${c ? ' ' + c : ''}">${esc(t)}</span>`).join('') + '</span>' : '';
    if (e.note) h += `<span class="meta">${esc(e.note)}</span>`;
    return h;
  }

  // Filter zoznamu dní
  let listFilter = 'all';
  const LIST_FILTERS = [['all', 'Všetko'], ['sym', 'S ťažkosťami'], ['ok', 'Bez ťažkostí'], ['stool', 'Stolica'], ['med', 'Lieky']];
  function dayPasses(f, d, list, ix) {
    if (f === 'sym') return !!ix.sev[d];
    if (f === 'ok') return !ix.sev[d] && !!(days[d] && days[d].noSymptoms);
    if (f === 'stool' || f === 'med') return list.some(e => e.type === f);
    return true;
  }

  function renderList() {
    const el = $('#view-list');
    let h = `<header class="lt"><div><h1>Kalendár</h1><p>Ťukni na deň a otvorí sa jeho denník.</p></div><button type="button" class="help-q" data-act="help" data-sec="list" aria-label="Pomocník">?</button></header>
      <input type="search" id="q" value="${esc(searchQ)}" placeholder="Hľadať v denníku, napr. jogurt" enterkeyhint="search">` + renderCalendar() + '<div id="q-res"></div>';
    const byDay = new Map();
    entries.forEach(e => {
      const d = dayOf(e.ts);
      if (!byDay.has(d)) byDay.set(d, []);
      byDay.get(d).push(e);
    });
    const allDates = [...byDay.keys()].sort().reverse();
    if (!allDates.length) {
      el.innerHTML = h + `<div class="card empty"><div class="big"></div><p><b>Zatiaľ žiadne záznamy</b><br>Prvý zapíšeš tlačidlom ＋ dole.</p></div>`;
      return;
    }
    const ix = dayIndex();
    const dates = allDates.filter(d => dayPasses(listFilter, d, byDay.get(d), ix));
    h += '<h2 class="sub">Posledné dni</h2><div class="chips lf" role="group" aria-label="Filter dní">' + LIST_FILTERS.map(([k, l]) => {
      const n = k === 'all' ? allDates.length : allDates.filter(d => dayPasses(k, d, byDay.get(d), ix)).length;
      return `<button type="button" class="chip${k === listFilter ? ' on' : ''}" data-lf="${k}">${l} <span>${n}</span></button>`;
    }).join('') + '</div>';
    if (!dates.length) h += '<p class="muted small" style="margin:0 4px 14px">Žiadny taký deň.</p>';
    h += '<div class="dayrows">';
    for (const d of dates.slice(0, listDays)) {
      const sev = ix.sev[d];
      const info = daySummary(byDay.get(d), d, true);
      h += `<button type="button" class="dayrow" data-cal="${d}"><span class="dot c-${dayLevel(d, ix)}"></span>
        <span><b>${fmtDayHead(d)}</b><small>${esc(info)}</small></span>
        ${sev ? `<span class="sev-pill" style="background:${sevColor(sev)}">${sev}/10</span>` : '<span></span>'}<span class="chev">›</span></button>`;
    }
    h += '</div>';
    if (dates.length > listDays) h += `<button type="button" class="btn block" data-act="more-days">Zobraziť staršie dni</button>`;
    el.innerHTML = h;
    renderSearch();
  }

  let searchQ = '';
  // pod kalendárom: v koľkých dňoch sa hľadané jedlo vyskytlo a koľko z nich bolo s ťažkosťami
  function calSearchNote(hl, ix) {
    const n = hl.size, bad = [...hl].filter(d => ix.sev[d]).length;
    const sym = Object.keys(ix.sev).length, all = ix.has.size;
    const base = all ? Math.round(sym / all * 100) : 0;
    return `<p class="cal-hl"><i></i><span><b>„${esc(searchQ.trim())}“: ${n} ${n === 1 ? 'deň' : n < 5 ? 'dni' : 'dní'}</b>, z toho s ťažkosťami ${bad}
      ${n ? `(${Math.round(bad / n * 100)} %, inak ${base} % dní)` : ''}</span></p>`;
  }

  function renderSearch() {
    const box = $('#q-res');
    if (!box) return;
    const q = Analysis.norm(searchQ.trim());
    if (q.length < 2) { box.innerHTML = ''; return; }
    const hits = entries.filter(e => Analysis.norm([e.desc, e.note, (e.kinds || []).join(' '),
      e.type === 'food' ? Analysis.mealTags(e).map(tagLabel).join(' ') : ''].join(' ')).includes(q)).sort((a, b) => b.ts - a.ts);
    box.innerHTML = hits.length
      ? `<p class="tiny" style="margin:0 4px 6px">Nájdené: ${hits.length}×</p><div class="dayrows">` + hits.slice(0, 40).map(e =>
        `<button type="button" class="dayrow fnd" data-cal="${dayOf(e.ts)}"><span>${TYPES[e.type].ico}</span>
          <span><b>${esc(e.desc)}</b><small>${fmtDayHead(dayOf(e.ts))} o ${fmtTime(e.ts)}</small></span><span></span><span class="chev">›</span></button>`).join('') + '</div>'
      : '<p class="muted small" style="margin:0 4px 14px">Nič sa nenašlo.</p>';
  }

  // ---------- Čo predchádzalo ťažkostiam ----------
  function agoText(ms) {
    const m = Math.round(ms / 60000);
    if (m < 60) return 'pred ' + m + ' min';
    const h = Math.floor(m / 60), r = m % 60;
    return 'pred ' + h + ' h' + (r && h < 6 ? ' ' + r + ' min' : '');
  }

  function openTrace(id) {
    const s = entries.find(e => e.id === id);
    if (!s) return;
    const from = s.ts - 48 * 3600e3;
    const prior = entries.filter(e => e.id !== id && e.ts <= s.ts && e.ts >= from).sort((a, b) => b.ts - a.ts);
    const risk = riskTags();
    const tagCount = {};
    let away = 0;
    prior.filter(e => e.type === 'food').forEach(e => {
      Analysis.mealTags(e).forEach(t => { tagCount[t] = (tagCount[t] || 0) + 1; });
      if (e.place && e.place !== 'doma') away++;
    });
    const sumTags = Object.entries(tagCount).sort((a, b) => (risk.includes(b[0]) - risk.includes(a[0])) || b[1] - a[1]);
    let h = `<div class="sheet-head"><h2>Čo predchádzalo</h2><button type="button" class="x" data-act="trace-close" aria-label="Zavrieť">✕</button></div>
      <p class="small muted" style="margin-top:-6px">${esc(s.desc)}${s.severity ? ' · sila ' + s.severity + '/10' : ''} · ${fmtDayHead(dayOf(s.ts))} ${fmtTime(s.ts)}</p>`;
    if (sumTags.length) {
      h += `<div class="trace-sum"><b>Za posledných 48 h:</b><div class="pending" style="margin-top:6px">` +
        sumTags.map(([t, n]) => `<span class="${risk.includes(t) ? 'risk' : ''}">${esc(tagLabel(t))} ${n}×</span>`).join('') +
        (away ? `<span>jedlo nie z domu ${away}×</span>` : '') + '</div></div>';
    }
    const dset = [...new Set([dayOf(s.ts), dayOf(s.ts - 864e5), dayOf(from)])];
    const dinfo = dset.map(d => days[d] && dayText(days[d]) ? `<div class="tiny">${fmtDayHead(d)}: ${esc(dayText(days[d]))}</div>` : '').join('');
    if (dinfo) h += `<div style="margin:8px 0">${dinfo}</div>`;
    if (!prior.length) h += '<p class="muted">Za posledných 48 hodín nie je nič zapísané.</p>';
    h += '<div class="trace-list">' + prior.map(e => {
      const tags = e.type === 'food' ? Analysis.mealTags(e) : [];
      const rt = tags.filter(t => risk.includes(t));
      const extra = [];
      if (e.type === 'food') {
        if (e.place && e.place !== 'doma') extra.push(lab(PLACES, e.place));
        if (e.enzyme) extra.push('enzým');
        if (e.rushed) extra.push('v zhone');
        if (e.portion === 'velka') extra.push('veľká porcia');
      }
      if (e.type === 'symptom' && e.severity) extra.push('sila ' + e.severity);
      if (e.stress >= 4) extra.push('stres ' + e.stress);
      return `<div class="trace-row${rt.length ? ' hot' : ''}">
        <span class="ago">${agoText(s.ts - e.ts)}</span>
        <span><b>${TYPES[e.type].ico} ${esc(e.desc)}</b>
        ${tags.length ? `<div class="tiny">${tags.map(t => (risk.includes(t) ? '' : '') + esc(tagLabel(t))).join(' · ')}</div>` : ''}
        ${extra.length ? `<div class="tiny">${esc(extra.join(' · '))}</div>` : ''}</span></div>`;
    }).join('') + '</div>';
    $('#trace-dialog').innerHTML = h;
    openSheet('trace-dialog');
  }

  // ---------- Kalendár ----------
  let calMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const MONTHS = ['január', 'február', 'marec', 'apríl', 'máj', 'jún', 'júl', 'august', 'september', 'október', 'november', 'december'];

  // záznamy, ktoré zodpovedajú hľadanému slovu (aj podľa skupiny, napr. „mliečne“)
  function searchMatches() {
    const q = Analysis.norm(searchQ.trim());
    if (q.length < 2) return null;
    return entries.filter(e => Analysis.norm([e.desc, e.note, (e.kinds || []).join(' '),
      e.type === 'food' ? Analysis.mealTags(e).map(tagLabel).join(' ') : ''].join(' ')).includes(q));
  }

  function renderCalendar() {
    const y = calMonth.getFullYear(), mo = calMonth.getMonth();
    const hits = searchMatches();
    const hl = hits ? new Set(hits.map(e => dayOf(e.ts))) : null;
    const first = new Date(y, mo, 1);
    const daysIn = new Date(y, mo + 1, 0).getDate();
    const offset = (first.getDay() + 6) % 7; // pondelok = 0
    const ix = dayIndex();
    const today = todayStr();
    let cells = '';
    for (let i = 0; i < offset; i++) cells += '<span></span>';
    for (let n = 1; n <= daysIn; n++) {
      const d = y + '-' + pad(mo + 1) + '-' + pad(n);
      const v = days[d] || {};
      const cls = 'c-' + dayLevel(d, ix);
      cells += `<button type="button" class="cal-d ${cls}${d === today ? ' today' : ''}${hl && hl.has(d) ? ' hl' : ''}" data-cal="${d}"${d > today ? ' disabled' : ''}>${n}${v.period ? '<i></i>' : ''}</button>`;
    }
    const isCur = y === new Date().getFullYear() && mo === new Date().getMonth();
    return `<div class="card cal">
      <div class="cal-head"><button type="button" class="btn ghost small" data-act="cal-prev" aria-label="Predchádzajúci mesiac">‹</button>
        <b>${MONTHS[mo]} ${y}</b>
        <button type="button" class="btn ghost small" data-act="cal-next" aria-label="Ďalší mesiac"${isCur ? ' disabled' : ''}>›</button></div>
      <div class="cal-grid">${['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'].map(x => `<span class="cal-w">${x}</span>`).join('')}${cells}</div>
      ${hl ? calSearchNote(hl, ix) : ''}
      <div class="cal-legend"><span><i class="c-ok"></i>bez ťažkostí</span><span><i class="c-low"></i>slabé</span><span><i class="c-mid"></i>stredné</span><span><i class="c-high"></i>silné</span><span><i class="dot"></i>menštruácia</span></div>
    </div>`;
  }

  // ---------- Súvislosti ----------
  function ratioText(r) {
    if (r.ratio === Infinity) return 'výrazne';
    return (Math.round(r.ratio * 10) / 10).toString().replace('.', ',') + '×';
  }

  function conf(r) { return r.withN >= 10 && r.withHit >= 3 ? 3 : r.withN >= 6 ? 2 : 1; }
  const CONF_TXT = ['', 'málo údajov', 'náznak', 'silnejší vzorec'];
  function resName(r) {
    let n = r.group === 'food' ? r.label : (CTX_LABELS[r.key] || r.key);
    if (r.group === 'stack') n += ' – 2× a viac za 12 h';
    return n;
  }

  function resItem(r, kind) {
    const name = resName(r);
    let txt, a = 's tým', b = 'inak';
    const w = `<b>${r.withHit} z ${r.withN}</b>`, o = `${r.outHit} z ${r.outN}`;
    if (kind === 'day') txt = `V takéto dni boli ťažkosti ${w} dní. V ostatné dni ${o}.`;
    else if (kind === 'load') { txt = `Keď sa to za deň nazbieralo, boli ťažkosti ${w} dní. Inak ${o} dní.`; a = '2 a viac'; b = 'menej'; }
    else if (kind === 'stack') { txt = `Pri 2× a viac za 12 h prišli ťažkosti po ${w} jedál. Pri 1× po ${o}.`; a = '2× a viac'; b = '1×'; }
    else if (kind === 'risk') txt = `Ťažkosti prišli po ${w} takých jedál. Inak po ${o}.`;
    else { txt = `Ťažkosti prišli po ${w} jedál. Po ostatných jedlách ${o}.`; if (r.group === 'food') a = 's ním'; }
    const c = conf(r);
    return `<div class="res lvl-${r.level}">
      <div class="res-top"><span class="res-name">${esc(name)}</span><span class="ratio">${ratioText(r)}</span></div>
      <div class="res-txt">${txt}</div>
      <div class="bars">
        <span>${a}</span><div class="bar w"><i style="width:${Math.round(r.rateWith * 100)}%"></i></div><span>${pct(r.rateWith)}</span>
        <span>${b}</span><div class="bar o"><i style="width:${Math.round(r.rateWithout * 100)}%"></i></div><span>${pct(r.rateWithout)}</span>
      </div>
      <div class="res-foot"><span class="conf c${c}"><i></i><i></i><i></i>${CONF_TXT[c]}</span>
        <button type="button" class="pin" data-pin="${esc(name)}">Zapísať zistenie</button></div></div>`;
  }

  // Položky s málo údajmi sú zbalené do jedného riadku, aby nezahlcovali výsledky
  function pendingList(list, minN, isFood) {
    if (!list.length) return '';
    return `<details class="more pend"><summary>Zatiaľ málo údajov (${list.length})</summary>
      <p class="tiny" style="margin:0 0 6px">Vyhodnotí sa, keď sa zje aspoň ${minN}×.</p><div class="pending">` +
      list.slice(0, 20).map(p => `<span>${esc(isFood ? p.label : (CTX_LABELS[p.key] || p.key))} ${p.n}/${minN}</span>`).join('') + '</div></details>';
  }

  // ---------- Spojený verdikt: všetky pohľady na jedno podozrivé ----------
  // Rovnakú vec (napr. mliečne) hodnotí viac výpočtov: po jedle, dávka za deň, na druhý deň,
  // hromadenie, najhoršie dni. Tu sa spoja do jedného verdiktu, aby si výsledky neodporovali.
  const SIG_W = { meal: 1, load: 1, late: 0.8, stack: 0.7, day: 0.9 };
  let lastSus = new Map();

  function buildSuspects(r, r2, bw) {
    const S = new Map();
    const add = (id, name, x, kind) => {
      let s = S.get(id);
      if (!s) { s = { id, name, sig: [], score: 0, bad: 0 }; S.set(id, s); }
      s.sig.push({ kind, x });
    };
    const ctxName = k => CTX_LABELS[k] || k;
    r.foods.forEach(x => add(x.key, x.label, x, 'meal'));
    r.ctx.forEach(x => add(x.key, x.key.startsWith('tag:') ? tagLabel(x.label) : ctxName(x.key), x, 'meal'));
    (r.loads || []).forEach(x => add('tag:' + x.label, tagLabel(x.label), x, 'load'));
    (r.stacking || []).forEach(x => add('tag:' + x.label, tagLabel(x.label), x, 'stack'));
    r.days.forEach(x => add(x.key, ctxName(x.key), x, 'day'));
    if (r2) {
      r2.foods.forEach(x => add(x.key, x.label, x, 'late'));
      r2.ctx.filter(x => x.key.startsWith('tag:')).forEach(x => add(x.key, tagLabel(x.label), x, 'late'));
    }
    const bwId = k => k.startsWith('w:') ? k.slice(2) : k;
    const bwName = x => x.key.startsWith('tag:') ? tagLabel(x.label) : x.label;
    if (bw) {
      bw.onlyWorst.forEach(x => add(bwId(x.key), bwName(x), { n: x.n, of: bw.worst.length }, 'worst'));
      bw.onlyBest.forEach(x => add(bwId(x.key), bwName(x), { n: x.n, of: bw.best.length }, 'best'));
      bw.both.forEach(x => add(bwId(x.key), bwName(x), { n: x.n }, 'both'));
    }
    for (const s of S.values()) {
      for (const g of s.sig) {
        if (!SIG_W[g.kind] || g.x.level === 'none') continue;
        s.score += (g.x.level === 'high' ? 2 : 1) * conf(g.x) * SIG_W[g.kind];
        s.bad++;
      }
      // najhoršie dni samy nič nedokazujú, len podporia iný výsledok
      if (s.bad && s.sig.some(g => g.kind === 'worst')) s.score += 0.5;
      s.verdict = s.score >= 4 || s.bad >= 2 ? 'strong' : s.score >= 1 ? 'sus' : 'none';
      // najsilnejší výpočet určuje číslo, ktoré sa ukáže pri názve
      s.top = s.sig.filter(g => SIG_W[g.kind] && g.x.level !== 'none').sort((a, b) => b.x.ratio - a.x.ratio)[0] || null;
    }
    // „Sleduj“: vyzerá podozrivo, ale môže to byť ešte náhoda
    if (r.hint) {
      const s = S.get(r.hint.key);
      if (s && s.verdict === 'none') { s.verdict = 'hint'; s.score = 0.5; s.top = s.sig.find(g => g.kind === 'meal' && g.x === r.hint) || null; }
    }
    // čo je vysvetlené inou príčinou (káva → len keď je s mliekom)
    r.foods.concat(r.ctx).filter(x => x.explainedBy).forEach(x => {
      const p = S.get(x.explainedBy), s = S.get(x.key);
      if (!p || !s) return;
      s.explainedBy = p.name;
      (p.explains = p.explains || []).push(s.name);
    });
    lastSus = S;
    return [...S.values()].filter(s => s.verdict !== 'none').sort((a, b) => b.score - a.score);
  }

  const hasBad = (s, kind) => s.sig.some(g => g.kind === kind && g.x.level !== 'none');
  const hasKind = (s, kind) => s.sig.find(g => g.kind === kind);

  // Jedna veta ku každému výpočtu, ľudskou rečou
  function sigSentence(g, s) {
    const x = g.x, w = `${x.withHit} z ${x.withN}`, o = x.outN ? pct(x.rateWithout) : '';
    switch (g.kind) {
      case 'meal':
        if (!s.id.includes(':') || s.id.startsWith('tag:')) {
          return x.level === 'none'
            ? (hasBad(s, 'load') ? 'Po jednom jedle sa to neprejaví. Vadí až väčšie množstvo za deň.' : `Po jednotlivých jedlách súvis nevidno (${w}).`)
            : `Po ${w} takých jedál ${OUT.after}. Po ostatných jedlách v ${o} prípadov.`;
        }
        return `Po ${w} takých jedál ${OUT.afterShort}. Po ostatných v ${o} prípadov.`;
      case 'load': return x.level === 'none' ? `Ani pri 2 a viac porciách za deň nie je rozdiel (${w} dní).`
        : `V dni s 2 a viac porciami ${OUT.dayHad} ${w} dní. V ostatné dni ${x.outHit} z ${x.outN}.`;
      case 'late': return `Na druhý deň (12–48 h) ${OUT.afterShort} po ${w} takých jedál. Inak v ${o} prípadov.`;
      case 'stack': return `Keď sa to za 12 h zjedlo 2× a viac, ${OUT.afterShort} po ${w} jedál. Pri 1× v ${o} prípadov.`;
      case 'day': return `V takéto dni ${OUT.dayHad} ${w} dní. V ostatné dni ${x.outHit} z ${x.outN}.`;
      case 'worst': return `Bolo v ${x.n} z ${x.of} najhorších dní a v žiadnom z najlepších.`;
      case 'best': return `Bolo v ${x.n} z ${x.of} najlepších dní a v žiadnom z najhorších.`;
      case 'both': return doseOnly(s) ? 'Bolo aj v dobrých dňoch. Rozhoduje teda skôr množstvo než samotná surovina.' : 'Bolo v najlepších aj najhorších dňoch.';
    }
    return '';
  }
  // vadí len väčšie množstvo za deň, jedno jedlo samo nie
  const doseOnly = s => hasBad(s, 'load') && !hasBad(s, 'meal');
  const VERDICT_TXT = { strong: 'Silné podozrenie', sus: 'Podozrenie', hint: 'Sleduj, zatiaľ môže ísť o náhodu', none: 'Bez jasného súvisu' };
  const susConf = s => Math.max(1, ...s.sig.filter(g => SIG_W[g.kind] && g.x.level !== 'none').map(g => conf(g.x)));
  const susRatio = s => s.top ? ratioText(s.top.x) : '';

  // Jedlo, ktoré obsahuje podozrivú skupinu (syr, kefír → mliečne), je tá istá stopa.
  // Ukáže sa pod skupinou, nie ako samostatné podozrenie.
  function groupSuspects(list) {
    const groups = list.filter(s => s.id.startsWith('tag:'));
    const kids = new Map();
    const rest = [];
    for (const s of list) {
      if (!s.id.includes(':')) {
        const tags = Analysis.detectTags(Analysis.expand(s.name));
        const parent = groups.find(g => tags.includes(g.id.slice(4)));
        if (parent) {
          if (!kids.has(parent.id)) kids.set(parent.id, []);
          kids.get(parent.id).push(s);
          continue;
        }
      }
      rest.push(s);
    }
    rest.forEach(s => { s.kids = kids.get(s.id) || []; });
    return rest;
  }

  // Hlavné podozrenie navrchu Súvislostí
  function heroHtml(s) {
    const lines = s.sig.filter(g => SIG_W[g.kind] && g.x.level !== 'none').sort((a, b) => b.x.ratio - a.x.ratio)
      .concat(s.sig.filter(g => (g.kind === 'meal' && g.x.level === 'none' && doseOnly(s)) || g.kind === 'worst' || (g.kind === 'both' && doseOnly(s))))
      .slice(0, 3);
    const c = susConf(s);
    const testable = s.id.startsWith('tag:') || !s.id.includes(':');
    return `<div class="card hero v-${s.verdict}"><p class="eyebrow">Hlavné podozrenie</p>
      <div class="res-top"><h2 class="res-name">${esc(s.name)}</h2><span class="ratio">${susRatio(s)}</span></div>
      <ul class="why">${lines.map(g => `<li>${sigSentence(g, s)}</li>`).join('')}</ul>${explainsHtml(s)}
      ${s.kids && s.kids.length ? `<div class="kids"><p class="tiny">Patria sem aj jedlá, ktoré to obsahujú:</p><div class="chips">` +
        s.kids.map(k => `<button type="button" class="chip" data-sus="${esc(k.id)}">${esc(k.name)}${k.top ? ` <span>${susRatio(k)}</span>` : ''}</button>`).join('') + '</div></div>' : ''}
      <div class="res-foot"><span class="conf c${c}"><i></i><i></i><i></i>${CONF_TXT[c]}</span></div>
      <div class="hero-btns"><button type="button" class="btn small" data-sus="${esc(s.id)}">Podrobnosti</button>
        ${testable ? `<button type="button" class="btn small primary" data-act="test-for" data-sus-id="${esc(s.id)}">Vyskúšať bez toho</button>` : ''}</div></div>`;
  }
  // Ďalšie podozrenia ako krátky zoznam; detail sa otvorí ťuknutím
  function susRowsHtml(list) {
    return '<div class="dayrows flat">' + list.map(s => {
      const g = s.top;
      return `<button type="button" class="dayrow sus-row v-${s.verdict}" data-sus="${esc(s.id)}"><span class="dot"></span>
        <span><b>${esc(s.name)}</b>${s.verdict === 'hint' ? '<small class="hint-t">Sleduj · zatiaľ môže ísť o náhodu</small>' : ''}<small>${g ? sigSentence(g, s) : ''}</small>${s.kids && s.kids.length ? `<small class="kids-t">Patrí sem aj: ${esc(s.kids.map(k => k.name).join(', '))}</small>` : ''}</span><span class="ratio">${susRatio(s)}</span><span class="chev">›</span></button>`;
    }).join('') + '</div>';
  }

  // Jedlá, ktoré sa zdali podozrivé len preto, že sa jedia spolu s touto príčinou
  function explainsHtml(s) {
    if (!s.explains || !s.explains.length || s.verdict === 'none') return '';
    return `<p class="tiny expl">Vysvetľuje aj: ${esc(s.explains.join(', '))}. Samy o sebe ťažkosti zrejme nerobia.</p>`;
  }

  // Detail podozrivého: všetky výpočty, kedy prichádzajú ťažkosti a konkrétne jedlá
  function openSuspect(id) {
    const s = lastSus.get(id);
    if (!s) return;
    const fdx = FD || focusData('all');
    const ev = Analysis.evidence(fdx.E, fdx.D, id, Date.now());
    const testable = s.id.startsWith('tag:') || !s.id.includes(':');
    const order = ['meal', 'load', 'late', 'stack', 'day', 'worst', 'best', 'both'];
    const sigs = s.sig.slice().sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
    let h = `<div class="sheet-head"><h2>${esc(s.name)}</h2><button type="button" class="x" data-act="mini-close" aria-label="Zavrieť">✕</button></div>
      <p class="verdict v-${s.verdict}">${VERDICT_TXT[s.verdict]}${s.top ? ' · ' + susRatio(s) : ''}</p>`;
    h += grp('Čo ukazujú údaje', '<ul class="why">' + sigs.map(g => `<li class="${SIG_W[g.kind] && g.x.level !== 'none' ? 'bad' : g.kind === 'best' ? 'good' : ''}">${sigSentence(g, s)}</li>`).join('') + '</ul>' + explainsHtml(s)
      + (s.verdict === 'hint' ? '<p class="small" style="margin:10px 0 0">Vyzerá to podozrivo, ale údajov je zatiaľ málo a môže to byť náhoda. Najistejšie to overí test: na 2 týždne to vynechať.</p>' : '')
      + (s.explainedBy ? `<p class="small" style="margin:10px 0 0">Samo o sebe to zrejme nevadí. Ťažkosti prichádzajú, keď je v tom aj <b>${esc(s.explainedBy)}</b>.</p>` : ''));
    if (ev && ev.mine.n >= 3 && OUT.delay) {
      const lab = ['do 1 h', '1–2 h', '2–4 h', '4–8 h', '8–24 h'];
      const rows = ev.buckets.map((_, i) => `<span>${lab[i]}</span>
        <div class="bar2"><i class="m" style="width:${Math.round(ev.mine.b[i] * 100)}%"></i><i class="o" style="width:${Math.round(ev.rest.b[i] * 100)}%"></i></div>
        <span>${pct(ev.mine.b[i])}</span>`).join('');
      h += grp('Za koľko po jedle prišli ťažkosti', `<div class="delay">${rows}</div>
        <p class="tiny" style="margin:10px 0 0"><i class="key m"></i> po tomto jedle (${ev.mine.n}×) &nbsp; <i class="key o"></i> po ostatných jedlách</p>
        ${ev.peak >= 0 ? `<p class="small" style="margin:8px 0 0">Najčastejšie <b>${lab[ev.peak]}</b> po jedle, častejšie ako po iných jedlách.</p>` : ''}
        <p class="tiny" style="margin:6px 0 0">Bez ťažkostí do 24 h: ${pct(ev.mine.none)} takých jedál, inak ${pct(ev.rest.none)}.</p>`);
    }
    if (ev && ev.list.length) {
      h += grp('Kedy si to jedla', '<div class="evlist">' + ev.list.slice(0, 15).map(x => {
        // ťažkosti v sledovanom okne sú červené, neskoršie len sivé
        const win = (lastR && lastR.opts.toH) || 6;
        const after = d => 'o ' + (d < 1 ? Math.max(1, Math.round(d * 60)) + ' min' : Math.round(d) + ' h');
        const out = !x.ripe && x.delay == null ? ['wait', 'čaká sa'] : x.delay != null && x.delay < 24
          ? [x.delay <= win ? 'hit' : 'wait', OUT.ev + ' ' + after(x.delay) + (x.sev && OUT.delay ? ' · ' + x.sev + '/10' : '')]
          : x.known ? ['ok', 'bez ťažkostí'] : ['wait', 'deň nezapísaný'];
        return `<button type="button" class="ev" data-goday="${dayOf(x.ts)}"><span class="ev-t">${esc(x.desc)}<small>${fmtDayHead(dayOf(x.ts))} · ${fmtTime(x.ts)}</small></span>
          <span class="ev-o ${out[0]}">${out[1]}</span></button>`;
      }).join('') + '</div>' + (ev.list.length > 15 ? `<p class="tiny" style="margin:8px 0 0">a ďalších ${ev.list.length - 15} starších</p>` : ''));
    }
    h += `<p class="tiny" style="margin:0 4px 12px">Čísla ukazujú, čo sa časovo zhoduje. Istotu dá až test: na čas vynechať a sledovať, či je lepšie.</p>
      <div class="savebar"><button type="button" class="btn" data-pin="${esc(s.name)}">Zapísať zistenie</button>
      ${testable ? `<button type="button" class="btn primary" data-act="test-for" data-sus-id="${esc(s.id)}">Vyskúšať bez toho</button>` : ''}</div>`;
    $('#mini-sheet').innerHTML = h;
    openSheet('mini-sheet');
  }

  // Podozrivé ukáže hneď, ostatné schová do rozbaľovacieho zoznamu
  function resList(list, kind, emptyTxt) {
    if (!list.length) return emptyTxt ? `<p class="muted small">${emptyTxt}</p>` : '';
    const sus = list.filter(x => x.level !== 'none');
    const rest = list.filter(x => x.level === 'none');
    let h = sus.length ? sus.map(x => resItem(x, kind)).join('') : '<p class="muted small" style="margin:4px 0">Zatiaľ nič nevyzerá podozrivo. </p>';
    if (rest.length) h += `<details class="more"><summary>Bez zjavného súvisu (${rest.length})</summary>${rest.map(x => resItem(x, kind)).join('')}</details>`;
    return h;
  }

  function sel(id, val, options) {
    return `<select id="${id}">${options.map(([v, l]) => `<option value="${v}"${v === val ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  }

  // Po čom ťažkosti prichádzajú zriedkavejšie
  function toleratedList(r) {
    if (r.totalHit < 3) return [];
    return r.foods.concat(r.ctx.filter(x => x.key.startsWith('tag:')))
      .filter(x => x.ratio <= 0.6 && x.rateWith <= 0.2)
      .sort((a, b) => a.rateWith - b.rateWith || b.withN - a.withN).slice(0, 14);
  }

  // ---------- Moje zistenia ----------
  const FND_ICO = { bad: '<span class="fi bad">' + ic('x') + '</span>', ok: '<span class="fi ok">' + ic('check') + '</span>', sus: '<span class="fi sus">' + ic('q') + '</span>' };
  const FND_TXT = { bad: 'vadí', ok: 'nevadí', sus: 'podozrivé' };
  const findings = () => meta.findings || [];
  let fDraft = null;

  function findingsHtml() {
    const list = findings();
    return `<div class="card"><h2>Moje zistenia</h2>` + (list.length
      ? '<div class="dayrows flat">' + list.map(f => `<button type="button" class="dayrow fnd" data-fnd="${esc(f.id)}"><span>${FND_ICO[f.status]}</span>
          <span><b>${esc(f.text)}</b>${f.note ? `<small>${esc(f.note)}</small>` : ''}</span><span></span><span class="chev">›</span></button>`).join('') + '</div>'
      : '<p class="small muted" style="margin:0 0 10px">Sem si zapíš, čo ste už potvrdili alebo vylúčili. Postupne z toho vznikne tvoj vlastný zoznam.</p>') +
      `<button type="button" class="btn small" data-act="fnd-new">＋ Pridať zistenie</button></div>`;
  }

  function openFinding(f) {
    fDraft = Object.assign({ text: '', status: 'sus', note: '' }, f);
    const t = fDraft.fromTest;
    const opt = t
      ? [['bad', 'Bez toho mi bolo lepšie'], ['ok', 'Žiadny rozdiel'], ['sus', 'Neviem povedať']]
      : [['bad', 'Vadí mi to'], ['ok', 'Nevadí mi to'], ['sus', 'Podozrivé, treba overiť']];
    $('#mini-sheet').innerHTML = `<div class="sheet-head"><h2>${t ? 'Ako dopadol test?' : fDraft.id ? 'Upraviť zistenie' : 'Nové zistenie'}</h2>
        <button type="button" class="x" data-act="mini-close" aria-label="Zavrieť">✕</button></div>` +
      grp('', `<input type="text" id="fd-text" class="big" value="${esc(fDraft.text)}" placeholder="napr. smotana, káva nalačno" enterkeyhint="done">`) +
      grp('Čo ste zistili?', '<div class="chips col">' + opt.map(([v, l]) => `<button type="button" class="chip${fDraft.status === v ? ' on' : ''}" data-fs="${v}">${l}</button>`).join('') + '</div>') +
      grp('Poznámka', `<textarea id="fd-note" placeholder="napr. malá porcia nevadí, veľká áno">${esc(fDraft.note)}</textarea>`) +
      (t ? '<p class="tiny" style="margin:0 4px 12px">Ak bolo bez toho lepšie, skús to v pokojný deň zaradiť späť v malej porcii a sleduj 48 hodín. Až návrat ťažkostí podozrenie potvrdí.</p>' : '') +
      `<div class="savebar">${fDraft.id ? '<button type="button" class="btn danger" data-act="fnd-del">Zmazať</button>' : ''}
        <button type="button" class="btn primary" data-act="fnd-save">Uložiť</button></div>`;
    openSheet('mini-sheet');
  }

  async function saveFinding() {
    const text = $('#fd-text').value.trim();
    if (!text) { toast('Napíš, čoho sa zistenie týka'); return; }
    const f = { id: fDraft.id || uid(), text, status: fDraft.status, note: $('#fd-note').value.trim(), ts: fDraft.ts || Date.now() };
    const list = findings().filter(x => x.id !== f.id);
    list.unshift(f);
    await setMeta('findings', list);
    const wasTest = fDraft.fromTest ? meta.test : null;
    if (fDraft.fromTest) await setMeta('test', null);
    if (fDraft.fromReintro) await setMeta('reintro', null);
    const nextMl = fDraft.fromBlind ? fDraft.nextMl : 0;
    if (fDraft.fromBlind) await setMeta('blind', null);
    closeSheet('mini-sheet');
    render();
    // po teste, kde bolo bez toho lepšie, je ďalší krok opätovné zavedenie
    if (wasTest && f.status === 'bad' && !meta.reintro) toast('Zistenie uložené ✓', { label: 'Zaviesť späť', run: () => openReintroNew({ text: wasTest.what, tag: wasTest.tag }) });
    else if (nextMl) toast('Zistenie uložené ✓', { label: `Skúsiť ${nextMl} ml`, run: () => openBlindNew(nextMl) });
    else toast('Zistenie uložené ✓');
  }

  // ---------- Test podozrivého ----------
  let tDraft = null;
  function testInfo() {
    const t = meta.test;
    if (!t) return null;
    const day0 = parseDay(todayStr()).getTime();
    const passed = Math.round((day0 - t.start) / DAY);
    const elapsed = Math.max(1, Math.min(t.days, passed + 1));
    const symDays = new Set(entries.filter(e => e.type === 'symptom').map(e => dayOf(e.ts)));
    const cnt = from => { let c = 0; for (let i = 0; i < elapsed; i++) if (symDays.has(dateStr(from + i * DAY + 12 * 3600e3))) c++; return c; };
    const slips = t.tag ? entries.filter(e => e.type === 'food' && e.ts >= t.start && Analysis.mealTags(e).includes(t.tag)).length : 0;
    return { t, elapsed, during: cnt(t.start), before: cnt(t.start - elapsed * DAY), slips, done: passed >= t.days };
  }

  function testBannerHtml() {
    const i = testInfo();
    if (!i) return '';
    return `<div class="banner test"><div><b>Test: bez ${esc(i.t.what)}</b>${i.done ? 'Test je na konci. Výsledok zapíšeš v Súvislostiach.' : 'Deň ' + i.elapsed + ' z ' + i.t.days}</div></div>`;
  }

  function testHtml() {
    const i = testInfo();
    if (!i) {
      return `<div class="card"><h2>Test podozrivého</h2><p class="small muted" style="margin:0 0 10px">Čísla ukážu len podozrenie.
        Istotu dá až skúška: jednu vec na čas vynechať a sledovať, či je lepšie. Vždy len jednu vec naraz.</p>
        <button type="button" class="btn small" data-act="test-new">Začať test</button></div>`;
    }
    return `<div class="card"><h2>Test: bez ${esc(i.t.what)}</h2>
      <div class="prog"><i style="width:${Math.round(i.elapsed / i.t.days * 100)}%"></i></div>
      <p class="small" style="margin:8px 0">Deň <b>${i.elapsed} z ${i.t.days}</b>${i.done ? ' – test je na konci' : ''}</p>
      <p class="small muted" style="margin:0 0 12px">Dni s ťažkosťami počas testu: <b>${i.during} z ${i.elapsed}</b>.
        Rovnako dlho pred testom: <b>${i.before} z ${i.elapsed}</b>.${i.slips ? ` Počas testu si to ${i.slips}× zjedla.` : ''}</p>
      <div class="stack"><button type="button" class="btn small primary" data-act="test-end">Ukončiť a zapísať výsledok</button>
        <button type="button" class="btn small ghost" data-act="test-cancel">Zrušiť test</button></div></div>`;
  }

  // pre = predvyplnené z podozrivého: { tag } alebo { text }
  function openTestNew(pre) {
    pre = pre || {};
    if (blindRuns()) { toast('Najprv ukonči slepý test mlieka.'); return; }
    tDraft = { tag: pre.tag || null, days: 14 };
    $('#mini-sheet').innerHTML = `<div class="sheet-head"><h2>Nový test</h2><button type="button" class="x" data-act="mini-close" aria-label="Zavrieť">✕</button></div>` +
      grp('Čo na čas vynecháš?', '<div class="chips">' + TAGS.map(([v, e, t]) => `<button type="button" class="chip${v === tDraft.tag ? ' on' : ''}" data-tt="${v}">${esc(t)}</button>`).join('') + '</div>' +
        `<input type="text" id="tt-text" style="margin-top:10px" value="${esc(pre.text || '')}" placeholder="alebo napíš vlastné, napr. paradajky" enterkeyhint="done">`) +
      grp('Ako dlho?', '<div class="chips seg">' + [7, 14, 21].map(n => `<button type="button" class="chip${n === 14 ? ' on' : ''}" data-td="${n}">${n} dní</button>`).join('') + '</div>') +
      '<p class="tiny" style="margin:0 4px 12px">Väčšie zmeny v strave a lieky vždy najprv preber s lekárom.</p>' +
      `<div class="savebar"><button type="button" class="btn primary" data-act="test-start">Začať dnes</button></div>`;
    openSheet('mini-sheet');
  }

  // Spojený verdikt s aktuálnym nastavením výpočtu (pre Dnes a prehľad pre lekára)
  function computeSuspects() {
    const fromH = meta.fromH != null ? meta.fromH : 0, toH = meta.toH != null ? meta.toH : 6, minN = meta.minN || 5;
    FD = focusData('all');
    OUT = FD.out;
    const r = anz('all', entries, days, { fromH, toH, minN, riskTags: riskTags() });
    if (r.totalN < 10 || r.symptomCount < 3) return [];
    lastR = r;
    const r2 = toH < 12 ? anz('all', entries, days, { fromH: 12, toH: 48, minN, riskTags: riskTags() }) : null;
    return buildSuspects(r, r2 && r2.totalN >= 10 ? r2 : null, bwz('all', entries, days));
  }


  // ---------- Zameranie výsledkov: všetky ťažkosti, jeden druh, alebo stolica ----------
  // Výpočty sú rovnaké; mení sa len, čo sa ráta ako „ťažkosti“. Pri jednom druhu sú ostatné
  // ťažkosti dňom „bez tohto druhu“. Pri stolici sa ráta riedka (Bristol 5–7) alebo tvrdá (1–2)
  // stolica 6–36 h po jedle a vyhodnocujú sa len dni, keď je stolica zapísaná.
  let insFocus = 'all';
  let FD = null;   // údaje posledného výpočtu (podľa zamerania)
  const LOOSE = new Set(['b5', 'b6', 'b7', 'makka', 'hnacka']);
  const HARD = new Set(['b1', 'b2', 'tvrda']);
  const STOOL_SEV = { b1: 6, b2: 4, b5: 4, b6: 6, b7: 8, makka: 4, hnacka: 7, tvrda: 5 };

  // jazyk výsledkov podľa zamerania
  let OUT = outFor('all', 6);
  function outFor(f, toH) {
    if (f.startsWith('stool:')) {
      const w = f === 'stool:loose' ? 'riedka' : 'tvrdá';
      return { after: `bola o 6–36 h ${w} stolica`, afterShort: `bola ${w} stolica`, dayHad: `bola ${w} stolica`, ev: `${w} stolica`, late: false, delay: false, label: `${w} stolica` };
    }
    const k = f.startsWith('kind:') ? ' (' + f.slice(5) + ')' : '';
    return { after: `prišli do ${toH} h ťažkosti${k}`, afterShort: `prišli ťažkosti${k}`, dayHad: `boli ťažkosti${k}`, ev: 'ťažkosti' + k, late: true, delay: true, label: k ? f.slice(5) : 'všetky ťažkosti' };
  }

  // aké zamerania majú zmysel: druh aspoň 3×, stolica aspoň 3×
  function focusOptions() {
    const opts = [['all', 'Všetky']];
    const kc = {};
    entries.filter(e => e.type === 'symptom').forEach(e => (e.kinds || []).forEach(k => { kc[k] = (kc[k] || 0) + 1; }));
    Object.entries(kc).filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).forEach(([k]) => opts.push(['kind:' + k, k]));
    const st = entries.filter(e => e.type === 'stool');
    if (st.filter(e => LOOSE.has(e.stool)).length >= 3) opts.push(['stool:loose', 'riedka stolica']);
    if (st.filter(e => HARD.has(e.stool)).length >= 3) opts.push(['stool:hard', 'tvrdá stolica']);
    return opts;
  }

  // strict = vyhodnotiť len dni, o ktorých niečo vieme; inak je nezapísaný deň dňom bez ťažkostí
  const strictDays = (D, strict) => Object.defineProperty(D, '_strict', { value: strict, enumerable: false });

  // údaje a nastavenie výpočtu pre zameranie
  function focusData(f) {
    const fromH = meta.fromH != null ? meta.fromH : 0, toH = meta.toH != null ? meta.toH : 6, minN = meta.minN || 5;
    const base = { fromH, toH, minN, riskTags: riskTags() };
    if (!f || f === 'all') return { f: 'all', E: entries, D: days, opts: base, out: outFor('all', toH) };
    if (f.startsWith('kind:')) {
      const k = f.slice(5);
      const has = e => (e.kinds || []).includes(k);
      const E = entries.filter(e => e.type !== 'symptom' || has(e));
      const strict = Analysis.usesMarks(entries, days);
      const D = Object.assign({}, days);
      // deň s inými ťažkosťami je pre tento druh „bez ťažkostí“
      const withK = new Set(entries.filter(e => e.type === 'symptom' && has(e)).map(e => dayOf(e.ts)));
      entries.filter(e => e.type === 'symptom' && !has(e)).forEach(e => {
        const d = dayOf(e.ts);
        if (!withK.has(d)) D[d] = Object.assign({ date: d }, D[d], { noSymptoms: true });
      });
      return { f, E, D: strictDays(D, strict), opts: base, out: outFor(f, toH) };
    }
    // stolica: riedka alebo tvrdá stolica ako „ťažkosti“
    const set = f === 'stool:loose' ? LOOSE : HARD;
    const pseudo = entries.filter(e => e.type === 'stool' && set.has(e.stool))
      .map(e => ({ id: 'st-' + e.id, type: 'symptom', ts: e.ts, desc: e.desc, severity: STOOL_SEV[e.stool] || 5, kinds: [] }));
    const E = entries.filter(e => e.type !== 'symptom' && e.type !== 'stool').concat(pseudo);
    const D = {};
    Object.entries(days).forEach(([d, v]) => { const c = Object.assign({}, v); delete c.noSymptoms; D[d] = c; });
    const hitDays = new Set(pseudo.map(e => dayOf(e.ts)));
    entries.filter(e => e.type === 'stool').forEach(e => {
      const d = dayOf(e.ts);
      if (!hitDays.has(d)) D[d] = Object.assign({ date: d }, D[d], { noSymptoms: true });
    });
    return { f, E, D: strictDays(D, true), opts: Object.assign({}, base, { fromH: 6, toH: 36 }), out: outFor(f, 36) };
  }

  // výber zamerania nad výsledkami
  function focusBar() {
    const opts = focusOptions();
    if (opts.length < 2) return '';
    if (!opts.some(([k]) => k === insFocus)) insFocus = 'all';
    return `<div class="focus" role="group" aria-label="Zameranie výsledkov"><span class="tiny">Čo vyhodnotiť:</span>
      <div class="chips focus-chips">${opts.map(([k, l]) => `<button type="button" class="chip${k === insFocus ? ' on' : ''}" data-focus="${esc(k)}">${esc(l)}</button>`).join('')}</div></div>`;
  }
  // ---------- Týždenný prehľad ----------
  // V nedeľu večer, v pondelok a utorok ukáže zhrnutie posledného týždňa v porovnaní s predošlým.
  function weekStats(endDay) {
    const list = [];
    for (let i = 0; i < 7; i++) list.push(dateStr(parseDay(endDay).getTime() - i * DAY + 12 * 3600e3));
    const set = new Set(list);
    const E = entries.filter(e => set.has(dayOf(e.ts)));
    const sym = E.filter(e => e.type === 'symptom');
    const symDays = new Set(sym.map(e => dayOf(e.ts)));
    const logged = new Set(E.map(e => dayOf(e.ts)));
    const known = list.filter(d => symDays.has(d) || (days[d] && days[d].noSymptoms)).length;
    const sev = sym.map(e => e.severity).filter(x => x != null);
    const risk = riskTags();
    let riskN = 0;
    E.filter(e => e.type === 'food').forEach(e => { if (Analysis.mealTags(e).some(t => risk.includes(t))) riskN++; });
    return { symDays: symDays.size, logged: logged.size, known, avg: sev.length ? sev.reduce((a, b) => a + b, 0) / sev.length : null, riskN, food: E.filter(e => e.type === 'food').length };
  }

  function weekHtml() {
    const now = new Date();
    const wd = now.getDay(), hr = now.getHours();
    if (!((wd === 0 && hr >= 17) || wd === 1 || wd === 2)) return '';
    // týždeň končí v nedeľu: v nedeľu večer dnešok, inak posledná nedeľa
    const back = wd === 0 ? 0 : wd;
    const end = dateStr(parseDay(todayStr()).getTime() - back * DAY + 12 * 3600e3);
    if (meta.weekSeen === end) return '';
    const A = weekStats(end), B = weekStats(dateStr(parseDay(end).getTime() - 7 * DAY + 12 * 3600e3));
    if (A.logged < 3) return '';
    const cmp = B.logged >= 3 ? (A.symDays < B.symDays ? `o ${B.symDays - A.symDays} menej ako minulý týždeň` : A.symDays > B.symDays ? `o ${A.symDays - B.symDays} viac ako minulý týždeň` : 'rovnako ako minulý týždeň') : '';
    let tip;
    if (A.known < 5) tip = 'Pri ' + (7 - A.known) + ' dňoch nevieme, či boli bez ťažkostí. Ťukni večer na „Deň bez ťažkostí“, spresní to vyhodnotenie.';
    else {
      const top = computeSuspects()[0];
      tip = top && top.score >= 2 ? `Najväčšie podozrenie zostáva ${top.name}. Podrobnosti sú v Súvislostiach.` : 'Zapisuj ďalej, údaje pribúdajú.';
    }
    const bar = n => `<span class="wk-bar"><i style="width:${Math.round(n / 7 * 100)}%"></i></span>`;
    return `<div class="card week"><div class="res-top"><h3>Tvoj týždeň</h3><button type="button" class="x" data-act="week-hide" data-end="${end}" aria-label="Skryť">✕</button></div>
      <div class="wk"><span>Dni s ťažkosťami</span>${bar(A.symDays)}<b>${A.symDays} zo 7</b></div>
      ${cmp ? `<p class="tiny" style="margin:2px 0 8px">${cmp}</p>` : ''}
      <div class="wk"><span>Dni so záznamom</span>${bar(A.logged)}<b>${A.logged} zo 7</b></div>
      ${A.avg != null ? `<p class="small muted" style="margin:8px 0 0">Priemerná sila ťažkostí ${A.avg.toFixed(1).replace('.', ',')}/10${B.avg != null ? ' (minulý týždeň ' + B.avg.toFixed(1).replace('.', ',') + ')' : ''}.</p>` : ''}
      ${riskTags().length ? `<p class="small muted" style="margin:4px 0 0">Jedlá s tvojimi rizikovými surovinami: ${A.riskN}×${B.logged >= 3 ? ' (minulý týždeň ' + B.riskN + '×)' : ''}.</p>` : ''}
      <p class="small" style="margin:10px 0 0">${esc(tip)}</p></div>`;
  }

  // ---------- Opätovné zavedenie (po vzore Monash) ----------
  // Po vynechaní sa podozrivá vec 3 dni za sebou zje v stúpajúcej dávke a sleduje sa, či a kedy prídu ťažkosti.
  // [porcia, názov, koho/čo (zjedz …), po čom (prišli po …)]
  const RI_DOSES = [['mala', 'malá porcia', 'malú porciu', 'malej porcii'], ['normalna', 'bežná porcia', 'bežnú porciu', 'bežnej porcii'], ['velka', 'väčšia porcia', 'väčšiu porciu', 'väčšej porcii']];
  let riDraft = null;

  function reintroInfo() {
    const r = meta.reintro;
    if (!r) return null;
    const day = Math.floor((parseDay(todayStr()).getTime() - r.start) / DAY);   // 0, 1, 2 = dni dávok
    const sym = entries.filter(e => e.type === 'symptom');
    // ťažkosti do 24 h po každej zjedenej dávke
    const res = r.doses.map((d, i) => {
      if (!d.ts) return { i, eaten: false };
      const after = sym.filter(e => e.ts >= d.ts && e.ts <= d.ts + 24 * 3600e3);
      return { i, eaten: true, ts: d.ts, n: after.length, max: after.length ? Math.max(...after.map(e => e.severity || 1)) : 0,
        delay: after.length ? (Math.min(...after.map(e => e.ts)) - d.ts) / 3600e3 : null };
    });
    // porovnanie: koľko dní s ťažkosťami bolo 14 dní pred začiatkom
    const symDays = new Set(sym.map(e => dayOf(e.ts)));
    let base = 0;
    for (let i = 1; i <= 14; i++) if (symDays.has(dateStr(r.start - i * DAY + 12 * 3600e3))) base++;
    const lastEaten = res.filter(x => x.eaten).pop();
    const finished = day >= 4 || (res.every(x => x.eaten) && Date.now() - res[2].ts > 24 * 3600e3);
    return { r, day, res, base, finished, todayDose: day >= 0 && day <= 2 ? day : -1, lastEaten };
  }

  // výsledok jednou vetou
  function reintroVerdict(i) {
    const bad = i.res.filter(x => x.eaten && x.max >= 4);
    const mild = i.res.filter(x => x.eaten && x.n && x.max < 4);
    if (!i.res.some(x => x.eaten)) return ['sus', 'Žiadna dávka nie je zapísaná.'];
    if (!bad.length) return ['ok', mild.length ? 'Prišli len slabé ťažkosti. Zdá sa, že to znášaš dobre.' : 'Po žiadnej dávke neprišli ťažkosti. Zdá sa, že to znášaš dobre.'];
    if (bad[0].i === 0) return ['bad', 'Ťažkosti prišli už po malej porcii. Vadí aj malé množstvo.'];
    return ['bad', `Malú porciu si zniesla, ťažkosti prišli až po ${RI_DOSES[bad[0].i][3]}. Rozhoduje teda množstvo.`];
  }

  function reintroBannerHtml() {
    const i = reintroInfo();
    if (!i) return '';
    if (i.finished) return `<div class="banner test"><div><b>Zavádzanie: ${esc(i.r.what)}</b>Hotovo. Výsledok nájdeš v Súvislostiach, časť Moje.</div></div>`;
    if (i.todayDose < 0) return '';
    const d = i.r.doses[i.todayDose];
    if (d.ts) {
      const h = (Date.now() - d.ts) / 3600e3;
      return `<div class="banner test"><div><b>Zavádzanie: ${esc(i.r.what)} · deň ${i.todayDose + 1} z 3</b>${h < 8 ? 'Dávka zjedená. Ak prídu ťažkosti, zapíš ich hneď nižšie.' : 'Dnešná dávka je za tebou.'}</div></div>`;
    }
    return `<div class="banner test"><div><b>Zavádzanie: ${esc(i.r.what)} · deň ${i.todayDose + 1} z 3</b>Dnes zjedz <b>${RI_DOSES[i.todayDose][2]}</b>, ideálne na obed.</div>
      <button type="button" class="btn small primary" data-act="ri-dose">Zjedla som</button></div>`;
  }

  function reintroHtml() {
    const i = reintroInfo();
    if (!i) {
      return `<div class="card"><h2>Opätovné zavedenie</h2><p class="small muted" style="margin:0 0 10px">Keď bolo bez niečoho lepšie, overí sa to návratom:
        3 dni po sebe malá, bežná a väčšia porcia. Ukáže, či to vadí a od akého množstva.</p>
        <button type="button" class="btn small" data-act="ri-new">Začať zavádzanie</button></div>`;
    }
    const rows = i.res.map(x => `<div class="ri-row"><span>Deň ${x.i + 1} · ${RI_DOSES[x.i][1]}</span>${!x.eaten ? '<span class="ev-o wait">nezjedené</span>'
      : x.n ? `<span class="ev-o ${x.max >= 4 ? 'hit' : 'wait'}">ťažkosti ${x.max}/10${x.delay != null ? ' o ' + Math.max(1, Math.round(x.delay)) + ' h' : ''}</span>`
      : Date.now() - x.ts < 24 * 3600e3 ? '<span class="ev-o wait">sleduje sa</span>' : '<span class="ev-o ok">bez ťažkostí</span>'}</div>`).join('');
    const vt = reintroVerdict(i)[1];
    const showV = i.finished || i.res.some(x => x.eaten && x.max >= 4);
    return `<div class="card"><h2>Zavádzanie: ${esc(i.r.what)}</h2>${rows}
      <p class="tiny" style="margin:10px 0 0">Pred začiatkom: ťažkosti ${i.base} zo 14 dní.</p>
      ${showV ? `<p class="small" style="margin:10px 0 0"><b>${vt}</b></p>` : '<p class="small muted" style="margin:10px 0 0">Ťažkosti sa sledujú 24 h po každej dávke.</p>'}
      <div class="stack" style="margin-top:12px">${i.res.some(x => x.eaten) ? `<button type="button" class="btn small primary" data-act="ri-end">Ukončiť a zapísať výsledok</button>` : ''}
        <button type="button" class="btn small ghost" data-act="ri-cancel">Zrušiť zavádzanie</button></div></div>`;
  }

  function openReintroNew(pre) {
    pre = pre || {};
    if (meta.test || blindRuns()) { toast('Najprv ukonči prebiehajúci test.'); return; }
    riDraft = { tag: pre.tag || null };
    $('#mini-sheet').innerHTML = `<div class="sheet-head"><h2>Opätovné zavedenie</h2><button type="button" class="x" data-act="mini-close" aria-label="Zavrieť">✕</button></div>` +
      grp('Čo zavedieš späť?', '<div class="chips">' + TAGS.map(([v, e, t]) => `<button type="button" class="chip${v === riDraft.tag ? ' on' : ''}" data-rt="${v}">${esc(t)}</button>`).join('') + '</div>' +
        `<input type="text" id="ri-text" style="margin-top:10px" value="${esc(pre.text || '')}" placeholder="alebo konkrétne jedlo, napr. mlieko" enterkeyhint="done">`) +
      grp('Ako na to', `<ol class="steps small"><li>Deň 1: <b>malá porcia</b>, deň 2: <b>bežná</b>, deň 3: <b>väčšia</b>.</li>
        <li>Inak jedz ako počas vynechania, nič ďalšie nové.</li><li>Ak prídu silné ťažkosti, ďalšiu dávku vynechaj.</li></ol>`) +
      '<p class="tiny" style="margin:0 4px 12px">Pri alergii (vyrážky, opuch, dýchavičnosť) zavádzanie nerob a choď k lekárovi.</p>' +
      `<div class="savebar"><button type="button" class="btn primary" data-act="ri-start">Začať dnes</button></div>`;
    openSheet('mini-sheet');
  }

  // ---------- Najlepšie a najhoršie dni ----------
  function bestWorstHtml() {
    const bw = FD ? bwz(FD.f, FD.E, FD.D) : bwz('all', entries, days);
    if (!bw) return '';
    const lab2 = r => r.key.startsWith('tag:') ? tagLabel(r.label) : r.label;
    const chips = (list, cls) => list.length ? '<div class="pending">' + list.map(r => `<span class="${cls}">${esc(lab2(r))}</span>`).join('') + '</div>' : '<p class="tiny" style="margin:0">nič výrazné</p>';
    return `<div class="card"><h2>Najhoršie a najlepšie dni</h2>
      <p class="tiny" style="margin:0 0 10px">Najhoršie: ${bw.worst.map(x => fmtDayHead(x.date) + ' (' + x.sev + '/10)').join(', ')}.<br>Najlepšie: ${bw.best.map(fmtDayHead).join(', ')}.</p>
      <h4 class="mini-h">Jedlo sa len v najhorších dňoch</h4>${chips(bw.onlyWorst, 'risk')}
      <h4 class="mini-h">Jedlo sa len v najlepších dňoch</h4>${chips(bw.onlyBest, 'good')}
      ${bothHtml(bw.both, chips)}</div>`;
  }
  // Čo bolo v najlepších aj najhorších dňoch: ak je to podozrivé z inej strany (napr. dávka za deň),
  // netvrdíme, že to nerozhoduje
  function bothHtml(both, chips) {
    if (!both.length) return '';
    const id = x => x.key.startsWith('w:') ? x.key.slice(2) : x.key;
    const susOf = x => { const s = lastSus.get(id(x)); return s && s.verdict !== 'none' ? s : null; };
    const dose = both.filter(x => susOf(x) && doseOnly(susOf(x)));
    const other = both.filter(x => susOf(x) && !dose.includes(x));
    const plain = both.filter(x => !susOf(x));
    return (dose.length ? `<h4 class="mini-h">Bolo v oboch, ale záleží asi na množstve</h4>${chips(dose, 'risk')}` : '') +
      (other.length ? `<h4 class="mini-h">Bolo v oboch, no po jedle vyzerá podozrivo</h4>${chips(other, 'risk')}` : '') +
      (plain.length ? `<h4 class="mini-h">Bolo v oboch, takže asi nerozhoduje</h4>${chips(plain, '')}` : '');
  }

  let insTab = 'sus';
  let lastR = null;
  const INS_TABS = [['sus', 'Podozrivé'], ['good', 'Dobré'], ['days', 'Dni'], ['mine', 'Moje']];

  function renderInsights() {
    const el = $('#view-insights');
    const fromH = meta.fromH != null ? meta.fromH : 0;
    const toH = meta.toH != null ? meta.toH : 6;
    const minN = meta.minN || 5;
    const fb = insTab !== 'mine' ? focusBar() : '';
    const fd = focusData(insFocus);
    FD = fd;
    OUT = fd.out;
    const r = anz(fd.f, fd.E, fd.D, fd.opts);

    let h = `<header class="lt"><div><h1>Súvislosti</h1><p>Po čom je horšie a po čom dobre.</p></div><button type="button" class="help-q" data-act="help" data-sec="insights" aria-label="Pomocník">?</button></header>
      <div class="segbar">${INS_TABS.map(([k, l]) => `<button type="button" class="${k === insTab ? 'on' : ''}" data-ins="${k}">${l}</button>`).join('')}</div>` + fb;
    const note = `<p class="foot">Len pomôcka, nie diagnóza. Čísla ukazujú, čo sa časovo zhoduje, nie čo ťažkosti naozaj spôsobuje. Jedlo ani lieky nevynechávaj bez dohody s lekárom.</p>`;

    if (insTab === 'mine') {
      h += blindHtml() + lactoseHtml() + findingsHtml() + reintroHtml() + testHtml();
      h += `<div class="card"><h2>Prehľad pre lekára</h2><p class="small muted" style="margin:0 0 10px">Krátke zhrnutie posledných 30 dní na jednu stranu.</p>
        <button type="button" class="btn small" data-act="report">Otvoriť prehľad</button></div>`;
      h += `<div class="card"><h3>Ako čítať výsledky</h3><p class="small muted" style="margin:0">
        <b>2×</b> znamená, že po tomto jedle prišli ťažkosti dvakrát častejšie ako po ostatných.
        Jedno jedlo obsahuje viac surovín, preto môže vyzerať podozrivo aj niečo, čo sa jedáva spolu s pravým vinníkom.
        Bodky ukazujú, koľko údajov za číslom je: jedna bodka je málo údajov, tri sú silnejší vzorec.
        „Výrazne“ znamená, že inak sa ťažkosti v sledovanom čase neobjavili vôbec.</p></div>`;
      h += `<div class="card"><h3>Nastavenie výpočtu</h3><div class="opts">
        <label>Ťažkosti od${sel('o-from', fromH, [[0, '0 h'], [1, '1 h'], [2, '2 h'], [3, '3 h']])}</label>
        <label>do${sel('o-to', toH, [[2, '2 h'], [3, '3 h'], [4, '4 h'], [6, '6 h'], [8, '8 h'], [12, '12 h'], [24, '24 h']])}</label>
        <label>Min. výskytov${sel('o-min', minN, [[3, '3×'], [5, '5×'], [8, '8×'], [10, '10×']])}</label>
      </div><p class="tiny" style="margin:8px 0 0">Ťažkosti sa priradia k jedlu, ak prišli ${fromH}–${toH} h po ňom.</p></div>`;
      el.innerHTML = h + note;
      return;
    }

    if (r.totalN < 10 || r.symptomCount < 3) {
      const p = Math.round((Math.min(r.totalN, 10) / 10 * 0.6 + Math.min(r.symptomCount, 3) / 3 * 0.4) * 100);
      h += `<div class="card"><h3>Zbierame údaje</h3><div class="prog"><i style="width:${p}%"></i></div>
        <p class="muted small" style="margin:10px 0 0">Zatiaľ ${r.totalN} z 10 jedál a ${r.symptomCount} z 3 záznamov ťažkostí.
        Vyhodnotenie začne dávať zmysel asi po 2 týždňoch. Zapisuj aj dni bez ťažkostí, sú rovnako dôležité.</p>
        ${pendingList(r.foodsPending, minN, true)}</div>`;
      el.innerHTML = h + note;
      return;
    }

    lastR = r;
    const r2 = OUT.late && toH < 12 ? anz(fd.f, fd.E, fd.D, { fromH: 12, toH: 48, minN, riskTags: riskTags() }) : null;
    const bw = bwz(fd.f, fd.E, fd.D);
    const sus = buildSuspects(r, r2 && r2.totalN >= 10 ? r2 : null, bw);
    // čo je podozrivé z iného pohľadu (napr. dávka za deň), nepatrí medzi dobre znášané
    const tol = toleratedList(r).filter(x => !sus.some(s => s.id === x.key));
    if (insTab === 'sus') {
      const shown = groupSuspects(sus);
      const hero = shown[0] && shown[0].score >= 2 ? shown[0] : null;
      const others = shown.filter(s => s !== hero).slice(0, 8);
      h += hero ? heroHtml(hero) : `<div class="card"><h2>V skratke</h2><p class="small muted" style="margin:0">Zatiaľ nič nevyzerá výrazne podozrivo.
        Zapisuj ďalej, najmä aj dni bez ťažkostí.</p></div>`;
      if (others.length) h += `<div class="card"><h2>${hero ? 'Ďalšie podozrenia' : 'Možné podozrenia'}</h2>${susRowsHtml(others)}</div>`;
      h += `<div class="card"><h2>Najlepšie znášané</h2>` + (tol.length
        ? '<div class="pending">' + tol.slice(0, 6).map(x => `<span class="good">${esc(resName(x))}</span>`).join('') + '</div>'
        : '<p class="small muted" style="margin:0">Zatiaľ málo údajov.</p>') +
        `<p class="tiny" style="margin:12px 0 0">Z ${r.totalN} jedál a ${r.symptomCount} záznamov (${OUT.label}). Nasledovali po ${pct(r.baseRate)} jedál.</p></div>`;

      // pôvodné podrobné výpočty ostávajú, ale zbalené
      h += `<details class="calc"><summary>Všetky výpočty</summary>`;
      h += `<div class="card"><h2>Jedlá a suroviny</h2>`;
      h += resList(r.foods, 'meal', `Zatiaľ žiadna surovina nemá ${minN} výskytov.`);
      h += pendingList(r.foodsPending, minN, true) + '</div>';

      if (r.ctx.length || r.ctxPending.length) {
        h += `<div class="card"><h2>Skupiny a okolnosti jedla</h2>`;
        h += resList(r.ctx, 'meal');
        h += pendingList(r.ctxPending, minN, false) + '</div>';
      }

      h += `<div class="card"><h2>Rizikové jedlo – kedy vadí viac</h2>`;
      if (!riskTags().length) {
        h += `<p class="small muted" style="margin:0">Nastav si svoje intolerancie v <b>Nastaveniach</b>. Potom tu uvidíš, či rizikové jedlo vadí viac
          keď nie je z domu, pri strese, počas menštruácie a či pomáha enzým.</p>`;
      } else if (!r.riskCtx.length) {
        h += `<p class="small muted" style="margin:0">Zatiaľ málo rizikových jedál na porovnanie (treba aspoň 3 v každej skupine).</p>`;
      } else {
        h += `<p class="tiny" style="margin:0 0 6px">Porovnáva len jedlá s tvojimi rizikovými surovinami. Zelená = ťažkosti zriedkavejšie.</p>`;
        h += r.riskCtx.map(x => resItem(x.ratio < 0.7 && x.withN >= 3 ? Object.assign({}, x, { level: 'good' }) : x, 'risk')).join('');
      }
      h += '</div>';

      if (r.stacking.length) {
        h += `<div class="card"><h2>Hromadenie</h2><p class="tiny" style="margin:0 0 6px">Vadí, keď sa tá istá skupina za 12 h nazbiera viackrát?</p>`;
        h += resList(r.stacking, 'stack');
        h += '</div>';
      }

      if (r2 && r2.totalN >= 10) {
        const late = r2.foods.concat(r2.ctx.filter(x => x.key.startsWith('tag:'))).filter(x => x.level !== 'none').sort((a, b) => b.ratio - a.ratio || b.rateWith - a.rateWith);
        h += `<div class="card"><h2>Na druhý deň (12–48 h)</h2><p class="tiny" style="margin:0 0 6px">Niektoré intolerancie sa prejavia až neskôr. Tu sú jedlá, po ktorých prišli ťažkosti o 12–48 h.</p>`;
        h += late.length ? late.slice(0, 15).map(x => resItem(x, 'meal')).join('') : '<p class="muted small" style="margin:4px 0">Nič výrazné.</p>';
        h += '</div>';
      }
      h += '</details>';
      if (r.skipped) h += `<p class="foot">${r.skipped} jedál nie je zarátaných, lebo v ten deň nie sú zapísané ťažkosti ani „Deň bez ťažkostí“.</p>`;
    }

    if (insTab === 'good') {
      h += `<div class="card"><h2>Čo znášam dobre</h2>` + (tol.length
        ? `<p class="tiny" style="margin:0 0 6px">Po týchto jedlách prichádzajú ťažkosti zriedkavo.</p>` +
          tol.map(x => `<div class="res lvl-good"><div class="res-top"><span class="res-name">${esc(resName(x))}</span><span class="ratio">${x.withHit} z ${x.withN}</span></div>
            <div class="res-txt">Ťažkosti prišli po <b>${x.withHit} z ${x.withN}</b> jedál. Po ostatných ${x.outHit} z ${x.outN}.</div></div>`).join('')
        : '<p class="small muted" style="margin:0">Zatiaľ málo údajov. Objavia sa tu jedlá, po ktorých býva pokoj.</p>') + '</div>';
      const goodCtx = r.riskCtx.filter(x => x.ratio < 0.7 && x.withN >= 3);
      if (goodCtx.length) {
        h += `<div class="card"><h2>Kedy rizikové jedlo vadí menej</h2>` + goodCtx.map(x => resItem(Object.assign({}, x, { level: 'good' }), 'risk')).join('') + '</div>';
      }
      const bw = FD ? bwz(FD.f, FD.E, FD.D) : bwz('all', entries, days);
      if (bw && bw.onlyBest.length) {
        h += `<div class="card"><h2>Jedlo sa len v najlepších dňoch</h2><p class="tiny" style="margin:0 0 8px">Najlepšie dni: ${bw.best.map(fmtDayHead).join(', ')}.</p>
          <div class="pending">${bw.onlyBest.map(x => `<span class="good">${esc(x.key.startsWith('tag:') ? tagLabel(x.label) : x.label)}</span>`).join('')}</div></div>`;
      }
    }

    if (insTab === 'days') {
      h += trendHtml();
      if (insFocus === 'all') h += medsHtml();
      if (r.loads && r.loads.length) {
        h += `<div class="card"><h2>Dávka za deň</h2><p class="tiny" style="margin:0 0 6px">Pri intoleranciách rozhoduje množstvo. Porovnáva dni, keď sa skupina nazbierala (2 a viac porcií), s ostatnými. Veľká porcia sa ráta viac, s enzýmom menej.</p>`;
        h += resList(r.loads, 'load');
        h += '</div>';
      }
      h += `<div class="card"><h2>Okolnosti dňa</h2><p class="tiny" style="margin:0 0 6px">Porovnáva dni s ťažkosťami a bez nich (${r.dayTotal} dní s údajmi).</p>`;
      h += (r.days.length ? resList(r.days, 'day') : '<p class="small muted" style="margin:0">Zatiaľ málo údajov o spánku, pohybe, pití a menštruácii.</p>');
      h += pendingList(r.daysPending, minN, false) + '</div>';
      h += bestWorstHtml();
    }

    el.innerHTML = h + note;
  }


  // ---------- Je to lepšie? (dni s ťažkosťami po týždňoch) ----------
  // Udalosti na grafe: začiatok testu a zavádzania (meta.history) a uložené zistenia.
  const eventLog = () => meta.history || [];
  async function addHistory(txt) {
    await setMeta('history', eventLog().concat([{ ts: Date.now(), txt }]).slice(-50));
  }

  // pondelok týždňa, do ktorého patrí deň (ako reťazec RRRR-MM-DD)
  function weekStart(ds) {
    const d = parseDay(ds);
    const back = (d.getDay() + 6) % 7;
    return dateStr(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back, 12).getTime());
  }
  const addDays = (ds, n) => { const d = parseDay(ds); return dateStr(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12).getTime()); };
  const shortDate = ds => { const d = parseDay(ds); return d.getDate() + '. ' + (d.getMonth() + 1) + '.'; };

  function weeklyTrend(maxWeeks) {
    if (!entries.length) return [];
    const today = todayStr();
    const first = entries.reduce((m, e) => Math.min(m, e.ts), Infinity);
    const ix = dayIndex();
    const logged = new Set(entries.map(e => dayOf(e.ts)));
    const sevByDay = ix.sev;
    let ws = weekStart(today);
    const firstWs = weekStart(dayOf(first));
    const weeks = [];
    while (weeks.length < maxWeeks && ws >= firstWs) {
      let n = 0, sym = 0, known = 0, sevSum = 0, sevN = 0;
      for (let i = 0; i < 7; i++) {
        const d = addDays(ws, i);
        if (d > today) break;
        n++;
        const s = sevByDay[d];
        if (s) { sym++; known++; sevSum += s; sevN++; } else if (days[d] && days[d].noSymptoms) known++;
      }
      const lg = [...Array(n)].filter((_, i) => logged.has(addDays(ws, i))).length;
      weeks.unshift({ ws, n, sym, known, logged: lg, avg: sevN ? sevSum / sevN : null, current: ws === weekStart(today) });
      ws = addDays(ws, -7);
    }
    return weeks;
  }

  function trendEvents(weeks) {
    if (!weeks.length) return [];
    const from = parseDay(weeks[0].ws).getTime();
    const ev = eventLog().map(h => ({ ts: h.ts, txt: h.txt }))
      .concat(findings().filter(f => f.ts).map(f => ({ ts: f.ts, txt: 'zistenie: ' + f.text + ' – ' + FND_TXT[f.status] })));
    return ev.filter(x => x.ts >= from).sort((a, b) => a.ts - b.ts)
      .map(x => ({ ...x, wi: weeks.findIndex(w => w.ws === weekStart(dayOf(x.ts))) })).filter(x => x.wi >= 0);
  }

  // porovnanie posledných 4 ukončených týždňov s predošlými 4 (len týždne s údajmi)
  function trendVerdict(weeks) {
    const done = weeks.filter(w => !w.current && w.logged >= 3);
    if (done.length < 4) return null;
    const rate = list => list.reduce((a, w) => a + w.sym / w.n * 7, 0) / list.length;
    const recent = done.slice(-4), prev = done.slice(-8, -4);
    const a = rate(recent), f = x => x.toFixed(1).replace('.', ',');
    if (prev.length < 2) return { text: `Posledné týždne ťažkosti priemerne ${f(a)} dňa týždenne.`, word: '', tone: '' };
    const b = rate(prev), diff = a - b;
    const tone = diff <= -0.5 ? 'good' : diff >= 0.5 ? 'bad' : '';
    return { text: `Posledné 4 týždne ťažkosti priemerne ${f(a)} dňa týždenne, predtým ${f(b)}.`, word: tone === 'good' ? 'Lepšie.' : tone === 'bad' ? 'Horšie.' : 'Zhruba rovnako.', tone };
  }

  // forReport: bez karty, do prehľadu pre lekára
  function trendHtml(forReport) {
    const weeks = weeklyTrend(12);
    const usable = weeks.filter(w => w.logged >= 3);
    if (usable.length < 2) return '';
    const ev = trendEvents(weeks);
    const W = 300, Hh = 120, top = 10, base = 92, N = weeks.length, bw = W / N;
    let svg = '';
    for (let y = 0; y <= 7; y += 7) svg += `<line x1="0" y1="${base - (y / 7) * (base - top)}" x2="${W}" y2="${base - (y / 7) * (base - top)}" stroke="var(--line)" stroke-width="${y ? 0.6 : 1}"${y ? ' stroke-dasharray="2 3"' : ''}/>`;
    weeks.forEach((w, i) => {
      const x = i * bw + bw * 0.18, wd = bw * 0.64;
      const thin = w.logged < 3;
      if (w.sym) {
        const h = (w.sym / 7) * (base - top);
        svg += `<rect x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${wd.toFixed(1)}" height="${h.toFixed(1)}" rx="2.5" fill="${sevColor(Math.round(w.avg))}"${thin ? ' opacity=".35"' : ''}><title>${shortDate(w.ws)}: ${w.sym} dní s ťažkosťami</title></rect>`;
        svg += `<text x="${(x + wd / 2).toFixed(1)}" y="${(base - h - 3).toFixed(1)}" text-anchor="middle" class="v">${w.sym}</text>`;
      } else if (!thin) {
        svg += `<circle cx="${(x + wd / 2).toFixed(1)}" cy="${base - 4}" r="2.6" fill="var(--food)"><title>${shortDate(w.ws)}: bez ťažkostí</title></circle>`;
      }
      if (i === 0 || i === N - 1 || i === Math.floor((N - 1) / 2)) {
        svg += `<text x="${(x + wd / 2).toFixed(1)}" y="${base + 11}" text-anchor="middle">${w.current ? 'teraz' : shortDate(w.ws)}</text>`;
      }
    });
    // značky udalostí pod osou
    const marks = [];
    ev.forEach(x => { if (!marks.includes(x.wi)) marks.push(x.wi); });
    marks.forEach(wi => {
      const cx = wi * bw + bw / 2;
      const num = ev.findIndex(x => x.wi === wi) + 1;
      svg += `<circle cx="${cx.toFixed(1)}" cy="${base + 21}" r="5.5" fill="var(--accent)"/><text x="${cx.toFixed(1)}" y="${base + 23.6}" text-anchor="middle" class="m">${num}</text>`;
    });

    const tv = trendVerdict(weeks);
    const verdict = tv ? tv.text + (tv.word ? ' ' + (tv.tone ? `<b class="${tv.tone}">${tv.word}</b>` : tv.word) : '') : '';
    const evList = ev.length ? '<ol class="tr-ev">' + ev.map((x, i) => `<li><b>${i + 1}</b> ${esc(shortDate(dayOf(x.ts)))} ${esc(x.txt)}</li>`).join('') + '</ol>' : '';
    if (forReport) {
      return `<h3>Vývoj po týždňoch</h3><div class="trend"><svg class="rchart tr" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Počet dní s ťažkosťami v jednotlivých týždňoch">${svg}</svg>
        <p class="tiny" style="margin:2px 0 0">Stĺpec = počet dní s ťažkosťami v týždni (zo 7), farba = priemerná sila.</p>${evList}</div>`;
    }
    return `<div class="card trend"><h2>Je to lepšie?</h2>
      <svg class="rchart tr" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Počet dní s ťažkosťami v jednotlivých týždňoch">${svg}</svg>
      <p class="tiny" style="margin:2px 0 0">Stĺpec = počet dní s ťažkosťami v týždni (zo 7), farba = priemerná sila. Bledý stĺpec = málo zápisov.</p>
      ${verdict ? `<p class="small" style="margin:10px 0 0">${verdict}</p>` : ''}${evList}</div>`;
  }

  // ---------- Pomáhajú lieky a doplnky? ----------
  function medsHtml() {
    const list = Analysis.medEffects(entries, days, Date.now());
    if (!list.length) return '';
    const p = x => x.n ? x.hit / x.n : 0;
    const rows = list.map(m => {
      const lines = [];
      let tone = '';
      if (m.regular && m.before.n >= 5 && m.since.n >= 5) {
        const d = p(m.since) - p(m.before);
        const word = d <= -0.15 ? 'Odkedy ho užívaš, je ťažkostí menej.' : d >= 0.15 ? 'Odkedy ho užívaš, je ťažkostí viac.' : 'Zatiaľ bez zjavného rozdielu.';
        tone = d <= -0.15 ? 'good' : d >= 0.15 ? 'bad' : '';
        lines.push(`<b>${word}</b> Pred začatím ťažkosti ${m.before.hit} zo ${m.before.n} dní (${pct(p(m.before))}), odvtedy ${m.since.hit} z ${m.since.n} (${pct(p(m.since))}).`);
      } else if (m.with.n >= 3 && m.without.n >= 3) {
        lines.push(`V dni s ním ťažkosti ${m.with.hit} z ${m.with.n} (${pct(p(m.with))}), bez neho ${m.without.hit} z ${m.without.n} (${pct(p(m.without))}).`);
      }
      if (!m.regular && m.acute >= 2) {
        lines.push(`Pri ťažkostiach užité ${m.acute}×. Ďalšie ťažkosti do 4 h potom prišli ${m.again}×.`);
      }
      if (!lines.length) lines.push(`Užité ${m.uses}× v ${m.days} dňoch. Na porovnanie treba viac údajov.`);
      return `<div class="med-row ${tone}"><b class="med-name">${esc(m.name)}</b>${lines.map(l => `<p>${l}</p>`).join('')}</div>`;
    }).join('');
    return `<div class="card meds"><h2>Lieky a doplnky</h2>${rows}
      <p class="tiny" style="margin:10px 0 0">Lieky sa často berú práve pri ťažkostiach, preto „viac“ nemusí znamenať, že škodia. Lieky nevysadzuj bez lekára.</p></div>`;
  }
  // ---------- Slepý test mlieka ----------
  // 10 nápojov, vždy ob deň: 5× bežné a 5× bezlaktózové mlieko v poradí, ktoré pozná len pomocník.
  // Odlíši skutočnú reakciu na laktózu od očakávania. Kým test beží, nápoj je v denníku „skúšobný pohár 3“
  // (e.blind) a do vyhodnotenia sa neráta. Po odkrytí sa záznamy premenujú na to, čo v nich naozaj bolo.
  const BL_N = 10, BL_H = 8;   // počet nápojov, koľko hodín po nápoji sa sledujú ťažkosti
  const BL_TYPE = { b: 'bežné mlieko', z: 'bezlaktózové mlieko' };
  const BL_GUESS = { b: 'bežné', z: 'bezlaktózové', '?': 'neviem' };
  const blG = ml => Math.round(ml * 0.048);
  const num1 = x => String(Math.round(x * 10) / 10).replace('.', ',');
  let blDraft = null;

  const blindRuns = () => !!(meta.blind && !meta.blind.ended);

  function blindInfo() {
    const t = meta.blind;
    if (!t) return null;
    const items = t.items.map((x, i) => {
      const e = entries.find(y => y.id === x.id), ts = e ? e.ts : x.ts;
      const sym = entries.filter(y => y.type === 'symptom' && y.ts >= ts && y.ts <= ts + BL_H * 3600e3);
      return { i, ts, guess: x.guess || null, done: !!x.done, type: t.plan[i], n: sym.length,
        sev: sym.length ? Math.max(...sym.map(y => y.severity || 3)) : 0 };
    });
    const last = items[items.length - 1] || null;
    const closed = items.filter(x => x.done);
    // ďalší nápoj najskôr obdeň, nech sa reakcie neprekrývajú
    const nextDay = last ? dateStr(parseDay(dayOf(last.ts)).getTime() + 2 * DAY + 12 * 3600e3) : todayStr();
    return { t, items, last, closed, total: t.plan.length, open: last && !last.done ? last : null,
      waiting: last && !last.done && Date.now() - last.ts < BL_H * 3600e3,
      complete: closed.length === t.plan.length, canDrink: (!last || last.done) && items.length < t.plan.length && todayStr() >= nextDay,
      nextDay, strong: closed.some(x => x.sev >= 8) };
  }

  const blGuessBtns = k => ['b', 'z', '?'].map(g => `<button type="button" class="btn small${k === g ? ' primary' : ''}" data-act="bl-guess" data-v="${g}">${BL_GUESS[g]}</button>`).join('');

  function blindBannerHtml() {
    const i = blindInfo();
    if (!i || i.t.ended) return '';
    const box = (title, text, btns) => `<div class="banner nudge blind"><div><b>${title}</b>${text}</div>${btns ? `<div class="nudge-btns">${btns}</div>` : ''}</div>`;
    if (i.complete) return box('Slepý test je na konci', 'Všetky nápoje sú za tebou. Teraz sa dá odkryť, čo v nich bolo.', '<button type="button" class="btn small primary" data-act="bl-reveal">Odkryť výsledok</button>');
    const o = i.open;
    if (o && !o.guess) return box(`Slepý test · nápoj ${o.i + 1} z ${i.total}`, 'Čo to podľa chuti bolo? Odpovedz hneď, ešte pred prípadnými ťažkosťami.', blGuessBtns(null));
    if (o && i.waiting) return box(`Slepý test · nápoj ${o.i + 1} z ${i.total}`, `Vypitý o ${fmtTime(o.ts)}. Ak do ${BL_H} hodín prídu ťažkosti, zapíš ich hneď nižšie.`);
    if (o) {
      return o.n
        ? box(`Ako bolo po nápoji ${o.i + 1}?`, `Zapísané ťažkosti: ${o.n}×, najviac ${esc(o.sev)}/10.`, '<button type="button" class="btn small primary" data-act="bl-done">Sedí</button><button type="button" class="btn small" data-act="bl-sym">Pridať ďalšie</button>')
        : box(`Ako bolo po nápoji ${o.i + 1}?`, `Do ${BL_H} hodín po ňom nie sú zapísané žiadne ťažkosti.`, '<button type="button" class="btn small primary" data-act="bl-done">Bolo dobre</button><button type="button" class="btn small" data-act="bl-sym">Zapísať ťažkosti</button>');
    }
    if (i.strong) return box('Slepý test: silná reakcia', 'Po jednom z nápojov prišli silné ťažkosti. Ďalší radšej nepi a test ukonči.', '<button type="button" class="btn small primary" data-act="bl-reveal">Ukončiť a odkryť</button>');
    if (i.canDrink) return box(`Slepý test · nápoj ${i.items.length + 1} z ${i.total}`, 'Popros pomocníka o pohár a vypi ho naraz. Ak ti dnes nie je dobre, odlož ho na iný deň.', '<button type="button" class="btn small primary" data-act="bl-drink">Vypila som</button>');
    return '';
  }

  function blindHtml() {
    const i = blindInfo();
    if (!i) {
      return `<div class="card"><h2>Slepý test mlieka</h2><p class="small muted" style="margin:0 0 10px">Vadí ti naozaj laktóza, alebo skôr očakávanie? Pomocník ti pripraví ${BL_N} pohárov,
        polovicu z bežného a polovicu z bezlaktózového mlieka. Ty nevieš, ktorý je ktorý. Trvá asi 3 týždne.
        Ak ti je po mlieku zle vždy, test nepotrebuješ.</p>
        <button type="button" class="btn small" data-act="bl-new">Pripraviť slepý test</button></div>`;
    }
    if (i.t.ended) return blindResultHtml(i);
    const dots = i.t.plan.map((_, k) => `<i class="${k < i.closed.length ? 'on' : k < i.items.length ? 'now' : ''}"></i>`).join('');
    const status = i.complete ? 'Všetky nápoje sú hotové.' : i.open ? `Nápoj ${i.open.i + 1} je vypitý, sleduje sa ${BL_H} hodín.`
      : i.canDrink ? 'Ďalší nápoj môžeš mať dnes.' : `Ďalší nápoj najskôr: ${fmtDayHead(i.nextDay).toLowerCase()}.`;
    return `<div class="card"><h2>Slepý test mlieka</h2><div class="bl-dots" aria-hidden="true">${dots}</div>
      <p class="small" style="margin:8px 0">Hotové <b>${i.closed.length} z ${i.total}</b> · ${i.t.ml} ml (asi ${blG(i.t.ml)} g laktózy)</p>
      <p class="small muted" style="margin:0 0 12px">${status} Výsledok uvidíš až na konci, aby ťa neovplyvnil.</p>
      <div class="stack">${i.complete ? '<button type="button" class="btn small primary" data-act="bl-reveal">Odkryť výsledok</button>' : ''}
        <button type="button" class="btn small" data-act="bl-gate">Plán pre pomocníka</button>
        ${i.complete ? '' : '<button type="button" class="btn small ghost" data-act="bl-stop">Ukončiť predčasne</button>'}</div></div>`;
  }

  // veta výsledku + čo ďalej
  function blindVerdict(r, ml) {
    const g = blG(ml), dose = `${ml} ml bežného mlieka (asi ${g} g laktózy)`;
    const V = {
      reacts: ['bad', 'Laktóza ti v tejto dávke naozaj vadí', `Po ${dose} boli ťažkosti výrazne horšie ako po bezlaktózovom.`,
        ml > 125 ? 'Ďalší krok: rovnaký test so 125 ml ukáže, či znesieš aspoň menšie množstvo.' : 'Vadí už malé množstvo. Porozprávaj sa s lekárom, ako jesť ďalej.'],
      maybe: ['sus', 'Skôr vadí, ale istota to nie je', `Po ${dose} bolo horšie, no taký rozdiel môže vyjsť aj náhodou.`, 'Ďalší krok: test zopakuj. Ak vyjde rovnako, je to už presvedčivé.'],
      fine: ['ok', 'Túto dávku zrejme znášaš', `Po ${dose} ani po bezlaktózovom mlieku takmer neboli ťažkosti.`,
        ml < 250 ? 'Ďalší krok: skús test s 250 ml. Zistíš, či znesieš aj viac.' : 'Väčšina citlivých ľudí znesie naraz asi 12 g laktózy. Viac naraz ale môže vadiť.'],
      both: ['sus', 'Ťažkosti prišli po oboch mliekach', 'Laktóza preto zrejme nie je hlavná príčina.', 'Vadiť môže mliečna bielkovina, niečo iné v ten deň, alebo aj samotné očakávanie. Ukáž výsledok lekárovi.'],
      unclear: ['sus', 'Výsledok nie je jasný', 'Rozdiel medzi mliekami je príliš malý na záver.', 'Ďalší krok: test zopakuj v pokojnejšom období.'],
      few: ['sus', 'Málo nápojov na záver', 'Treba aspoň tri nápoje z každého mlieka.', 'Test môžeš kedykoľvek začať znova.'],
    };
    const [status, title, text, next] = V[r.verdict];
    return { status, title, text, next };
  }

  function blindResultHtml(i) {
    const r = Analysis.blindResult(i.closed), v = blindVerdict(r, i.t.ml);
    const row = (l, x) => `<div class="ri-row"><span>${l}</span><span class="ev-o ${x.hit > 1 ? 'hit' : x.hit ? 'wait' : 'ok'}">ťažkosti ${x.hit} z ${x.n} · priemer ${num1(x.avg)}/10</span></div>`;
    const eye = r.guessed ? `Podľa chuti si správne uhádla ${r.right} z ${r.guessed}.${r.seen ? ' To je veľa, takže si väčšinou vedela, čo piješ, a výsledok treba brať s rezervou.' : ' Test bol teda naozaj slepý.'}` : '';
    const again = r.verdict === 'reacts' && i.t.ml > 125 ? 125 : r.verdict === 'fine' && i.t.ml < 250 ? 250 : 0;
    return `<div class="card bl-res"><p class="tiny" style="margin:0">Slepý test mlieka · ${i.t.ml} ml · výsledok</p><h2>${v.title}</h2>
      <p class="small" style="margin:0 0 8px">${v.text}${r.verdict === 'reacts' && !r.seen ? ' A to si nevedela, čo piješ.' : ''}</p>${row('Bežné', r.b)}${row('Bezlaktózové', r.z)}
      ${eye ? `<p class="small muted" style="margin:10px 0 0">${eye}</p>` : ''}
      <p class="small" style="margin:10px 0 0"><b>${v.next}</b></p>
      <details class="bl-list"><summary>Všetky nápoje</summary>${i.closed.map(x => `<div class="ri-row"><span>${x.i + 1}. ${BL_TYPE[x.type]}<br><span class="tiny">tipovala si: ${BL_GUESS[x.guess] || '–'}</span></span>
        <span class="ev-o ${x.sev >= 3 ? 'hit' : x.sev ? 'wait' : 'ok'}">${x.sev ? esc(x.sev) + '/10' : 'dobre'}</span></div>`).join('')}</details>
      <p class="tiny" style="margin:10px 0 0">Ťažkosti = sila 3 a viac do ${BL_H} hodín po nápoji. Je to domáci test, nie diagnóza.</p>
      <div class="stack" style="margin-top:12px"><button type="button" class="btn small primary" data-act="bl-save"${again ? ` data-ml="${again}"` : ''}>Uložiť medzi zistenia</button></div></div>`;
  }

  // Koľko laktózy znáša podľa bežných jedál z denníka
  function lactoseHtml() {
    const s = memo('lact', () => Analysis.lactoseStats(entries, days, {}));
    const withL = s.bands.slice(1).reduce((a, b) => a + b.n, 0);
    if (!withL && !riskTags().includes('mliecne')) return '';
    const names = ['bez laktózy', 'do 3 g', '3 až 8 g', 'nad 8 g'], ex = ['', 'káva s mliekom, kyslá smotana', 'jogurt, zmrzlina', 'pohár mlieka, latte, kefír'];
    const rows = s.bands.map((b, k) => `<div class="lact"><span>${names[k]}${ex[k] ? `<br><span class="tiny">${ex[k]}</span>` : ''}</span>
      <span class="wk-bar"><i style="width:${b.n >= 3 ? Math.round(b.hit / b.n * 100) : 0}%"></i></span><b>${b.n ? `${b.hit} z ${b.n}` : '–'}</b></div>`).join('');
    const k = s.limit ? s.bands.indexOf(s.limit) : -1, f = s.fine ? s.bands.indexOf(s.fine) : -1;
    const txt = s.limit ? `Ťažkostí pribúda pri jedlách, kde je laktózy <b>${names[k]}</b>.${f > 0 ? ` Množstvo <b>${names[f]}</b> zatiaľ vyzerá v poriadku.` : ''}`
      : f > 0 ? `Množstvo <b>${names[f]}</b> zatiaľ vyzerá v poriadku.` : 'Zatiaľ málo údajov na určenie hranice (treba aspoň 5 jedál v pásme).';
    return `<div class="card"><h2>Koľko laktózy znášaš</h2><p class="small" style="margin:0 0 8px">${txt}</p>
      <p class="tiny" style="margin:0 0 4px">Po koľkých jedlách prišli do ${s.toH} h ťažkosti:</p>${rows}
      <p class="tiny" style="margin:10px 0 0">Gramy sú hrubý odhad z názvu a porcie. Presnejšie to bude, keď k mlieku či jogurtu dopíšeš množstvo, napr. 200 ml. Jedlá s enzýmom sa nerátajú${s.unknown ? `, ${s.unknown} mliečnych jedál sa nedalo odhadnúť` : ''}.</p></div>`;
  }

  // ---------- Panely ----------
  const blSheet = (title, body, btns) => {
    $('#mini-sheet').innerHTML = `<div class="sheet-head"><h2>${title}</h2><button type="button" class="x" data-act="mini-close" aria-label="Zavrieť">✕</button></div>${body}<div class="savebar">${btns}</div>`;
    if (!openSheets.includes('mini-sheet')) openSheet('mini-sheet'); else $('#mini-sheet').scrollTop = 0;
  };

  function openBlindNew(ml) {
    if (meta.test || meta.reintro) { toast('Najprv ukonči prebiehajúci test alebo zavádzanie.'); return; }
    blDraft = { ml: ml || 250 };
    blSheet('Slepý test mlieka',
      grp('Ako to prebieha', `<ol class="steps small"><li>Appka vyžrebuje poradie ${BL_N} pohárov. Vidí ho len <b>pomocník</b>, napríklad manžel.</li>
        <li>Každý druhý deň v rovnakom čase vypiješ jeden pohár a ťukneš na <b>Vypila som</b>.</li>
        <li>Ťažkosti zapisuješ ako vždy. Na konci sa ukáže, po čom prišli.</li></ol>`) +
      grp('Koľko mlieka v pohári?', `<div class="chips seg">${[125, 250].map(m => `<button type="button" class="chip${m === blDraft.ml ? ' on' : ''}" data-bl-ml="${m}">${m} ml · asi ${blG(m)} g</button>`).join('')}</div>
        <p class="tiny" style="margin:8px 0 0">250 ml je bežný pohár. Ak mávaš po mlieku silné ťažkosti, začni so 125 ml.</p>`) +
      grp('Počas testu', '<p class="small muted" style="margin:0">V deň nápoja neber laktázu a iné mliečne výrobky vynechaj aspoň 8 hodín predtým aj potom. Inak jedz ako obvykle a nič nové neskúšaj.</p>') +
      grp('', sw('bl-safe', 'Nemám alergiu na mlieko (vyrážky, opuch, dýchavičnosť, zvracanie po mlieku)', false) +
        '<p class="tiny" style="margin:8px 0 0">Pri alergii test nerob, je nebezpečný. Ak mávaš silné reakcie, si tehotná alebo máš iné ochorenie čreva, poraď sa najprv s lekárom.</p>'),
      '<button type="button" class="btn primary" data-act="bl-start">Vyžrebovať poradie</button>');
  }

  // medzikrok, aby plán omylom nevidela tá, čo ho vidieť nemá
  function openBlindGate() {
    blSheet('Teraz podaj telefón',
      grp('', '<p style="margin:0 0 8px"><b>Na ďalšej obrazovke je tajné poradie.</b></p><p class="small muted" style="margin:0">Podaj telefón pomocníkovi a nepozeraj sa. Ak poradie uvidíš, test stráca zmysel.</p>'),
      '<button type="button" class="btn primary" data-act="bl-plan">Som pomocník, ukáž plán</button>');
  }

  function blindPlanText() {
    const t = meta.blind;
    return [`Slepý test mlieka: plán pre pomocníka (${t.ml} ml, ob deň)`, 'NEUKAZOVAŤ tej, čo pije!', '']
      .concat(t.plan.map((x, i) => `Pohár ${i + 1}: ${BL_TYPE[x]}`), ['', ...BL_HOW.map(x => '- ' + x.replace(/<[^>]+>/g, ''))]).join('\n');
  }
  const BL_HOW = ['Kúp bežné aj bezlaktózové mlieko <b>rovnakej značky a tučnosti</b>.', 'Bezlaktózové je sladšie. Do <b>bežného</b> preto rozmiešaj asi 1 čajovú lyžičku cukru na 250 ml (pol na 125 ml).',
    'Do oboch daj rovnako <b>lyžičku kakaa</b>, zakryje zvyšok rozdielu v chuti.', 'Priprav pohár osamote, škatuľu hneď odlož a nič neprezraď, ani výrazom tváre.'];
  function openBlindPlan() {
    const t = meta.blind;
    if (!t) return;
    const now = t.items.length;
    blSheet('Plán pre pomocníka',
      grp('Čo naliať', t.plan.map((x, i) => `<div class="ri-row${i < now ? ' past' : ''}"><span>Pohár ${i + 1}</span><span class="bl-type">${BL_TYPE[x]}</span></div>`).join('')) +
      grp('Ako pripraviť', `<ol class="steps small">${BL_HOW.map(x => `<li>${x}</li>`).join('')}</ol>`) +
      '<p class="tiny" style="margin:0 4px 12px">Plán si pošli do svojho telefónu, nie do spoločného chatu. Nájdeš ho aj neskôr: Súvislosti, Moje, Plán pre pomocníka.</p>',
      '<button type="button" class="btn" data-act="bl-share">Poslať si plán</button><button type="button" class="btn primary" data-act="mini-close">Skryť plán</button>');
  }

  async function shareBlindPlan() {
    const text = blindPlanText();
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      toast('Plán skopírovaný ✓');
    } catch (ex) {
      if (!ex || ex.name !== 'AbortError') toast('Nepodarilo sa. Odfoť si obrazovku.');
    }
  }

  // ---------- Akcie ----------
  async function setBlind(fn) {
    const t = JSON.parse(JSON.stringify(meta.blind));
    fn(t);
    await setMeta('blind', t);
  }
  const cryptoRnd = () => (window.crypto && crypto.getRandomValues ? crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296 : Math.random());

  async function blindAction(a, el) {
    const i = blindInfo();
    if (a === 'bl-new') return openBlindNew();
    if (a === 'bl-start') {
      if (meta.blind) return;
      if (!$('#bl-safe').checked) { toast('Najprv potvrď, že nemáš alergiu'); return; }
      await setMeta('blind', { ml: blDraft.ml, start: Date.now(), plan: Analysis.blindPlan(BL_N, cryptoRnd), items: [], ended: null });
      await addHistory('začal slepý test mlieka');
      render();
      return openBlindGate();
    }
    if (!i) return;
    if (a === 'bl-gate') return openBlindGate();
    if (a === 'bl-plan') return openBlindPlan();
    if (a === 'bl-share') return shareBlindPlan();
    if (a === 'bl-drink') {
      if (!i.canDrink) return;
      const now = Date.now();
      const e = { id: uid(), type: 'food', ts: now, desc: 'skúšobný pohár ' + (i.items.length + 1), blind: true, stress: null, mood: null, note: '', created: now, updated: now,
        portion: null, rushed: false, tv: 2, tags: [], noTags: [], amount: i.t.ml + ' ml', product: null, place: 'doma', enzyme: false };
      await DB.put('entries', e);
      entries.push(e);
      await setBlind(t => { t.items.push({ ts: now, id: e.id, guess: null, done: false }); });
      flashId = e.id;
      buzz();
      render();
      toast('Nápoj zapísaný', { run: async () => {
        await DB.del('entries', e.id);
        entries = entries.filter(x => x.id !== e.id);
        await setBlind(t => { t.items = t.items.filter(x => x.id !== e.id); });
        render();
      } });
    } else if (a === 'bl-guess') {
      if (!i.open) return;
      await setBlind(t => { t.items[i.open.i].guess = el.dataset.v; });
      render();
    } else if (a === 'bl-done') {
      if (!i.open || i.waiting) return;
      await setBlind(t => { t.items[i.open.i].done = true; });
      render();
    } else if (a === 'bl-sym') {
      if (!i.open) return;
      const ts = Math.min(Date.now(), i.open.ts + 2 * 3600e3);
      openEntry();
      draft = Object.assign(newDraft('symptom'), { ts, tsTouched: true, tsCustom: true });
      renderForm();
    } else if (a === 'bl-stop' || a === 'bl-reveal') {
      const few = ['b', 'z'].some(x => i.closed.filter(y => y.type === x).length < 3);
      if (a === 'bl-stop' && !confirm(few ? 'Ukončiť slepý test? Zatiaľ je málo nápojov, takže z neho nič nevyplynie.' : 'Ukončiť slepý test a odkryť, čo bolo v pohároch?')) return;
      // odkrytie: záznamy dostanú pravý názov a začnú sa rátať do vyhodnotenia
      const upd = [];
      i.t.items.forEach((x, k) => {
        const e = entries.find(y => y.id === x.id);
        if (e) { e.desc = `${BL_TYPE[i.t.plan[k]]} ${i.t.ml} ml (slepý test)`; delete e.blind; e.blindTest = true; e.updated = Date.now(); upd.push(e); }
      });
      if (upd.length) await DB.putMany('entries', upd);
      if (!i.closed.length) { await setMeta('blind', null); render(); toast('Slepý test zrušený'); return; }
      await setBlind(t => { t.ended = Date.now(); });
      await addHistory('skončil slepý test mlieka');
      insTab = 'mine';
      switchView('insights');
      const c = $('.bl-res');
      if (c) c.scrollIntoView({ block: 'start' });
    } else if (a === 'bl-save') {
      const r = Analysis.blindResult(i.closed), v = blindVerdict(r, i.t.ml);
      openFinding({ text: `laktóza ${blG(i.t.ml)} g (${i.t.ml} ml mlieka)`, status: v.status, fromBlind: true, nextMl: Number(el.dataset.ml) || 0,
        note: `Slepý test: ${v.title.toLowerCase()}. Bežné mlieko ťažkosti ${r.b.hit} z ${r.b.n} (priemer ${num1(r.b.avg)}/10), bezlaktózové ${r.z.hit} z ${r.z.n} (${num1(r.z.avg)}/10). Podľa chuti uhádnuté ${r.right} z ${r.guessed}.` });
    }
  }
  // ---------- Prehľad pre lekára ----------
  function buildReport() {
    const all = [...entries].sort((a, b) => a.ts - b.ts);
    if (!all.length) return null;
    const now = Date.now();
    const from = Math.max(all[0].ts, now - 30 * DAY);
    const E = all.filter(e => e.ts >= from);
    const dset = new Set(E.map(e => dayOf(e.ts)));
    const sym = E.filter(e => e.type === 'symptom');
    const symDays = new Set(sym.map(e => dayOf(e.ts)));
    const top = (arr, n) => {
      const m = new Map();
      arr.filter(Boolean).forEach(x => m.set(x, (m.get(x) || 0) + 1));
      return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n || 6).map(([k, v]) => k + ' ' + v + '×').join(', ') || '–';
    };
    const fd = ts => { const d = new Date(ts); return d.getDate() + '. ' + (d.getMonth() + 1) + '. ' + d.getFullYear(); };
    const part = ts => { const h = new Date(ts).getHours(); return h < 5 ? 'v noci' : h < 11 ? 'ráno' : h < 17 ? 'cez deň' : h < 23 ? 'večer' : 'v noci'; };
    const sevs = sym.map(e => e.severity).filter(x => x != null);
    const r = anz('all', entries, days, { fromH: 0, toH: 6, minN: meta.minN || 5, riskTags: riskTags() });
    const line = x => `${resName(x)}: ťažkosti ${x.withHit} z ${x.withN} (${pct(x.rateWith)}), inak ${pct(x.rateWithout)}`;
    const sus = r.foods.concat(r.ctx).filter(x => x.level !== 'none').sort((a, b) => b.ratio - a.ratio).slice(0, 8);
    const dayF = r.days.concat(r.loads || []).filter(x => x.level !== 'none');
    const S = [];
    S.push(['Obdobie', [`${fd(from)} – ${fd(now)}`, `Záznamy v ${dset.size} dňoch, ${E.filter(e => e.type === 'food').length} jedál a nápojov`]]);
    S.push(['Ťažkosti', sym.length ? [
      `${sym.length} záznamov v ${symDays.size} dňoch z ${dset.size}`,
      sevs.length ? `Sila (1–10): priemer ${(sevs.reduce((a, b) => a + b, 0) / sevs.length).toFixed(1).replace('.', ',')}, najviac ${Math.max(...sevs)}` : '',
      'Druh: ' + top(sym.flatMap(e => e.kinds || [])),
      'Čas dňa: ' + top(sym.map(e => part(e.ts))),
      'Miesto: ' + top(sym.map(e => e.location ? lab(LOCATION, e.location) : '')),
      'Trvanie: ' + top(sym.map(e => e.duration)),
    ].filter(Boolean) : ['Žiadne záznamy ťažkostí']]);
    S.push(['Stolica', [top(E.filter(e => e.type === 'stool').map(e => e.stool ? lab(STOOL, e.stool) : e.desc), 7)]]);
    S.push(['Známe intolerancie', [riskTags().map(t => tagLabel(t)).join(', ') || 'neuvedené']]);
    const merged = computeSuspects().slice(0, 6);
    S.push(['Podozrenia (spojené výpočty)', merged.length ? merged.map(m => `${m.name} – ${VERDICT_TXT[m.verdict].toLowerCase()}${m.top ? ', ' + susRatio(m) : ''}: ` +
      m.sig.filter(g => SIG_W[g.kind] && g.x.level !== 'none').map(g => sigSentence(g, m)).join(' ')) : ['Zatiaľ nič výrazné alebo málo údajov']]);
    if (sus.length) S.push(['Po čom prichádzajú ťažkosti častejšie (do 6 h po jedle)', sus.map(line)]);
    const tol = toleratedList(r);
    if (tol.length) S.push(['Čo znáša dobre', [tol.map(x => resName(x) + ' (' + x.withHit + ' z ' + x.withN + ')').join(', ')]]);
    if (dayF.length) S.push(['Okolnosti dňa', dayF.map(x => `${resName(x)}: ťažkosti ${x.withHit} z ${x.withN} dní, inak ${x.outHit} z ${x.outN}`)]);
    // vývoj po týždňoch
    const weeks = weeklyTrend(12).filter(w => w.logged >= 3);
    const tv = trendVerdict(weeklyTrend(12));
    if (weeks.length >= 2) S.push(['Vývoj po týždňoch (dni s ťažkosťami zo 7)', [weeks.map(w => `${shortDate(w.ws)}: ${w.sym}`).join(', ')].concat(tv ? [tv.text + (tv.word ? ' ' + tv.word : '')] : [])]);
    // podozrenia podľa druhu ťažkostí a pre stolicu
    const byFocus = focusSuspects();
    if (byFocus.length) S.push(['Podozrenia podľa druhu ťažkostí a stolice', byFocus]);
    // lieky a doplnky
    const meds = Analysis.medEffects(entries, days, Date.now()).map(m => {
      const p = x => x.n ? Math.round(x.hit / x.n * 100) + ' %' : '–';
      const parts = [];
      if (m.regular && m.before.n >= 5 && m.since.n >= 5) parts.push(`ťažkosti pred začatím ${p(m.before)} dní, odvtedy ${p(m.since)}`);
      else if (m.with.n >= 3 && m.without.n >= 3) parts.push(`dni s ním ťažkosti ${p(m.with)}, bez neho ${p(m.without)}`);
      if (!m.regular && m.acute >= 2) parts.push(`pri ťažkostiach ${m.acute}×, ďalšie ťažkosti do 4 h ${m.again}×`);
      return `${m.name} (${m.uses}×)${parts.length ? ': ' + parts.join('; ') : ''}`;
    });
    if (meds.length) S.push(['Lieky a doplnky – súvis s ťažkosťami', meds]);
    // testy a zavádzanie
    const tests = eventLog().map(h => `${fd(h.ts)}: ${h.txt}`);
    const ti = testInfo();
    if (ti) tests.push(`Prebieha test bez: ${ti.t.what}, deň ${ti.elapsed} z ${ti.t.days}; dni s ťažkosťami ${ti.during} z ${ti.elapsed} (predtým ${ti.before} z ${ti.elapsed})`);
    const ri = reintroInfo();
    if (ri) tests.push(`Prebieha zavádzanie: ${ri.r.what} – ${reintroVerdict(ri)[1]}`);
    if (tests.length) S.push(['Testy a zavádzanie', tests]);
    if (findings().length) S.push(['Vlastné zistenia', findings().map(f => `${f.text} – ${FND_TXT[f.status]}${f.note ? ' (' + f.note + ')' : ''}`)]);
    S.push(['Lieky a iné', [top(E.filter(e => e.type === 'med').map(e => e.desc), 8)]]);
    return S;
  }

  function reportText(S) {
    return 'DENNÍK JEDLA A TRÁVENIA – PREHĽAD\n\n' + S.map(([h, l]) => h.toUpperCase() + '\n' + l.map(x => '• ' + x.replace(/[\u{1F000}-\u{1FFFF}☀-➿️]/gu, '').trim()).join('\n')).join('\n\n') +
      '\n\nÚdaje zapísala pacientka sama. Súvislosti sú len časová zhoda, nie diagnóza.';
  }

  // Grafy do prehľadu: sila ťažkostí po dňoch (30 dní) a stolica podľa Bristolskej škály
  // najsilnejšie podozrenie pre každý druh ťažkostí a pre stolicu (zvyšok aplikácie sa nezmení)
  function focusSuspects() {
    const keep = { FD, OUT, lastSus, lastR };
    const out = [];
    try {
      for (const [k, label] of focusOptions()) {
        if (k === 'all') continue;
        const fdx = focusData(k);
        OUT = fdx.out;
        const r = anz(fdx.f, fdx.E, fdx.D, fdx.opts);
        if (r.totalN < 10 || r.symptomCount < 3) continue;
        lastR = r;
        const r2 = fdx.out.late && fdx.opts.toH < 12 ? anz(fdx.f, fdx.E, fdx.D, Object.assign({}, fdx.opts, { fromH: 12, toH: 48 })) : null;
        const top = buildSuspects(r, r2 && r2.totalN >= 10 ? r2 : null, bwz(fdx.f, fdx.E, fdx.D)).filter(s => s.score >= 1).slice(0, 2);
        out.push(`${label} (${r.symptomCount}×): ` + (top.length ? top.map(s => `${s.name} – ${VERDICT_TXT[s.verdict].toLowerCase()}${s.top ? ', ' + susRatio(s) : ''}`).join('; ') : 'nič výrazné'));
      }
    } finally {
      FD = keep.FD; OUT = keep.OUT; lastSus = keep.lastSus; lastR = keep.lastR;
    }
    return out;
  }

  function reportCharts() {
    const today = parseDay(todayStr()).getTime();
    const ix = dayIndex();
    const N = 30, W = 300, Hh = 90, bw = W / N;
    let bars = '';
    for (let i = 0; i < N; i++) {
      const d = dateStr(today - (N - 1 - i) * DAY + 12 * 3600e3);
      const sev = ix.sev[d], x = (i * bw + 1).toFixed(1);
      if (sev) {
        const h = (sev / 10 * (Hh - 14)).toFixed(1);
        bars += `<rect x="${x}" y="${(Hh - 12 - h).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${h}" rx="1.5" fill="${sevColor(sev)}"><title>${fmtDayHead(d)}: ${sev}/10</title></rect>`;
      } else if (days[d] && days[d].noSymptoms) {
        bars += `<circle cx="${(i * bw + bw / 2).toFixed(1)}" cy="${Hh - 15}" r="2.2" fill="var(--food)"><title>${fmtDayHead(d)}: bez ťažkostí</title></circle>`;
      }
    }
    const tick = (i, t) => `<text x="${(i * bw + bw / 2).toFixed(1)}" y="${Hh - 1}" text-anchor="middle">${t}</text>`;
    const d0 = new Date(today - (N - 1) * DAY), dm = new Date(today - 15 * DAY), d1 = new Date(today);
    const lab = d => d.getDate() + '. ' + (d.getMonth() + 1) + '.';
    let h = `<h3>Ťažkosti za posledných 30 dní</h3><svg class="rchart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Najsilnejšie ťažkosti v jednotlivých dňoch">
      <line x1="0" y1="${Hh - 12}" x2="${W}" y2="${Hh - 12}" stroke="var(--line)"/>
      <text x="0" y="8">10</text>${bars}${tick(0, lab(d0))}${tick(14, lab(dm))}${tick(N - 1, lab(d1))}</svg>
      <p class="tiny" style="margin:2px 0 0">Stĺpec = najsilnejšie ťažkosti v ten deň (1–10). Zelená bodka = deň bez ťažkostí.</p>`;
    const st = entries.filter(e => e.type === 'stool' && e.ts >= today - N * DAY && /^b[1-7]$/.test(e.stool || ''));
    if (st.length >= 3) {
      const cnt = [0, 0, 0, 0, 0, 0, 0];
      st.forEach(e => { cnt[Number(e.stool[1]) - 1]++; });
      const mx = Math.max(...cnt);
      h += `<h3>Stolica (Bristolská škála, ${st.length}×)</h3><div class="bristol">` + cnt.map((n, i) =>
        `<span>${i + 1}</span><span class="bbar"><i class="${i < 2 ? 'hard' : i < 4 ? 'ok' : 'soft'}" style="width:${mx ? Math.round(n / mx * 100) : 0}%"></i></span><span>${n}</span>`).join('') +
        '</div><p class="tiny" style="margin:2px 0 0">1–2 zápcha, 3–4 v poriadku, 5–7 riedka.</p>';
    }
    return h;
  }

  function openReport() {
    const S = buildReport();
    if (!S) { toast('Zatiaľ žiadne záznamy'); return; }
    $('#report-sheet').innerHTML = `<div class="sheet-head noprint"><h2>Prehľad pre lekára</h2><button type="button" class="x" data-act="report-close" aria-label="Zavrieť">✕</button></div>
      <div class="report"><h1>Denník jedla a trávenia – prehľad</h1>` + reportCharts() + trendHtml(true) +
      S.map(([h, l]) => `<h3>${esc(h)}</h3><ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`).join('') +
      `<p class="tiny">Údaje zapísala pacientka sama. Súvislosti sú len časová zhoda, nie diagnóza.</p></div>
      <div class="savebar noprint"><button type="button" class="btn" data-act="report-share">Zdieľať ako text</button>
        <button type="button" class="btn primary" data-act="report-print">Tlačiť / PDF</button></div>`;
    openSheet('report-sheet');
  }

  async function shareReport() {
    const text = reportText(buildReport());
    try {
      if (navigator.share) { await navigator.share({ title: 'Denník jedla – prehľad', text }); return; }
      await navigator.clipboard.writeText(text);
      toast('Skopírované ✓');
    } catch (ex) {
      if (!ex || ex.name !== 'AbortError') toast('Nepodarilo sa zdieľať');
    }
  }

  // ---------- Večerná pripomienka (udalosť do Kalendára) ----------
  // [id, text vo formulári, predvolená hodina, nadpis v Kalendári]
  const REMINDERS = [['ranaj', 'Po raňajkách', 9, 'Denník: zapíš raňajky'], ['obed', 'Po obede', 14, 'Denník: zapíš obed'],
    ['vecer', 'Večer (celý deň)', 20, 'Denník: aký bol dnešný deň?']];
  async function doReminder() {
    const chosen = REMINDERS.filter(([id]) => $('#rem-' + id) && $('#rem-' + id).checked);
    if (!chosen.length) { toast('Zapni aspoň jednu pripomienku'); return; }
    const d = new Date();
    const z = n => String(n).padStart(2, '0');
    const day = d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate());
    const stamp = d.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const ev = chosen.map(([id, , , title]) => {
      const hh = z(Number($('#remh-' + id).value));
      return ['BEGIN:VEVENT', 'UID:pripomienka-' + id + '-' + hh + '@dennik-jedla', 'DTSTAMP:' + stamp, 'DTSTART:' + day + 'T' + hh + '0000', 'DURATION:PT5M',
        'RRULE:FREQ=DAILY', 'SUMMARY:' + title, 'DESCRIPTION:Otvor Denník jedla a zapíš to.', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + title,
        'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'].join('\r\n');
    });
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//dennik-jedla//SK'].concat(ev, ['END:VCALENDAR']).join('\r\n');
    await saveFile('dennik-pripomienky.ics', 'text/calendar', ics);
  }


  // ---------- Záloha a export ----------
  async function saveFile(name, mime, text) {
    const blob = new Blob([text], { type: mime });
    try {
      const file = new File([blob], name, { type: mime });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: name });
        return true;
      }
    } catch (ex) {
      if (ex && ex.name === 'AbortError') return false;
      console.warn('share failed, fallback to download', ex);
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
    return true;
  }

  async function doBackup() {
    if (!entries.length && !Object.keys(days).length) { toast('Zatiaľ nie je čo zálohovať'); return; }
    const settings = {};
    ['products', 'customTags', 'intol', 'favorites', 'fromH', 'toH', 'minN', 'findings', 'test', 'blind', 'recipes', 'recurring', 'reintro', 'history', 'home'].forEach(k => { if (meta[k] !== undefined) settings[k] = meta[k]; });
    const data = { app: 'dennik-jedla', version: 2, exported: new Date().toISOString(), entries, days: Object.values(days), settings };
    const ok = await saveFile('dennik-zaloha-' + todayStr() + '.json', 'application/json', JSON.stringify(data, null, 1));
    if (ok) {
      await setMeta('lastBackup', Date.now());
      toast('Záloha uložená ✓');
      render();
    }
  }

  function csvCell(v) {
    if (v == null) return '';
    const s = String(v);
    return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function buildCsv() {
    const head = ['Dátum', 'Čas', 'Typ', 'Popis', 'Sila', 'Trvanie', 'Stolica', 'Stres', 'Poznámka',
      'Nálada', 'Porcia', 'V zhone', 'Obsahovalo', 'Druh ťažkostí', 'Miesto', 'Spánok', 'Menštruácia', 'Pohyb', 'Pitie',
      'Odkiaľ jedlo', 'Enzým', 'Deň bez ťažkostí', 'Množstvo', 'Čiarový kód'];
    const rows = [head];
    [...entries].sort((a, b) => a.ts - b.ts).forEach(e => {
      const d = new Date(e.ts);
      const day = days[dayOf(e.ts)] || {};
      rows.push([
        d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear(), fmtTime(e.ts), TYPES[e.type].csv, e.desc,
        e.severity != null ? e.severity : '', e.duration || '', e.stool ? lab(STOOL, e.stool) : '',
        e.stress != null ? e.stress : '', e.note || '',
        e.mood != null ? e.mood + ' (' + MOOD_TXT[e.mood] + ')' : '',
        e.portion ? lab(PORTION, e.portion) : '', e.type === 'food' ? (e.rushed ? 'áno' : 'nie') : '',
        e.type === 'food' ? Analysis.mealTags(e).map(t => { const x = TAGS.find(y => y[0] === t); return x ? x[2] : t; }).join(', ') : '',
        (e.kinds || []).join(', '), e.location ? lab(LOCATION, e.location) : '',
        day.sleep ? lab(SLEEP, day.sleep) : '', day.period != null ? (day.period ? 'áno' : 'nie') : '',
        day.activity ? lab(ACTIVITY, day.activity) : '', day.water ? lab(WATER, day.water) : '',
        e.place ? lab(PLACES, e.place) : '', e.type === 'food' ? (e.enzyme ? 'áno' : 'nie') : '',
        day.noSymptoms ? 'áno' : '', e.amount || '', e.product && e.product.code ? e.product.code : '',
      ]);
    });
    return '﻿' + rows.map(r => r.map(csvCell).join(';')).join('\r\n');
  }

  async function doCsv() {
    if (!entries.length) { toast('Zatiaľ žiadne záznamy'); return; }
    await saveFile('dennik-jedla-' + todayStr() + '.csv', 'text/csv', buildCsv());
  }

  async function doImport(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch (ex) { toast('Súbor sa nedá prečítať'); return; }
    if (!data || data.app !== 'dennik-jedla' || !Array.isArray(data.entries)) { toast('Toto nie je záloha denníka'); return; }
    const valid = data.entries.map(Clean.entry).filter(Boolean);
    const dayList = Array.isArray(data.days) ? data.days.map(Clean.day).filter(Boolean) : [];
    const bad = data.entries.length - valid.length;
    if (!confirm(`Načítať zálohu s ${valid.length} záznamami?${bad ? `\n(${bad} poškodených sa vynechá)` : ''}\n\nSúčasné záznamy zostanú, rovnaké sa prepíšu verziou zo zálohy. Nastavenia a zoznamy sa doplnia o to, čo v telefóne chýba.`)) return;
    // nápoje zo slepého testu, ktorý sa už v telefóne nedokončí, sa odkryjú podľa plánu zo zálohy
    const sets = data.settings && typeof data.settings === 'object' ? data.settings : {};
    const oldBlind = Clean.setting('blind', sets.blind), busy = !!(meta.test || meta.reintro || meta.blind);
    if (meta.blind !== undefined || busy || !oldBlind) valid.forEach(e => {
      if (!e.blind || (meta.blind && meta.blind.items.some(x => x.id === e.id) && !meta.blind.ended)) return;
      const i = oldBlind ? oldBlind.items.findIndex(x => x.id === e.id) : -1;
      delete e.blind;
      e.blindTest = true;
      if (i >= 0) e.desc = `${BL_TYPE[oldBlind.plan[i]]} ${oldBlind.ml} ml (slepý test)`;
    });
    await DB.putMany('entries', valid);
    if (dayList.length) await DB.putMany('days', dayList);
    if (data.settings && typeof data.settings === 'object') {
      for (const k of ['products', 'customTags', 'intol', 'favorites', 'fromH', 'toH', 'minN', 'findings', 'test', 'blind', 'recipes', 'recurring', 'reintro', 'history', 'home']) {
        if (data.settings[k] === undefined || (busy && ['test', 'blind', 'reintro'].includes(k))) continue;
        const v = Clean.merge(k, meta[k], Clean.setting(k, data.settings[k]));
        if (v !== undefined) await setMeta(k, v);
      }
    }
    await load();
    toast('Obnovených ' + valid.length + ' záznamov ✓');
    renderSettings();
  }

  async function wipeAll() {
    if (!confirm('Naozaj vymazať VŠETKY záznamy z tohto telefónu?')) return;
    if (!confirm('Je to nevratné. Máš uloženú zálohu? Vymazať?')) return;
    await Promise.all([DB.clear('entries'), DB.clear('days'), DB.clear('meta')]);
    await load();
    toast('Všetko vymazané');
    renderSettings();
  }

  function srow(act, icon, color, title, sub, val, danger) {
    return `<button type="button" class="srow${danger ? ' danger' : ''}" data-act="${act}"><span class="si" style="background:var(--${color})">${ic(icon)}</span>
      <span class="st"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="sv">${val || ''}</span><span class="chev">›</span></button>`;
  }

  function renderSettings() {
    const el = $('#view-settings');
    const lb = meta.lastBackup;
    const lbTxt = lb ? 'Naposledy ' + daysAgoText(Math.floor((Date.now() - lb) / DAY)) +
      ' (' + new Date(lb).toLocaleDateString('sk-SK') + ')' : 'Zatiaľ žiadna záloha';
    const standalone = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
    const risk = TAGS.filter(([v]) => riskTags().includes(v)).map(x => x[2]);
    el.innerHTML = `<header class="lt"><div><h1>Nastavenia</h1></div><button type="button" class="help-q" data-act="help" data-sec="settings" aria-label="Pomocník">?</button></header>
      <h2 class="sub">Vzhľad</h2>
      <div class="segbar theme-seg">${[['auto', 'Podľa telefónu'], ['light', 'Svetlý'], ['dark', 'Tmavý']].map(([k, l]) =>
        `<button type="button" class="${savedTheme() === k ? 'on' : ''}" data-theme-set="${k}">${l}</button>`).join('')}</div>
      <h2 class="sub">Moje jedlo</h2><div class="dayrows">
        ${srow('intol-edit', 'warn', 'sym', 'Moje intolerancie', esc(risk.join(', ')) || 'Zatiaľ nič vybrané', risk.length || '')}
        ${srow('favs', 'star', 'sun', 'Obľúbené jedlá', '', favorites().length || '')}
        ${srow('recipes', 'doc', 'food', 'Moje jedlá', 'Jedlá rozpísané na suroviny', recipes().length || '')}
        ${srow('home', 'check', 'med', 'Doma používam', homeTxt())}
        ${srow('ai', 'star', 'accent', 'Rozpis jedál cez AI', meta.aiErr ? 'Treba skontrolovať kľúč' : aiOn() ? 'Zapnuté' : 'Vypnuté')}
        ${srow('rec-open', 'bell', 'med', 'Pravidelné záznamy', 'Napr. ranná káva, lieky', recurring().length || '')}
      </div>
      <h2 class="sub">Záloha</h2><div class="dayrows">
        ${srow('backup', 'save', 'accent', 'Uložiť zálohu', esc(lbTxt))}
        ${srow('restore', 'open', 'med', 'Obnoviť zo zálohy', '')}
      </div>
      <p class="foot">Údaje sú uložené len v tomto telefóne. Raz týždenne si ulož zálohu, napr. do aplikácie Súbory alebo na iCloud.</p>
      <h2 class="sub">Pre lekára</h2><div class="dayrows">
        ${srow('report', 'doc', 'food', 'Prehľad na jednu stranu', 'Krátke zhrnutie na vizitu')}
        ${srow('csv', 'table', 'stool', 'Všetky záznamy do tabuľky', 'Súbor CSV pre Excel alebo Numbers')}
      </div>
      <h2 class="sub">Ostatné</h2><div class="dayrows">
        ${srow('rem-open', 'bell', 'sun', 'Pripomienky', 'Raňajky, obed, večer cez Kalendár')}
        ${standalone ? '' : srow('install', 'phone', 'med', 'Pridať na plochu', 'Aby sa denník otváral ako aplikácia')}
        ${srow('shortcut', 'open', 'accent', 'Skratky a Siri', 'Zápis jedným ťuknutím z plochy')}
        ${srow('wipe', 'trash', 'danger', 'Vymazať všetky údaje', entries.length + ' záznamov, ' + Object.keys(days).length + ' dní s údajmi', '', true)}
      </div>
      <h2 class="sub">Pomoc</h2><div class="dayrows">
        ${srow('help', 'q', 'accent', 'Pomocník', 'Čo znamená ktorá časť aplikácie')}
        ${srow('welcome', 'phone', 'food', 'Úvod znova', 'Krátke predstavenie denníka')}
      </div>
      <p class="foot" style="text-align:center">Denník jedla ${APP_VERSION} · funguje aj bez internetu</p>
      <p class="foot" style="text-align:center">Záznamy ostávajú len v telefóne. Pri skenovaní sa do databázy Open Food Facts pošle iba číslo čiarového kódu. Ak zapneš rozpis jedál cez AI, posiela sa jej text jedla, nič iné.</p>`;
  }

  function openInfo(kind) {
    let title, body;
    if (kind === 'favs') {
      const favs = favorites();
      title = 'Obľúbené jedlá';
      body = grp('', favs.length ? '<div class="fav-list">' + favs.map((f, i) => `<div class="fav-row"><span>${esc(f.desc)}</span>
          <button type="button" class="btn ghost small" data-act="fav-del" data-i="${i}" aria-label="Odobrať">✕</button></div>`).join('') + '</div>'
        : '<p class="small muted" style="margin:0">Pri zápise jedla ťukni na hviezdičku vedľa názvu. Potom ho zapíšeš jedným ťuknutím.</p>');
    } else if (kind === 'recipes') {
      const list = recipes();
      title = 'Moje jedlá';
      body = grp('', '<p class="small muted" style="margin:0 0 12px">Jedlo, ktoré často varíš, rozpíš na suroviny. Keď ho potom zapíšeš len názvom, suroviny sa zarátajú do vyhodnotenia.</p>' +
        `<input type="text" id="rc-name" placeholder="Názov, napr. mamine halušky" enterkeyhint="next">
         <input type="text" id="rc-ing" style="margin-top:8px" placeholder="Suroviny, napr. halušky, bryndza, slanina" enterkeyhint="done">
         <button type="button" class="btn block" style="margin-top:10px" data-act="rc-add">Pridať jedlo</button>`) +
        (list.length ? grp('Uložené', '<div class="fav-list">' + list.map((r, i) => `<div class="fav-row"><span>${esc(r.name)}<br><span class="tiny">${esc(r.ingredients)}${r.ai ? ' · rozpísala AI' : ''}</span></span>
          <button type="button" class="btn ghost small" data-act="rc-del" data-i="${i}" aria-label="Zmazať">✕</button></div>`).join('') + '</div>') : '');
    } else if (kind === 'rec') {
      const list = recurring();
      title = 'Pravidelné záznamy';
      body = grp('', list.length ? '<div class="fav-list">' + list.map(r => `<div class="fav-row"><span>${esc(r.desc)} <span class="tiny">${pad(r.h)}:${pad(r.m)}</span></span>
          <button type="button" class="btn ghost small" data-act="rec-del" data-id="${esc(r.id)}" aria-label="Zrušiť">✕</button></div>`).join('') + '</div>'
        : '<p class="small muted" style="margin:0">Pri zápise jedla alebo lieku zapni „Opakovať každý deň“. Napríklad ranná káva alebo večerné probiotiká.</p>');
    } else if (kind === 'rem') {
      title = 'Pripomienky';
      const opt = (id, sel) => `<select id="${id}">${[...Array(17)].map((_, i) => i + 6).map(h => `<option value="${h}"${h === sel ? ' selected' : ''}>${pad(h)}:00</option>`).join('')}</select>`;
      body = grp('', `<p class="small muted" style="margin:0">Denník je webová stránka a tie v iPhone nemôžu samy plánovať upozornenia. Preto pripomienky pridá do <b>Kalendára</b>:
          ten ich potom pripomenie každý deň, aj keď je denník zatvorený.</p>`) +
        grp('Kedy pripomenúť', REMINDERS.map(([id, label, h]) => `<div class="rem-row">${sw('rem-' + id, label, id === 'vecer')}${opt('remh-' + id, h)}</div>`).join('') +
          `<button type="button" class="btn block" style="margin-top:12px" data-act="reminder">Pridať do Kalendára</button>`) +
        '<p class="tiny" style="margin:0 4px 12px">Ak si pripomienky už raz pridala, staré v Kalendári zmaž, aby neprišli dvakrát. Navyše ti denník po otvorení sám povie, ak niečo chýba (napríklad obed).</p>';
    } else {
      title = 'Pridať na plochu';
      body = grp('', `<ol class="steps small"><li>Otvor túto stránku v <b>Safari</b>.</li><li>Ťukni na tlačidlo <b>Zdieľať</b> (štvorec so šípkou).</li>
        <li>Vyber <b>Pridať na plochu</b> a potvrď.</li><li>Odteraz otváraj denník len ikonou na ploche. Safari a ikona majú oddelené údaje.</li></ol>`);
    }
    if (kind === 'shortcut') {
      title = 'Skratky a Siri';
      const row = (ty, l) => `<div class="fav-row"><span>${l}<br><span class="tiny link-txt">${esc(appLink(ty))}</span></span>
        <button type="button" class="btn ghost small" data-act="copy-link" data-ty="${ty}">Kopírovať</button></div>`;
      body = grp('Android', '<p class="small muted" style="margin:0">Podrž prst na ikone denníka na ploche. Ponúkne Zapísať jedlo, ťažkosti alebo stolicu.</p>') +
        grp('iPhone', `<ol class="steps small"><li>Otvor aplikáciu <b>Skratky</b> a ťukni na <b>＋</b>.</li><li>Pridaj akciu <b>Otvoriť URL</b> a vlož odkaz nižšie.</li>
          <li>Skratku pomenuj, napr. „Zapíš jedlo“. Potom stačí povedať „Hej Siri, zapíš jedlo“ alebo ju dať na plochu.</li></ol>
          <div class="fav-list" style="margin-top:10px">${row('food', 'Zapísať jedlo')}${row('symptom', 'Zapísať ťažkosti')}${row('stool', 'Zapísať stolicu')}</div>
          <p class="tiny" style="margin:8px 0 0">Skratka otvorí denník v Safari. Ak používaš ikonu na ploche, údaje sú tam zvlášť, preto je pohodlnejší Android alebo zápis cez ikonu.</p>`);
    }
    $('#mini-sheet').innerHTML = `<div class="sheet-head"><h2>${title}</h2><button type="button" class="x" data-act="mini-close" aria-label="Zavrieť">✕</button></div>${body}
      <div class="savebar"><button type="button" class="btn primary" data-act="mini-close">Hotovo</button></div>`;
    if (!openSheets.includes('mini-sheet')) openSheet('mini-sheet');
  }

  function openIntol() {
    $('#mini-sheet').innerHTML = `<div class="sheet-head"><h2>Čo ti vadí?</h2><button type="button" class="x" data-act="mini-close" aria-label="Zavrieť">✕</button></div>` +
      grp('', '<div class="chips col pick">' + TAGS.map(([v, e, t]) =>
        `<button type="button" class="chip${riskTags().includes(v) ? ' on' : ''}" data-intol="${v}">${esc(t)}</button>`).join('') + '</div>') +
      grp('Iné, čo v zozname nie je', `<div class="desc-row"><input type="text" id="ct-text" placeholder="napr. paradajky" enterkeyhint="done">
          <button type="button" class="btn small primary" data-act="ct-add">Pridať</button></div>
        <p class="tiny" style="margin:8px 0 0">Aplikácia to slovo odteraz hľadá v popise jedla (aj v starších záznamoch) a ráta s ním vo vyhodnotení rovnako ako s ostatnými.</p>
        ${customTags().length ? '<div class="fav-list" style="margin-top:10px">' + customTags().map(c => `<div class="fav-row"><span>${esc(c.label)}</span>
          <button type="button" class="btn ghost small" data-act="ct-del" data-id="${esc(c.id)}" aria-label="Zmazať">✕</button></div>`).join('') + '</div>' : ''}`) +
      `<div class="savebar"><button type="button" class="btn primary" data-act="mini-close">Hotovo</button></div>`;
    if (!openSheets.includes('mini-sheet')) openSheet('mini-sheet');
  }

  // „Doma používam“: výrobky, ktoré doma kupuješ v inej verzii (bezlaktózové, bezlepkové, kváskový chlieb).
  // Platí pre jedlá z domu a záznamy bez určenia, odkiaľ sú. Ostáva v telefóne, do AI sa neposiela.
  const HOME_OPTS = [['bezlakt', 'Mliečne výrobky bezlaktózové', 'mlieko, smotana, jogurt, syr…'],
    ['bezlepk', 'Pečivo, cestoviny a múka bezlepkové', 'okrem piva'], ['kvask', 'Chlieb kváskový bez droždia', 'rožky a ostatné pečivo sa rátajú ako s droždím']];
  const homeTxt = () => HOME_OPTS.filter(([k]) => (meta.home || []).includes(k)).map(x => ({ bezlakt: 'bezlaktózové mliečne', bezlepk: 'bezlepkové', kvask: 'kváskový chlieb' })[x[0]]).join(', ') || 'Bežné výrobky';
  function openHome() {
    const on = meta.home || [];
    $('#mini-sheet').innerHTML = `<div class="sheet-head"><h2>Doma používam</h2><button type="button" class="x" data-act="mini-close" aria-label="Zavrieť">✕</button></div>` +
      grp('', '<p class="small muted" style="margin:0">Ak niektoré výrobky kupuješ v inej verzii, zapni ich. Platí to pre jedlá uvarené doma a pre záznamy, pri ktorých nie je určené, odkiaľ sú. Pri reštaurácii, návšteve a kúpenom hotovom jedle sa ráta bežná verzia.</p>') +
      grp('', HOME_OPTS.map(([k, l, d]) => sw('home-' + k, `${l}<br><span class="tiny">${d}</span>`, on.includes(k))).join('')) +
      '<p class="tiny" style="margin:0 4px 12px">Jednotlivo stačí napísať do záznamu, napr. „bezlaktózové mlieko“, „bezlepkový chlieb“ alebo „chlieb bez droždia“. Toto nastavenie ostáva v telefóne a do AI sa neposiela.</p>' +
      `<div class="savebar"><button type="button" class="btn primary" data-act="home-save">Uložiť</button></div>`;
    if (!openSheets.includes('mini-sheet')) openSheet('mini-sheet');
  }
  async function saveHome() {
    await setMeta('home', HOME_OPTS.map(x => x[0]).filter(k => { const el = $('#home-' + k); return el && el.checked; }));
    Analysis.setHome(meta.home);
    closeSheet('mini-sheet');
    toast('Uložené ✓');
    render();
  }
  // ---------- Úvod pri prvom spustení ----------
  // Tri krátke obrazovky. Ukáže sa raz, potom už len z Pomocníka („Úvod znova“).
  let welcomeStep = 0;
  function welcomeHtml() {
    const risk = riskTags();
    const steps = [
      `<div class="wl-ico">${ic('food')}</div><h2>Vitaj v Denníku jedla</h2>
        <p>Zapisuješ, čo ješ a kedy ťa trápi brucho. Denník potom sám hľadá, po čom sú ťažkosti častejšie a po čom je pokoj.</p>
        <p class="muted">Tvoje záznamy ostávajú len v tomto telefóne. Von ide iba číslo čiarového kódu pri skenovaní a text jedla, ak si sama zapneš rozpis cez AI.</p>`,
      `<div class="wl-ico">${ic('check')}</div><h2>Čo zapisovať</h2>
        <ul class="why wl-list"><li><b>Jedlo a pitie</b> tlačidlom ＋ dole, čo najskôr po jedle.</li>
          <li><b>Ťažkosti</b> hneď, keď prídu. Stačí ťuknúť na číslo 1 až 10 na obrazovke Dnes.</li>
          <li><b>Večer „Deň bez ťažkostí“</b>, ak nebolo nič. Je to rovnako dôležité.</li></ul>
        <p class="muted">Prvé výsledky budú asi po dvoch týždňoch. Ak niečomu nerozumieš, ťukni na ? pri nadpise.</p>`,
      `<div class="wl-ico">${ic('warn')}</div><h2>Vieš, čo ti vadí?</h2>
        <p>Označ, čo už tušíš. Denník na to upozorní pri zápise a bude to sledovať podrobnejšie.</p>
        <div class="chips">${TAGS.filter(x => !x[0].startsWith('c_')).map(([v, e, t]) => `<button type="button" class="chip${risk.includes(v) ? ' on' : ''}" data-intol="${v}">${esc(t)}</button>`).join('')}</div>
        <p class="muted">Nevieš? Nevadí, nastavíš to neskôr v Nastaveniach.</p>`,
    ];
    const last = welcomeStep === steps.length - 1;
    return `<div class="welcome">${steps[welcomeStep]}</div>
      <div class="wl-dots">${steps.map((_, i) => `<i class="${i === welcomeStep ? 'on' : ''}"></i>`).join('')}</div>
      <div class="savebar">${last ? '' : '<button type="button" class="btn" data-act="wl-done">Preskočiť</button>'}
        <button type="button" class="btn primary" data-act="${last ? 'wl-done' : 'wl-next'}">${last ? 'Začať' : 'Ďalej'}</button></div>`;
  }
  function openWelcome() {
    welcomeStep = 0;
    // ukáže sa len raz, aj keď ho používateľ zavrie potiahnutím
    if (!meta.onboarded) setMeta('onboarded', true).catch(() => {});
    $('#mini-sheet').innerHTML = welcomeHtml();
    if (openSheets.includes('help-sheet')) closeSheet('help-sheet');
    if (!openSheets.includes('mini-sheet')) openSheet('mini-sheet');
  }

  // ---------- Pomocník ----------
  // Vysvetlenie každej časti aplikácie; hľadá sa podľa názvu, ktorý používateľ vidí na obrazovke.
  const HELP_SECS = [['today', 'Dnes'], ['entry', 'Zápis (tlačidlo ＋)'], ['list', 'Kalendár'], ['insights', 'Súvislosti'], ['mine', 'Súvislosti – Moje'], ['settings', 'Nastavenia']];
  const HELP = [
    ['today', 'Pásik dní', 'Posledné týždne. Ťuknutím otvoríš deň. Bodka pod dňom: zelená = bez ťažkostí, žltá, oranžová, červená = slabé, stredné, silné ťažkosti, sivá = niečo zapísané, ale nevieme, či boli ťažkosti.'],
    ['today', 'Stuha dňa', 'Celý deň na jednej čiare. Zelené čiarky hore sú jedlá, farebné krúžky dole ťažkosti (väčší = silnejšie). Prerušovaná čiara je teraz. Deň trvá od 4:00 do 4:00, takže neskorá večera patrí k správnemu dňu.'],
    ['today', 'Rizikové suroviny v tento deň', 'Koľkokrát si v ten deň zjedla niečo z tvojich intolerancií (nastavuješ ich v Nastaveniach).'],
    ['today', 'Máš teraz ťažkosti?', 'Najrýchlejší zápis: ťukni na číslo 1 až 10 a ťažkosti sú zapísané s aktuálnym časom. Druh a miesto môžeš doplniť cez „Doplniť“ v ozname.'],
    ['today', 'Aké? (druh ťažkostí)', 'Po ťuknutí na číslo ťažkostí sa ukážu druhy: kŕč, nadúvanie, plynatosť… Ťukni na jeden alebo viac. Vďaka tomu vyhodnotenie vie, po čom prichádza ktorý druh ťažkostí. Ak nechceš, ťukni Hotovo.'],
    ['today', 'Ako je teraz?', 'Asi hodinu a pol po zápise ťažkostí sa denník spýta, či už prešli. Ťuknutím na čas zapíšeš, ako dlho trvali. „Ešte trvá“ = opýta sa znova o 2 hodiny. Krížik = už sa nepýtať.'],
    ['today', 'Stolica jedným ťuknutím', 'Čísla 1 až 7 sú Bristolská škála: 1–2 zápcha, 3–4 v poriadku, 5–7 riedka. Ťuknutím zapíšeš s aktuálnym časom. Presný popis každého typu otvoríš pod číslami.'],
    ['today', 'Posun medzi dňami prstom', 'Na obrazovke Dnes potiahni prstom doľava (ďalší deň) alebo doprava (predošlý deň).'],
    ['today', 'Chýba obed? (raňajky, večera)', 'Ak v dni so záznamami chýba bežné jedlo, denník sa spýta. Ťuknutím ho zapíšeš s typickým časom, ktorý môžeš zmeniť. Ak si naozaj nejedla, nič nerob.'],
    ['today', 'Pravidelné', 'Veci, ktoré si nastavila na každý deň (napr. ranná káva, probiotiká). Keď sa blíži ich čas, zapíšeš ich jedným ťuknutím.'],
    ['today', 'Voda a káva', 'Jeden dielik vody je pohár, asi 0,25 l. Cieľ je 6 dielikov, teda 1,5 l. Ťuknutím na ＋ pridáš pohár vody alebo zapíšeš kávu (takú, akú piješ najčastejšie) s aktuálnym časom. Menej ako 5 pohárov (1,25 l) za deň sa vo vyhodnotení ráta ako málo pitia. Kávu môžeš upraviť ako každý iný záznam.'],
    ['today', 'Aký bol dnešný deň?', 'Spánok, menštruácia a pohyb raz za deň (pitie sa počíta v karte Voda a káva). Nepovinné, ale pomáha zistiť, či ťažkosti nesúvisia s dňom, nielen s jedlom.'],
    ['today', 'Na obed ti sedelo (čo si dať)', 'Pred raňajkami, obedom a večerou ukáže jedlá, ktoré si v túto dennú dobu jedla aspoň 2× a nemala si po nich ťažkosti. Jedlá s tvojimi intoleranciami sa nenavrhujú. Ťuknutím jedlo zapíšeš.'],
    ['today', 'Môžem si to dať?', 'Napíš jedlo alebo naskenuj obal skôr, než ho zješ. Denník ukáže, či je v tom niečo z tvojich intolerancií, koľko je tam asi laktózy a ako ti po tom bolo doteraz. „Zatiaľ neviem“ neznamená, že je to bezpečné, len že o tom denník nič nevie.'],
    ['today', 'Deň bez ťažkostí', 'Ťukni večer, ak v ten deň nebolo nič. Je to rovnako dôležité ako zapisovať ťažkosti: bez toho denník nevie, či bol deň pokojný, alebo si len nezapisovala.'],
    ['today', 'Tvoj týždeň', 'V nedeľu večer až v utorok zhrnutie týždňa: koľko dní bolo s ťažkosťami v porovnaní s minulým týždňom a jedna rada. Krížikom ho skryješ.'],
    ['today', 'Zavádzanie (pruh hore)', 'Prebieha opätovné zavedenie: každý deň ti povie, akú porciu zjesť. Po zjedení ťukni „Zjedla som“ a sleduj ťažkosti. Viac v časti Súvislosti – Moje.'],
    ['entry', 'Typ záznamu', 'Hore prepínaš Jedlo, Ťažkosti, Stolica a Lieky. Napísaný text sa pri prepnutí nestratí.'],
    ['entry', 'Ako včera', 'Čo si včera zapísala v podobnom čase. Jedným ťuknutím to isté dnes.'],
    ['entry', 'Naposledy jedené', 'Časté jedlá, ráno najmä raňajky, na obed obedy. Ťuknutím na viac položiek sa pridajú za seba, druhým ťuknutím položku odoberieš. Hviezdička vedľa názvu uloží jedlo medzi obľúbené.'],
    ['entry', 'Kedy?', '„teraz“, „–30 min“ a ďalšie posunú čas. Iný dátum a čas nastavíš v políčkach pod tým.'],
    ['entry', 'Koľko?', 'Veľkosť porcie. Pri intoleranciách často rozhoduje množstvo, preto sa veľká porcia ráta viac a malá menej.'],
    ['entry', 'Obsahovalo (skupiny potravín)', 'Skupiny ako mliečne, lepok, cibuľa a cesnak. Značka ✦ znamená, že ich denník rozpoznal z popisu sám. Ťuknutím skupinu zrušíš alebo pridáš.'],
    ['entry', 'Laktáza / enzým', 'Zapni, ak si k jedlu vzala tabletku laktázy alebo iný enzým. Vyhodnotenie potom ukáže, či pomáha.'],
    ['entry', 'Jedla som v zhone', 'Jedenie v rýchlosti niekedy samo zhorší trávenie. Denník to porovná.'],
    ['entry', 'Odkiaľ je jedlo?', 'Kto jedlo pripravil: uvarené doma, reštaurácia alebo jedáleň, u niekoho na návšteve, alebo kúpené hotové v obchode či bufete. Ukáže, či vadí skôr jedlo, ktoré nie je z domu (iné suroviny, viac tuku, skryté zloženie).'],
    ['entry', 'Opakovať každý deň', 'Pri jedle alebo lieku, ktoré berieš denne. Na obrazovke Dnes sa potom ukáže na zápis jedným ťuknutím.'],
    ['entry', 'Stres, nálada, poznámka', 'Nepovinné. Stres a nálada pri jedle môžu ovplyvniť trávenie.'],
    ['entry', 'Aké silné? (ťažkosti)', '1 je slabé, 10 neznesiteľné. Farba sa mení od zelenej po červenú.'],
    ['entry', 'Stolica: Bristolská škála', 'Škála, ktorú používajú lekári: 1–2 zápcha, 3–4 v poriadku, 5–7 riedka.'],
    ['entry', 'Skenovanie čiarového kódu', 'Pri balených výrobkoch načíta názov a zloženie z databázy Open Food Facts. Posiela sa tam len číslo kódu.'],
    ['entry', 'Zapísať znova teraz', 'Pri úprave jedla alebo lieku: zapíše to isté s dnešným časom.'],
    ['list', 'Farby v kalendári', 'Zelená = deň bez ťažkostí, žltá, oranžová, červená = slabé, stredné, silné ťažkosti, sivá = zapísané, ale nevieme o ťažkostiach. Ružová bodka = menštruácia.'],
    ['list', 'Filter dní', 'Nad zoznamom dní: zobrazí len dni s ťažkosťami, bez ťažkostí, so stolicou alebo s liekmi. Číslo pri filtri je počet takých dní.'],
    ['list', 'Hľadať v denníku', 'Napíš jedlo alebo slovo (aj skupinu, napr. mliečne). Ukážu sa všetky záznamy, kde sa vyskytuje, a v kalendári sa tie dni zvýraznia krúžkom. Pod kalendárom uvidíš, v koľkých z týchto dní boli ťažkosti v porovnaní s ostatnými dňami.'],
    ['insights', 'Hlavné podozrenie', 'Jedlo alebo skupina, ktorá najviac vyzerá, že súvisí s ťažkosťami. Spája všetky výpočty dokopy (po jedle, za deň, na druhý deň, najhoršie dni), aby si výsledky neodporovali.'],
    ['insights', 'Číslo 2,1× (koľkokrát)', '2× znamená, že po tomto jedle prišli ťažkosti dvakrát častejšie ako po ostatných. „Výrazne“ znamená, že inak sa ťažkosti v sledovanom čase neobjavili vôbec.'],
    ['insights', 'Bodky: málo údajov, náznak, silnejší vzorec', 'Koľko údajov je za číslom. Jedna bodka je málo, tri sú silnejší vzorec. Pri jednej bodke ešte nič neuzatváraj.'],
    ['insights', 'Podrobnosti podozrivého', 'Všetky výpočty k jednému jedlu, graf za koľko hodín po jedle prišli ťažkosti a zoznam konkrétnych jedál. Ťuknutím na jedlo otvoríš ten deň.'],
    ['insights', 'Za koľko po jedle prišli ťažkosti', 'Červené pruhy: po tomto jedle. Sivé: po ostatných jedlách. Ak sú ťažkosti po jedle častejšie v istom čase (napr. 1–2 h), je to silnejšia stopa.'],
    ['insights', 'Ďalšie podozrenia', 'Ďalšie jedlá a okolnosti, ktoré vyzerajú podozrivo, ale slabšie.'],
    ['insights', 'Ako apka rozhoduje, čo je podozrivé', 'Keď sa porovnáva veľa jedál naraz, niektoré vyjdú „2× častejšie“ aj čistou náhodou. Preto apka pri každom jedle počíta, aká je šanca, že ide o náhodu, a ukáže len to, čo náhodou byť takmer nemôže. Na simulovaných denníkoch to znížilo falošné podozrenia z asi 10 na menej ako 1. Na spoľahlivé výsledky treba aspoň 6 týždňov zápisov.'],
    ['insights', 'Sleduj (zatiaľ môže ísť o náhodu)', 'Jedlo, ktoré vyzerá podozrivo, ale údajov je ešte málo. Ukáže sa najviac jedno. Zapisuj ďalej alebo to over testom: na 2 týždne to vynechaj.'],
    ['insights', 'Vysvetľuje aj', 'Ak vadí napríklad mlieko, káva s mliekom tiež vyjde podozrivo. Apka preto preverí kávu aj bez mlieka. Ak samotná káva nevadí, ukáže sa pri mlieku ako „vysvetľuje aj: káva“.'],
    ['insights', 'Najlepšie znášané', 'Jedlá, po ktorých ťažkosti prichádzajú zriedkavo.'],
    ['insights', 'Zatiaľ málo údajov', 'Jedlá, ktoré ešte neboli zjedené dosť často (štandardne 5×). Vyhodnotia sa, keď údaje pribudnú.'],
    ['insights', 'Všetky výpočty', 'Pôvodné podrobné tabuľky: jedlá, skupiny, rizikové jedlo, hromadenie, na druhý deň.'],
    ['insights', 'Skupiny a okolnosti jedla', 'Skupiny potravín (mliečne, lepok…) a okolnosti: jedlo po 20:00, po dlhej pauze, káva ako prvé za deň, v zhone, odkiaľ je jedlo.'],
    ['insights', 'Rizikové jedlo – kedy vadí viac', 'Porovnáva len jedlá s tvojimi intoleranciami: vadia viac, keď nie sú z domu, pri strese, počas menštruácie, po zlom spánku? A pomáha enzým?'],
    ['insights', 'Hromadenie', 'Vadí, keď sa tá istá skupina za 12 hodín zje viackrát?'],
    ['insights', 'Na druhý deň (12–48 h)', 'Niektoré intolerancie sa prejavia až neskôr. Tu sú jedlá, po ktorých prišli ťažkosti o 12 až 48 hodín.'],
    ['insights', 'Dávka za deň', 'Porovnáva dni, keď sa skupina nazbierala (2 a viac porcií), s ostatnými. Ak vadí až väčšie množstvo, ukáže sa to tu, aj keď jedno jedlo samo nevadí.'],
    ['insights', 'Je to lepšie?', 'Graf v časti Dni: koľko dní v každom týždni boli ťažkosti (zo 7). Farba stĺpca je priemerná sila. Čísla v krúžkoch pod grafom sú udalosti (začiatok testu, zavádzania, zistenia), aby bolo vidieť, čo sa po nich zmenilo. Pod grafom porovnanie posledných 4 týždňov s predošlými.'],
    ['insights', 'Lieky a doplnky', 'V časti Dni: pri lieku, ktorý užívaš pravidelne (napr. probiotiká), porovná dni s ťažkosťami pred začatím a odvtedy. Pri lieku, ktorý berieš pri ťažkostiach, ukáže, či potom prišli do 4 h ďalšie ťažkosti. Lieky sa berú často práve pri ťažkostiach, preto „viac“ neznamená, že škodia.'],
    ['insights', 'Čo vyhodnotiť (zameranie)', 'Riadok nad výsledkami. „Všetky“ hodnotí všetky ťažkosti spolu. Vyber jeden druh (napr. pálenie záhy) a uvidíš, po čom prichádza práve on: rôzne ťažkosti mávajú rôzne príčiny. „Riedka stolica“ a „tvrdá stolica“ hľadajú, po čom prichádza taká stolica o 6 až 36 hodín. Zobrazí sa len to, čo máš zapísané aspoň 3×.'],
    ['insights', 'Okolnosti dňa', 'Dni so zlým spánkom, menštruáciou, bez pohybu, s málo pitia, a fázy cyklu: dni pred menštruáciou (luteálna fáza) a po nej (folikulárna).'],
    ['insights', 'Najhoršie a najlepšie dni', 'Čo sa jedlo len v najhorších dňoch a čo len v najlepších. „Bolo v oboch“ zvyčajne nerozhoduje, pokiaľ nevadí až väčšie množstvo.'],
    ['mine', 'Moje zistenia', 'Tvoj vlastný zoznam: čo vadí, čo nevadí a čo je podozrivé. Zapíšeš ho z výsledkov tlačidlom „Zapísať zistenie“ alebo ručne.'],
    ['mine', 'Test podozrivého (vynechanie)', 'Čísla ukážu len podozrenie. Istotu dá test: jednu vec na 7 až 21 dní vynechať a porovnať dni s ťažkosťami pred testom a počas neho. Vždy len jednu vec naraz.'],
    ['mine', 'Opätovné zavedenie', 'Keď bolo bez niečoho lepšie, vráti sa to späť: 3 dni po sebe malá, bežná a väčšia porcia. Denník sleduje ťažkosti 24 h po každej dávke a povie, či to vadí a od akého množstva. Pri alergii to nerob.'],
    ['mine', 'Slepý test mlieka', 'Overí, či vadí naozaj laktóza. Pomocník každý druhý deň pripraví pohár bežného alebo bezlaktózového mlieka podľa vyžrebovaného poradia a ty nevieš, ktoré piješ. Po 10 pohároch denník odkryje výsledok. Ťažkosti sa sledujú 8 hodín. Pri alergii na mlieko test nerob.'],
    ['mine', 'Koľko laktózy znášaš', 'Pri mliečnych jedlách denník odhadne gramy laktózy a porovná, po akom množstve prichádzajú ťažkosti. Pohár mlieka (250 ml) má asi 12 g, jogurt 5 g, zrejúci syr takmer nič. Je to odhad, presnejší s dopísaným množstvom.'],
    ['mine', 'Prehľad pre lekára', 'Zhrnutie posledných 30 dní na jednu stranu: graf ťažkostí, stolica, podozrenia, zistenia a lieky. Dá sa vytlačiť, uložiť ako PDF alebo poslať ako text.'],
    ['mine', 'Nastavenie výpočtu', 'Za koľko hodín po jedle sa ťažkosti priradia k jedlu (štandardne 0–6 h) a koľkokrát treba jedlo zjesť, kým sa vyhodnotí (štandardne 5×).'],
    ['settings', 'Moje intolerancie', 'Suroviny, o ktorých vieš, že ti vadia. Denník na ne upozorní pri zápise a vo výsledkoch ich sleduje podrobnejšie.'],
    ['settings', 'Moje jedlá', 'Jedlo, ktoré často varíš, rozpíšeš na suroviny (napr. mamine halušky = halušky, bryndza, slanina). Keď ho potom zapíšeš len názvom, suroviny sa zarátajú. Keď jedlo zapíšeš len názvom po tretí raz, denník sám ponúkne, či ho chceš rozpísať.'],
    ['settings', 'Pravidelné záznamy', 'Zoznam vecí, ktoré sa opakujú každý deň. Tu ich môžeš zrušiť.'],
    ['settings', 'Záloha', 'Údaje sú len v tomto telefóne. Raz týždenne ulož zálohu (napr. do Súborov alebo na iCloud). Ak telefón stratíš alebo vymažeš údaje Safari, bez zálohy sú preč.'],
    ['settings', 'Všetky záznamy do tabuľky', 'Súbor CSV pre Excel alebo Numbers, napríklad pre lekára alebo výživového poradcu.'],
    ['settings', 'Pripomienky', 'Aplikácia na webe sama upozorniť nevie. Pripomienky preto pridá do Kalendára v iPhone a upozornenie pošle Kalendár.'],
    ['settings', 'Skratky a Siri', 'Zápis jedným ťuknutím z plochy (Android: podrž ikonu) alebo cez aplikáciu Skratky na iPhone.'],
  ];
  const normH = t => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  // ďalšie slová, pod ktorými sa téma dá nájsť
  const HELP_KEYS = {
    'Voda a káva': 'voda pitie piť pohár liter dielik tekutiny kofeín',
    'Okolnosti dňa': 'voda pitie málo pitia spánok menštruácia pohyb cyklus',
    'Aký bol dnešný deň?': 'spánok menštruácia pohyb šport',
    'Máš teraz ťažkosti?': 'bolesť brucho rýchly zápis sila',
    'Laktáza / enzým': 'tabletka mlieko mliečne laktóza',
    'Obsahovalo (skupiny potravín)': 'mliečne lepok laktóza cibuľa cesnak štítky',
    'Moje intolerancie': 'alergia laktóza lepok mliečne vadí',
    'Záloha': 'zálohovať obnoviť icloud súbory stratiť telefón',
    'Pripomienky': 'upozornenie notifikácia pripomenúť kalendár zabudnúť',
    'Pravidelné': 'každý deň opakovať lieky probiotiká káva',
    'Hľadať v denníku': 'vyhľadať nájsť hľadanie',
    'Ako apka rozhoduje, čo je podozrivé': 'výpočet algoritmus náhoda štatistika istota presnosť',
    'Filter dní': 'filtrovať zoznam stolica lieky ťažkosti',
    'Na obed ti sedelo (čo si dať)': 'čo jesť návrh nápad bezpečné jedlo raňajky večera',
    'Slepý test mlieka': 'laktóza bezlaktózové pokus pomocník manžel placebo naslepo',
    'Koľko laktózy znášaš': 'gramy hranica množstvo dávka mlieko intolerancia',
    'Prehľad pre lekára': 'lekár doktor vizita pdf tlač',
    'Lieky a doplnky': 'tabletky probiotiká vitamíny',
    'Stolica: Bristolská škála': 'hnačka zápcha riedka tvrdá',
    'Stolica jedným ťuknutím': 'hnačka zápcha riedka tvrdá bristol čísla',
    'Ako je teraz?': 'trvanie ako dlho prešlo trvá',
    'Posun medzi dňami prstom': 'potiahnuť gesto swipe deň',
    'Aké? (druh ťažkostí)': 'kŕč nadúvanie plynatosť nevoľnosť pálenie druh',
    'Skenovanie čiarového kódu': 'čiarový kód obal výrobok skener',
  };
  // zhoda aj v inom tvare: „voda“ nájde „vody“, „pitie“ nájde „pitia“
  function helpHit(words, q) {
    return q.length > 0 && q.every(w => words.some(x => {
      if (x.startsWith(w)) return true;
      if (w.length < 4) return false;
      let i = 0;
      while (i < w.length && x[i] === w[i]) i++;
      return i >= Math.max(3, w.length - 2);
    }));
  }

  function openHelp(sec) {
    const secs = HELP_SECS.map(([k, l]) => {
      const items = HELP.filter(x => x[0] === k);
      return `<section class="help-sec" data-hs="${k}"><h3>${l}</h3>` + items.map(([, t, txt]) =>
        `<details class="help-item" data-ht="${esc(normH(t + ' ' + txt + ' ' + (HELP_KEYS[t] || '')))}"${sec && k === sec ? '' : ''}><summary>${esc(t)}</summary><p>${esc(txt)}</p></details>`).join('') + '</section>';
    }).join('');
    $('#help-sheet').innerHTML = `<div class="sheet-head"><h2>Pomocník</h2><button type="button" class="x" data-act="help-close" aria-label="Zavrieť">✕</button></div>
      <input type="search" id="help-q" placeholder="Hľadať, napr. voda, bodky, záloha" enterkeyhint="search">
      <div class="help-tabs">${HELP_SECS.map(([k, l]) => `<button type="button" class="chip${k === sec ? ' on' : ''}" data-hsec="${k}">${l.replace(' (tlačidlo ＋)', '')}</button>`).join('')}</div>
      <div id="help-list">${secs}</div><p class="help-none" hidden>Nič sa nenašlo. Skús iné slovo.</p>
      <div class="savebar"><button type="button" class="btn" data-act="welcome">Úvod znova</button><button type="button" class="btn primary" data-act="help-close">Hotovo</button></div>`;
    openSheet('help-sheet');
    if (sec) jumpHelp(sec);
  }
  function jumpHelp(sec) {
    $$('[data-hsec]').forEach(c => c.classList.toggle('on', c.dataset.hsec === sec));
    const el = $(`.help-sec[data-hs="${sec}"]`);
    if (el) $('#help-sheet').scrollTop = el.offsetTop - 140;
  }
  function filterHelp(q) {
    const n = normH(q.trim());
    const qw = n.split(/[^a-z0-9]+/).filter(Boolean);
    let any = false;
    $$('.help-item').forEach(d => {
      const hit = !n || d.dataset.ht.includes(n) || helpHit(d.dataset.ht.split(/[^a-z0-9]+/), qw);
      d.hidden = !hit;
      if (n && hit) d.open = true;
      if (!n) d.open = false;
      any = any || hit;
    });
    $$('.help-sec').forEach(s => { s.hidden = ![...s.querySelectorAll('.help-item')].some(d => !d.hidden); });
    $('.help-none').hidden = any;
  }

  // ---------- Udalosti ----------
  buildShell();

  // tlačidlá, ktoré hneď zapíšu záznam: druhé ťuknutie krátko po prvom sa neráta
  const ONCE = new Set(['quick-sym', 'quick-stool', 'coffee', 'rec-log', 'dup-now', 'ri-dose', 'bl-drink']);
  let onceAt = 0;

  // zápis zlyhal: povedať to a zobraziť, čo je naozaj uložené
  window.addEventListener('unhandledrejection', ev => {
    if (!ev.reason || !ev.reason.dbFail) return;
    toast('Neuložilo sa. Zavri appku, otvor ju a skús to znova.');
    load().then(() => { if (!openSheets.length) render(); }).catch(() => {});
  });

  document.addEventListener('click', async ev => {
    const t = ev.target;

    if (t.id === 'scrim') { dismissTop(); return; }

    const tab = t.closest('.tab');
    if (tab) {
      if (tab.dataset.view === 'today' && currentView === 'today' && selDay !== todayStr()) { goDay(todayStr()); return; }
      switchView(tab.dataset.view);
      return;
    }

    const pick = t.closest('[data-pick]');
    if (pick) { todayExpanded = false; goDay(pick.dataset.pick); return; }

    const typeBtn = t.closest('.type-btn');
    if (typeBtn) {
      const ty = typeBtn.dataset.type;
      if (draft.type === ty) return;
      if (editingId) draft.type = ty;
      else {
        // pri zmene typu ostane napísaný text, poznámka aj zvolený čas
        const keep = { desc: draft.desc, note: draft.note };
        if (draft.tsTouched) Object.assign(keep, { ts: draft.ts, tsTouched: true, tsOff: draft.tsOff, tsCustom: draft.tsCustom });
        draft = Object.assign(newDraft(ty), keep);
      }
      renderForm();
      $('#entry-sheet').scrollTop = 0;
      return;
    }

    // „Zapísať znova“ na úvodnom kroku
    const again = t.closest('[data-aq], [data-af]');
    if (again) {
      const keep = draft.tsCustom ? { ts: draft.ts, tsTouched: true, tsCustom: true } : null;
      draft = newDraft('food');
      if (keep) Object.assign(draft, keep);
      renderForm();
      if (again.dataset.af != null) {
        const f = favorites()[Number(again.dataset.af)];
        if (f) applyQuick(f.desc, f);
      } else {
        const val = again.dataset.aq;
        const src = entries.filter(e => e.type === 'food' && (e.desc || '').trim().toLowerCase() === val.toLowerCase()).sort((a, b) => b.ts - a.ts)[0];
        applyQuick(val, src);
      }
      return;
    }

    const q = t.closest('.chip[data-q]');
    if (q) {
      const val = q.dataset.q;
      if (quickOff(val)) return;
      const src = entries.filter(e => e.type === draft.type && (e.desc || '').trim().toLowerCase() === val.toLowerCase())
        .sort((a, b) => b.ts - a.ts)[0];
      applyQuick(val, src);
      return;
    }

    const fv = t.closest('.chip[data-fav]');
    if (fv) { const f = favorites()[Number(fv.dataset.fav)]; if (f && !quickOff(f.desc)) applyQuick(f.desc, f); return; }

    const tg = t.closest('.chip[data-tag]');
    if (tg && tg.closest('#tag-chips')) {
      const v = tg.dataset.tag;
      if (effectiveTags().includes(v)) {
        draft.tags = draft.tags.filter(x => x !== v);
        if (autoTags().includes(v) && !draft.noTags.includes(v)) draft.noTags.push(v);
      } else {
        draft.noTags = draft.noTags.filter(x => x !== v);
        if (!autoTags().includes(v)) draft.tags.push(v);
      }
      refreshFoodExtras();
      return;
    }

    const it = t.closest('.chip[data-intol]');
    if (it) {
      const v = it.dataset.intol;
      const list = riskTags().includes(v) ? riskTags().filter(x => x !== v) : riskTags().concat([v]);
      await setMeta('intol', list);
      it.classList.toggle('on', list.includes(v));
      return;
    }

    const hs = t.closest('[data-hsec]');
    if (hs) { jumpHelp(hs.dataset.hsec); return; }

    const th = t.closest('[data-theme-set]');
    if (th) {
      const v = th.dataset.themeSet;
      try { if (v === 'auto') localStorage.removeItem('dennik-theme'); else localStorage.setItem('dennik-theme', v); } catch (_) { /* nič */ }
      applyTheme(v);
      renderSettings();
      return;
    }

    const fc = t.closest('[data-focus]');
    if (fc) { insFocus = fc.dataset.focus; renderInsights(); return; }

    const ins = t.closest('[data-ins]');
    if (ins) { insTab = ins.dataset.ins; renderInsights(); return; }

    const su = t.closest('[data-sus]');
    if (su) { openSuspect(su.dataset.sus); return; }

    // z detailu podozrivého na konkrétny deň
    const gd = t.closest('[data-goday]');
    if (gd) { [...openSheets].reverse().forEach(id => closeSheet(id)); todayExpanded = false; goDay(gd.dataset.goday); return; }

    const pin = t.closest('[data-pin]');
    if (pin) { openFinding({ text: pin.dataset.pin.replace(/^[^\p{L}\p{N}]+/u, ''), status: 'sus' }); return; }

    const fnd = t.closest('[data-fnd]');
    if (fnd) { const f = findings().find(x => x.id === fnd.dataset.fnd); if (f) openFinding(f); return; }

    const fs = t.closest('[data-fs]');
    if (fs) { fDraft.status = fs.dataset.fs; $$('[data-fs]').forEach(c => c.classList.toggle('on', c === fs)); return; }

    const rt = t.closest('[data-rt]');
    if (rt) {
      riDraft.tag = riDraft.tag === rt.dataset.rt ? null : rt.dataset.rt;
      $$('[data-rt]').forEach(c => c.classList.toggle('on', c.dataset.rt === riDraft.tag));
      return;
    }

    const tt = t.closest('[data-tt]');
    if (tt) {
      tDraft.tag = tDraft.tag === tt.dataset.tt ? null : tt.dataset.tt;
      $$('[data-tt]').forEach(c => c.classList.toggle('on', c.dataset.tt === tDraft.tag));
      return;
    }
    const bm = t.closest('[data-bl-ml]');
    if (bm) { blDraft.ml = Number(bm.dataset.blMl); $$('[data-bl-ml]').forEach(c => c.classList.toggle('on', c === bm)); return; }
    const td = t.closest('[data-td]');
    if (td) { tDraft.days = Number(td.dataset.td); $$('[data-td]').forEach(c => c.classList.toggle('on', c === td)); return; }

    const tr = t.closest('[data-trace]');
    if (tr) { openTrace(tr.dataset.trace); return; }

    const lf = t.closest('[data-lf]');
    if (lf) { listFilter = lf.dataset.lf; listDays = 14; renderList(); return; }

    const cd = t.closest('[data-cal]');
    if (cd) { todayExpanded = false; goDay(cd.dataset.cal); return; }

    const tm = t.closest('[data-time]');
    if (tm) {
      const m = Number(tm.dataset.time);
      draft.ts = Date.now() - m * 60000;
      draft.tsOff = m;
      draft.tsCustom = false;
      draft.tsTouched = m !== 0;
      $$('.time-row .chip').forEach(c => c.classList.toggle('on', c === tm));
      setTimeInputs();
      return;
    }

    const chip = t.closest('.chips[data-field] .chip');
    if (chip) {
      const group = chip.parentElement;
      const f = group.dataset.field;
      const v = parseChip(group, chip.dataset.v);
      if (group.dataset.day) {
        const day = group.dataset.day;
        const nv = await setDayField(day, f, v);
        refreshGroup(group, nv);
        if (!todayExpanded && dayFilled(days[day]) === DAY_FIELDS.length) {
          setTimeout(() => { if (currentView === 'today' && selDay === day) renderToday(); }, 450);
        }
        return;
      }
      if (group.dataset.multi) {
        const arr = draft[f] || [];
        draft[f] = arr.includes(v) ? arr.filter(x => x !== v) : arr.concat([v]);
      } else {
        draft[f] = draft[f] === v ? (f === 'duration' ? '' : null) : v;
      }
      refreshGroup(group, draft[f]);
      if (f === 'place' && (meta.home || []).length) refreshFoodExtras();   // doma/von mení rozpoznané skupiny
      if (f === 'portion') refreshLactose();
      if (f === 'severity' && draft.severity >= 7) buzz(8);
      if (f === 'duration') $('#f-duration').value = draft.duration;
      if (f === 'severity') $('#sev-word').textContent = sevWord(draft.severity);
      return;
    }

    const entry = t.closest('.entry[data-id]');
    if (entry) { startEdit(entry.dataset.id); return; }

    const act = t.closest('[data-act]');
    if (!act) return;
    if (ONCE.has(act.dataset.act)) {
      if (Date.now() - onceAt < 800) return;
      onceAt = Date.now();
    }
    switch (act.dataset.act) {
      case 'add': openEntry(); break;
      case 'go-today': todayExpanded = false; goDay(todayStr()); break;
      case 'cancel-edit': cancelEntry(); break;
      case 'delete': deleteCurrent(); break;
      case 'water': {
        await addWater(act.dataset.date, Number(act.dataset.v));
        waterBump = true;
        renderToday();
        waterBump = false;
        break;
      }
      case 'coffee': {
        const e = await addCoffee(act.dataset.date);
        flashId = e.id;
        renderToday();
        toast('Zapísané: ' + e.desc, { run: async () => { await DB.del('entries', e.id); entries = entries.filter(x => x.id !== e.id); renderToday(); } });
        break;
      }
      case 'quick-sym': {
        // ťažkosti jedným ťuknutím; podrobnosti sa dajú doplniť z oznamu
        const sev = Number(act.dataset.v), now = Date.now();
        const e = { id: uid(), type: 'symptom', ts: now, desc: 'ťažkosti', severity: sev, duration: '', kinds: [], location: null,
          stress: null, mood: null, note: '', created: now, updated: now };
        await DB.put('entries', e);
        entries.push(e);
        const dd = days[dayOf(now)];
        if (dd && dd.noSymptoms) { delete dd.noSymptoms; await DB.put('days', dd); }
        if (!meta.firstUse) await setMeta('firstUse', now);
        buzz(sev >= 7 ? 15 : 10);
        flashId = e.id;
        quickSymId = e.id;
        render();
        toast(`Zapísané: ťažkosti ${sev}/10`, { label: 'Doplniť', run: () => startEdit(e.id) });
        break;
      }
      case 'qs-kind': await toggleQuickKind(act.dataset.v); renderToday(); break;
      case 'qs-done': quickSymId = null; renderToday(); break;
      case 'dur-set': await setDuration(act.dataset.id, act.dataset.v); renderToday(); toast(act.dataset.v ? 'Zapísané: trvalo ' + act.dataset.v : 'Dobre, opýtam sa neskôr'); break;
      case 'dur-skip': {
        const e = entries.find(x => x.id === act.dataset.id);
        if (e) { e.durSkip = true; await DB.put('entries', e); }
        renderToday();
        break;
      }
      case 'quick-stool': {
        const v = act.dataset.v, now = Date.now();
        const e = { id: uid(), type: 'stool', ts: now, desc: lab(STOOL, v), stool: v, stress: null, mood: null, note: '', created: now, updated: now };
        await DB.put('entries', e);
        entries.push(e);
        if (!meta.firstUse) await setMeta('firstUse', now);
        buzz(10);
        flashId = e.id;
        render();
        toast('Zapísané: stolica ' + lab(STOOL, v), { label: 'Upraviť', run: () => startEdit(e.id) });
        break;
      }
      case 'stool-form': {
        openEntry();
        draft = newDraft('stool');
        renderForm();
        break;
      }
      case 'sym-at': {
        openEntry();
        draft = Object.assign(newDraft('symptom'), { ts: atHour(act.dataset.date, 18), tsTouched: true, tsCustom: true });
        renderForm();
        break;
      }
      case 'check': openCheck(); break;
      case 'ck-close': closeSheet('check-sheet'); break;
      case 'ck-scan': scanFor = 'check'; openScan(); break;
      case 'ck-log': logChecked(); break;
      case 'ck-set':
        ck[act.dataset.f] = act.dataset.v;
        $$('.chip', act.parentNode).forEach(c => c.classList.toggle('on', c === act));
        refreshCheck();
        break;
      case 'eat-idea': {
        if (openSheets.includes('check-sheet')) closeSheet('check-sheet');
        // návrh „Čo si dať“: formulár s týmto jedlom, skupinami a miestom z posledného zápisu
        const val = act.dataset.idea;
        openEntry();
        const src = entries.filter(e => e.type === 'food' && (e.desc || '').trim().toLowerCase() === val.toLowerCase()).sort((a, b) => b.ts - a.ts)[0];
        applyQuick(val, src);
        renderForm();   // bez „Ako včera“, jedlo je už vybraté
        break;
      }
      case 'add-at': {
        // zabudnuté jedlo: formulár s časom typického jedla v tom dni
        openEntry();
        draft.ts = atHour(selDay, Number(act.dataset.h));
        draft.tsTouched = true;
        draft.tsCustom = true;
        renderForm();
        // kurzor do popisu ako pri ＋ (ešte v rámci ťuknutia, inak iPhone neukáže klávesnicu)
        { const d = $('#f-desc'); if (d) d.focus({ preventScroll: true }); }
        break;
      }
      case 'rec-log': {
        const r = recurring().find(x => x.id === act.dataset.id);
        if (!r) break;
        const now = Date.now(), sched = atHour(todayStr(), r.h + r.m / 60);
        const ts = now - sched > 3 * 3600e3 ? sched : now;
        const e = { id: uid(), type: r.type, ts, desc: r.desc, stress: null, mood: null, note: '', created: now, updated: now };
        if (r.type === 'food') Object.assign(e, { portion: r.portion || null, rushed: false, tv: 2, tags: Analysis.manualTags(r).slice(), noTags: r.noTags || [], amount: '', product: null, place: null, enzyme: false });
        await DB.put('entries', e);
        entries.push(e);
        flashId = e.id;
        buzz();
        render();
        toast('Zapísané: ' + r.desc, { run: async () => { await DB.del('entries', e.id); entries = entries.filter(x => x.id !== e.id); render(); } });
        break;
      }
      case 'rec-del': {
        await setMeta('recurring', recurring().filter(x => x.id !== act.dataset.id));
        openInfo('rec');
        break;
      }
      case 'dup-now': {
        const src = entries.find(e => e.id === editingId);
        if (!src) break;
        const now = Date.now();
        const copy = Object.assign(JSON.parse(JSON.stringify(src)), { id: uid(), ts: now, created: now, updated: now });
        delete copy.blind; delete copy.blindTest;
        await DB.put('entries', copy);
        entries.push(copy);
        editingId = null;
        draft = newDraft();
        closeSheet('entry-sheet');
        flashId = copy.id;
        showDone();
        if (currentView === 'today') { selDay = todayStr(); followToday = true; }
        render();
        toast('Zapísané znova: ' + copy.desc);
        break;
      }
      case 'backup': doBackup(); break;
      case 'restore': $('#import-file').click(); break;
      case 'csv': doCsv(); break;
      case 'wipe': wipeAll(); break;
      case 'today-edit': todayExpanded = true; renderToday(); break;
      case 'today-done': todayExpanded = false; renderToday(); break;
      case 'more-days': listDays += 14; renderList(); break;
      case 'fav': toggleFav(); break;
      case 'fav-del': {
        await setMeta('favorites', favorites().filter((_, i) => i !== Number(act.dataset.i)));
        openInfo('favs');
        break;
      }
      case 'no-sym': {
        const d = act.dataset.date || todayStr();
        await setDayField(d, 'noSymptoms', true);
        if (days[d] && !days[d].noSymptoms) delete days[d].noSymptoms;
        if (days[d] && days[d].noSymptoms) buzz();
        toast(days[d] && days[d].noSymptoms ? 'Super, deň bez ťažkostí ' : 'Označenie zrušené');
        if (openSheets.includes('entry-sheet') && !draft.type) closeSheet('entry-sheet');
        render();
        break;
      }
      case 'time-custom': {
        draft.tsCustom = true;
        draft.tsTouched = true;
        $$('.time-row .chip').forEach(c => c.classList.remove('on'));
        break;
      }
      case 'cal-prev': calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderList(); break;
      case 'cal-next': calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderList(); break;
      case 'trace-close': closeSheet('trace-dialog'); break;
      case 'form-back': {
        const keep = draft.tsCustom ? { ts: draft.ts, tsTouched: true, tsCustom: true } : null;
        draft = newDraft();
        if (keep) Object.assign(draft, keep);
        renderForm();
        break;
      }
      case 'tags-all': draft.tagsAll = true; refreshFoodExtras(); break;
      case 'mini-close': closeSheet('mini-sheet'); break;
      case 'intol-edit': openIntol(); break;
      case 'favs': openInfo('favs'); break;
      case 'rec-open': openInfo('rec'); break;
      case 'recipes': openInfo('recipes'); break;
      case 'ai': openAi(); break;
      case 'home': openHome(); break;
      case 'home-save': await saveHome(); break;
      case 'ai-save': await aiSave(act); break;
      case 'ai-del':
        await setMeta('aiKey', '');
        await setMeta('aiErr', '');
        openAi('Kľúč je zmazaný.');
        break;
      case 'ai-run': {
        act.disabled = true;
        act.textContent = 'Rozpisujem…';
        const { added, error } = await aiRun(aiPending(), { quiet: false });
        openAi(error ? esc(error.message) : 'Hotovo. Pridaných jedál: <b>' + added.length + '</b>.');
        break;
      }
      case 'rc-add': {
        const name = $('#rc-name').value.trim(), ing = $('#rc-ing').value.trim();
        if (name.length < 3 || !ing) { toast('Napíš názov aj suroviny'); break; }
        if (recipes().some(r => r.name.toLowerCase() === name.toLowerCase())) { toast('Toto jedlo už v zozname je'); break; }
        await setMeta('recipes', recipes().concat([{ name, ingredients: ing }]));
        Analysis.setRecipes(recipes());
        openInfo('recipes');
        toast('Pridané ✓');
        break;
      }
      case 'rc-del': {
        const i = Number(act.dataset.i), prev = recipes();
        await setMeta('recipes', prev.filter((_, j) => j !== i));
        Analysis.setRecipes(recipes());
        openInfo('recipes');
        toast((prev[i] || {}).name + ' zmazané', { run: async () => { await setMeta('recipes', prev); Analysis.setRecipes(recipes()); if (openSheets.includes('mini-sheet')) openInfo('recipes'); } });
        break;
      }
      case 'scan-test': location.href = 'sken-test.html'; break;
      case 'rem-open': openInfo('rem'); break;
      case 'install': openInfo('install'); break;
      case 'shortcut': openInfo('shortcut'); break;
      case 'copy-link': {
        const link = appLink(act.dataset.ty);
        try { await navigator.clipboard.writeText(link); toast('Odkaz skopírovaný'); } catch (_) { toast('Odkaz podrž prstom a skopíruj'); }
        break;
      }
      case 'ct-add': {
        const label = $('#ct-text').value.trim();
        const words = Analysis.wordsFor(label);
        if (!words.length) { toast('Napíš názov suroviny (aspoň 3 písmená)'); break; }
        if (TAGS.some(x => x[2].toLowerCase() === label.toLowerCase())) { toast('Toto už v zozname je'); break; }
        const c = { id: 'c_' + Date.now().toString(36), label, words };
        await setMeta('customTags', customTags().concat([c]));
        await setMeta('intol', riskTags().concat([c.id]));
        syncCustomTags();
        const top = $('#mini-sheet').scrollTop;
        openIntol();
        $('#mini-sheet').scrollTop = top;
        toast('Pridané ✓');
        break;
      }
      case 'ct-del': {
        const id = act.dataset.id;
        const prev = { customTags: customTags(), intol: riskTags(), test: meta.test || null };
        const label = (prev.customTags.find(c => c.id === id) || {}).label || 'Položka';
        await setMeta('customTags', customTags().filter(c => c.id !== id));
        await setMeta('intol', riskTags().filter(t => t !== id));
        if (meta.test && meta.test.tag === id) await setMeta('test', null);
        syncCustomTags();
        const top = $('#mini-sheet').scrollTop;
        openIntol();
        $('#mini-sheet').scrollTop = top;
        toast(label + ' zmazané', { run: async () => {
          await setMeta('customTags', prev.customTags);
          await setMeta('intol', prev.intol);
          await setMeta('test', prev.test);
          syncCustomTags();
          if (openSheets.includes('mini-sheet')) {
            const tp = $('#mini-sheet').scrollTop;
            openIntol();
            $('#mini-sheet').scrollTop = tp;
          } else render();
        } });
        break;
      }
      case 'fnd-new': openFinding({}); break;
      case 'fnd-save': saveFinding(); break;
      case 'fnd-del': {
        const prevF = findings();
        await setMeta('findings', findings().filter(x => x.id !== fDraft.id));
        closeSheet('mini-sheet');
        render();
        toast('Zistenie zmazané', { run: async () => { await setMeta('findings', prevF); render(); } });
        break;
      }
      case 'bl-new': case 'bl-start': case 'bl-gate': case 'bl-plan': case 'bl-share': case 'bl-drink': case 'bl-guess':
      case 'bl-done': case 'bl-sym': case 'bl-stop': case 'bl-reveal': case 'bl-save': await blindAction(act.dataset.act, act); break;
      case 'test-new': openTestNew(); break;
      case 'ri-new': openReintroNew(); break;
      case 'week-hide': await setMeta('weekSeen', act.dataset.end); renderToday(); break;
      case 'ri-start': {
        const txt = $('#ri-text').value.trim();
        const tg = TAGS.find(x => x[0] === riDraft.tag);
        if (!txt && !tg) { toast('Vyber alebo napíš, čo zavedieš späť'); break; }
        await setMeta('reintro', { what: txt || tg[2], tag: tg ? tg[0] : null, start: parseDay(todayStr()).getTime(), doses: [{}, {}, {}] });
        await addHistory('začalo zavádzanie: ' + (txt || tg[2]));
        closeSheet('mini-sheet');
        toast('Zavádzanie sa začalo');
        render();
        break;
      }
      case 'ri-dose': {
        // zapíše dávku ako jedlo s porciou podľa dňa; podrobnosti sa dajú doplniť
        const i = reintroInfo();
        if (!i || i.todayDose < 0) break;
        const now = Date.now(), r = JSON.parse(JSON.stringify(i.r));
        const e = { id: uid(), type: 'food', ts: now, desc: r.what, stress: null, mood: null, note: 'opätovné zavedenie, deň ' + (i.todayDose + 1),
          created: now, updated: now, portion: RI_DOSES[i.todayDose][0], rushed: false, tv: 2, tags: r.tag ? [r.tag] : [], noTags: [], amount: '', product: null, place: 'doma', enzyme: false };
        await DB.put('entries', e);
        entries.push(e);
        r.doses[i.todayDose] = { ts: now, id: e.id };
        await setMeta('reintro', r);
        flashId = e.id;
        showDone();
        render();
        toast('Dávka zapísaná', { label: 'Upraviť', run: () => startEdit(e.id) });
        break;
      }
      case 'ri-end': {
        const i = reintroInfo();
        if (!i) break;
        const [v, txt] = reintroVerdict(i);
        openFinding({ text: i.r.what, status: v, fromReintro: true,
          note: 'Opätovné zavedenie: ' + i.res.map(x => `deň ${x.i + 1} ${!x.eaten ? 'nezjedené' : x.n ? 'ťažkosti ' + x.max + '/10' : 'bez ťažkostí'}`).join(', ') + '. ' + txt });
        break;
      }
      case 'ri-cancel': {
        const prevRi = meta.reintro;
        await setMeta('reintro', null);
        render();
        toast('Zavádzanie zrušené', { run: async () => { await setMeta('reintro', prevRi); render(); } });
        break;
      }
      case 'test-for': {
        const s = lastSus.get(act.dataset.susId);
        if (!s) break;
        if (meta.test) { toast('Už prebieha test. Naraz len jedna vec.'); break; }
        openTestNew(s.id.startsWith('tag:') ? { tag: s.id.slice(4) } : { text: s.name });
        break;
      }
      case 'test-start': {
        const txt = $('#tt-text').value.trim();
        const tg = TAGS.find(x => x[0] === tDraft.tag);
        if (!txt && !tg) { toast('Vyber alebo napíš, čo vynecháš'); break; }
        await setMeta('test', { what: txt || tg[2], tag: txt ? null : tg[0], start: parseDay(todayStr()).getTime(), days: tDraft.days });
        await addHistory('začal test bez: ' + (txt || tg[2]));
        closeSheet('mini-sheet');
        toast('Test sa začal ');
        render();
        break;
      }
      case 'test-end': {
        const i = testInfo();
        if (i) openFinding({ text: i.t.what, status: 'sus', fromTest: true,
          note: `Test ${i.elapsed} dní bez toho: ťažkosti ${i.during} z ${i.elapsed} dní, predtým ${i.before} z ${i.elapsed}.` });
        break;
      }
      case 'test-cancel': {
        const prevT = meta.test;
        await setMeta('test', null);
        render();
        toast('Test zrušený', { run: async () => { await setMeta('test', prevT); render(); } });
        break;
      }
      case 'report': openReport(); break;
      case 'scan': scanFor = 'entry'; openScan(); break;
      case 'scan-close': closeSheet('scan-sheet'); break;
      case 'scan-retry': $('#scan-sheet').innerHTML = scanBody('Namier kameru na čiarový kód a chvíľu ju drž pokojne.'); scanStart(); break;
      case 'scan-manual': {
        const c = ($('#scan-code').value || '').replace(/\s+/g, '');
        if (!window.Scan || !Scan.validCode(c)) { toast('Číslo nesedí. Skontroluj, či nie je preklep.'); break; }
        Scan.stop();
        handleCode(c);
        break;
      }
      case 'prod-clear': draft.product = null; renderForm(); break;
      case 'report-close': closeSheet('report-sheet'); break;
      case 'help': openHelp(act.dataset.sec || ''); break;
      case 'help-close': closeSheet('help-sheet'); break;
      case 'welcome': openWelcome(); break;
      case 'wl-next': welcomeStep++; $('#mini-sheet').innerHTML = welcomeHtml(); $('#mini-sheet').scrollTop = 0; break;
      case 'wl-done': await setMeta('onboarded', true); closeSheet('mini-sheet'); render(); break;
      case 'report-print': window.print(); break;
      case 'report-share': shareReport(); break;
      case 'reminder': doReminder(); break;
    }
  });

  document.addEventListener('input', ev => {
    const t = ev.target;
    if (t.id === 'f-desc') {
      // názov je jeden riadok textu: zalomenia (aj z vloženého textu) nahradíme medzerou
      if (/[\r\n]/.test(t.value)) t.value = t.value.replace(/\s*[\r\n]+\s*/g, ' ');
      draft.desc = t.value; t.classList.remove('invalid'); growDesc(); refreshFoodExtras();
    }
    else if (t.id === 'ck-desc') { ck.desc = t.value; if (!t.value.trim()) ck.product = null; $('#ck-log').disabled = !t.value.trim(); clearTimeout(ckTimer); ckTimer = setTimeout(refreshCheck, 180); }
    else if (t.id === 'f-note') draft.note = t.value;
    else if (t.id === 'f-amount') { draft.amount = t.value; refreshLactose(); }
    else if (t.id === 'q') {
      searchQ = t.value;
      renderSearch();
      const hits = searchMatches();
      if (hits && hits.length) {
        const inMonth = hits.some(e => { const d = parseDay(dayOf(e.ts)); return d.getFullYear() === calMonth.getFullYear() && d.getMonth() === calMonth.getMonth(); });
        if (!inMonth) { const last = parseDay(dayOf(Math.max(...hits.map(e => e.ts)))); calMonth = new Date(last.getFullYear(), last.getMonth(), 1); }
      }
      const cal = $('.card.cal');
      if (cal) cal.outerHTML = renderCalendar();
    }
    else if (t.id === 'help-q') filterHelp(t.value);
    else if (t.id === 'f-duration') {
      draft.duration = t.value;
      const g = $('.chips[data-field="duration"]');
      if (g) refreshGroup(g, draft.duration);
    }
  });

  document.addEventListener('change', async ev => {
    const t = ev.target;
    if (t.id === 'f-date' || t.id === 'f-time') {
      // dátum a čas sú dve samostatné políčka; zmena jedného druhé nemení
      const v = new Date($('#f-date').value + 'T' + $('#f-time').value).getTime();
      if (!isNaN(v)) {
        draft.ts = v; draft.tsTouched = true; draft.tsCustom = true;
        $$('.time-row .chip').forEach(c => c.classList.remove('on'));
        t.classList.remove('invalid');
      }
    } else if (t.id === 'f-rushed') draft.rushed = t.checked;
    else if (t.id === 'f-enzyme') draft.enzyme = t.checked;
    else if (t.id === 'f-rec') draft.rec = t.checked;
    else if (t.id === 'o-from' || t.id === 'o-to' || t.id === 'o-min') {
      let from = Number($('#o-from').value), to = Number($('#o-to').value);
      if (to <= from) { to = from + 2; }
      await setMeta('fromH', from);
      await setMeta('toH', to);
      await setMeta('minN', Number($('#o-min').value));
      renderInsights();
    } else if (t.id === 'scan-photo' && t.files && t.files[0]) {
      const file = t.files[0];
      t.value = '';
      if (!window.Scan) return;
      Scan.stop();
      const m = $('#scan-msg');
      if (m) m.textContent = 'Čítam fotku…';
      const c = await Scan.decodePhoto(file);
      if (c) handleCode(c); else scanFail('Kód sa z fotky nepodarilo prečítať. Skús to zblízka a rovno, alebo zadaj číslo.');
    } else if (t.id === 'import-file' && t.files && t.files[0]) {
      await doImport(t.files[0]);
      t.value = '';
    }
  });

  document.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' && (ev.target.id === 'f-desc' || (ev.target.tagName === 'INPUT' && (ev.target.type === 'text' || ev.target.type === 'search')))) {
      ev.preventDefault();
      ev.target.blur();
    }
    if (ev.key === 'Escape' && openSheets.length) $('#scrim').click();
  });

  window.addEventListener('scroll', syncNavbar, { passive: true });

  // zapamätá, či je zoznam posledných jedál rozbalený (aj po prekreslení formulára)
  document.addEventListener('toggle', ev => {
    const c = ev.target.classList;
    if (!c) return;
    if (c.contains('quick-dd')) draft.quickOpen = ev.target.open;
    else if (c.contains('fdet')) draft.detOpen = ev.target.open;
  }, true);

  $('#entry-form').addEventListener('submit', ev => { ev.preventDefault(); saveDraft(); });

  // Pri návrate do aplikácie obnov čas „teraz“ a dnešný deň
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (openSheets.includes('entry-sheet')) {
      if (!draft.tsTouched && !editingId) {
        draft.ts = Date.now();
        setTimeInputs();
      }
      return;
    }
    if (currentView === 'today' && !openSheets.length) {
      if (followToday) selDay = todayStr();
      renderToday();
    }
  });

  // ---------- Štart ----------
  // Skratka z plochy alebo z aplikácie Skratky: ./?add=food otvorí rovno zápis
  function openFromLink() {
    let ty = null;
    try { ty = new URLSearchParams(location.search).get('add'); } catch (_) { /* nič */ }
    if (!ty || !TYPES[ty]) return;
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (_) { /* nič */ }
    openEntry();
    if (ty !== 'food') { draft = Object.assign(newDraft(ty), { ts: draft.ts, tsTouched: draft.tsTouched, tsCustom: draft.tsCustom }); renderForm(); }
  }
  const appLink = ty => location.origin + location.pathname + '?add=' + ty;

  async function start() {
    try {
      await load();
    } catch (ex) {
      console.error(ex);
      document.querySelector('main').innerHTML = '<div class="card empty"><div class="big"></div><p>Úložisko v tomto prehliadači nefunguje. Skús otvoriť stránku v Safari (nie v súkromnom režime).</p></div>';
      return;
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    switchView('today');
    if (!meta.onboarded && !entries.length && !location.search.includes('add=')) openWelcome();
    else openFromLink();
    setTimeout(aiCatchUp, 3000);   // nerozpísané jedlá (napr. zapísané bez internetu)
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      // keď sa nainštaluje nová verzia, stránku raz obnovíme, aby sedeli všetky súbory
      const hadController = !!navigator.serviceWorker.controller;
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController && !reloaded && !openSheets.length) { reloaded = true; location.reload(); }
      });
      // iPhone nechá appku otvorenú celé dni: po návrate sa najviac raz za hodinu pozrie po novej verzii
      let checked = Date.now();
      navigator.serviceWorker.register('sw.js').then(reg => {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState !== 'visible' || Date.now() - checked < 3600e3) return;
          checked = Date.now();
          reg.update().catch(() => {});
        });
      }).catch(err => console.warn('SW', err));
    }
  }

  // sprístupnené pre testovanie
  window.__dennik = { buildCsv, get entries() { return entries; }, reload: async () => { await load(); switchView(currentView); } };

  start();
})();
