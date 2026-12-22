# Denník jedla

Jednoduchá webová aplikácia (PWA) na sledovanie jedla a tráviacich ťažkostí.
Záznamy sa ukladajú len v telefóne (IndexedDB), aplikácia nemá server. Von ide iba číslo čiarového kódu pri skenovaní
(Open Food Facts) a text jedla, ak si používateľ zapne rozpis cez AI (Anthropic, vlastný API kľúč).

Pri novej verzii zvýš číslo `CACHE` v `sw.js`.

Testy vyhodnotenia: `node --test tests/` (potrebuje Node 18 alebo novší).

## Úpravy kódu
Kód aplikácie je rozdelený v priečinku `src/` (podľa obrazoviek a funkcií). Súbor `app.js`, ktorý načítava stránka,
sa z nich skladá príkazom `node tools/build.js`. `app.js` neupravuj priamo; test `tests/build.test.js` upozorní,
ak sa zabudne poskladať.
