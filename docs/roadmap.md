<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano
SPDX-License-Identifier: CC-BY-4.0
-->

# Roadmap e piano dei test

Ogni fase produce software usabile, testato e documentato. La distribuzione (CI, Tauri) e' predisposta dall'inizio: workflow di test, typecheck, REUSE e build gia' nella Fase 1.

## Fase 1 - Rotellina (completata)

Scaffolding (Vite, React, TS, Vitest, Tauri 2), REUSE, AGENTS.md, CI. `core/rotation`, `core/clash` (portato da OVS), `WheelSpec` e renderer SVG, rotellina interattiva (mouse, touch, pulsanti, tastiera, selezione diretta, primo servizio, reset), tabella ATT2/ATT3 in modalita' geometrica, export SVG modificabile, PDF analogico a due pagine con istruzioni, versione b/n, script per il PDF standard delle release. i18n it/en, a11y di base.

Test: sei rotazioni, 12 fasi, cambio servizio, BP/CP, 72 combinazioni, Bx/Rx, ATT2/ATT3, palleggiatore, coerenza digitale/stampabile (stessa spec e stessa sequenza di `phaseSequence`), dimensione A4 e riferimento 50 mm del PDF.

## Fase 2 - Formazioni (completata)
Squadre, giocatori, rose, formazioni, campo verticale/orizzontale, palleggiatore con anello pieno, coppie a rete, schemi standard e falli di posizione. Test: orientamento (le zone non cambiano significato), incastri tra la prima linea, schemi di ricezione.

Fatto: rose e formazioni in IndexedDB (DB v2), campo SVG verticale/orizzontale dalla stessa `Scene` di rotellina e PDF, nello stile del campo di OVS (intestazioni "Mia squadra in Px" / "Avversario in Px", incastri come tag sulla rete con le maglie, alone sui giocatori in coppia, battitore dietro la linea di fondo); il campo segue la fase scelta sulla rotellina; cinque momenti dell'azione (battuta e ricezione, attacco e difesa, muro, difesa e contrattacco, formazione di rotazione): se una squadra riceve l'altra e' in battuta/difesa, mai due ricezioni; schemi standard OVS, schemi personalizzati trascinabili e salvati in archivio, falli di posizione (FIVB 2025-2028) per la ricezione, incastri a rete teorici dai ruoli con evidenza dell'avversario affrontato. Modalita' solo ruoli senza squadre.

I rimandi di questa fase sono stati chiusi dalle fasi successive: intestazione con documentazione, FAQ e accessibilita' (fase 4), storico delle partite (fasi 4 e 5), esportazione PDF dei campi. Il sistema di gioco si dichiara sulla squadra (5-1 o 4-2, con la sequenza PSC/PCS); restano da fare i conteggi ATT2/ATT3 veri per il 4-2, che per ora seguono il 5-1 e l'interfaccia lo dice.

## Fase 3 - Analisi tattica (completata)
Intenzioni, vincoli, valutazione, confronto, spiegazioni. Test: vincoli compatibili e incompatibili, assenza di dati, spiegabilita'.

Fatto: sezione Tattica con cinque tipi di richiesta (incastro tra giocatori, palleggiatore a muro, struttura ATT2/ATT3, battitore, partenza), priorita', obbligatorieta', ambito (tutto il ciclo o prime fasi), note libere mai interpretate; 72 partenze valutate (avversaria nota o sconosciuta, media/peggiore/migliore), indice tattico con pesi modificabili, insieme non dominato, compatibilita' delle richieste, spiegazione, apertura nella rotellina. Dettagli in `docs/tactical-engine.md`.

Rimandato alla fase 4: criteri statistici (miglior battitore contro la ricezione piu' debole), ponderazione delle fasi con le visite attese, strategie combinate.

## Fase 4 - Analisi statistica (completata)
Fatto: motore OVS portato, stime delle partenze, importazione JSON/stringa/URL/`.zrv`, inserimento manuale, verifica prima dell'uso. Intestazione stile VolleyReport fatta (documentazione, FAQ, menu accessibilita'). Strategie combinate fatte (scheda Criteri: richieste, dati, compromesso con pesi, caso peggiore). Fatti anche peso delle fasi per frequenza attesa, analisi dell'incertezza, controllo giocatori dell'archivio e CSV dei criteri. La Fase 4 e' completa.

Motore OVS (profili, probabilita', set), importazione `.zrv` e JSON, contratto di condivisione (stringa/URL) e inserimento manuale, schermata di verifica delle corrispondenze, incertezza. Test: importazione, semantica dei dati, invarianza del motore portato rispetto ai test OVS.

## Fase 5 - Apprendimento (completata)
Fatto: profili locali, storico delle scelte (consigliata, scelta e usata separate, esito come nota), abitudini dedotte con conteggi e affidabilita', preferenze dichiarate e correzioni, azzeramento, esportazione JSON, criterio Personale con spiegazione. Test: persistenza dello storico, spiegabilita', esito non usato. Vedi `docs/coach-preferences.md`. La Fase 5 e' completa.

## Fase 6 - Distribuzione (in corso)
Workflow di build e release, PWA con avviso di aggiornamento, updater firmato (chiavi nuove), Android, pagina Informazioni, tutorial. Pubblicazione solo dopo autorizzazione.

Fatto: workflow CI (REUSE, versione, licenze, typecheck, lint, test, build, lavagna standard), build e Release sui tag `v*` per Windows, macOS, Linux e Android, versione web e PWA su matchup.volleyserve.it, updater desktop firmato, pagina Informazioni. Le release arrivano alla 0.5.0 (2026-12-21). Restano: tutorial, build iOS.
