<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
SPDX-License-Identifier: CC-BY-4.0
-->

# Colours

Three kinds of colour carry three different meanings and must never be mixed. Colour is never the only carrier of information: the text (S/R, setter position, ATT2/ATT3, numbers, the signs ++ + = - --, the symbols ✓ and !) always says the same thing.

| Kind | What it says | Where | Default |
|---|---|---|---|
| Rotation identity | WHICH rotation (P1..P6) | S slices of the wheel and of the printed board | Neutral set: blue, indigo, violet, yellow, sand, grey (light tints, different in lightness as well as hue) |
| Structure | ATT2 or ATT3 | Two small squares (light blue / light rose) before each combination in the structure counts, and the ATT text | Very light tints; the word ATT2 / ATT3 is the information. No meaning of good or bad |
| Evaluation | Favourable or unfavourable, from the data or from the coach's requests | Data: each phase of the wheel is painted with the estimate for my team against the opponent, on a five-step scale of the same family as OpenVolleyScout's evaluations (`edge` in `src/render/wheel/palette.ts`), moved to the Okabe-Ito bluish green and vermilion and desaturated: ++ strong advantage (bluish green), + advantage (light bluish green), = even (pale cream), - disadvantage (light orange), -- strong disadvantage (vermilion), with the sign (`EDGE_SIGN` in `src/core/stats/profile.ts`) and the estimated share of rallies won written next to the phase number. A phase with fewer than 8 rallies has a dashed outline and stops at + or -. Requests: ✓ in teal, ! in orange-red (see below) | Not shown until there is data for both teams or a request to show |

## Why the default rotation colours are neutral

With the data of both teams the wheel is painted with the evaluation colours. If the rotations were already red and green, the two meanings would collide. So the default rotation palette avoids the green, orange and red hues of the evaluation scale (its yellow is close to the pale yellow of "even": the sign = says it). The original pastel colours of the paper board (which include red and green) stay available as the "classic" palette, and a grey one for black and white printing.

## Measured (2026-12-22)

Every palette is measured by `src/render/wheel/color-check.ts`: colour-vision deficiency simulated with the matrices of Machado, Oliveira and Fernandes (2009, severity 1.0, in linear RGB), distance between colours as CIE76 in CIELAB (about 2 is barely visible, above 10 clearly different), text contrast as the WCAG 2 ratio of the ink on the colour (for the evaluation scale, on the tint as drawn: 45% over white and over every rotation colour). `npm run check:colors` prints the table; `src/render/wheel/palette.test.ts` fails if a change breaks the thresholds.

The columns Normal to Tritanopia give the smallest distance between any two colours of the set, as seen with that vision.

| Palette | Set | Normal | Protanopia | Deuteranopia | Tritanopia | Lowest text contrast |
|---|---|---|---|---|---|---|
| neutral | Evaluation scale | 25.1 | 15.7 | 18.2 | 29.0 | 5.6 |
| neutral | Rotations + receive | 14.4 | 7.6 | 6.0 | 6.0 | 8.0 |
| classic | Evaluation scale | 25.1 | 15.7 | 18.2 | 29.0 | 5.7 |
| classic | Rotations + receive | 19.8 | 4.0 | 2.6 | 6.0 | 8.1 |
| mono | Evaluation scale | 10.8 | 10.8 | 10.8 | 10.8 | 4.8 |
| mono | Rotations + receive | 4.9 | 4.9 | 4.9 | 4.9 | 6.5 |

What it means:

- **Evaluation scale**: the five steps stay at least 15 apart with every kind of colour vision, and the text on a tinted phase keeps at least 4.5:1. The earlier pure green and red (`#00ff00`, `#ff0000`) were closer with protanopia (11.6) and the text on red was 3.9:1; they were replaced.
- **Neutral rotation palette** (default): clearly different with normal vision (14.4); with a deficiency two rotations come close (6.0), so the rotation is always written in the slice (B1, R3...) and the palette never carries a meaning on its own. This is the palette suitable for colour-blind users.
- **Classic palette** (the colours of the paper board): with deuteranopia two rotations look almost the same (2.6). It is offered for its familiarity, **not** as a colour-blind palette, and the interface says so.
- **Black and white**: the grey steps of the evaluation are about 11 apart; they were lightened (the darkest was black) so that the text on a tinted phase stays at 4.8:1. The signs ++ + = - -- carry the meaning on paper.

## Semantic rules

- ATT2 and ATT3 never get a positive or negative colour by themselves.
- What the coach asked for is shown on the wheel next to the number of each phase with a symbol and a number (✓ = a favoured situation is present, ! = one to avoid is present), then with the evaluation colour: teal for the first, orange-red for the second. The same symbols and words are in the strip of the 12 phases and in the list of the court. The colour is never the only carrier.
- Dark theme: the wheel and the printed pages keep their own white paper; UI chrome follows the theme.

## Brand colours of the interface

The interface takes its colours from the logo: navy `#163B59` (buttons, active tabs, wheel and court lines, our team on the court), teal `#087F76` (focus ring and the strip on top of the header; `#5FD0C5` in the dark theme) and orange `#F2B36F` (selected rows, warm court floor, the opponent's tokens in a darker orange). Backgrounds and borders are tinted with the navy. These are interface colours: they do not replace the three kinds above. The brand teal and orange are never used to say favourable or unfavourable, and every meaning is also written in text or symbols. The high-contrast theme is unchanged.
