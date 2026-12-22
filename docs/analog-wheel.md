<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
SPDX-License-Identifier: CC-BY-4.0
-->

# Analog wheel: "Build your own MatchUp board"

## One drawing source

Everything that is drawn comes from one definition, so the app, the SVG and the PDF cannot drift apart:

- `src/render/wheel/geometry.ts`: the 12 slices (S1 R1 S6 R6 S5 R5 S4 R4 S3 R3 S2 R2, clockwise), their rotation, ATT2/ATT3, and how the inner hexagon sits on the outer one (`alignmentOf`).
- `src/render/wheel/scene.ts`: `hexagonNode`, used by the interactive wheel, the printable pages and the mini wheels of the instructions.
- `src/render/print/board.ts`: print options (cut line, centre mark, 50 mm scale bar, legend, instructions) on top of the same hexagons.
- `src/render/scene.ts`: a Scene of vector primitives in millimetres. Two back ends: `svg.ts` (editable SVG: real `<text>`, named groups also readable by Inkscape) and `src/pdf/pdf.ts` (vector PDF, pdf-lib). Nothing is rasterized.

Changing the drawing changes the app, the SVG and the PDF together. Tests check that the slices, the codes and the structures of the printed hexagons are those of the wheel on screen, and that the pairs of the wheel coincide with the phases of the engine for all 72 starts.

## The output

Two A4 pages, generated locally (no server):

1. Outer hexagon (opposing team): cut line, centre to punch, legend (S/R, setter position, ATT2/ATT3), print note, 50 mm bar to check the scale.
2. Inner hexagon (own team), materials (two A4 sheets, cardboard, glue, scissors or cutter, 15-20 mm paper fastener shown closed and with the tabs open) and eight numbered steps with simple vector drawings: print at 100%, glue on cardboard, cut, punch, stack, insert the fastener, open the tabs without squeezing, check that the disc turns freely.

Colour, colour-blind and black and white versions (the latter uses only black and greys). Italian and English.

## How the wheel is read

The inner hexagon is turned 60 degrees at a time. When the two are lined up, each slot pairs an S with an R: all twelve pairs are the twelve phases of the set, in play order from the start slot. With our S1 over their R1 (we serve, both in P1), the next slice pairs our R1 with their S6, and so on: P1 is never simply paired with P1.

## Generating the files

```sh
npm run wheel:pdf -- dist-assets [it|en]
```

writes `matchup-board-<lang>.pdf`, `matchup-board-<lang>-bw.pdf` and the SVG of both hexagons and of the assembled wheel. The CI builds them on every push; the release workflow (`.github/workflows/build-apps.yml`) builds them again and attaches them to the GitHub Release. In the app the same files are made in the "Build it" section ("Fai da te" in Italian).

## Limits

- The PDF uses the standard Helvetica of the PDF format (no embedded fonts). Characters outside Latin-1 are replaced.
- The scale bar must be measured on the printed sheet: the app cannot know the printer settings.
- The SVG uses a generic sans-serif font stack; text is not converted to paths so it stays editable.

## Courts of the 12 phases (bench booklet)

"Build it" > "The courts of the 12 phases" makes a PDF of the courts of the phases of the wheel start chosen on the wheel, with the teams and lineups chosen in Teams and Lineups (only the roles when none is chosen). Each phase has its title (who serves and who receives, and where the two setters are) and two courts: serve and reception, attack and defence. They are the courts of the screen (`buildCourt`), placed by `src/render/print/court-sheets.ts` and `court-booklet.ts`; there is no second drawing.

Formats: **booklet** (default): 16 A5 pages (cover with the wheel, keys, 12 phases, notes, padded) imposed on 8 A4 landscape sides as a saddle-stitched booklet: print double sided flipping on the short edge, at 100%, fold the sheets together and staple the fold; **A4 portrait** (4 phases a page); **A4 landscape** (2 a page); **booklet in reading order** (A5 pages one after the other). Black and white printing of the courts is not offered yet.
