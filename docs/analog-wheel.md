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

writes `matchup-board-<lang>.pdf`, `matchup-board-<lang>-bw.pdf` and the SVG of both hexagons and of the assembled wheel. The CI builds them on every push; the release workflow (Phase 6) will attach them to the GitHub Release.

## Limits

- The PDF uses the standard Helvetica of the PDF format (no embedded fonts). Characters outside Latin-1 are replaced.
- The scale bar must be measured on the printed sheet: the app cannot know the printer settings.
- The SVG uses a generic sans-serif font stack; text is not converted to paths so it stays editable.
