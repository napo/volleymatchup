<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
SPDX-License-Identifier: CC-BY-4.0
-->

# MatchUp

<p align="center"><img src="public/logo.svg" alt="MatchUp" height="80"></p>

An open source, offline app to study rotations and the matchups between two volleyball teams, and to choose the starting rotation.

> MatchUp does not decide for the coach. It lets the coach see, understand, compare and justify the tactical choices.

Italiano: MatchUp è un'applicazione autonoma e offline per studiare le rotazioni e gli incastri tra due squadre di pallavolo e scegliere la formazione di partenza.

## Status

Version 0.5.0. Roadmap phases 1 to 5 are complete (wheel, teams and lineups,
tactics, data, coach preferences); phase 6 (distribution) publishes the web
version and the native packages on version tags, with the tutorial and the
iOS build still to come.
See [docs/roadmap.md](docs/roadmap.md) and [CHANGELOG.md](CHANGELOG.md).

| Available now | Not yet |
|---|---|
| Matchup wheel: two hexagons, S/R slices, setter position, ATT2 / ATT3, the 12 phases at once | iOS build |
| Teams with system (5-1 / 4-2 / 6-2) and role sequence (PSC / PCS), rosters filled from the imported files with deduced roles, lineups ("Moduli di gioco") and the court in the moments of the rally, with standard and custom schemes | |
| Tactics in four tabs (Requests written in steps, Starts compared on them, Detail of the start tapped, Criteria); the same requests under the wheel, and "Choose the start" on the wheel (from the requests or from the data) | Tutorial |
| Data: one loader for Referto Volley (scoresheet PDF and .zrv, match by match), Data Volley and Tiebreak Tech files, plus JSON, share string and manual entry; an archive of matches to filter and delete, teams split by championship | |
| Combined criteria (requests, data, compromise, worst case) and coach history and preferences, kept on the device | |
| "Build your own MatchUp board": two-page A4 vector PDF with assembly instructions, colour / colour-blind / black and white, editable SVG; courts booklet PDF | |
| Italian and English, light / dark / high contrast, text size, offline (PWA: each section is cached the first time it is opened with a connection), settings and data saved on the device | |
| Native apps for Windows, macOS, Linux and Android (Tauri 2), with signed desktop updates; web version at https://matchup.volleyserve.it. The macOS app is not notarised by Apple: the first time, right click > Open (or System Settings > Privacy and Security > Open anyway); it reaches a new release a little after the other systems | |

## Run

```sh
npm ci
npm run dev        # web
npm test           # unit and interface tests
npm run build
npm run wheel:pdf -- dist-assets   # the standard printable board (PDF and SVG)
```

Native apps (Tauri 2) live in `src-tauri/` and are described in [docs/builds.md](docs/builds.md); the packages of the latest release are on the [releases page](https://github.com/napo/volleymatchup/releases). The original graphic sources (logo and board drawings) are in `raw_data/`; the scoresheet parser copied from analisirefertogara is in `src/vendor/referto/` and is never edited here (see [docs/credits.md](docs/credits.md)).

## Documentation

[Architecture](docs/architecture.md) - [Matchup model](docs/matchup-model.md) - [Mazzanti method](docs/mazzanti-method.md) - [Analog wheel](docs/analog-wheel.md) - [Colours](docs/colors.md) - [Tactical engine](docs/tactical-engine.md) - [Statistical engine](docs/statistical-engine.md) - [Coach preferences](docs/coach-preferences.md) - [Data exchange](docs/data-exchange.md) - [Builds](docs/builds.md) - [Roadmap](docs/roadmap.md) - [Credits](docs/credits.md) - [Reuse analysis](docs/reuse-analysis.md)

## Credits and licence

The idea of the matchup board is by Davide Mazzanti. References: an [article](https://dal15al25.gazzetta.it/2017/09/27/la-lavagnetta-magica-di-mazzanti/) of 2017 and a [video](https://www.youtube.com/watch?v=2zjC1N8WP1A) (interview with Giulio Bregoli). See [docs/credits.md](docs/credits.md).

Code: GNU AGPL v3 or later (AGPL-3.0-or-later). Documentation and original graphics: CC BY 4.0. Copyright 2026 Maurizio Napolitano. REUSE compliant.
