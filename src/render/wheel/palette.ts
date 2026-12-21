// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Colours of the wheel. The colour of an S slice identifies the ROTATION; it never carries the
// tactical meaning (that is in the text: B/R, the setter position, ATT2/ATT3).

export type PaletteName = 'neutral' | 'classic' | 'mono';

export interface WheelPalette {
  /** Fill of the S slice of each rotation index (0 = P1 ... 5 = P2). R slices are always `receive`. */
  rotation: readonly [string, string, string, string, string, string];
  receive: string;
  ink: string;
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
  /** Colours of a phase read from the data (advantage, even, disadvantage for my team): the outcome colours of the OpenVolleyScout
   *  matchup board (MATCHUP_OUTCOME_STYLES, svg-common.ts, commit c9a165e8). A sign (+ = -) always goes with them. */
  edge: { advantage: string; even: string; disadvantage: string };
}

const BASE = { receive: '#FFFFFF', ink: '#19242c', muted: '#4b5a65', line: '#163b59', accent: '#163b59', selected: '#D9730D', start: '#1E8E3E', paper: '#FFFFFF', good: '#0B6F69', bad: '#B23B08', edge: { advantage: '#00664b', even: '#475569', disadvantage: '#9a3f00' } } as const;

export const PALETTES: Record<PaletteName, WheelPalette> = {
  // Default. Colours that only say WHICH rotation it is. They avoid the hues kept for the evaluation
  // of a matchup (favourable: teal-green, unfavourable: orange-red, see docs/colors.md), so that when
  // those are painted on the wheel (from data or from the coach's requests) they cannot be mistaken
  // for a rotation colour. Blue, violet, yellow, sand and grey differ in lightness as well as hue.
  neutral: { ...BASE, rotation: ['#BFDDF5', '#A3B8EC', '#D3C1EE', '#F2E7A6', '#CFCFCF', '#E3D0B4'] },
  // The pastel colours of the author's paper board (they include reds and greens).
  classic: { ...BASE, rotation: ['#F3A5A6', '#AFC9F2', '#D6B9EE', '#A7D3BF', '#F8D38B', '#C4DDA0'] },
  // Steps of grey for black and white printing.
  mono: { ...BASE, selected: '#000000', start: '#555555', good: '#000000', bad: '#000000', edge: { advantage: '#000000', even: '#888888', disadvantage: '#444444' }, rotation: ['#F0F0F0', '#E2E2E2', '#D3D3D3', '#C4C4C4', '#B5B5B5', '#A6A6A6'] },
};
