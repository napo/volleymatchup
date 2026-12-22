<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano
SPDX-License-Identifier: CC-BY-4.0
-->

# Architettura

Identificatore app: `io.github.napo.volleymatchup`. Repository: https://github.com/napo/volleymatchup. Licenza codice AGPL-3.0-or-later, documentazione e grafica originale CC BY 4.0, standard REUSE.

## Principio

La logica pallavolistica e' TypeScript puro, senza React, DOM o Tauri, e vive in un pacchetto interno testabile da solo. L'interfaccia e Tauri sono strati sottili sopra.

## Struttura delle cartelle

```
src/
  core/                 TypeScript puro, nessuna dipendenza da UI/piattaforma
    rotation/           indici di rotazione, posizioni, ATT2/ATT3 per 5-1, 4-2 e 6-2
    clash/              phaseSequence, 12 fasi, Bx/Rx, ATT2/ATT3, coppie a rete   (da OVS: incastro, phase-bar)
    court/              coppie a rete dai ruoli
    schemes/            ricezione, difesa, muro, falli di posizione (versione regolamento esplicita)
    tactics/            richieste, compatibilita', conflitti, valutazione, spiegazioni (da OVS: constraints, esteso)
    stats/              profili, probabilita' di rally e set, affidabilita', archivio partite (da OVS: engine, profile)
    combined/           criteri combinati: richieste, dati, compromesso, caso peggiore
    coach/              storico decisioni e preferenze apprese
    team/               squadre, atleti, formazioni
    roles.ts            ruoli e posizioni in campo
  render/               Scene dichiarativa, unica sorgente grafica
    scene.ts, svg.ts    il modello Scene e la sua resa in SVG (stringhe)
    wheel/              geometria e disegno della rotellina (interattiva, esportabile, stampabile)
    court/              campo verticale/orizzontale, bollini, palleggiatore con anello pieno (come OVS)
    print/              impaginazione A4, lavagna analogica, istruzioni di montaggio, libretto dei campi
    brand/              logo vettoriale
  pdf/                  Scene -> PDF vettoriale (pdf-lib, senza rasterizzare)
  import/               lettura dei file esterni, con adattatori verso i conteggi per rotazione
    datavolley/         parser Data Volley (da OpenVolleyScout)
    tiebreak/           parser Tiebreak Tech su SQLite WASM (da OpenVolleyScout)
    referto/            adattatore del parser del referto di gara
  exchange/             .zrv (lettore ZIP difensivo proprio), JSON, stringa/URL di condivisione, CSV
  storage/              IndexedDB (idb), migrazioni versionate
  i18n/                 testi italiano e inglese, chiavi tipizzate
  ui/                   React: viste, componenti, stato, a11y
  platform/             Tauri/web: file, aggiornamenti, download, PWA
  vendor/referto/       parser del referto copiato da analisirefertogara, mai modificato qui
  config.ts             identita' e link del progetto
src-tauri/              Tauri 2 (desktop, Android; iOS non costruito)
scripts/                versioni, licenze, PDF standard, PWA, sincronizzazione del vendor
docs/  LICENSES/  REUSE.toml  AGENTS.md  CHANGELOG.md
raw_data/               sorgenti grafiche originali (logo, esagoni, lavagna)
```

Regola di dipendenza (in AGENTS.md, verificata dal lint Biome in CI): `core`
non importa da `render`, `ui`, `storage`, `platform` ne' da React, Tauri o
librerie di storage; `render` importa solo da `core` e dai tipi di `i18n`;
`pdf` importa solo da `render`. I test possono attraversare gli strati.

## Unica sorgente grafica

Tutto cio' che viene disegnato (rotellina interattiva, campo, SVG esportabile,
lavagna stampabile, libretto dei campi, PDF) e' una **Scene** dichiarativa
costruita da `src/render`: nodi (gruppi, poligoni, percorsi, cerchi, testi) in
millimetri, senza DOM. La stessa Scene viene resa in SVG da `src/render/svg.ts`
(per schermo ed export, testi veri ed editabili in Inkscape) e in PDF vettoriale
da `src/pdf/pdf.ts`. Non esiste una copia disegnata a mano della rotellina e non
si rasterizza mai.

| Uscita | Come si ottiene |
|---|---|
| Rotellina e campo interattivi | Scene resa in SVG nella pagina |
| SVG esportabile | stessa Scene, gruppi nominati (`inkscape:label`), font generico |
| Esagoni stampabili | linee di taglio, centro da forare, riferimento 50 mm, versione b/n |
| Lavagna e libretto dei campi | pagine A4 composte dalle stesse Scene |
| PDF standard delle release | script di build (`npm run wheel:pdf`) con lo stesso codice |

Test: le rotazioni, gli spicchi e le coppie nel disegno digitale e in quello
stampabile derivano dalla stessa Scene (e coincidono con `phaseSequence`).

## Persistenza e archivio

IndexedDB (`idb`), database alla versione 3: store `settings` (chiave/valore:
impostazioni, stato della rotellina, tattica, statistiche correnti, profili e
storico dell'allenatore), `teams`, `lineups`, `schemes` (schemi personalizzati)
e `matches` (archivio delle partite importate, un record per partita e squadra,
con indice per squadra). Le migrazioni sono additive e i dati delle versioni
precedenti vengono conservati e convertiti. I dati osservati, le stime e le
valutazioni soggettive dell'allenatore restano separati ed etichettati. Nessun
server, nessuna telemetria, nessun account: i file importati (referto, Data
Volley, Tiebreak, .zrv, JSON) vengono letti sul dispositivo e gli scambi con
altre app avvengono per file o stringa di condivisione (vedi
docs/data-exchange.md).

## Distribuzione

Web (GitHub Pages, https://matchup.volleyserve.it) con PWA (service worker con
avviso di nuova versione), Windows/macOS (app universale Intel e Apple
Silicon)/Linux con updater Tauri firmato, Android con controllo release e
download APK (non aggiornamento in-app). iOS non e' costruito. Workflow: CI
(REUSE, versione, licenze, typecheck, lint, test, build, lavagna standard),
build-apps (pacchetti e Release sui tag `v*`), deploy-pages. Rilascio solo su
conferma del maintainer. Dettagli in docs/builds.md.

## Accessibilita' e i18n

Attributi `data-*` su `:root`: tema chiaro/scuro/alto contrasto, palette della rotellina (neutra, misurata anche per il daltonismo: `docs/colors.md`), dimensione testo, movimento ridotto. Nessuna informazione solo a colore (testo, forma, tratteggio). Lingue it ed en, chiavi tipizzate, test di parita'.

## Dipendenze

In uso: react, vite, typescript, vitest, idb, pdf-lib, pdfjs-dist e sql.js (caricati solo quando serve importare un referto o un file Tiebreak), tauri e i suoi plugin. Ogni aggiunta passa dal controllo licenze (`npm run check:licenses`, compatibili con AGPL-3.0-or-later).
