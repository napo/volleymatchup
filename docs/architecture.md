<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano
SPDX-License-Identifier: CC-BY-4.0
-->

# Architettura proposta

Identificatore app: `io.github.napo.volleymatchup`. Repository: https://github.com/napo/volleymatchup. Licenza codice AGPL-3.0-or-later, documentazione e grafica originale CC BY 4.0, standard REUSE.

## Principio

La logica pallavolistica e' TypeScript puro, senza React, DOM o Tauri, e vive in un pacchetto interno testabile da solo. L'interfaccia e Tauri sono strati sottili sopra.

## Struttura delle cartelle

```
src/
  core/                 TypeScript puro, nessuna dipendenza da UI/piattaforma
    rotation/           indici di rotazione, posizioni, ruoli, 5-1 (e predisposizione 6-2)
    clash/              phaseSequence, 12 fasi, Bx/Rx, ATT2/ATT3, coppie a rete   (da OVS: incastro, phase-bar)
    tactics/            intenzioni, vincoli, compatibilita', valutazione        (da OVS: constraints, esteso)
    stats/              profili, probabilita' di rally e set, affidabilita'    (da OVS: engine, profile)
    recommend/          criteri multipli, Pareto, spiegazioni                   (da OVS: diagnosis, start-criteria, esteso)
    schemes/            ricezione, difesa, muro, falli di posizione (versione regolamento esplicita)
    coach/              storico decisioni e preferenze apprese
    exchange/           import .zrv, JSON, stringa/URL di condivisione, archivio MatchUp
  render/               SVG puro (stringhe), unica sorgente grafica
    wheel/              geometria e disegno della rotellina (interattiva, esportabile, stampabile)
    court/              campo verticale/orizzontale, bollini, palleggiatore con anello pieno (come OVS)
    print/              impaginazione A4, lavagna analogica, istruzioni di montaggio
  pdf/                  SVG vettoriale -> PDF (senza rasterizzare)
  storage/              IndexedDB (idb), migrazioni, archivio portabile versionato
  ui/                   React: viste, componenti, a11y, i18n (it, en)
  platform/             Tauri/web: file, aggiornamenti, download
src-tauri/              Tauri 2 (desktop, Android; iOS predisposto)
scripts/                version, check-version, updater-manifest, build del PDF standard, licenze
docs/  LICENSES/  REUSE.toml  AGENTS.md  CHANGELOG.md
```

Regola di dipendenza verificata da test e lint: `core` non importa da `render`, `ui`, `storage`, `platform`; `render` importa solo da `core`.

## Unica sorgente grafica della rotellina

Una **definizione dichiarativa** (`WheelSpec`) contiene ordine delle rotazioni, 12 spicchi, sigle Bx/Rx, ATT2/ATT3, colori, legenda e corrispondenza degli incastri. Un solo renderer SVG la trasforma con opzioni:

| Uscita | Opzioni del renderer |
|---|---|
| Rotellina interattiva | gruppi con `data-*`, nessuna linea di taglio |
| SVG esportabile | testi `<text>` e gruppi nominati (`inkscape:label`), font generico |
| Esagoni stampabili | linee di taglio, centro da forare, riferimento 50 mm, versione b/n |
| Rotellina assemblata nelle istruzioni | stessa spec, esagono interno sovrapposto |
| PDF | pagine A4 composte dagli stessi frammenti |

Il PDF standard per le release e' prodotto da uno script di build con lo stesso codice. Test: le rotazioni, gli spicchi e le coppie nel disegno digitale e in quello stampabile derivano dalla stessa spec (e coincidono con `phaseSequence`).

## Persistenza e archivio

IndexedDB (`idb`): squadre, atleti, rose, formazioni, analisi, storico, profili allenatore, preferenze, ognuno con `updatedAt`. Archivio portabile: ZIP (`fflate`) con `manifest.json` (`format`, `version`, `engineVersion`), un JSON per collezione e schema. Migrazioni versionate con test. Nessun server, nessuna telemetria, nessun account.

## Distribuzione

Web (GitHub Pages), PWA (service worker con avviso di nuova versione: assente nel riferimento, da scrivere), Windows/macOS (app universale Intel e Apple Silicon)/Linux con updater Tauri firmato, Android con controllo release e download APK (non aggiornamento in-app), iOS predisposto. Workflow: CI (REUSE, versione, typecheck, test, build, licenze), build-apps, deploy-pages. Rilascio solo su conferma del maintainer. Chiavi di firma nuove, da generare piu' avanti.

## Accessibilita' e i18n

Attributi `data-*` su `:root`: tema chiaro/scuro/alto contrasto, palette daltonici, dimensione testo, movimento ridotto. Nessuna informazione solo a colore (testo, forma, tratteggio). Lingue it ed en, chiavi tipizzate, test di parita'.

## Dipendenze

Previste: react, vite, typescript, vitest, idb, fflate, pdf-lib (+ fontkit se serve), tauri e plugin. Ogni aggiunta passa dal controllo licenze (compatibili con AGPL-3.0-or-later). pdf-lib e' MIT.
