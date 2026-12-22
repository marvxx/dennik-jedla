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
    return { entry, day, setting };
  })();
