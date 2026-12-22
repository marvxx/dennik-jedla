/* Vyhodnotenie súvislostí medzi jedlom/okolnosťami a ťažkosťami.
   Čistá logika bez DOM – dá sa testovať aj v Node. */
(function (root) {
  'use strict';

  const HOUR = 3600 * 1000;

  // Slová, ktoré nie sú jedlo (po odstránení diakritiky)
  const STOP = new Set([
    'so', 'aj', 'zo', 'na', 'vo', 'do', 'bez', 'ku', 'po', 'pre', 'za', 'pri', 'od', 'ako', 'alebo',
    'slepy', 'test', 'skusobny', 'bezne', 'ale', 'ani', 'len', 'iba', 'asi', 'velmi', 'trochu', 'trosku', 'kus', 'kusok', 'kusky', 'malo', 'vela',
    'pol', 'jeden', 'jedna', 'jedno', 'jednu', 'dva', 'dve', 'tri', 'styri', 'lyzica', 'lyzicka',
    'lyzicky', 'lyzice', 'platok', 'platky', 'hrncek', 'pohar', 'poharik', 'miska', 'misku', 'tanier',
    'porcia', 'porciu', 'cely', 'cela', 'cele', 'celu', 'male', 'maly', 'mala', 'velky', 'velka',
    'velke', 'domace', 'domaci', 'domaca', 'nejaky', 'nejaka', 'nejake', 'mojej', 'moje', 'potom',
    'rano', 'obed', 'vecera', 'desiata', 'olovrant', 'snack', 'jedlo', 'jedla', 'pitie',
    'podobe', 'spolu', 'obsahoval', 'obsahovala', 'obsahovalo', 'obsahovali', 'obsahuje', 'trocha', 'zvysok', 'zvysky',
    'nejakou', 'nejakym', 'takmer', 'skoro', 'dost', 'viac', 'menej', 'kusy', 'kusom', 'cast', 'kusmi', 'zbytok',
    'mozno', 'teda', 'tiez', 'potom', 'este', 'uz', 'mam', 'som', 'bolo', 'bola', 'bol', 'boli', 'zjedla', 'zjedol',
    'vypila', 'vypil', 'dala', 'dal', 'jedla', 'pila', 'kupene', 'kupena', 'kupeny', 'hotove', 'hotova', 'hotovy',
  ]);

  const ENDINGS = ['iach', 'ami', 'ach', 'ych', 'ymi', 'om', 'ou', 'ov', 'ej', 'ym', 'mi', 'ia', 'ie', 'iu',
    'y', 'a', 'u', 'e', 'o', 'i'];

  function norm(w) {
    return w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  function stem(n) {
    for (const e of ENDINGS) {
      if (n.endsWith(e) && n.length - e.length >= 3) return n.slice(0, -e.length);
    }
    return n;
  }

  /** Vráti zoznam [kľúč, pôvodné slovo] z popisu jedla (bez toho, čo v jedle nebolo: „bez cibule“). */
  function tokenize(desc) {
    const out = new Map();
    for (const x of words(desc)) if (x.k && !out.has(x.k)) out.set(x.k, x.w);
    return [...out.entries()];
  }

  // „bez cibule“, „bez kravského mlieka“, „bez cibule a cesnaku“: poradie slov, ktoré v jedle NEBOLI.
  // Za „a“ sa pokračuje len pri jasnom 2. páde, aby „bez cibule a syr“ nezmazalo syr.
  const ADJ_GEN = /(eho|ej|ych)$/;
  const GEN_NEXT = new Set(['cibule', 'cesnaku', 'mlieka', 'masla', 'syra', 'smotany', 'lepku', 'laktozy', 'muky', 'cukru',
    'kofeinu', 'vajec', 'vajicka', 'vajicok', 'drozdia', 'soje', 'orechov', 'strukovin', 'medu', 'alkoholu', 'koreniny', 'korenia']);
  function negated(ns) {
    const out = new Set();
    for (let i = 0; i < ns.length; i++) {
      if (ns[i] !== 'bez') continue;
      let j = i + 1;
      while (j < ns.length) {
        if (ADJ_GEN.test(ns[j]) && j + 1 < ns.length && !PREPS.has(ns[j + 1])) out.add(j++);   // prídavné meno
        if (ns[j] === 'a' || PREPS.has(ns[j])) break;
        out.add(j);
        if ((ns[j + 1] === 'ani' || ns[j + 1] === 'alebo') && j + 2 < ns.length) j += 2;
        else if ((ns[j + 1] === 'a' || ns[j + 1] === 'aj') && GEN_NEXT.has(ns[j + 2])) j += 2;
        else break;
      }
    }
    return out;
  }

  // Rastlinné náhrady: „ovsené mlieko“, „káva s mandľovým mliekom“, „vegánsky syr“, „arašidové maslo“.
  // Pri jogurte a zmrzline môže byť mandľa či kokos len príchuť, preto tam platí iba sójové, rastlinné a vegánske.
  const PLANT_ALL = /^(sojov|rastlinn|vegan)/;
  const PLANT_MILK = /^(mandlov|ovsen|kokosov|ryzov|orechov|lieskov|kesu|konopn|spaldov|pohankov|hrachov)/;
  const NUT_BUTTER = /^(arasid|mandlov|orechov|lieskov|kesu|kokosov|kakaov|sezam|pistaci)/;
  const MILKY = /^(mliek|smotan|slahack|latte|cappuc|kapucin)/;
  const MILK_DRINK = /^(latte|cappuc|kapucin|kakao|puding|smoothie|milkshake|macchiat|white|kav|cokolad|kas|palacink|lievan)/;
  const DAIRY = /^(mliek|smotan|slahack|syr|jogurt|tvaroh|masl|zmrzlin|puding|latte|cappuc|kapucin|kefir|parmez|mozzarel|feta|skyr)/;
  // Hotové jedlá a nápoje, ktoré mliečne obsahujú takmer vždy, hoci to z názvu nevidno
  const DISH = /^(pizz|lasagn|cheesecak|tiramis|carbonar|palacink|lievan|kremes|tzatzik|macchiat|nutell|raffael|milka$|kinder$|monte$)/;
  const DISH2 = [[/^flat$/, /^white/], [/^panna$/, /^cott/], [/^horuc/, /^cokolad/], [/^biel/, /^(kav|cokolad)/], [/^(zemiakov|krupicov)/, /^kas/]];
  const NO_DAIRY = /^(syr|mliek|mliec|mozzarel|smotan|mascarpon)/;
  /** Poradie slov, ktoré sú takým jedlom. skip = názvy Mojich jedál: tie majú suroviny rozpísané presne. */
  function dishWords(ns, skip) {
    // „pizza bez syra“, „palacinky bez kravského mlieka“
    if (ns.some((n, i) => n === 'bez' && (NO_DAIRY.test(ns[i + 1] || '') || (ADJ_GEN.test(ns[i + 1] || '') && NO_DAIRY.test(ns[i + 2] || ''))))) return [];
    const out = [];
    ns.forEach((n, i) => {
      if (!DISH.test(n) && !(i && DISH2.some(([a, c]) => a.test(ns[i - 1]) && c.test(n)))) return;
      if (!(skip || []).some(x => x.includes(n))) out.push(i);
    });
    return out;
  }
  const FILL = /^(bio|barist|nesladen|sladen)/;
  /** Poradie slov, ktoré vyzerajú ako mliečne, ale sú rastlinné. */
  function plantWords(ns) {
    const out = new Set();
    ns.forEach((n, i) => {
      const all = PLANT_ALL.test(n), milk = all || PLANT_MILK.test(n), nut = NUT_BUTTER.test(n);
      if (!milk && !nut) return;
      const j = FILL.test(ns[i + 1] || '') ? i + 2 : i + 1;
      const fits = w => !!w && (all ? DAIRY.test(w) || DISH.test(w) : (milk && MILKY.test(w)) || (nut && /^masl/.test(w)));
      let hit = -1;
      if (fits(ns[j])) hit = j;
      // „mlieko ovsené“: prídavné meno až za slovom, len na konci alebo pred predložkou
      else if (i && fits(ns[i - 1]) && (i + 1 === ns.length || PREPS.has(ns[i + 1]))) hit = i - 1;
      if (hit < 0) return;
      out.add(hit);
      if (/^kakaov/.test(n)) out.add(i);
      // „latte s mandľovým mliekom“, „kakao z ovseného mlieka“
      if (/^mliek/.test(ns[hit]) && i >= 2 && PREPS.has(ns[i - 1]) && ns[i - 1] !== 'bez' && MILK_DRINK.test(ns[i - 2])) out.add(i - 2);
    });
    return out;
  }
  // Ryžové, kukuričné a strukovinové cestoviny či múka sú bez lepku
  const GF_ADJ = /^(ryzov|kukuricn|pohankov|cicerov|sosovicov|hrachov|konjakov)/;
  const GF_NOUN = /^(cestovin|spaget|makaron|noky|muk|chlebik|krupic)/;
  // Slová, ktoré sa len podobne začínajú
  const NOT_TAG = { fruktoza: /^mangold/, kava: /^kaviar/, surova: /^kelim/ };

  // Základné tvary bežných potravín, aby výsledok nebol „mliekom“, ale „mlieko“.
  // Prvé slovo v skupine je základný tvar, ďalšie sú tvary, ktoré sa skracujú inak.
  const BASE = {};
  ('mlieko maslo syr tvaroh jogurt smotana bryndza kefír zmrzlina puding chlieb|chleba|chlebom rožok|rožky pečivo|pečivom ' +
    'cestoviny|cestovinami špagety ryža|ryžou zemiaky|zemiakmi|zemiakov hranolky knedľa|knedle|knedľou halušky kaša|kašou ' +
    'vločky|vločkami müsli mäso|mäsom kura|kuraťom bravčové hovädzie morčacie šunka|šunkou saláma|salámou klobása|klobásou ' +
    'slanina|slaninou párky|párkom ryba|rybou losos|lososom tuniak|tuniakom vajce|vajcia|vajcom|vajíčko|vajíčka|vajíčkom ' +
    'zelenina|zeleninou šalát|šalátom paradajky|paradajka|paradajkou paprika|paprikou uhorka|uhorkou mrkva|mrkvou ' +
    'cibuľa|cibuľou cesnak|cesnakom brokolica|brokolicou kapusta|kapustou špenát|špenátom fazuľa|fazuľou šošovica|šošovicou ' +
    'hrach|hrachom cícer|cícerom ovocie|ovocím jablko|jablká|jablkom banán|banánom hruška|hruškou pomaranč jahody|jahodami ' +
    'hrozno|hrozienka med|medom cukor|cukrom čokoláda|čokoládou koláč|koláče|koláčom keksy|keks sušienky orechy|oriešky|orieškami ' +
    'káva|kávou čaj|čajom voda|vodou džús|džúsom pivo víno|vínom polievka|polievkou omáčka|omáčkou pizza avokádo ' +
    'kakao|kakaom tofu hummus|humus|humusom|hummusom palacinky|palacinka toast|toastom sendvič|sendviču burger ' +
    'chipsy|čipsy|čipsami|chipsami chlebík|chlebíky|chlebíkom rožky lievance|lievancami omeleta|omeletou ' +
    'kuracie|kuracím|kuracieho|kuracia|kuracou|kuracích bravčové|bravčovým|bravčového hovädzie|hovädzím|hovädzieho ' +
    'morka|morčacím|morčacieho fazírky|fašírky|fasirky|fašírka|fazirky mleté|mletým|mletého ' +
    'korenie|korením kari|curry dresing|dressing|dresingom|dressingom majonéza|majonézou kečup|kečupom horčica|horčicou ' +
    'olej|olejom maslo|maslom kokos|kokosový|kokosovým|kokosové|kokosovom višne|višňový|višňovým|višňové ' +
    'kuracina|kuracine|kuracinou|kuracinu tortilla|tortillou|tortillu vločky|vločkami granola|granolou ovsená|ovsené|ovsenou|ovsených')
    .split(' ').forEach(grp => {
      const forms = grp.split('|');
      forms.forEach(f => { const k = stem(norm(f)); if (!BASE[k]) BASE[k] = forms[0]; });
    });
  const PLANT_KEY = 'rastlinnemlieko';
  BASE[PLANT_KEY] = 'rastlinné mlieko';
  const PREPS = new Set(['s', 'so', 'z', 'zo', 'na', 'v', 'vo', 'bez', 'do', 'k', 'ku', 'po', 'pre', 'pri', 'od', 'za']);

  // Slová popisu v poradí; k = kľúč plnovýznamového slova, prep = predložka pred ním
  const WORDS_MEMO = new Map();
  function words(desc) {
    const key = String(desc || '');
    const hit = WORDS_MEMO.get(key);
    if (hit) return hit;
    const out = wordsRaw(key);
    if (WORDS_MEMO.size > 5000) WORDS_MEMO.clear();
    WORDS_MEMO.set(key, out);
    return out;
  }
  function wordsRaw(desc) {
    const out = [];
    let prev = '';
    for (const w of String(desc || '').toLowerCase().split(/[^\p{L}]+/u)) {
      if (!w) continue;
      const n = norm(w);
      out.push({ w, n, k: n.length >= 3 && !STOP.has(n) ? stem(n) : null, prep: PREPS.has(prev) ? prev : '' });
      prev = n;
    }
    const ns = out.map(x => x.n);
    negated(ns).forEach(i => { out[i].k = null; });
    // rastlinné mlieko sa vo výsledkoch nemieša s kravským
    plantWords(ns).forEach(i => { if (out[i].k && /^mliek/.test(ns[i])) out[i].k = PLANT_KEY; });
    return out;
  }
  // Prídavné meno (napr. „pečenej“, „volské“) samo nič nepovie, ukáže sa so slovom za ním
  const ADJ = /(ý|á|é|ej|ým|ím|ého|ých|ými|ími|ou|ske|ska|sky|ene|ena|eny)$/;
  // Názov pre jedno slovo: základný tvar, inak dvojica z vlastného textu („volské oko“),
  // inak tvar bez predložky, inak s predložkou („s maslom“)
  function pickLabel(k, labels, pairs) {
    if (BASE[k]) return BASE[k];
    if (pairs && pairs.size) {
      // dvojice sa porovnávajú podľa slova za prídavným menom („pečenej zeleniny“ aj „pečenej zelenine“)
      const top = [...pairs.values()].sort((a, b) => b.n - a.n)[0];
      if (top.n >= 2 || pairs.size === 1) return [...top.lab.entries()].sort((a, b) => b[1] - a[1])[0][0];
    }
    const arr = [...labels.entries()].sort((a, b) => b[1] - a[1]);
    const free = arr.find(([l]) => !l.includes(' '));
    return (free || arr[0])[0];
  }
  // dlhý popis skráti na prvé slová
  const shorten = (t, n) => { const w = String(t).split(/\s+/); return w.length > n ? w.slice(0, n).join(' ') + '…' : t; };
  // Slová, ktoré idú vždy spolu, ukáže ako súvislú frázu z popisu („ovsená kaša“, „káva s mliekom“)
  function phraseFor(desc, keys) {
    const ws = words(desc), idx = [];
    ws.forEach((x, i) => { if (x.k && keys.has(x.k)) idx.push(i); });
    if (idx.length < 2 || idx.length !== keys.size) return null;
    for (let i = idx[0]; i <= idx[idx.length - 1]; i++) if (!idx.includes(i) && ws[i].k) return null;
    // fráza za predložkou („s maslom a šunkou“) je v inom páde: ukáže sa v základnom tvare („maslo a šunka“)
    if (ws[idx[0]].prep && idx.every(i => BASE[ws[i].k])) return idx.map(i => BASE[ws[i].k]).join(' a ');
    return (ws[idx[0]].prep ? ws[idx[0]].prep + ' ' : '') + ws.slice(idx[0], idx[idx.length - 1] + 1).map(x => x.w).join(' ');
  }

  // Slovník na automatické rozpoznanie skupín potravín z popisu.
  // Kľúč = začiatok slova bez diakritiky; '=' na začiatku = presná zhoda celého slova.
  const TAG_WORDS = {
    mliecne: ['mliek', 'mliec', 'smotan', 'syr', 'tvaroh', 'jogurt', 'kefir', 'masl', 'zmrzlin', 'bryndz', 'mozzarel',
      'parmez', 'eidam', 'emental', 'niva', 'puding', 'latte', 'cappuc', 'kapucin', 'acidk', 'zakys', 'cmar', 'mascarpon',
      'ricott', 'feta', 'gouda', 'besamel', 'skyr', 'lucin', 'termix', 'pribin', 'cheddar', 'camembert', 'hermelin',
      'kakao', 'smoothie', 'milkshake', 'mlecn', 'parenic', 'korbac', 'ostiep', 'zincic', 'encian', 'gorgonzol', '=brie', 'cottage',
      'ayran', 'halloumi', 'burrat', 'roquefort', 'pecorin', 'philadelph', 'gervais', 'actimel', 'activi', '=aktivia', 'srvatk'],
    lepok: ['muk', 'krupic', 'chlieb', 'chleb', 'rozok', 'rozk', 'pecivo', 'cestovin', 'spaget', 'makaron', 'pizz', 'knedl', 'halusk',
      'piroh', 'palacink', 'bagel', 'croiss', 'kroas', 'tortil', 'susienk', 'kolac', 'buchti', 'buchty', 'buchta', 'tort',
      'keks', 'oblat', 'muffin', 'zavin', 'strudl', 'psen', 'jacmen', 'pivo', 'piva', 'langos', 'rezen', 'struhank',
      'baget', 'kuskus', 'bulgur', 'lasagn', 'noky', 'gnocch', 'vianock', 'loks', 'krekr', 'toast', 'sendvic',
      'burger', 'hamburg', 'zeml', 'wrap', 'donut', 'sisk', 'babovk', 'lievan', 'vafl', 'cereal', 'musli'],
    fruktoza: ['jablk', 'hrusk', '=med', '=medu', '=medom', 'mango', 'mang', 'melon', 'hrozn', 'ceresn', 'visn', 'datl',
      'figy', 'figa', 'agav', 'dzus', 'mostik', 'kompot', 'sirup', 'susen', 'hrozien'],
    kvasnice: ['drozd', 'kysnut', 'kvasnic', 'chlieb', 'chleb', 'rozok', 'rozk', 'pecivo', 'baget', 'zeml', 'vianock',
      'buchti', 'buchty', 'buchta', 'pizz', 'langos', 'kolac', 'bagel', 'croiss', 'kroas', 'donut', 'sisk', 'babovk',
      'pagac', 'pivo', 'piva', 'burger', 'hamburg', 'sendvic', 'toast', 'lievan'],
    cesnak: ['cesnak', 'cibul', 'porek', 'porik', 'salotk', 'pazitk', 'cesnakov'],
    strukoviny: ['fazul', 'sosovic', 'hrach', 'cicer', 'soj', 'hummus', 'edamam', 'tofu', 'strukov'],
    histamin: ['zrej', 'parmez', 'salam', 'klobas', 'udenin', 'uden', 'tuniak', 'sardin', 'kysl', 'vino', 'vina', 'vinom',
      'spenat', 'avokad', 'jahod', 'cokolad', 'ancovic', 'makrel', 'sunk', 'slanin', 'hermelin', 'olomouc', 'tvaruz'],
    kava: ['kav', 'espres', 'macchiat', 'latte', 'cappuc', 'kapucin', 'presso', 'lungo'],
    alkohol: ['pivo', 'piva', 'vino', 'vina', 'vinom', 'vodk', '=rum', '=gin', 'borovick', 'slivovic', 'prosecc', 'sampan',
      'whisk', 'liker', 'koktejl', 'aperol', 'radler', 'hruskovic', 'becher', 'fernet', 'jager', 'tequil', 'martini'],
    sycene: ['sod', 'cola', 'kofol', 'sprite', 'fanta', 'mineralk', 'sycen', 'perliv', 'tonic', 'limonad', 'pivo', 'piva',
      'prosecc', 'sampan', 'vinea', 'radler'],
    sladidla: ['light', '=zero', 'zuvack', 'sorbit', 'xylit', 'erytrit', 'stevi', 'sladid', 'proteinov', 'cukrovink'],
    pikantne: ['pikant', 'chilli', 'chili', 'feferon', 'jalapen', 'tabasc', 'sriracha', '=kari', 'curry', 'paliv', 'wasabi', 'harissa'],
    mastne: ['vyprazan', 'hranolk', 'rezen', 'langos', 'slanin', 'oskvark', 'majonez', 'tatar', 'burger', 'hamburg',
      'chips', 'cips', 'klobas', 'smazen', 'fritovan', 'kacic', 'kacka', 'husac', 'bravcov', 'donut', 'kebab', 'gyros',
      'nugget', 'krídl', 'kridel', 'kridielk', 'parky', 'park', 'salam'],
    surova: ['salat', 'surov', 'uhork', 'redkovk', 'kapust', 'brokolic', 'karfiol', 'kel'],
  };

  // Vlastné intolerancie používateľa: [{id: 'c_…', words: ['paradajk']}]
  function setCustomTags(list) {
    resetTagCache();
    for (const k of Object.keys(TAG_WORDS)) if (k.startsWith('c_')) delete TAG_WORDS[k];
    for (const c of list || []) if (c && c.id && c.words && c.words.length) TAG_WORDS[c.id] = c.words.slice();
  }
  // Moje jedlá: [{name: 'mamine halušky', ingredients: 'halušky, bryndza, slanina'}]
  // Keď popis obsahuje názov jedla, počítajú sa aj jeho suroviny.
  let RECIPES = [];
  function setRecipes(list) {
    resetTagCache();
    RECIPES = (list || []).filter(r => r && r.name && r.ingredients)
      .map(r => ({ n: norm(String(r.name).toLowerCase()).trim(), ing: String(r.ingredients) }));
  }
  function recipeOf(desc) {
    const d = norm(String(desc || '').toLowerCase());
    return RECIPES.filter(r => r.n && d.includes(r.n));
  }
  // Suroviny z Mojich jedál bez toho, čo je v zázname vylúčené („segedín bez smotany“)
  function recipeIng(desc) {
    const r = recipeOf(desc);
    if (!r.length) return '';
    const ns = words(desc).map(x => x.n);
    const no = [...negated(ns)].map(i => ns[i]).filter(n => n.length >= 3).map(stem);
    const parts = r.map(x => x.ing).join(', ').split(',').map(x => x.trim()).filter(Boolean);
    return parts.filter(p => !no.length || !words(p).some(x => no.includes(stem(x.n)))).join(', ');
  }
  function expand(desc) {
    const ing = recipeIng(desc);
    return ing ? desc + ', ' + ing : String(desc || '');
  }

  // Z názvu („paradajky, paprika“) urobí začiatky slov na rozpoznávanie
  function wordsFor(label) {
    const out = [];
    for (const w of String(label || '').toLowerCase().split(/[^\p{L}]+/u)) {
      const n = norm(w);
      if (n.length < 3 || STOP.has(n)) continue;
      const k = stem(n);
      if (!out.includes(k)) out.push(k);
    }
    return out;
  }

  // Kvôli rýchlosti: kľúče skupín sa pripravia raz a výsledok pre rovnaký text sa pamätá
  // (pri rokoch záznamov sa ten istý popis vyhodnocuje tisíckrát).
  let TAG_KEYS = null;
  const SCAN_MEMO = new Map();
  function resetTagCache() { TAG_KEYS = null; SCAN_MEMO.clear(); }
  // Text → slová s ich skupinami: [[slovo bez diakritiky, [skupiny]], …]
  function scanRaw(text) {
    const key = String(text || '');
    const hit = SCAN_MEMO.get(key);
    if (hit) return hit;
    if (!TAG_KEYS) {
      TAG_KEYS = Object.keys(TAG_WORDS).map(tag => [tag, TAG_WORDS[tag].map(k0 => {
        const exact = k0[0] === '=';
        return [exact, norm(exact ? k0.slice(1) : k0)];
      })]);
    }
    const out = [];
    for (const w of key.toLowerCase().split(/[^\p{L}]+/u)) {
      if (!w) continue;   // aj jednopísmenové „a“, „s“ (treba ich pri „bez cibule a cesnaku“)
      const n = norm(w);
      const tags = [];
      for (const [tag, keys] of TAG_KEYS) {
        for (const [exact, k] of keys) {
          if (exact ? n === k : n.startsWith(k)) { tags.push(tag); break; }
        }
      }
      out.push([n, tags]);
    }
    if (SCAN_MEMO.size > 5000) SCAN_MEMO.clear();
    SCAN_MEMO.set(key, out);
    return out;
  }

  // Varianty výrobkov: „bezlaktózové mlieko“, „mlieko bez laktózy“, „bezlepkový chlieb“, „kváskový chlieb“, „chlieb bez droždia“.
  // Prídavné meno platí pre najbližšie slovo s danou skupinou, „bez …“ pre slovo pred ním.
  // Bezlaktózové sa nezaráta ako mliečne, ale sleduje sa zvlášť (laktóza v ňom nie je, mliečna bielkovina áno).
  const MODS = [
    { re: /^(bezlaktoz|delaktoz|laktofree|lactofree|lactosefree)/, bez: /^laktoz/, group: 'mliecne', add: 'bezlakt' },
    { re: /^bezlepk/, bez: /^lepk/, group: 'lepok' },
    { re: /^kvask/, bez: /^(drozd|kvasnic)/, group: 'kvasnice' },
  ];
  // Nastavenie „Doma používam“: platí pre jedlá z domu (alebo bez určenia odkiaľ sú)
  const HOME_RULES = {
    bezlakt: { group: 'mliecne', add: 'bezlakt' },
    bezlepk: { group: 'lepok', except: ['pivo', 'piva'] },
    kvask: { group: 'kvasnice', only: ['chlieb', 'chleb'] },
  };
  let HOME = [];
  function setHome(list) { HOME = (list || []).filter(k => HOME_RULES[k]); }

  function scan(text, home, skip) {
    const ws = scanRaw(text).map(([n, t]) => ({ n, tags: new Set(t) }));
    dishWords(ws.map(w => w.n), skip).forEach(i => { ws[i].tags.add('mliecne'); if (/^white/.test(ws[i].n)) ws[i].tags.add('kava'); });
    const used = new Set();   // varianty spomenuté v texte
    const near = (from, step, max, g) => {
      for (let j = from, c = 0; j >= 0 && j < ws.length && c < max; j += step, c++) if (ws[j].tags.has(g)) return j;
      return -1;
    };
    for (let i = 0; i < ws.length; i++) {
      for (const m of MODS) {
        let j = -1;
        if (m.re.test(ws[i].n)) {
          used.add(m);
          j = near(i + 1, 1, 3, m.group);
          if (j < 0) j = near(i - 1, -1, 2, m.group);   // „chlieb kváskový“
        } else if (ws[i].n === 'bez' && i + 1 < ws.length && m.bez.test(ws[i + 1].n)) {
          used.add(m);
          ws[i + 1].tags.delete(m.group);   // samotné „droždia“ v „bez droždia“ sa neráta
          j = near(i - 1, -1, 4, m.group);
        }
        if (j >= 0) { ws[j].tags.delete(m.group); if (m.add) ws[j].tags.add(m.add); }
      }
    }
    const ns = ws.map(w => w.n);
    ws.forEach(w => { for (const t in NOT_TAG) if (NOT_TAG[t].test(w.n)) w.tags.delete(t); });
    plantWords(ns).forEach(i => { ws[i].tags.delete('mliecne'); });
    ns.forEach((n, i) => { if (GF_ADJ.test(n) && GF_NOUN.test(ns[i + 1] || '')) { ws[i + 1].tags.delete('lepok'); ws[i + 1].tags.delete('kvasnice'); } });
    negated(ns).forEach(i => ws[i].tags.clear());
    if (home) {
      for (const k of HOME) {
        const r = HOME_RULES[k];
        for (const w of ws) {
          if (!w.tags.has(r.group)) continue;
          if (r.only && !r.only.some(x => w.n.startsWith(x))) continue;
          if (r.except && r.except.some(x => w.n.startsWith(x))) continue;
          w.tags.delete(r.group);
          if (r.add) w.tags.add(r.add);
        }
      }
    }
    const tags = new Set();
    ws.forEach(w => w.tags.forEach(t => tags.add(t)));
    return { tags, used, ws };
  }

  function detectTags(desc) { return [...scan(desc, false).tags]; }

  /** Skupiny, ktoré používateľka naozaj pridala (alebo sú z čiarového kódu). Do verzie 4.2 sa k nim ukladali
      aj automaticky rozpoznané, takže chyba v rozpoznaní ostala v zázname natrvalo. Pri starých záznamoch
      (bez tv: 2) sa preto vynechá všetko, čo vtedajší slovník našiel v texte; dnešný si to rozpozná nanovo. */
  function manualTags(e) {
    const tags = (e && e.tags) || [];
    if (!tags.length || e.tv === 2) return tags;
    const old = new Set();
    const full = [e.desc || ''].concat(recipeOf(e.desc).map(x => x.ing)).join(', ');
    scanRaw(full).forEach(([, t]) => t.forEach(x => old.add(x)));
    if (old.has('mliecne')) old.add('bezlakt');
    // alergény z obalu platia vždy
    const al = (e.product && e.product.allergens) || [];
    if (al.includes('mlieko')) old.delete('mliecne');
    if (al.includes('lepok')) old.delete('lepok');
    return tags.filter(t => !old.has(t));
  }

  /** Skupiny jedla = ručne označené + rozpoznané z popisu a z Mojich jedál – ručne vypnuté.
      Čo je napísané v zázname, má prednosť pred receptom („segedín s bezlaktózovou smotanou“). */
  function mealTags(e) {
    const home = HOME.length > 0 && (!e.place || e.place === 'doma');
    const own = scan(e.desc, home, recipeOf(e.desc).map(x => x.n));
    const s = new Set(own.tags);
    const ing = recipeIng(e.desc);
    if (ing) {
      for (const t of scan(ing, home).tags) {
        const m = MODS.find(x => x.group === t && own.used.has(x));
        if (!m) s.add(t);
        else if (m.add) s.add(m.add);
      }
    }
    manualTags(e).forEach(t => s.add(t));
    (e.noTags || []).forEach(t => s.delete(t));
    // zmazaná vlastná skupina sa už neráta
    return [...s].filter(t => !t.startsWith('c_') || TAG_WORDS[t]);
  }

  // deň sa začína o 4:00 (rovnako ako v app.js), neskorá večera patrí k predošlému dňu
  function localDate(ts) {
    const d = new Date(ts - 4 * HOUR);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /** Dá sa označeniu „Deň bez ťažkostí“ veriť? Áno, keď je označená aspoň polovica dní bez zapísaných ťažkostí.
      Pri občasnom označení by sa inak zahodili takmer všetky dobré dni a výsledok by sa skreslil.
      Zameranie na jeden druh ťažkostí určuje odpoveď samo (days._strict). */
  function usesMarks(entries, days) {
    if (days && typeof days._strict === 'boolean') return days._strict;
    const today = localDate(Date.now()), sym = new Set(), food = new Set();
    entries.forEach(e => { if (e.type === 'symptom') sym.add(localDate(e.ts)); else if (e.type === 'food') food.add(localDate(e.ts)); });
    let marked = 0, open = 0;
    for (const d of new Set([...food, ...Object.keys(days || {})])) {
      if (sym.has(d)) continue;
      if (days && days[d] && days[d].noSymptoms) marked++;
      else if (food.has(d) && d !== today) open++;   // dnešok sa ešte neskončil
    }
    return marked > 0 && marked >= open;
  }

  function summarize(key, label, withN, withHit, totalN, totalHit, group) {
    const outN = totalN - withN;
    const outHit = totalHit - withHit;
    const rateWith = withN ? withHit / withN : 0;
    const rateWithout = outN ? outHit / outN : 0;
    let ratio;
    if (rateWithout > 0) ratio = rateWith / rateWithout;
    else ratio = rateWith > 0 ? Infinity : 0;
    let level = 'none';
    if (withHit >= 2 && ratio >= 2) level = 'high';
    else if (withHit >= 2 && ratio >= 1.3) level = 'mid';
    return { key, label, group, withN, withHit, outN, outHit, rateWith, rateWithout, ratio, level };
  }

  // ---------- Štatistická istota ----------
  // Pri desiatkach jedál testovaných naraz vyjde „2× častejšie“ aj čistou náhodou. Preto sa každý
  // výsledok overí Fisherovým testom (aká je šanca, že je to náhoda) a celá skupina výsledkov
  // sa opraví na počet testov (Benjamini–Hochberg). Overené na simulovaných denníkoch.
  const LF = [0];
  const lf = n => { while (LF.length <= n) LF.push(LF[LF.length - 1] + Math.log(LF.length)); return LF[n]; };
  const lc = (n, k) => lf(n) - lf(k) - lf(n - k);
  function fisherP(a, n1, K, N) {   // jednostranný: je podiel ťažkostí „s tým“ vyšší?
    if (n1 < 1 || N - n1 < 1) return 1;
    const hi = Math.min(n1, K), den = lc(N, n1);
    let p = 0;
    for (let x = a; x <= hi; x++) p += Math.exp(lc(K, x) + lc(N - K, n1 - x) - den);
    return Math.min(1, p);
  }
  function bhQ(ps) {
    const idx = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]);
    const q = new Array(ps.length);
    let m = 1;
    for (let j = idx.length - 1; j >= 0; j--) { m = Math.min(m, idx[j][0] * ps.length / (j + 1)); q[idx[j][1]] = m; }
    return q;
  }
  // úroveň podľa istoty: vysoká (q < 1 %), stredná (q < 10 %), inak žiadna
  function grade(list) {
    list.forEach(r => { r.p = fisherP(r.withHit, r.withN, r.withHit + r.outHit, r.withN + r.outN); });
    const q = bhQ(list.map(r => r.p));
    list.forEach((r, i) => {
      r.q = q[i];
      r.level = r.ratio >= 1.3 && r.withHit >= 2 ? (q[i] < 0.01 ? 'high' : q[i] < 0.1 ? 'mid' : 'none') : 'none';
    });
  }

  const LV = { high: 2, mid: 1, none: 0 };
  function sortResults(a, b) {
    if (a.level && b.level && LV[b.level] !== LV[a.level]) return LV[b.level] - LV[a.level];
    if (b.ratio !== a.ratio) return b.ratio - a.ratio;
    if (b.rateWith !== a.rateWith) return b.rateWith - a.rateWith;
    if (b.withHit !== a.withHit) return b.withHit - a.withHit;
    return b.withN - a.withN;
  }

  /**
   * entries: [{type, ts, desc, tags, rushed, portion, stress, mood}]
   * days: {'YYYY-MM-DD': {sleep, period, activity, water}}
   * opts: {fromH, toH, minN, now}
   */
  function analyze(entries, days, opts) {
    const fromH = opts && opts.fromH != null ? opts.fromH : 0;
    const toH = opts && opts.toH != null ? opts.toH : 6;
    const minN = (opts && opts.minN) || 5;
    const now = (opts && opts.now) || Date.now();
    days = days || {};

    const symTimes = entries.filter(e => e.type === 'symptom').map(e => e.ts).sort((a, b) => a - b);
    const riskTags = opts && opts.riskTags && opts.riskTags.length ? opts.riskTags : null;
    const symDays = new Set(entries.filter(e => e.type === 'symptom').map(e => localDate(e.ts)));
    // Ak sa používa „Dnes bez ťažkostí“, vyhodnocujú sa len dni, kde vieme, či ťažkosti boli
    const usesNoSym = usesMarks(entries, days);
    const dayKnown = d => symDays.has(d) || !!(days[d] && days[d].noSymptoms);
    let skipped = 0;
    // Len jedlá, ktorých časové okno už uplynulo
    const meals = entries.filter(e => {
      if (e.type !== 'food' || e.blind || e.ts + toH * HOUR > now) return false;   // blind = nápoj zo slepého testu, ešte neodkrytý
      if (usesNoSym && !dayKnown(localDate(e.ts)) && !dayKnown(localDate(e.ts + toH * HOUR))) { skipped++; return false; }
      return true;
    });

    function followed(ts) {
      const a = ts + fromH * HOUR, b = ts + toH * HOUR;
      // binárne vyhľadanie prvého symptómu >= a
      let lo = 0, hi = symTimes.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (symTimes[m] < a) lo = m + 1; else hi = m; }
      return lo < symTimes.length && symTimes[lo] <= b;
    }

    const foodStats = new Map();   // key -> {withN, withHit, labels: Map}
    const ctxStats = new Map();
    let totalN = 0, totalHit = 0;

    function bump(map, key, label, hit) {
      let s = map.get(key);
      if (!s) { s = { withN: 0, withHit: 0, labels: new Map(), idx: [] }; map.set(key, s); }
      s.idx.push(info.length);   // poradie práve spracúvaného jedla
      s.withN++;
      if (hit) s.withHit++;
      s.labels.set(label, (s.labels.get(label) || 0) + 1);
    }

    const foodTimes = entries.filter(e => e.type === 'food').map(e => e.ts).sort((a, b) => a - b);
    const prevFood = ts => {
      let lo = 0, hi = foodTimes.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (foodTimes[m] < ts) lo = m + 1; else hi = m; }
      return lo ? foodTimes[lo - 1] : null;
    };
    const info = [];   // pomocné údaje o každom jedle
    for (const m of meals) {
      const hit = followed(m.ts);
      const tags = mealTags(m);
      const risk = riskTags ? tags.some(t => riskTags.includes(t)) : false;
      totalN++;
      if (hit) totalHit++;
      const seenK = new Set();
      const ws = words(expand(m.desc));
      ws.forEach((x, i) => {
        if (!x.k || seenK.has(x.k)) return;
        seenK.add(x.k);
        bump(foodStats, x.k, x.prep ? x.prep + ' ' + x.w : x.w, hit);
        const nx = ws[i + 1];
        if (!BASE[x.k] && ADJ.test(x.w) && nx && nx.k) {
          const st = foodStats.get(x.k);
          st.pairs = st.pairs || new Map();
          const pr = st.pairs.get(nx.k) || { n: 0, lab: new Map() };
          const ph = x.w + ' ' + nx.w;
          pr.n++;
          pr.lab.set(ph, (pr.lab.get(ph) || 0) + 1);
          st.pairs.set(nx.k, pr);
        }
      });
      for (const t of tags) bump(ctxStats, 'tag:' + t, t, hit);
      if (risk) bump(ctxStats, 'risk', 'risk', hit);
      if (m.place && m.place !== 'doma') bump(ctxStats, 'place:' + m.place, m.place, hit);
      if (m.rushed) bump(ctxStats, 'rushed', 'rushed', hit);
      if (m.portion === 'velka') bump(ctxStats, 'portion:velka', 'portion:velka', hit);
      if (m.stress != null && m.stress >= 4) bump(ctxStats, 'stress:high', 'stress:high', hit);
      if (m.mood != null && m.mood <= 2) bump(ctxStats, 'mood:low', 'mood:low', hit);
      // Stravovacie návyky vypočítané z času jedla
      const hr = new Date(m.ts).getHours();
      const prev = prevFood(m.ts);
      const sameDay = prev != null && localDate(prev) === localDate(m.ts);
      if (hr >= 20) bump(ctxStats, 'late', 'late', hit);
      if (sameDay && m.ts - prev >= 5 * HOUR) bump(ctxStats, 'gap:long', 'gap:long', hit);
      if (!sameDay && tags.includes('kava')) bump(ctxStats, 'first:kava', 'first:kava', hit);
      info.push({ m, hit, tags, risk, day: days[localDate(m.ts)] || {} });
    }

    const topOf = m => [...m.entries()].sort((a, b) => b[1] - a[1])[0];
    function finish(map, group, dropSigs) {
      let items = [...map].map(([k, st]) => ({ k, st, sig: st.idx.join(','), label: group === 'food' ? pickLabel(k, st.labels, st.pairs) : topOf(st.labels)[0] }));
      if (group === 'food') {
        // Slová, ktoré sa vyskytli presne v tých istých jedlách, sú jeden výsledok (napr. „káva s mliekom“)
        const bySig = new Map();
        for (const it of items) { const g = bySig.get(it.sig); if (g) g.push(it); else bySig.set(it.sig, [it]); }
        items = [...bySig.values()].map(g => {
          const st = g[0].st;
          const dm = new Map();
          st.idx.forEach(i => { const d = String(info[i].m.desc || '').trim().toLowerCase(); dm.set(d, (dm.get(d) || 0) + 1); });
          const [d0, n0] = topOf(dm);
          const whole = n0 / st.idx.length >= 0.6 && d0.split(/\s+/).length <= 5 && tokenize(d0).length === g.length;
          const phrase = !whole && g.length > 1 ? phraseFor(d0, new Set(g.map(it => it.k))) : null;
          // jedno známe slovo vždy v základnom tvare („mrkvy“ → „mrkva“)
          let label = g.length === 1 && BASE[g[0].k] ? BASE[g[0].k] : whole ? d0 : phrase;
          if (!label) label = g.length > 2 ? shorten(d0, 5) : g.map(it => it.label).join(' + ');
          return { k: g.map(it => it.k).join('+'), st, sig: g[0].sig, label };
        });
      } else if (dropSigs) {
        // skupina, ktorá je to isté ako jedno jedlo, sa neukazuje druhýkrát
        const tagSigs = new Set(items.filter(it => it.k.startsWith('tag:')).map(it => it.sig));
        items = items.filter(it => !(it.k.startsWith('tag:') && dropSigs.has(it.sig)) && !(it.k === 'risk' && tagSigs.has(it.sig)));
      }
      const ready = [], pending = [];
      for (const it of items) {
        const st = it.st;
        if (st.withN >= minN && totalN - st.withN >= 1) {
          const r = summarize(it.k, it.label, st.withN, st.withHit, totalN, totalHit, group);
          r.sig = it.sig;
          Object.defineProperty(r, 'idx', { value: st.idx, enumerable: false });
          ready.push(r);
        } else if (st.withN < minN) {
          pending.push({ key: it.k, label: it.label, n: st.withN });
        }
      }
      ready.sort(sortResults);
      pending.sort((a, b) => b.n - a.n);
      return { ready, pending };
    }

    const foods = finish(foodStats, 'food');
    const ctx = finish(ctxStats, 'ctx', new Set(foods.ready.map(x => x.sig)));

    // Jedlá a okolnosti: istota + postupný výber. Najjasnejšia príčina sa prijme ako prvá,
    // ďalšie sa overujú už len na jedlách bez nej („káva“ vs. „káva s mliekom“).
    const mealRes = foods.ready.concat(ctx.ready);
    grade(mealRes);
    const accepted = [];
    for (const r of mealRes.filter(x => x.level !== 'none').sort((a, b) => a.p - b.p)) {
      if (accepted.length) {
        const excl = new Set();
        accepted.forEach(x => x.idx.forEach(i => excl.add(i)));
        const mine = new Set(r.idx);
        let a = 0, n1 = 0, K = 0, N = 0;
        info.forEach((x, i) => { if (excl.has(i)) return; N++; if (x.hit) K++; if (mine.has(i)) { n1++; if (x.hit) a++; } });
        const p = fisherP(a, n1, K, N), rw = n1 ? a / n1 : 0, ro = N - n1 ? (K - a) / (N - n1) : 0;
        if (!(n1 >= 3 && p < 0.05 && rw >= 1.3 * ro)) {
          const by = accepted.find(x => x.idx.some(i => mine.has(i)));
          r.level = 'none';
          if (by) { r.explainedBy = by.key; r.explainedLabel = by.label; }
          continue;
        }
      }
      accepted.push(r);
    }
    // „Sleduj“: niečo vyzerá podozrivo, ale na istotu je zatiaľ málo údajov (najviac jedno)
    const accIdx = new Set();
    accepted.forEach(x => x.idx.forEach(i => accIdx.add(i)));
    const hint = mealRes.filter(r => r.level === 'none' && !r.explainedBy && r.p < 0.01 && r.withHit >= 3 && r.ratio >= 1.5
      && r.idx.filter(i => accIdx.has(i)).length <= r.idx.length / 2).sort((a, b) => a.p - b.p)[0] || null;
    foods.ready.sort(sortResults);
    ctx.ready.sort(sortResults);

    // Rizikové jedlo: kedy vadí viac / menej (porovnanie v rámci rizikových jedál)
    const minSub = Math.min(minN, 3);
    const riskCtx = [];
    if (riskTags) {
      const rl = info.filter(x => x.risk);
      const rHit = rl.filter(x => x.hit).length;
      const defs = [
        ['risk&enzyme', x => !!x.m.enzyme],
        ['risk&away', x => !!x.m.place && x.m.place !== 'doma'],
        ['risk&stress', x => x.m.stress != null && x.m.stress >= 4],
        ['risk&period', x => x.day.period === true],
        ['risk&sleep', x => x.day.sleep === 'zle'],
        ['risk&rushed', x => !!x.m.rushed],
      ];
      for (const [key, test] of defs) {
        const w = rl.filter(test);
        const wHit = w.filter(x => x.hit).length;
        if (w.length >= minSub && rl.length - w.length >= minSub) riskCtx.push(summarize(key, key, w.length, wHit, rl.length, rHit, 'risk'));
      }
      grade(riskCtx);
      riskCtx.sort(sortResults);
    }

    // Hromadenie: 2× a viac tej istej skupiny za 12 h vs. 1×
    const stacking = [];
    const allTags = new Set();
    info.forEach(x => x.tags.forEach(t => allTags.add(t)));
    const allFood = entries.filter(e => e.type === 'food' && !e.blind);
    const foodTagList = allFood.map(e => ({ ts: e.ts, tags: mealTags(e) }));
    for (const t of allTags) {
      const tagTimes = foodTagList.filter(x => x.tags.includes(t)).map(x => x.ts).sort((a, b) => a - b);
      const firstGE = v => { let lo = 0, hi = tagTimes.length; while (lo < hi) { const m = (lo + hi) >> 1; if (tagTimes[m] < v) lo = m + 1; else hi = m; } return lo; };
      const list = info.filter(x => x.tags.includes(t));
      let sN = 0, sHit = 0;
      for (const x of list) {
        // jedlá tej istej skupiny v okne (ts − 12 h, ts]
        const load = firstGE(x.m.ts + 1) - firstGE(x.m.ts - 12 * HOUR + 1);
        if (load >= 2) { sN++; if (x.hit) sHit++; }
      }
      const tHit = list.filter(x => x.hit).length;
      if (sN >= minSub && list.length - sN >= minSub) stacking.push(summarize('stack:' + t, t, sN, sHit, list.length, tHit, 'stack'));
    }
    stacking.sort(sortResults);

    // Denné faktory: deň s ťažkosťami vs. bez
    const today = localDate(now);
    // dnešok ešte nie je ukončený, preto ho vynecháme
    const dayList = Object.entries(days).filter(([d, v]) => v && d < today);
    const phase = cyclePhases(days);
    const dayFactorDefs = [
      ['sleep:zle', v => v.sleep === 'zle'],
      ['period', v => v.period === true],
      ['cyc:lut', (v, d) => phase[d] === 'lut'],
      ['cyc:fol', (v, d) => phase[d] === 'fol'],
      ['activity:ziadny', v => v.activity === 'ziadny'],
      ['water:malo', v => v.water === 'malo' || (v.water == null && v.glasses != null && v.glasses < 5)],
    ];
    const dTotal = dayList.length;
    const dHit = dayList.filter(([d]) => symDays.has(d)).length;
    const dayReady = [], dayPending = [];
    for (const [key, test] of dayFactorDefs) {
      const withDays = dayList.filter(([d, v]) => test(v, d));
      const wN = withDays.length;
      const wHit = withDays.filter(([d]) => symDays.has(d)).length;
      if (wN >= minN && dTotal - wN >= 1) dayReady.push(summarize(key, key, wN, wHit, dTotal, dHit, 'day'));
      else if (wN > 0 && wN < minN) dayPending.push({ key, label: key, n: wN });
    }
    grade(dayReady);
    dayReady.sort(sortResults);

    // Denná dávka: 2 a viac porcií tej istej skupiny za deň (porcia a enzým menia váhu)
    const loads = [];
    {
      const foodDays = new Set(allFood.map(e => localDate(e.ts)));
      const known = [...foodDays].filter(d => d < today && (!usesNoSym || dayKnown(d)));
      const kHit = known.filter(d => symDays.has(d)).length;
      const perDay = {};
      for (const e of allFood) {
        const d = localDate(e.ts);
        let w = e.portion === 'mala' ? 0.5 : e.portion === 'velka' ? 1.5 : 1;
        if (e.enzyme) w *= 0.5;
        for (const t of mealTags(e)) { (perDay[d] = perDay[d] || {})[t] = ((perDay[d] || {})[t] || 0) + w; }
      }
      for (const t of allTags) {
        const w = known.filter(d => perDay[d] && perDay[d][t] >= 2);
        const wHit = w.filter(d => symDays.has(d)).length;
        if (w.length >= minSub && known.length - w.length >= minSub) loads.push(summarize('load:' + t, t, w.length, wHit, known.length, kHit, 'load'));
      }
      grade(loads.concat(stacking));
      loads.sort(sortResults);
      stacking.sort(sortResults);
    }

    return {
      totalN, totalHit, baseRate: totalN ? totalHit / totalN : 0,
      symptomCount: symTimes.length,
      foods: foods.ready, foodsPending: foods.pending,
      ctx: ctx.ready, ctxPending: ctx.pending,
      days: dayReady, daysPending: dayPending, dayTotal: dTotal, dayHit: dHit,
      riskCtx, stacking, loads, skipped, usesNoSym, hint,
      opts: { fromH, toH, minN },
    };
  }

  // Fázy cyklu podľa zapísanej menštruácie: 'men' (menštruácia), 'fol' (po nej do ovulácie),
  // 'lut' (posledných 14 dní pred ďalšou). Dĺžka cyklu z údajov, inak 28 dní.
  function cyclePhases(days) {
    const ds = Object.keys(days || {}).sort();
    const isP = d => days[d] && days[d].period === true;
    const prevDay = d => { const [y, m, dd] = d.split('-').map(Number); const x = new Date(y, m - 1, dd - 1); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    const starts = ds.filter(d => isP(d) && !isP(prevDay(d)));
    const out = {};
    if (!starts.length) return out;
    const toT = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).getTime(); };
    const lens = [];
    for (let i = 1; i < starts.length; i++) { const L = Math.round((toT(starts[i]) - toT(starts[i - 1])) / 864e5); if (L >= 20 && L <= 40) lens.push(L); }
    const avg = lens.length ? Math.round(lens.reduce((a, b) => a + b, 0) / lens.length) : 28;
    for (const d of ds) {
      const t = toT(d);
      let si = -1;
      for (let i = 0; i < starts.length; i++) if (toT(starts[i]) <= t) si = i;
      if (si < 0) {
        // dni pred prvou zapísanou menštruáciou: ak je do nej najviac 14 dní, je to luteálna fáza
        const until = Math.round((toT(starts[0]) - t) / 864e5);
        if (until >= 1 && until <= 14) out[d] = 'lut';
        continue;
      }
      const day = Math.round((t - toT(starts[si])) / 864e5);
      const next = si + 1 < starts.length ? Math.round((toT(starts[si + 1]) - toT(starts[si])) / 864e5) : avg;
      if (day >= next + 7) continue;   // príliš ďaleko od známeho cyklu
      if (isP(d) || day < 5) out[d] = 'men';
      else if (day >= next - 14) out[d] = 'lut';
      else out[d] = 'fol';
    }
    return out;
  }

  // ---------- Laktóza v gramoch (hrubý odhad) ----------
  // [začiatok slova, gramy v bežnej porcii, gramy v 100 g/ml]. Zrejúce syry a maslo majú laktózy takmer nič.
  const LACT = [
    [/^(parmez|eidam|emental|gouda|cheddar|niva|camembert|hermelin)/, 0.1, 0.1], [/^masl/, 0.1, 0.6],
    [/^mozzarel|^feta/, 0.5, 1], [/^syr/, 0.4, 1], [/^bryndz/, 1.5, 2.5], [/^lucin/, 1, 3], [/^mascarpon/, 2, 4],
    [/^ricott/, 3, 3], [/^tvaroh/, 3, 3], [/^(skyr|termix|pribin)/, 4, 3], [/^(smotan|zakys)/, 1.5, 3.5],
    [/^jogurt/, 5, 3.2], [/^(kefir|acidk|cmar)/, 9, 3.8], [/^zmrzlin/, 5, 5], [/^puding/, 7, 4.7], [/^besamel/, 6, 4],
    [/^milkshake/, 12, 4.8], [/^smoothie/, 5, 2], [/^latte/, 10, 4.5], [/^(cappuc|kapucin)/, 6, 4], [/^kakao$/, 12, 4.8],
    [/^mliek/, 12, 4.8], [/^(mliec|mlecn)/, 4, 4],
    [/^(encian|gorgonzol|brie|roquefort|pecorin)/, 0.1, 0.1], [/^(parenic|korbac|ostiep|halloumi|burrat)/, 0.4, 1], [/^(philadelph|gervais)/, 1, 3],
    [/^cottage/, 4, 2.7], [/^zincic/, 9, 4], [/^ayran/, 8, 3], [/^(actimel|activi|aktivia)/, 4, 3.5], [/^srvatk/, 1.5, 5],
    [/^pizz/, 2, 0.7], [/^lasagn/, 6, 2], [/^(cheesecak|tiramis|cott)/, 4, 3], [/^carbonar/, 1.5, 0.5], [/^(palacink|lievan)/, 4, 2], [/^kremes/, 5, 3.5],
    [/^tzatzik/, 2, 2], [/^macchiat/, 1, 2], [/^white/, 7, 4.4], [/^nutell/, 1, 3.5], [/^(raffael|milka|kinder)/, 3, 9], [/^monte/, 4, 4],
    [/^kav/, 4, 2], [/^cokolad/, 4, 9], [/^kas/, 2, 1],
  ];
  const PORTION_W = { mala: 0.5, normalna: 1, velka: 1.5 };
  // „250 ml“, „2 dl“, „150 g“ → číslo v ml alebo g
  function amountOf(t) {
    const m = /(\d+(?:[.,]\d+)?)\s*(ml|dl|l|g)(?![\p{L}])/u.exec(String(t || '').toLowerCase());
    if (!m) return null;
    const v = Number(m[1].replace(',', '.')) * { ml: 1, dl: 100, l: 1000, g: 1 }[m[2]];
    return v > 0 && v <= 3000 ? v : null;
  }
  /** Odhad laktózy v zázname v gramoch. 0 = bez laktózy, null = mliečne, ale nedá sa odhadnúť koľko. */
  function lactoseOf(e) {
    if (!mealTags(e).includes('mliecne')) return 0;
    const home = HOME.length > 0 && (!e.place || e.place === 'doma');
    const names = recipeOf(e.desc).map(x => x.n);
    const look = (text, inRecipe) => {
      const ws = scan(text, home, names).ws, out = [];
      const drink = ws.some(w => w.tags.has('kava') || /^caj/.test(w.n));
      // „káva s 50 ml mlieka“: množstvo patrí mlieku; „káva s mliekom 200 ml“: celému nápoju
      const own = /\d\s*(ml|dl|l)\s+(\p{L}+\s+)?mliek/u.test(String(text || '').toLowerCase());
      ws.forEach((w, i) => {
        if (!w.tags.has('mliecne')) return;
        const r = LACT.find(x => x[0].test(w.n));
        if (!r) return;
        let g = r[1], per = r[2];
        const prev = i ? ws[i - 1].n : '', part = PREPS.has(prev) || (i > 1 && PREPS.has(ws[i - 2].n));
        if (/^mliek/.test(w.n)) {
          // mlieko ako prísada: v káve či čaji trocha, v kaši asi 1,5 dl, v recepte podiel na porciu
          if (inRecipe) g = 4;
          else if (i && drink) { g = 2.5; if (!own) per = 1.2; }
          else if (part) g = 7;
        } else if (/^cokolad/.test(w.n) && /^horuc/.test(prev)) { g = 10; per = 4.5; }
        else if (/^kas/.test(w.n) && /^krupicov/.test(prev)) { g = 10; per = 4; }
        else if (/^mliec/.test(w.n) && /^(ryz|kas)/.test((ws[i + 1] || {}).n || '')) g = 8;
        out.push({ k: stem(w.n), g, per, part, base: DISH.test(w.n) || MILK_DRINK.test(w.n) });
      });
      // „kakao s mliekom“, „pizza so syrom“: prísada je už zarátaná v jedle
      let uniq = out.filter((x, i) => out.findIndex(y => y.k === x.k) === i && !(x.part && out.slice(0, i).some(y => y.base)));
      // „syr eidam“ je jeden syr, nie dva
      if (uniq.length > 1 && uniq.some(x => x.per <= 0.1)) uniq = uniq.filter(x => x.k !== 'syr');
      return uniq;
    };
    const own = look(e.desc, false), ing = recipeIng(e.desc);
    const all = own.concat(ing ? look(ing, true).filter(x => !own.some(y => y.k === x.k)) : []);
    if (!all.length) return null;
    // presné množstvo platí, len ak je mliečna vec jediná
    const amt = own.length === 1 && all.length === 1 ? amountOf(e.amount) || amountOf(e.desc) : null;
    if (amt) return amt * all[0].per / 100;
    return all.reduce((t, x) => t + x.g, 0) * (PORTION_W[e.portion] || 1);
  }

  // Ťažkosti podľa množstva laktózy v jedle. Jedlá s enzýmom sa nerátajú.
  const LACT_BANDS = [[0, 0.5], [0.5, 3], [3, 8], [8, Infinity]];
  function lactoseStats(entries, days, opts) {
    const now = (opts && opts.now) || Date.now(), toH = 8;
    const strict = usesMarks(entries, days || {});
    const sym = entries.filter(e => e.type === 'symptom').map(e => e.ts).sort((a, b) => a - b);
    const symDays = new Set(sym.map(localDate));
    const known = d => !strict || symDays.has(d) || !!(days[d] && days[d].noSymptoms);
    const bands = LACT_BANDS.map(([a, b]) => ({ from: a, to: b, n: 0, hit: 0 }));
    let unknown = 0;
    const foods = entries.filter(e => e.type === 'food' && !e.blind).map(e => ({ e, g: lactoseOf(e) }));
    for (const { e, g } of foods) {
      if (e.enzyme || e.ts + toH * HOUR > now || !known(localDate(e.ts))) continue;
      if (g === null) { unknown++; continue; }
      // jedlo bez laktózy krátko po mliečnom by sa rátalo nesprávne, preto sa vynechá
      if (g < 0.5 && foods.some(x => x.e !== e && (x.g === null || x.g >= 3) && Math.abs(x.e.ts - e.ts) < toH * HOUR)) continue;
      const b = bands.find(x => g >= x.from && g < x.to);
      b.n++;
      if (sym.some(t => t >= e.ts && t <= e.ts + toH * HOUR)) b.hit++;
    }
    const base = bands[0], rate = b => (b.n ? b.hit / b.n : 0);
    // hranica: najnižšie pásmo, kde je ťažkostí preukázateľne viac ako po jedle bez laktózy
    let limit = null, fine = null;
    if (base.n >= 5) {
      for (const b of bands.slice(1)) {
        if (b.n < 5) continue;
        if (rate(b) >= 1.5 * rate(base) && b.hit >= 2 && fisherP(b.hit, b.n, b.hit + base.hit, b.n + base.n) < 0.05) { limit = b; break; }
        if (rate(b) <= rate(base) + 0.1) fine = b;
      }
    }
    return { bands, unknown, limit, fine, toH };
  }

  // ---------- Slepý test ----------
  /** Vyžrebuje poradie: rovnako veľa bežných („b“) a bezlaktózových („z“), najviac tri rovnaké za sebou. */
  function blindPlan(n, rnd) {
    rnd = rnd || Math.random;
    for (;;) {
      const a = Array.from({ length: n }, (_, i) => (i < n / 2 ? 'b' : 'z'));
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      if (!/bbbb|zzzz/.test(a.join(''))) return a;
    }
  }
  /** items: [{type: 'b'|'z', sev: 0–10, guess: 'b'|'z'|'?'}]. p = ako často by taký rozdiel vyšiel náhodou:
      prejdú sa všetky možné poradia nápojov (presný permutačný test sily ťažkostí). */
  function blindResult(items) {
    const B = items.filter(x => x.type === 'b'), Z = items.filter(x => x.type === 'z');
    const HIT = 3;   // slabé pocity (1–2) sa nerátajú ako ťažkosti
    const sum = l => l.reduce((s, x) => s + x.sev, 0), hits = l => l.filter(x => x.sev >= HIT).length;
    const obs = sum(B), n = items.length, k = B.length;
    let all = 0, ge = 0;
    const walk = (i, left, s) => {
      if (left === 0) { all++; if (s >= obs) ge++; return; }
      if (n - i < left) return;
      walk(i + 1, left - 1, s + items[i].sev);
      walk(i + 1, left, s);
    };
    walk(0, k, 0);
    const p = all ? ge / all : 1;
    const bh = hits(B), zh = hits(Z);
    const guesses = items.filter(x => x.guess === 'b' || x.guess === 'z');
    const right = guesses.filter(x => x.guess === x.type).length;
    let verdict = 'unclear';
    if (k < 3 || Z.length < 3) verdict = 'few';
    else if (p < 0.05 && bh > zh) verdict = 'reacts';
    else if (p < 0.15 && bh > zh) verdict = 'maybe';
    else if (bh <= 1 && zh <= 1) verdict = 'fine';
    else if (zh >= 2 && zh >= bh - 1) verdict = 'both';
    return { verdict, p, b: { n: k, hit: bh, avg: k ? obs / k : 0 }, z: { n: Z.length, hit: zh, avg: Z.length ? sum(Z) / Z.length : 0 },
      guessed: guesses.length, right, seen: guesses.length >= 6 && right / guesses.length >= 0.8 };
  }

  // Najhoršie a najlepšie dni: čo sa jedlo len v jedných a nie v druhých
  function bestWorst(entries, days, now) {
    days = days || {};
    const today = localDate(now || Date.now());
    const sev = {}, foods = {};
    for (const e of entries) {
      const d = localDate(e.ts);
      if (d >= today) continue;
      if (e.type === 'symptom') sev[d] = Math.max(sev[d] || 0, e.severity || 1);
      if (e.type === 'food' && !e.blind) (foods[d] = foods[d] || []).push(e);
    }
    const usesNoSym = usesMarks(entries, days);
    const worst = Object.keys(sev).filter(d => foods[d]).sort((a, b) => sev[b] - sev[a] || (a < b ? 1 : -1)).slice(0, 3);
    const best = Object.keys(foods).filter(d => !sev[d] && (usesNoSym ? days[d] && days[d].noSymptoms : foods[d].length >= 2))
      .sort().reverse().slice(0, 3);
    if (worst.length < 2 || best.length < 2) return null;
    const collect = list => {
      const m = new Map();
      for (const d of list) {
        const seen = new Map();
        for (const e of foods[d]) {
          for (const t of mealTags(e)) seen.set('tag:' + t, t);
          for (const [k, w] of tokenize(expand(e.desc))) seen.set('w:' + k, BASE[k] || w);
        }
        for (const [k, l] of seen) { const r = m.get(k) || { key: k, label: l, n: 0 }; r.n++; m.set(k, r); }
      }
      return m;
    };
    const W = collect(worst), B = collect(best);
    const only = (A, O) => [...A.values()].filter(r => r.n >= 2 && !O.has(r.key)).sort((a, b) => b.n - a.n).slice(0, 10);
    const both = [...W.values()].filter(r => B.has(r.key) && r.n >= 2 && B.get(r.key).n >= 2).slice(0, 10);
    return { worst: worst.map(d => ({ date: d, sev: sev[d] })), best, onlyWorst: only(W, B), onlyBest: only(B, W), both };
  }

  // Ktoré jedlá patria k výsledku: skupina (tag:/load:/stack:) alebo slová jedla („mliek“, „ovsen+kas“)
  function matcher(key) {
    const m = /^(tag|load|stack):(.+)$/.exec(key);
    if (m) return e => mealTags(e).includes(m[2]);
    if (key.includes(':')) return null;   // okolnosti (zhon, pauza…) nemajú vlastné jedlá
    const ks = key.split('+');
    return e => { const t = new Set(tokenize(expand(e.desc)).map(x => x[0])); return ks.every(x => t.has(x)); };
  }

  // Dôkazy k jednému výsledku: kedy po jedle prišli ťažkosti a zoznam konkrétnych jedál
  const DELAY_BUCKETS = [[0, 1], [1, 2], [2, 4], [4, 8], [8, 24]];
  function evidence(entries, days, key, now) {
    now = now || Date.now();
    days = days || {};
    const test = matcher(key);
    if (!test) return null;
    const sym = entries.filter(e => e.type === 'symptom').sort((a, b) => a.ts - b.ts);
    const symDays = new Set(sym.map(e => localDate(e.ts)));
    const usesNoSym = usesMarks(entries, days);
    const known = d => !usesNoSym || symDays.has(d) || !!(days[d] && days[d].noSymptoms);
    const firstAfter = ts => {
      let lo = 0, hi = sym.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (sym[m].ts < ts) lo = m + 1; else hi = m; }
      return lo < sym.length && sym[lo].ts - ts <= 48 * HOUR ? sym[lo] : null;
    };
    const blank = () => ({ n: 0, b: DELAY_BUCKETS.map(() => 0), none: 0 });
    const mine = blank(), rest = blank();
    const list = [];
    for (const e of entries) {
      if (e.type !== 'food') continue;
      const match = test(e);
      const s = firstAfter(e.ts);
      const delay = s ? (s.ts - e.ts) / HOUR : null;
      const ripe = e.ts + 24 * HOUR <= now;
      const ok = ripe && known(localDate(e.ts));
      if (match) list.push({ ts: e.ts, id: e.id, desc: e.desc, delay, sev: s ? s.severity || null : null, ripe, known: known(localDate(e.ts)) });
      if (!ok) continue;
      const h = match ? mine : rest;
      h.n++;
      const i = delay == null ? -1 : DELAY_BUCKETS.findIndex(([a, b]) => delay >= a && delay < b);
      if (i < 0) h.none++; else h.b[i]++;
    }
    list.sort((a, b) => b.ts - a.ts);
    const share = h => ({ n: h.n, b: h.b.map(x => h.n ? x / h.n : 0), none: h.n ? h.none / h.n : 0 });
    const M = share(mine), R = share(rest);
    // vrchol: časové okno, kde je po tomto jedle najviac ťažkostí navyše oproti ostatným
    let peak = -1, best = 0;
    M.b.forEach((x, i) => { const d = x - R.b[i]; if (mine.b[i] >= 2 && d > best + 1e-9) { best = d; peak = i; } });
    return { buckets: DELAY_BUCKETS, mine: M, rest: R, peak, list };
  }

  // Lieky a doplnky: pomáhajú? Pre každý liek užitý aspoň 3×:
  //  pred/po: dni s ťažkosťami 14 dní pred prvým užitím vs. odkedy sa užíva (ak sa užíva pravidelne),
  //  s/bez: dni s liekom vs. bez neho (od prvého užitia),
  //  pri ťažkostiach: užitý do 3 h po ťažkostiach – prišli potom do 4 h ďalšie?
  function medEffects(entries, days, now) {
    now = now || Date.now();
    days = days || {};
    const today = localDate(now);
    const sym = entries.filter(e => e.type === 'symptom').sort((a, b) => a.ts - b.ts);
    const symDays = new Set(sym.map(e => localDate(e.ts)));
    const usesNoSym = usesMarks(entries, days);
    const logged = new Set(entries.map(e => localDate(e.ts)));
    const known = d => d < today && (symDays.has(d) || (usesNoSym ? !!(days[d] && days[d].noSymptoms) : logged.has(d)));
    const allDays = [...new Set(entries.map(e => localDate(e.ts)).concat(Object.keys(days)))].sort();
    const shift = (d, n) => { const [y, m, dd] = d.split('-').map(Number); const x = new Date(y, m - 1, dd + n, 12); return localDate(x.getTime() + 4 * HOUR); };
    const groups = new Map();
    entries.filter(e => e.type === 'med' && e.desc).forEach(e => {
      const k = norm(e.desc.trim().toLowerCase());
      const g = groups.get(k) || { name: e.desc.trim(), list: [] };
      g.list.push(e);
      groups.set(k, g);
    });
    const cnt = list => ({ n: list.length, hit: list.filter(d => symDays.has(d)).length });
    const out = [];
    for (const g of groups.values()) {
      if (g.list.length < 3) continue;
      const useDays = new Set(g.list.map(e => localDate(e.ts)));
      const first = [...useDays].sort()[0];
      const before = [], since = [];
      for (let i = 1; i <= 14; i++) { const d = shift(first, -i); if (known(d)) before.push(d); }
      allDays.filter(d => d >= first && known(d)).forEach(d => since.push(d));
      const withD = since.filter(d => useDays.has(d)), withoutD = since.filter(d => !useDays.has(d));
      // užité pri ťažkostiach
      let acute = 0, again = 0;
      for (const e of g.list) {
        const pre = sym.some(s => s.ts <= e.ts && s.ts >= e.ts - 3 * HOUR);
        if (!pre) continue;
        acute++;
        if (sym.some(s => s.ts > e.ts + 15 * 60e3 && s.ts <= e.ts + 4 * HOUR)) again++;
      }
      const regular = useDays.size >= 5 && withD.length >= since.length * 0.6;
      out.push({ name: g.name, uses: g.list.length, days: useDays.size, first, regular,
        before: cnt(before), since: cnt(since), with: cnt(withD), without: cnt(withoutD), acute, again });
    }
    return out.sort((a, b) => b.uses - a.uses);
  }

  // ---------- „Môžem si to dať?“ ----------
  /** Čo o jedle vieme ešte pred zjedením. q = rozpísané jedlo ako záznam (desc, tags, noTags, place, portion).
      o = { risk, findings, suspects, limitG, testTag, toH, now }.
      level: bad = radšej nie, care = opatrne, ok = doteraz sedelo, new = nevieme. */
  function foodCheck(q, entries, days, o) {
    o = o || {};
    days = days || {};
    const now = o.now || Date.now(), toH = o.toH || 6;
    const auto = e => mealTags({ desc: e.desc, place: e.place });
    const keys = text => tokenize(text).map(x => x[0]);
    const inAll = (a, b) => a.every(x => b.includes(x));
    const tags = mealTags(q), qa = auto(q), qk = keys(q.desc), qx = keys(expand(q.desc));
    const risk = (o.risk || []).filter(t => tags.includes(t));
    const g = lactoseOf(q);

    // rovnaké jedlo a jedlá, kde bolo spolu s niečím iným
    const sym = entries.filter(e => e.type === 'symptom').sort((a, b) => a.ts - b.ts);
    const symDays = new Set(sym.map(e => localDate(e.ts))), strict = usesMarks(entries, days);
    const known = d => !strict || symDays.has(d) || !!(days[d] && days[d].noSymptoms);
    const blank = () => ({ n: 0, hit: 0, plain: 0, last: null });
    const same = blank(), within = blank(), base = blank();
    const without = /(^|\s)bez\s/.test(norm(String(q.desc || '')));
    for (const e of entries) {
      if (e.type !== 'food' || !e.desc || e.blind || e.blindTest) continue;
      const s = sym.find(x => x.ts > e.ts && x.ts <= e.ts + toH * HOUR) || null;
      const ripe = e.ts + toH * HOUR <= now, sure = !!s || (ripe && known(localDate(e.ts)));
      const add = h => {
        if (sure) { h.n++; if (s) h.hit++; if (!e.enzyme) h.plain++; }
        if (!h.last || e.ts > h.last.ts) h.last = { ts: e.ts, desc: e.desc, sym: s, ripe, sure, enzyme: !!e.enzyme };
      };
      add(base);
      if (!qk.length) continue;
      const ek = keys(e.desc);
      if (ek.length < qk.length && !recipeOf(e.desc).length) continue;
      const ea = auto(e);
      if (ek.length === qk.length && inAll(qk, ek) && ea.length === qa.length && inAll(qa, ea)) add(same);
      else if (!without && inAll(qk, keys(expand(e.desc))) && inAll(qa, ea)) add(within);
    }
    const rate = h => (h.n ? h.hit / h.n : 0);
    const worse = h => rate(h) >= 1.3 * rate(base);

    // čo si už zapísala medzi zistenia
    const found = (o.findings || []).filter(f => {
      const text = norm(String(f.text || '')).trim();
      if (!text) return false;
      if (tags.some(t => (o.label ? norm(o.label(t)) : t) === text)) return true;
      const fk = keys(f.text);
      return fk.length > 0 && inAll(fk, qx) && inAll(auto({ desc: f.text }), tags);
    }).map(f => ({ text: f.text, status: f.status, note: f.note || '', whole: inAll(qk, keys(f.text)) }));
    const sus = (o.suspects || []).filter(s => !s.explainedBy && (s.id.startsWith('tag:') ? tags.includes(s.id.slice(4))
      : !s.id.includes(':') && s.id.split('+').every(k => qx.includes(k))));

    const overLimit = !!o.limitG && g != null && g >= o.limitG;
    const onTest = !!o.testTag && tags.includes(o.testTag);
    const goodSame = (same.plain >= 3 && !same.hit) || (same.plain >= 6 && rate(same) <= 0.15);
    const goodAny = goodSame || found.some(f => f.status === 'ok' && f.whole) || (within.plain >= 6 && rate(within) <= 0.15 && !risk.length);
    const strong = sus.some(s => s.verdict === 'strong');
    let level;
    if (found.some(f => f.status === 'bad') || (same.n >= 3 && rate(same) >= 0.6 && worse(same))
      || ((overLimit || strong) && !goodSame)) level = 'bad';
    else if (onTest || overLimit || strong || found.some(f => f.status === 'sus') || (risk.length && q.portion === 'velka')) level = 'care';
    else if (goodAny) level = 'ok';
    else if (risk.length || sus.length || same.hit || (within.n >= 3 && rate(within) >= 0.5 && worse(within))) level = 'care';
    else level = 'new';
    return { level, tags, risk, g, same, within, found, sus, overLimit, onTest, goodSame };
  }

  const api = { foodCheck, lactoseOf, lactoseStats, blindPlan, blindResult, usesMarks, manualTags, fisherP, analyze, bestWorst, evidence, medEffects, matcher, cyclePhases, setRecipes, recipeOf, expand, setCustomTags, setHome, wordsFor, tokenize, stem, norm, localDate, detectTags, mealTags, BASE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Analysis = api;
})(typeof window !== 'undefined' ? window : globalThis);
