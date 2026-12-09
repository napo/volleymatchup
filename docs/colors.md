<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
SPDX-License-Identifier: CC-BY-4.0
-->

# Colours

Four kinds of colour carry four different meanings and must never be mixed. Colour is never the only carrier of information: the text (S/R, setter position, ATT2/ATT3, numbers, words such as "favourable") always says the same thing.

| Kind | What it says | Where | Default |
|---|---|---|---|
| Rotation identity | WHICH rotation (P1..P6) | S slices of the wheel and of the printed board | Neutral set: blue, indigo, violet, yellow, sand, grey (light tints, different in lightness as well as hue) |
| Structure | ATT2 or ATT3 | Two small squares (light blue / light rose) before each combination in the structure counts, and the ATT text | Very light tints; the word ATT2 / ATT3 is the information. No meaning of good or bad |
| Frequency | How often a matchup is expected | Net matchup matrix (Phase 2-3), intensity of one hue | One hue, darker = more often; the number is printed in the cell |
| Evaluation | Favourable or unfavourable, from data or from the coach's requests | Overlay on the wheel and the table (Phase 3-4), as in OpenVolleyScout's evaluation scale (teal for favourable, orange for unfavourable, in 3 steps; low reliability is pale and dashed) | Not shown until there is data or a request to show |

## Why the default rotation colours are neutral

When a best matchup is found, the wheel will be painted with the evaluation colours. If the rotations were already red and green, the two meanings would collide. So the default rotation palette avoids the hues of the evaluation scale (teal-green and orange-red). The original pastel colours of the paper board (which include red and green) stay available as the "classic" palette, and a grey one for black and white printing.

The neutral palette was chosen by hue and lightness; it has not yet been checked with a colour-vision-deficiency simulator or a contrast tool. Doing so is part of the accessibility pass of Phase 6.

## Semantic rules

- ATT2 and ATT3 never get a positive or negative colour by themselves.
- What the coach asked for is shown on the wheel next to the number of each phase with a symbol and a number (✓ = a favoured situation is present, ! = one to avoid is present), then with the evaluation colour: teal for the first, orange-red for the second. The same symbols and words are in the strip of the 12 phases and in the list of the court. The colour is never the only carrier.
- Dark theme: the wheel and the printed pages keep their own white paper; UI chrome follows the theme.

## Brand colours of the interface

The interface takes its colours from the logo: navy `#163B59` (buttons, active tabs, wheel and court lines, our team on the court), teal `#087F76` (focus ring and the strip on top of the header; `#5FD0C5` in the dark theme) and orange `#F2B36F` (selected rows, warm court floor, the opponent's tokens in a darker orange). Backgrounds and borders are tinted with the navy. These are interface colours: they do not replace the four kinds above. The brand teal and orange are never used to say favourable or unfavourable, and every meaning is also written in text or symbols. The high-contrast theme is unchanged.
