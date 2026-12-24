<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano
SPDX-License-Identifier: CC-BY-4.0
-->

# Modello delle rotazioni e modello dati

## Convenzioni

- Rotazione = posto del palleggiatore al momento della battuta. Indice di rotazione 0..5 corrisponde a P1, P6, P5, P4, P3, P2 (ordine in cui avanza dopo un cambio palla vinto). Stessa convenzione di OpenVolleyScout e Referto Volley.
- Posti di campo 1..6; a rete 4 (sinistra), 3, 2 (destra). Posto di rotazione e posto effettivo di attacco o muro sono concetti distinti: dopo lo scambio dei ruoli l'attaccante di posto 4 e' il martello, il centrale va in 3, l'opposto (o il palleggiatore) in 2. Il 4 di una squadra affronta il 2 dell'altra.
- Sx = squadra al servizio (break point), palleggiatore in x. Rx = squadra in ricezione (cambio palla), palleggiatore in x. Nei dati e nei test il codice dello spicchio resta S/R; la lettera mostrata dipende dalla lingua: in italiano B (battuta) e R (ricezione), in inglese S (serve) e R (receive). Nei testi italiani si scrive "battuta", non "servizio".
- ATT3 = palleggiatore in seconda linea (posti 1, 6, 5): tre attaccanti di prima linea. ATT2 = palleggiatore in prima linea (2, 3, 4): due attaccanti. Valido nel 5-1. Non conta gli attacchi da seconda linea (pipe, opposto).
- Il conteggio segue il sistema dichiarato per la squadra (`attackStructureOf`): nel 4-2 alza sempre il palleggiatore di prima linea, quindi la squadra e' sempre ATT2; nel 6-2 alza sempre quello di seconda linea (penetra) e l'altro attacca, quindi e' sempre ATT3. L'interfaccia lo dice dove mostra ATT2/ATT3. A rete il secondo palleggiatore va in posto 2, come l'opposto del 5-1. In ricezione e difesa il 4-2 si legge come un 5-1 con il palleggiatore sempre in prima linea e il 6-2 come uno con il palleggiatore sempre in seconda (`settingPosition`): e' un modello ricavato dagli schemi del 5-1, da non presentare come esatto.

## Le 12 fasi

Una fase e' (rotazione A, rotazione B, chi serve). Chi serve resta in fase finche' vince; la fase finisce quando vince chi riceve, e solo quella squadra ruota. Dopo 12 fasi entrambe tornano alla partenza. Le combinazioni iniziali sono 6 x 6 x 2 = 72. Non si associa P1 a P1: la sequenza (`phaseSequence`, da OVS) tiene conto dei cambi di battuta. Verifica sulla lavagna in `raw_data/`: leggendo in senso orario l'esagono ha B1, R1, B6, R6, B5, R5, ... (nei dati e in inglese MatchUp scrive S1, R1, S6, R6, S5, R5, ...; in italiano mostra B1, R1, B6, R6, ..., chiavi `kindServe` e `kindReceive` di `src/i18n/messages.ts`) e con B1 (S1) proprio sopra R1 avversario, lo spicchio successivo (R1 proprio contro S6 avversario) coincide con la seconda fase di `phaseSequence`.

## Modalita' (livelli di informazione, cumulabili)

1. Geometrica: solo rotazioni, nessun dato.
2. Tattica: sestetti e intenzioni; coppie a rete e vincoli.
3. Statistica: frequenze osservate o inserite; stime con affidabilita'.

Si passa da una all'altra aggiungendo dati, senza perdere il lavoro.

## Entita' (tipi di dominio, schema logico)

