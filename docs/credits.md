<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
SPDX-License-Identifier: CC-BY-4.0
-->

# Credits and provenance

## Idea

- **Davide Mazzanti**: idea of the matchup board. MatchUp comes from a conversation of the maintainer with him.
- References about the board, 2017: an [article](https://dal15al25.gazzetta.it/2017/09/27/la-lavagnetta-magica-di-mazzanti/) and a [video](https://www.youtube.com/watch?v=2zjC1N8WP1A) (interview with Giulio Bregoli). They are links for the reader, not credits: the idea is Mazzanti's alone.

## Code reused from other projects

| Origin | Commit / version | What | Where | Changes |
|---|---|---|---|---|
| OpenVolleyScout (AGPL-3.0-or-later, Maurizio Napolitano) | 9afb5997 / 0.68.2 | Rotation model and `phaseSequence` (matchup module: `types.ts`, `incastro.ts`) | `src/core/rotation/types.ts`, `src/core/clash/phases.ts` | Standalone; only the rotation part; ATT2/ATT3, structure classes and the 72 starts are new |
| OpenVolleyScout (same) | 9afb5997 | Standard reception and defence schemes (`src/config/systems/reception-defaults.ts`, `defense-defaults.ts`) and the role order | `src/core/schemes/standard-data.ts`, `src/core/roles.ts` | Converted to a table by role, DataVolley zones dropped, roles renamed; coordinates unchanged. Provenance (maintainer, 2026-12-22): the numbers come from RotazioniVolley (rotazioni.volleyserve.it, same author), whose reception positions derive from VBRotations by Andy Edwards (Apache-2.0, text in `LICENSES/Apache-2.0.txt`): see the VBRotations note below |
| OpenVolleyScout (same) | 9afb5997 | Court drawing: half-court coordinates, solid setter ring, filled/outlined teams | `src/render/court/scene.ts` | Rewritten on the MatchUp Scene; vertical and horizontal |
| RotazioniVolley (AGPL-3.0-or-later, Maurizio Napolitano) | 2.5.2 (`d9e457ee`) | Positional-fault constraint pairs (FIVB rule 7.4, 2025-2028) | `src/core/schemes/faults.ts` | Rewritten on plain coordinates; its VBRotations-derived coordinates are NOT used |
| OpenVolleyScout (same) | 9afb5997 | Demo squads: team names, jersey numbers, roles and first-set lineup of the demo match Melodic Spikers - Hollywood Blockers (`docs/melodicspikers_hollywoodblockers.dvw`) | `src/core/team/demo.ts` | Only these fields; roles renamed; fixed ids. The player names are the playful names of that demo file: demo data, not real players |
| OpenVolleyScout (same) | 9afb5997 | Probability engine of a rally and of a set, expected visits of the 12 phases (`model/engine.ts`) and its tests; the shrinkage and reliability rules of `model/profile.ts` (`shrunkRate`, `reliabilityOf`) | `src/core/stats/engine.ts`, `engine.test.ts`, `profile.ts` | engine.ts unchanged except non-null assertions for stricter TypeScript and the import of the rotation types; the 15 OVS tests pass unchanged. The profile is rebuilt from rally counts (no match events) |
| OpenVolleyScout (same) | dbba7efd | Colours of the evaluation scale (`EVALUATION_SCALE_COLORS` and the grayscale palette in `src/domain/touch/evaluation-scale.ts`, the same as VolleyReport) | `src/render/wheel/palette.ts` (`edge`) | Only the hex values, five of the six (the third, yellow-green, is left out); used for the five steps of the phases estimated from the data, always with a sign (++ + = - --). The text uses darker inks written for MatchUp |
| VolleyReportXLS (AGPL-3.0-or-later, Maurizio Napolitano) | 0.27.1 | Release architecture: version check, REUSE layout, CI | `scripts/check-version.mjs`, `REUSE.toml`, `.github/workflows/ci.yml` | Crate name, paths; new bump and licence scripts |

The Phase 3 tactical engine (`src/core/tactics`) is written for MatchUp. It follows the idea of the OpenVolleyScout constraints (`model/constraints.ts`, same author): each request measured on its own, never merged into one score, with a Pareto set; no code was copied. The statistical engine was ported in Phase 4 (see the table). Each port is listed here when it is made.

## Not yet used, to be checked before use

- **RotazioniVolley** (AGPL-3.0-or-later since 2.3.0): its reception coordinates derive from **VBRotations** by Andy Edwards (https://github.com/monkeysppp/VBRotations, Apache-2.0). The standard schemes of MatchUp come through the OpenVolleyScout defaults, which the maintainer took from RotazioniVolley: the reception positions therefore keep the attribution to Andy Edwards and the Apache-2.0 terms (compatible with AGPL-3.0-or-later; licence text in `LICENSES/Apache-2.0.txt`). The position-fault constraints of RotazioniVolley are listed above; since the change after 0.5.0 they are no longer shown in the app and remain only as a check of the standard schemes in the tests.

## Dependencies

React, idb, pdf-lib (MIT), Tauri (MIT or Apache-2.0), Vite, Vitest, TypeScript and others, each under its own licence. `npm run check:licenses` fails on any npm licence that is not compatible with AGPL-3.0-or-later, and `npm run check:licenses:cargo` does the same for the Rust crates of the native app (run by CI in the `tauri` job).

## Graphics

The paper board in `raw_data/` is the author's own artwork (proposed CC BY 4.0) and inspired the printable board.

## PayPal logo

`src/assets/paypal.svg` is the PayPal wordmark from the Tabler payment icons (https://github.com/tabler/tabler-payments, MIT, copyright 2024 Paweł Kuna), copied from VolleyReportXLS (same author) with no changes; the licence text is in `LICENSES/MIT.txt`. PayPal is a trademark of PayPal, Inc.: the MIT licence covers the drawing, not the mark.

## Donations

The voluntary donation link is the same as in the author's other projects.

## Logo and icons

The MatchUp logo, the compact icon and the Android icon are original graphics of the author (Maurizio Napolitano, CC-BY-4.0). Sources in `raw_data/`; the adopted copies are in `public/` (logo, dark logo, favicon, PWA icons) and `src-tauri/icons/` (generated with `tauri icon` from `src-tauri/app-icon.png`). The favicon is a simplified drawing of the same symbol (the court is left out so it stays legible at 32 px); the dark logo only changes the colours of the wordmark and the court outline. The wordmark is drawn as paths, so no font file is distributed. The maintainer confirmed on 2026-12-22 that the licence of the typeface it was drawn from allows this use; the name of the typeface is not recorded.

## Scoresheet reader (copied from analisirefertogara)

`src/vendor/referto/` is the scoresheet (referto di gara) parser of analisirefertogara (https://github.com/napo/analisirefertogara, same author, AGPL-3.0-or-later), tag `v0.44`, files listed in `scripts/sync-referto.mjs` (`pdf.js`, `pdf-parser.js`, `newbit-print.js` with its glyph data, `rally-state.js` and the few files they use). They are copied by the script and never edited here; the type declarations (`*.d.ts`) are written by hand. Not copied: the OCR for scoresheets printed as images (`tbt-ocr.js`, which needs tesseract.js and its language models): a stub written by the script takes its place and throws. `src/import/referto/rotations.ts` is MatchUp's own adapter; the test data (`src/import/referto/fixtures/`) is the output of the parser for the demo scoresheet of analisirefertogara with the names of the players replaced by their numbers.

`public/standard_fonts/` holds the standard fonts that pdf.js reads, as shipped by analisirefertogara: the Foxit fonts (copyright 2014 PDFium Authors, BSD-3-Clause, `LICENSES/BSD-3-Clause.txt`) and the Liberation fonts (Red Hat and others, GNU GPL v2 with the font exceptions of their licence agreement, text in `LICENSES/LicenseRef-Liberation-Fonts-1.txt`). They are separate data files, not linked into MatchUp's code. Checked on 2026-12-22: the Liberation fonts here are the 1.x series (GNU GPL v2 with the font exceptions, `public/standard_fonts/LICENSE_LIBERATION`). They are shipped unmodified, next to the app and not combined with its code: for the GPL this is mere aggregation, so it does not touch the licence of MatchUp and it is allowed. What the GPL asks is kept: the licence text travels with the files (`LICENSE_LIBERATION` and `LICENSES/LicenseRef-Liberation-Fonts-1.txt`), and the corresponding source is the upstream Liberation Fonts 1.x release (https://github.com/liberationfonts/liberation-fonts), unchanged. The name "Liberation" is a trademark of Red Hat: the files are not renamed or modified, so the trademark clause does not apply. For the demo scoresheet the reading is identical without the fonts (checked), but other scoresheets may rely on them.

Dependency added: `pdfjs-dist` (Apache-2.0, Mozilla), loaded only when a PDF is opened; the licence text is in `LICENSES/Apache-2.0.txt`.

## Tiebreak Tech reader (copied from OpenVolleyScout)

`src/import/tiebreak/parser.ts` is the Tiebreak Tech (.db, SQLite) reader of OpenVolleyScout (https://github.com/napo/openvolleyscout, same author, AGPL-3.0-or-later), commit `9afb5997`, file `src/features/import/parser/tiebreak-parser.ts`. Changes: imports point to `../datavolley` (the shared types copied above); the SQLite engine is bundled with the app (the `sql.js` WebAssembly file, loaded lazily) instead of being fetched from the site root; non-null assertions added for MatchUp's stricter `noUncheckedIndexedAccess`. Behaviour is not changed. `src/import/tiebreak/rotations.ts` is MatchUp's own adapter. Dependencies added: `sql.js` (MIT) and `pdfjs-dist` (Apache-2.0, for the scoresheet import still to come); `npm run check:licenses` accepts both. The tests use `src/import/tiebreak/synthetic-db.ts`, a tiny invented database (Aurora Volley and Boreal Club): no real Tiebreak Tech file is in this repository.

## Data Volley parser (copied from OpenVolleyScout)

`src/import/datavolley/` contains the Data Volley (.dvw) reader of OpenVolleyScout (https://github.com/napo/openvolleyscout, same author, AGPL-3.0-or-later), commit `9afb5997`, files `src/features/import/parser/datavolley-parser.ts` (as `parser.ts`), `types.ts` and `static-rotation-repair.ts`, plus the few shared types of `src/domain/common/enums.ts` and `src/features/import/diagnostics/types.ts` (as `common.ts`). Changes: imports point to `./common`; the FIPAV scoresheet field is removed from the match type; non-null assertions added for MatchUp's stricter `noUncheckedIndexedAccess`. The reading logic is unchanged. `rotations.ts` is new: it turns the parsed rows into the `matchup-rotations` counts. The demo file in `fixtures/` (Hollywood Blockers against Melodic Spikers, fictitious teams) is the one distributed with OpenVolleyScout.

## Cloud sync (copied from VolleyReportXLS)

`src/sync/` comes from VolleyReportXLS (https://github.com/napo/volleyreportxls, same author, AGPL-3.0-or-later), commit `9f16211`, folder `src/sync`: sign-in (`auth*.ts`), providers (`provider*.ts`, `drive.ts`, `dropbox.ts`, `onedrive.ts`), `storage.ts`, `platform.ts`, `engine.ts`, `controller.ts`. Changes: storage keys, folder and file names, the popup channel and the Drive app property say MatchUp; the engine and controller read and write MatchUp's IndexedDB through the new `local.ts`; `merge.ts` and `file.ts` are rewritten for MatchUp's records (teams, lineups, schemes, matches, settings, deletions). From the same commit: `src-tauri/src/oauth.rs` (loopback sign-in on desktop, pages say MatchUp), `src-tauri/plugins/google-auth` (Android sign-in, namespace changed to `io.github.napo.volleymatchup.googleauth`), `src-tauri/capabilities/{google-drive,dropbox,onedrive}.json` and `public/oauth-callback.html` (title and channel changed). Dependency added: `@tauri-apps/plugin-http` and `tauri-plugin-http` (MIT or Apache-2.0).
