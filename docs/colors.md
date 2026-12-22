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
| Evaluation | Favourable or unfavourable, from the data or from the coach's requests | Data: each phase of the wheel is painted with the estimate for my team against the opponent, on the five-step scale of OpenVolleyScout's evaluations (`edge` in `src/render/wheel/palette.ts`): ++ strong advantage (green), + advantage (light green), = even (pale yellow), - disadvantage (orange), -- strong disadvantage (red), with the sign (`EDGE_SIGN` in `src/core/stats/profile.ts`) and the estimated share of rallies won written next to the phase number. A phase with fewer than 8 rallies has a dashed outline and stops at + or -. Requests: ✓ in teal, ! in orange-red (see below) | Not shown until there is data for both teams or a request to show |

## Why the default rotation colours are neutral

With the data of both teams the wheel is painted with the evaluation colours. If the rotations were already red and green, the two meanings would collide. So the default rotation palette avoids the green, orange and red hues of the evaluation scale (its yellow is close to the pale yellow of "even": the sign = says it). The original pastel colours of the paper board (which include red and green) stay available as the "classic" palette, and a grey one for black and white printing.

The neutral palette was chosen by hue and lightness; it has not yet been checked with a colour-vision-deficiency simulator or a contrast tool. Doing so is part of the accessibility pass of Phase 6.

## Semantic rules

- ATT2 and ATT3 never get a positive or negative colour by themselves.
- What the coach asked for is shown on the wheel next to the number of each phase with a symbol and a number (✓ = a favoured situation is present, ! = one to avoid is present), then with the evaluation colour: teal for the first, orange-red for the second. The same symbols and words are in the strip of the 12 phases and in the list of the court. The colour is never the only carrier.
- Dark theme: the wheel and the printed pages keep their own white paper; UI chrome follows the theme.

## Brand colours of the interface

The interface takes its colours from the logo: navy `#163B59` (buttons, active tabs, wheel and court lines, our team on the court), teal `#087F76` (focus ring and the strip on top of the header; `#5FD0C5` in the dark theme) and orange `#F2B36F` (selected rows, warm court floor, the opponent's tokens in a darker orange). Backgrounds and borders are tinted with the navy. These are interface colours: they do not replace the three kinds above. The brand teal and orange are never used to say favourable or unfavourable, and every meaning is also written in text or symbols. The high-contrast theme is unchanged.
