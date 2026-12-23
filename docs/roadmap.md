<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano
SPDX-License-Identifier: CC-BY-4.0
-->

# Roadmap e piano dei test

Ogni fase produce software usabile, testato e documentato. La distribuzione (CI, Tauri) e' predisposta dall'inizio: workflow di test, typecheck, REUSE e build gia' nella Fase 1.

## Fase 1 - Rotellina (completata)

Scaffolding (Vite, React, TS, Vitest, Tauri 2), REUSE, AGENTS.md, CI. `core/rotation`, `core/clash` (portato da OVS), `WheelSpec` e renderer SVG, rotellina interattiva (mouse, touch, pulsanti, tastiera, selezione diretta, prima battuta, reset), tabella ATT2/ATT3 in modalita' geometrica, export SVG modificabile, PDF analogico a due pagine con istruzioni, versione b/n, script per il PDF standard delle release. i18n it/en, a11y di base.

Test: sei rotazioni, 12 fasi, cambio di battuta, BP/CP, 72 combinazioni, Bx/Rx, ATT2/ATT3, palleggiatore, coerenza digitale/stampabile (stessa spec e stessa sequenza di `phaseSequence`), dimensione A4 e riferimento 50 mm del PDF.

## Fase 2 - Formazioni (completata)
Squadre, giocatori, rose, formazioni, campo verticale/orizzontale, palleggiatore con anello pieno, coppie a rete, schemi standard e falli di posizione. Test: orientamento (le zone non cambiano significato), incastri tra la prima linea, schemi di ricezione.

Fatto: rose e formazioni in IndexedDB (allora DB v2, oggi v3: `DB_VERSION` in `src/storage/db.ts`), campo SVG verticale/orizzontale dalla stessa `Scene` di rotellina e PDF, nello stile del campo di OVS (intestazioni "Mia squadra in Px" / "Avversario in Px", dalla 0.5.0 con i nomi delle squadre, incastri come tag sulla rete con le maglie, alone sui giocatori in coppia, battitore dietro la linea di fondo); il campo segue la fase scelta sulla rotellina; momenti dell'azione (battuta e ricezione, attacco e difesa, difesa e contrattacco, formazione di rotazione; il momento muro c'era fino alla 0.4 ed e' stato tolto nella 0.5.0): se una squadra riceve l'altra e' in battuta/difesa, mai due ricezioni; schemi standard OVS, schemi personalizzati trascinabili e salvati in archivio, falli di posizione (FIVB 2025-2028) per la ricezione, incastri a rete teorici dai ruoli con evidenza dell'avversario affrontato. Modalita' solo ruoli senza squadre.

Non ancora fatto (rimandato): intestazione con documentazione, FAQ e accessibilita' come in VolleyReport (fase 4); esportazione PDF/SVG del campo (fase di esportazione), sincronizzazione della scelta di fase con la rotellina, partite e set (storico, fase 5). Poi fatto: i sistemi 4-2 e 6-2 con i conteggi ATT2/ATT3 che li seguono (4-2 sempre ATT2, 6-2 sempre ATT3); accoppiamenti a rete e posizioni in campo seguono ancora il 5-1.

## Fase 3 - Analisi tattica (completata)
Intenzioni, vincoli, valutazione, confronto, spiegazioni. Test: vincoli compatibili e incompatibili, assenza di dati, spiegabilita'.

Fatto: sezione Tattica con cinque tipi di richiesta (incastro tra giocatori, palleggiatore a muro, struttura ATT2/ATT3, battitore, partenza), priorita', obbligatorieta', ambito (tutto il ciclo o prime fasi), note libere mai interpretate; 72 partenze valutate (avversaria nota o sconosciuta, media/peggiore/migliore), indice tattico con pesi modificabili, insieme non dominato, compatibilita' delle richieste, spiegazione, apertura nella rotellina. Oggi i tipi sono quattro (atleta contro atleta, struttura ATT2/ATT3, atleta in battuta, partenza) e la sezione ha quattro schede: Richieste, Partenze, Dettaglio, Criteri; le stesse richieste si scrivono anche sotto la rotellina. Dettagli in `docs/tactical-engine.md`.