```ts
// src/core/team/team.ts (tipi reali)
Team        { id, name, system: '5-1' | '4-2' | '6-2', sequence?: 'PSC' | 'PCS', fileLineup?, players: Player[] /*la rosa*/, notes, demo?, updatedAt }
Player      { id /*stabile*/, jersey, role: Role, label /*testo libero*/, notes, roleSource?: 'coach' | 'deduced' | 'to-check' }
Lineup      { id, teamId, name, system, sequence?, assignment: { [ruolo]: playerId } /*libero facoltativo*/, setterPosition, notes, updatedAt, auto? }
// Role = 'setter' | 'opposite' | 'outside1' | 'outside2' | 'middle1' | 'middle2' | 'libero' (src/core/roles.ts)
// schema logico (i tipi reali sono in src/core/tactics, src/core/schemes, src/core/coach):
Scheme      { id, kind: 'reception'|'defense'|'block'|'serve', origin: 'standard'|'observed'|'custom', dots[] }
Intent      { id, category, params, polarity: 'prefer'|'avoid', priority: 1|2|3, mandatory, scope: 'cycle'|'opening', note? }
Rating      { rotation, side: 'BP'|'CP', value, source: 'observed'|'manual', sample? }
Analysis    { id, ts, teams, lineups, intents, ratings, proposals[], chosen?, discarded[], reason?, used?: Lineup, outcome?, engineVersion }
Coach       { id, name, history[], learnedPreferences[], learningEnabled }
```

Il giocatore ha identificativo stabile, maglia, ruolo, descrizione libera, note e la provenienza del ruolo (`roleSource`: dato dall'allenatore, dedotto dai file, da controllare; assente nei giocatori salvati prima, che valgono come dati dall'allenatore). La rosa e' l'elenco `players` della squadra, la formazione e' separata; una formazione si duplica per confrontare alternative. La formazione consigliata e quella usata sono campi distinti.

## Intenzioni tattiche

Categorie: attacco (mio X contro loro Y, evitare, sfruttare il muro del palleggiatore avversario, iniziare con ATT3), muro, battuta, inizio set, strutturali (ATT3 contro ATT2 eccetera). Ogni intenzione ha giocatori, rotazioni, fase, priorita', polarita', obbligatorieta', ambito (ciclo intero o prime fasi). Le note libere restano testo: non diventano vincoli senza una interpretazione proposta e **confermata** dall'allenatore. Vincoli incompatibili sono segnalati; nessuna richiesta e' scartata in silenzio.

## Valutazione

Si mantengono distinti: struttura (ATT2/ATT3), accoppiamento individuale, frequenza attesa, efficacia (osservata, stimata o soggettiva). I criteri non vengono fusi in un solo punteggio nascosto: tattico, statistico, compromesso con pesi scelti dall'utente, robustezza rispetto alla partenza avversaria ignota, preferenze storiche. Tabella ordinabile, soluzioni non dominate (Pareto), spiegazione del perche' un criterio preferisce una soluzione e un altro no. Nessun indicatore contato due volte senza giustificazione. La scelta e' sempre dell'allenatore. Le stime sono presentate come stime, con la dimensione del campione; senza dati sufficienti il sistema lo dice e resta in modalita' geometrica e tattica.

## Preferenze dell'allenatore

Modello semplice e leggibile: frequenze di scelta per tipo di criterio, pesi inferiti, mostrati accanto a quelli dichiarati. Consultabili, correggibili, disattivabili, azzerabili; storico cancellabile ed esportabile. Una scelta ripetuta o un set vinto non dimostrano che la scelta fosse ottimale: preferenza e efficacia restano separate.

## Falli di posizione

Controllati al momento della battuta sulla squadra in ricezione (FIVB 2025-2028, regola 7.4, come in RotazioniVolley; `faultsOfLayout`). Sono un avviso, non bloccano nulla: la sezione Moduli di gioco li elenca sotto il campo quando lo schema di ricezione scelto o disegnato li viola; il campo della rotellina non li mostra.


## Squadre, formazioni e campo (fase 2)

