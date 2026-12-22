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
