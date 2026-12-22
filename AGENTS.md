<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
SPDX-License-Identifier: CC-BY-4.0
-->

# AGENTS.md

Instructions for AI coding agents working on MatchUp.

## What MatchUp is

A standalone, local-first app to study rotations and matchups in volleyball. It must work offline, without account, server, telemetry or external AI services. The one allowed exception for team data is the optional cloud sync (`src/sync`, `docs/cloud-sync.md`): off by default, turned on by the coach after a confirmation screen, it goes straight from the device to the coach's own Google Drive, Dropbox or OneDrive with the smallest permission (own files or app folder only). Never add a server of the project, never sync without that choice, and every feature must keep working without it. It does not depend on OpenVolleyScout, Referto Volley or any other app at run time.

Guiding principle: **MatchUp does not decide for the coach. It lets the coach see, understand, compare and justify the tactical choices.**

## Licences (REUSE)

- Original code: `AGPL-3.0-or-later`. Documentation and original graphics: `CC-BY-4.0`.
- Every source file starts with `SPDX-FileCopyrightText: 2026 Maurizio Napolitano <...>` and `SPDX-License-Identifier`. Files that cannot carry a header are listed in `REUSE.toml`.
- Text of the licences in `LICENSES/`. Run `reuse lint` before a release.
- Code or assets taken from other projects keep their own copyright and licence: add the licence text to `LICENSES/`, write the provenance (repository, commit, changes) in the file header and in `docs/credits.md`. Check compatibility with AGPL-3.0-or-later before copying and tell the maintainer about any obligation. Never copy from a source whose licence you cannot verify.
- Do not modify the reference repositories (openvolleyscout, volleyreportxls, rotazionivolley, analisirefertogara).
- Credit Davide Mazzanti, and only him, for the idea of the matchup board: the maintainer spoke with him alone. Giulio Bregoli may be named only as the person interviewed in the 2017 video, where that video is linked as a reference: never credit him for the idea and never write that MatchUp is based on, illustrated by or presented by him. Do not write that Mazzanti took part in, approved or endorsed MatchUp unless the maintainer says so explicitly.

## Architecture rules

- `src/core` is pure TypeScript: no React, DOM, Tauri or storage. `src/render` imports only from `src/core` and `src/i18n` types. `src/pdf` imports only from `src/render`. UI and platform code sit on top.
- One drawing source: everything drawn (interactive wheel, SVG export, printable board, PDF) is a `Scene` built by `src/render`. Never keep a hand-drawn copy of the wheel. Never rasterize.
- Rotation convention: index 0..5 = P1, P6, P5, P4, P3, P2. A rotation is not a court position at the net: keep rotation position and effective attack/block position separate.
- ATT2 / ATT3 count front-row attackers and depend on the playing system of each team (`attackStructureOf` in `src/core/rotation/types.ts`):
  - 5-1 (one setter, who always sets): setter in the front row (2, 3, 4) = ATT2, in the back row (1, 6, 5) = ATT3;
  - 4-2 (two setters in diagonal, the front-row one sets): always ATT2;
  - 6-2 (two setters in diagonal, the back-row one sets, penetrating; the front-row one attacks): always ATT3.
  They do not count back-row attacks. Never give ATT2 or ATT3 a positive or negative value automatically. Wherever ATT2/ATT3 are shown for a 4-2 or 6-2 team, say so (`SystemNote`). Net matchups and court positions of the 4-2 and 6-2 still follow the 5-1 layout: do not present them as exact.
- Keep observed data, estimates and the coach's subjective ratings separate and labelled. Never invent statistics. Say clearly when there is not enough data.
- Statistics from Referto Volley (points per turn, share of BP points) are not rally win probabilities.

## Style

- Never use the em dash character in code, docs, UI text or tests: use a hyphen.
- No hard-coded user text in components: use `src/i18n/messages.ts` (Italian and English; the English object must have the same keys).
- Colour is never the only carrier of information.
- Slice letters: S/R in the data and in English, shown as B/R in Italian (battuta, ricezione); in Italian text write "battuta", not "servizio" (`kindServe` and `kindReceive` in `src/i18n/messages.ts`).
- Tests are next to the code (`*.test.ts`). Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run check:version` and `npm run check:licenses` before declaring work done (`npm run check:licenses:cargo` too when the Rust dependencies change). The lint is Biome with a deliberately small rule set (`biome.jsonc`): React hooks, the layer rules above, no console in the app, plus `scripts/check-emdash.mjs` for the em dash rule. No formatter yet.

## Releases

Never publish a release, push a tag or change the signing keys without the maintainer's explicit go-ahead. The version has one source, `package.json`; `npm run release:version` syncs the rest. Never reuse the private keys of other projects.
