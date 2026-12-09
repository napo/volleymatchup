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

Phase 1 (wheel) is implemented and tested. The next phases are in [docs/roadmap.md](docs/roadmap.md).

| Available now | Not yet |
|---|---|
| Matchup wheel: two hexagons, S/R slices, setter position, ATT2 / ATT3, the 12 phases at once | Teams, players, formations, court drawing |
| Tactical table (BP / CP, ATT2 / ATT3) and your own rating of the four structural matchups | Tactical intentions, recommendations |
| "Build your own MatchUp board": two-page A4 vector PDF with assembly instructions, colour / colour-blind / black and white, editable SVG | Statistics, import from Referto Volley |
| Italian and English, light / dark / high contrast, text size, offline, settings saved on the device | Auto-update, PWA install, Android / iOS builds |

## Run

```sh
npm ci
npm run dev        # web
npm test           # unit and interface tests
npm run build
npm run wheel:pdf -- dist-assets   # the standard printable board (PDF and SVG)
```

Native apps (Tauri 2) are prepared in `src-tauri/` and described in [docs/builds.md](docs/builds.md). They have not been built yet.

## Documentation

[Architecture](docs/architecture.md) - [Matchup model](docs/matchup-model.md) - [Mazzanti method](docs/mazzanti-method.md) - [Analog wheel](docs/analog-wheel.md) - [Colours](docs/colors.md) - [Statistical engine](docs/statistical-engine.md) - [Coach preferences](docs/coach-preferences.md) - [Data exchange](docs/data-exchange.md) - [Builds](docs/builds.md) - [Roadmap](docs/roadmap.md) - [Credits](docs/credits.md) - [Reuse analysis](docs/reuse-analysis.md)

## Credits and licence

The idea of the matchup board is by Davide Mazzanti, illustrated by Giulio Bregoli in 2017 ([article](https://dal15al25.gazzetta.it/2017/09/27/la-lavagnetta-magica-di-mazzanti/), [video](https://www.youtube.com/watch?v=2zjC1N8WP1A)). MatchUp is an independent project: they did not take part in its development and have not endorsed it. See [docs/credits.md](docs/credits.md).

Code: GNU AGPL v3 or later (AGPL-3.0-or-later). Documentation and original graphics: CC BY 4.0. Copyright 2026 Maurizio Napolitano. REUSE compliant.
