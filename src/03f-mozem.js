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