- **Rosa e formazione sono separate.** `Team` ha i giocatori (id stabile, maglia, ruolo, descrizione libera, note); `Lineup` assegna un giocatore a ciascun ruolo (palleggiatore, opposto, S1, S2, C1, C2, libero opzionale) e ricorda il posto iniziale del palleggiatore. Il sistema di gioco (`system`: '5-1', '4-2' o '6-2') e la sequenza dei ruoli si dichiarano sulla squadra e valgono per tutte le sue formazioni; i conteggi ATT2/ATT3 lo seguono (nel 4-2 sempre ATT2, nel 6-2 sempre ATT3) e l'interfaccia lo dice.
- **Ruoli e posti.** La sequenza dei ruoli si dichiara sulla squadra: PSC (posti 1..6 con il palleggiatore in 1: P, S1, C2, O, S2, C1) oppure PCS (P, C1, S2, O, C2, S1). Il numero 1 e' chi sta vicino al palleggiatore, il 2 chi gli sta di fronte nella coppia. Le formazioni salvate senza sequenza valgono PSC. A ogni rotazione i giocatori scalano di un posto (P2 -> P1 -> P6). `courtPositionOfRole` e `roleAtPosition` sono una la inversa dell'altra (testato per entrambe le sequenze e tutti i sei posti del palleggiatore). Le etichette di prima linea sulla rotellina seguono la sequenza di ciascuna squadra.
- **Posto di rotazione e posto effettivo restano separati.** Le viste `attacco` e `muro` portano la prima linea alle posizioni di rete per ruolo: schiacciatore in 4, centrale in 3, opposto o palleggiatore in 2. In prima linea c'e' sempre uno solo per ciascuna coppia (P/O, S1/S2, C1/C2).
- **Incastri a rete (teorici).** La zona 4 di una squadra affronta la zona 2 dell'altra, la 3 la 3. Sono ricavati dai ruoli, non da azioni osservate, e non portano un giudizio. Il palleggiatore in prima linea va a muro in zona 2, quindi affronta sempre l'attaccante di posto 4 avversario: due palleggiatori non si incontrano mai.
- **Libero.** Sostituisce il centrale di seconda linea (5, 6, 1), mai quello in battuta.
- **Orientamento.** Ogni squadra guarda la rete con la zona 4 alla propria sinistra. In verticale la squadra A e' in basso, in orizzontale a sinistra; le zone non cambiano significato.
- **Momenti.** Il campo mostra un momento dell'azione: se una squadra e' in ricezione l'altra e' in battuta e difesa (il battitore dietro la linea di fondo, poi lo schema di difesa dopo battuta come in OVS). Momenti: battuta e ricezione, attacco e difesa, difesa e contrattacco, formazione di rotazione (il momento muro non e' piu' offerto dalla 0.5.0). Nella rotellina il campo usa chi batte e le due rotazioni della fase scelta.
- **Schemi.** Gli schemi standard (ricezione, difesa dopo battuta e dopo ricezione) vengono dai default di OpenVolleyScout e non sono dati osservati. Gli schemi personalizzati si disegnano trascinando i giocatori, si salvano in archivio (IndexedDB, store `schemes`) e sono sempre etichettati come personalizzati. I falli di posizione (FIVB 2025-2028, regola 7.4) si controllano solo per la ricezione, perche' valgono solo alla battuta (vedi sopra).

## Rosa dai file e ruoli dedotti (0.5.0)

- Ogni partita importata (dvw, Tiebreak, zrv, referto PDF) salva le divise lette dal file. Una rosa vuota si riempie da sola; altrimenti la sezione Squadre propone le divise che mancano.
- Nella rosa il ruolo e' generico (P, O, S, C, L): la numerazione S1/S2 e C1/C2 vive solo nelle formazioni, perche' puo' cambiare da una partita all'altra.
- I ruoli si deducono dalle formazioni di partenza dei set (`src/core/team/infer-roles.ts`): il palleggiatore dalla sua posizione al primo scambio, gli altri dalla sequenza della squadra contando dalla colonna del palleggiatore, e chi e' sostituito dal libero e' centrale (indizio piu' forte della formazione). I file dvw e Tiebreak danno anche i ruoli dichiarati nella loro rosa (`dvwRoleFacts`): ogni ruolo dichiarato conta piu' dell'indizio di una singola formazione di set. Sono proposte segnate "da controllare": i ruoli corretti dall'allenatore non cambiano.
- La formazione automatica parte dal sestetto reale dell'ultima partita, con la posizione di partenza del palleggiatore; resta automatica finche' l'allenatore non la modifica.

