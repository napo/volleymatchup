<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano
SPDX-License-Identifier: CC-BY-4.0
-->

# Analisi dei repository di riferimento e piano di riuso

> **Documento storico.** Descrive il piano di riuso proposto prima della versione 0.1.0 (rilasciata il 2026-12-09) e non viene aggiornato. Per lo stato attuale valgono il codice, `docs/credits.md` e gli altri documenti di `docs/`. Le differenze principali rispetto a oggi:
>
> - `fflate` non e' tra le dipendenze (`package.json`): il `.zrv` e la stringa di condivisione usano un lettore ZIP/deflate proprio e le API del browser. Sono state aggiunte `pdfjs-dist` (lettura dei referti PDF) e `sql.js` (database Tiebreak Tech).
> - Le chiavi di firma dell'updater non sono piu' rimandate: MatchUp ha una propria chiave pubblica in `src-tauri/tauri.conf.json`, diversa da quelle degli altri progetti.
> - L'importazione non si limita al `.zrv`: legge anche `.dvw`, Tiebreak Tech e referti PDF (vedi `docs/data-exchange.md`).

Stato (al momento della stesura): proposta, da approvare prima di scrivere codice. Repository letti in sola lettura.

| Repository | Commit / versione | Licenza |
|---|---|---|
| openvolleyscout | 9afb5997 / 0.68.2 (ultimo commit matchup a50b1d14) | AGPL-3.0-or-later |
| volleyreportxls | non rilevato / 0.27.1 | AGPL-3.0-or-later |
| rotazionivolley | d9e457ee / 2.5.2 | AGPL-3.0-or-later (dalla 2.3.0), parti derivate Apache-2.0 |
| analisirefertogara | 410dc379 / 0.44.0 | AGPL-3.0-or-later |

## 1. OpenVolleyScout (motore matchup)

Portabili senza modifiche di logica (nessun import dal resto di OVS): `engine`, `incastro`, `constraints`, `phase-bar`, `profile`, `diagnosis`, `start-criteria`, `types`, `messages` e i test relativi (engine, incastro, constraints, phase-bar, profile, diagnosis, start-criteria e altri con soli import relativi).

Da adattare:
- `dataset.ts`: si mantiene la forma di `MatchupDataset`, si riscrive il costruttore sul formato dati di MatchUp.
- `svg/svg-common.ts`: due import (tema di stampa e scala di valutazione) da sostituire con una palette locale. Gli altri file di `svg/` sono puri.
- schemi di ricezione e difesa (`config/systems/*`, `domain/systems/*`): copiare dati, tipi e generatori; gli import verso `tactical`, `common/enums`, `spatial` vanno sostituiti.

Da non portare: `from-match` (eventi DataVolley a rally), storico di partita, abitudini di partenza dell'avversario, componenti React (solo riferimento di struttura), `matchup-text` (riscritto sull'i18n di MatchUp).

Differenze da correggere rispetto al prompt:
- il marcatore del palleggiatore in OVS e' un anello pieno; MatchUp usa lo stesso anello pieno (decisione del maintainer), mantenuto anche nell'export;
- la lavagna di riferimento (`raw_data/`) non contiene ATT2/ATT3: vanno aggiunti nella grafica.

Ogni file portato avra' l'intestazione SPDX di MatchUp piu' una nota di provenienza (repository, commit, modifiche). L'elenco e' mantenuto in `docs/credits.md`.

## 2. VolleyReportXLS (architettura e rilascio)

Da replicare: stack (React 19, Vite, TypeScript, Vitest, Tauri 2 con plugin dialog/fs/opener/process/updater, `idb`, `fflate`, `pdf-lib`), un'unica sorgente della versione (`package.json`) sincronizzata dallo script di bump su lock, `tauri.conf.json`, `Cargo.toml`, `Cargo.lock`, controllo `check-version` in CI, `updater-manifest` per `latest.json`, workflow CI / build-apps / deploy-pages con azioni fissate per SHA, REUSE (`REUSE.toml`, `LICENSES/`, `reuse lint`), pagina Informazioni con link a release e API GitHub, opzioni di accessibilita' via attributi `data-*` su `:root`.

Da cambiare per MatchUp: nome del crate e regex di `check-version`, repository hardcoded in `updater-manifest`, identificatore dell'app, segreti Google (non servono), chiavi di firma (nuove, rimandate).

Lacune del riferimento da colmare: nessun service worker (serve per la PWA), nessun controllo automatico delle licenze delle dipendenze, nessun tema chiaro/scuro esplicito.

Donazione: stesso link di VolleyReportXLS (`src/config.ts`).

## 3. RotazioniVolley (schemi)

Riusabile come codice puro: schema dati (zod), calcolo falli di posizione (cita FIVB 7.4, edizione 2025-2028), selettori del libero, partizione delle zone di ricezione, utilita' di contrasto. Riusabili come dati: le due configurazioni di ricezione a 3 (coordinate derivate da VBRotations).

Licenza: la parte derivata da VBRotations (Andy Edwards) e' Apache-2.0, compatibile in un'opera AGPL-3.0-or-later. Obblighi: conservare copyright e nota di attribuzione, includere il testo Apache-2.0 in `LICENSES/`, indicare le modifiche. Nel repository di origine non ci sono NOTICE ne' intestazioni: da verificare la licenza del repository a monte prima di copiare le coordinate. Alternativa piu' pulita: derivare le coordinate in autonomia dagli schemi di OVS.

Non modellati da RotazioniVolley: difesa, muro, ricezione a 5. Il disegno e' su canvas (Konva) e mezzo campo: non riusabile, MatchUp disegna in SVG.

## 4. Referto Volley (importazione)

- `.zrv` e' uno ZIP con `archivio.json` (`format: referto-volley-archivio`, `version: 2`) e CSV derivati. Lo schema JSON e' inline in `webapp/src/archive.js` e scritto in ogni archivio.
- Non esiste un formato di condivisione (stringa o URL). Per quei canali MatchUp definisce un contratto proprio, versionato, documentato in `docs/data-exchange.md`.
- `archivio.json` contiene griglie dei turni di battuta, non rally per rally. I rally ricostruiti sono solo in `csv/rally.csv`, con un indicatore di affidabilita'.
- P1-P6 e' la posizione in campo del palleggiatore (come in OVS); puo' essere nullo.
- Semantica: punti per turno e quota dei punti BP **non** sono probabilita' di vincere un rally; possono superare 1. Dal confronto tra rotazioni (rally giocati e vinti per fase) si ricava una frequenza di vittoria, che l'import dichiara come trasformazione. Senza dati individuali non si ricava alcuna efficienza di attacco, muro, ricezione o battuta.
