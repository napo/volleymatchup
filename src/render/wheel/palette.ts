// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Colours of the wheel. The colour of an S slice identifies the ROTATION; it never carries the
// tactical meaning (that is in the text: B/R, the setter position, ATT2/ATT3).

import type { EdgeTone } from '../../core/stats/profile';

export type PaletteName = 'neutral' | 'classic' | 'mono';

export interface WheelPalette {
  /** Fill of the S slice of each rotation index (0 = P1 ... 5 = P2). R slices are always `receive`. */
  rotation: readonly [string, string, string, string, string, string];
  receive: string;
  ink: string;
  /** Strength of the tints of the starting and of the chosen phase, under the labels. */
  markAlpha: { start: number; selected: number };
  muted: string;
  line: string;
  accent: string;
  /** Outline and tint of the phase chosen by the user, and outline of the starting phase: never the colour of a rotation. */
  selected: string;
  start: string;
  paper: string;
  /** Evaluation colours of the marks drawn from the coach's requests (never the colour of a rotation or of a structure): the situation asked for / the one to avoid. A symbol always goes with them. */
  good: string;
  bad: string;
  /** Fill of a phase read from the data, five steps from strong advantage to strong disadvantage for my team. The family of the
   *  evaluation scale of OpenVolleyScout (green for good, red for bad), moved to the Okabe-Ito bluish green and vermilion and
   *  desaturated, so that the steps stay apart with protanopia, deuteranopia and tritanopia (measured in palette.test.ts, table in
   *  docs/colors.md). A sign (++ + = - --) always goes with them. */
  edge: Record<EdgeTone, string>;
  /** Text of the same steps on white: darker, since the light fills cannot be read as text. */
  edgeInk: Record<EdgeTone, string>;
}

const BASE = { markAlpha: { start: 0.28, selected: 0.2 }, receive: '#FFFFFF', ink: '#19242c', muted: '#4b5a65', line: '#163b59', accent: '#163b59', selected: '#D9730D', start: '#1E8E3E', paper: '#FFFFFF', good: '#0B6F69', bad: '#B23B08', edge: { strongAdvantage: '#009E73', advantage: '#A6DCC8', even: '#F2EDC4', disadvantage: '#F5B98A', strongDisadvantage: '#D55E00' },
  edgeInk: { strongAdvantage: '#00664b', advantage: '#2f6b2f', even: '#5c5c00', disadvantage: '#9a3f00', strongDisadvantage: '#a40000' } } as const;

export const PALETTES: Record<PaletteName, WheelPalette> = {
  // Default. Colours that only say WHICH rotation it is. They avoid the hues kept for the evaluation
  // of a matchup (favourable: teal-green, unfavourable: orange-red, see docs/colors.md), so that when
  // those are painted on the wheel (from data or from the coach's requests) they cannot be mistaken
  // for a rotation colour. Blue, violet, yellow, sand and grey differ in lightness as well as hue.
  neutral: { ...BASE, rotation: ['#BFDDF5', '#A3B8EC', '#D3C1EE', '#F2E7A6', '#CFCFCF', '#E3D0B4'] },
  // The pastel colours of the author's paper board (they include reds and greens).
  classic: { ...BASE, rotation: ['#F3A5A6', '#AFC9F2', '#D6B9EE', '#A7D3BF', '#F8D38B', '#C4DDA0'] },
  // Steps of grey for black and white printing.
  mono: { ...BASE, markAlpha: { start: 0.1, selected: 0.08 }, selected: '#000000', start: '#555555', good: '#000000', bad: '#000000', edge: { strongAdvantage: '#ffffff', advantage: '#e0e0e0', even: '#c0c0c0', disadvantage: '#9a9a9a', strongDisadvantage: '#6e6e6e' }, edgeInk: { strongAdvantage: '#000000', advantage: '#000000', even: '#444444', disadvantage: '#000000', strongDisadvantage: '#000000' }, rotation: ['#F0F0F0', '#E2E2E2', '#D3D3D3', '#C4C4C4', '#B5B5B5', '#A6A6A6'] },
};