Rimandato alla fase 4: criteri statistici (miglior battitore contro la ricezione piu' debole), ponderazione delle fasi con le visite attese, strategie combinate.

## Fase 4 - Analisi statistica (completata)
Fatto: motore OVS portato, stime delle partenze, importazione JSON/stringa/URL/`.zrv`, inserimento manuale, verifica prima dell'uso. Intestazione stile VolleyReport fatta (documentazione, FAQ, menu accessibilita'). Strategie combinate fatte (scheda Criteri: richieste, dati, compromesso con pesi, caso peggiore). Fatti anche peso delle fasi per frequenza attesa, analisi dell'incertezza, controllo giocatori dell'archivio e CSV dei criteri. La Fase 4 e' completa. Dalla 0.5.0 l'analisi dell'incertezza resta nel core ma non e' piu' mostrata, e il controllo giocatori del `.zrv` e' sostituito dalle rose riempite dai file.

Motore OVS (profili, probabilita', set), importazione `.zrv` e JSON, contratto di condivisione (stringa/URL) e inserimento manuale, schermata di verifica delle corrispondenze, incertezza. Test: importazione, semantica dei dati, invarianza del motore portato rispetto ai test OVS.

## Fase 5 - Apprendimento (completata)
Fatto: profili locali, storico delle scelte (prima secondo il criterio, scelta e usata separate, esito come nota), abitudini dedotte con conteggi e affidabilita', preferenze dichiarate e correzioni, azzeramento, esportazione JSON, criterio Personale con spiegazione. Test: persistenza dello storico, spiegabilita', esito non usato. Vedi `docs/coach-preferences.md`. La Fase 5 e' completa.

## Dopo la Fase 5 (0.4.0, 0.5.0 e correzioni successive)
Fatto: un solo caricatore per piu' file (dvw, Tiebreak, referto PDF, zrv) con entrambe le squadre e il campionato; palleggiatori del referto dedotti e proposti da controllare; stessa partita da due formati con la lettura migliore tenuta e completata; rose dai file; ruoli dedotti con la loro provenienza (`roleSource`: allenatore, dedotto, da controllare), anche dai ruoli dichiarati nei file dvw e Tiebreak; conteggi ATT2/ATT3 del 4-2 e del 6-2 (provenienza dei ruoli, ruoli dei file dvw e Tiebreak e conteggi di 4-2 e 6-2 sono successivi alla 0.5.0, non ancora in una versione); nomi delle squadre su rotellina e campi; copia di sicurezza completa (salva, apri, unisci o sostituisci tutto, successiva alla 0.5.0); sincronizzazione facoltativa con Google Drive, Dropbox o OneDrive in Dati > Archivio (`docs/cloud-sync.md`, successiva alla 0.5.0, attiva solo quando i client OAuth di MatchUp saranno registrati); tutorial a slide bilingue con la rotellina vera animata, aperto da Domande frequenti e Informazioni. Dettagli in `docs/data-exchange.md` e `docs/matchup-model.md`.

## Fase 6 - Distribuzione (in corso)
Workflow di build e release, PWA con avviso di aggiornamento, updater firmato (chiavi nuove), Android, pagina Informazioni, tutorial. Pubblicazione solo dopo autorizzazione.

Fatto: workflow CI (REUSE, versione, licenze, typecheck, lint, test, build, lavagna standard), build e Release sui tag `v*` per Windows, macOS, Linux e Android, versione web e PWA su matchup.volleyserve.it, updater desktop firmato, pagina Informazioni. Le release arrivano alla 0.5.0 (2026-12-21). Fatto anche il tutorial (successivo alla 0.5.0). Resta: build iOS.
