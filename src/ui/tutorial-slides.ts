// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { MatchupStart } from '../core/clash/phases';
import type { MessageKey } from '../i18n/messages';
import type { Section } from './nav';

/**
 * What a slide shows next to its text. The wheel is the real one, built by `src/render` like everywhere else:
 * the tutorial never keeps a picture of it.
 * - focus: the two hexagons are lit in turn, the inner one (my team) and the outer one (the opponent);
 * - turn: the inner hexagon turns one step at a time, as when the coach drags it;
 * - phases: the phases are outlined one after the other, in the order of play;
 * - marks: the signs of the coach's requests on the rim (an example, not data).
 */
export type WheelMotion = 'none' | 'focus' | 'turn' | 'phases' | 'marks';

export type TutorialVisual =
  | { kind: 'wheel'; motion: WheelMotion; codeOnly?: boolean; start?: MatchupStart }
  | { kind: 'sections'; sections: readonly Section[] };

export interface TutorialSlide {
  id: string;
  title: MessageKey;
  text: MessageKey;
  visual: TutorialVisual;
}

export const TUTORIAL_SLIDES: readonly TutorialSlide[] = [
  { id: 'welcome', title: 'tut.welcome.title', text: 'tut.welcome.text', visual: { kind: 'wheel', motion: 'none' } },
  { id: 'hexagons', title: 'tut.hexagons.title', text: 'tut.hexagons.text', visual: { kind: 'wheel', motion: 'focus' } },
  { id: 'slices', title: 'tut.slices.title', text: 'tut.slices.text', visual: { kind: 'wheel', motion: 'none', codeOnly: true } },
  { id: 'turn', title: 'tut.turn.title', text: 'tut.turn.text', visual: { kind: 'wheel', motion: 'turn' } },
  { id: 'phases', title: 'tut.phases.title', text: 'tut.phases.text', visual: { kind: 'wheel', motion: 'phases' } },
  { id: 'att', title: 'tut.att.title', text: 'tut.att.text', visual: { kind: 'wheel', motion: 'none' } },
  { id: 'teams', title: 'tut.teams.title', text: 'tut.teams.text', visual: { kind: 'sections', sections: ['teams', 'lineups'] } },
  { id: 'data', title: 'tut.data.title', text: 'tut.data.text', visual: { kind: 'sections', sections: ['stats'] } },
  { id: 'tactics', title: 'tut.tactics.title', text: 'tut.tactics.text', visual: { kind: 'wheel', motion: 'marks' } },
  { id: 'print', title: 'tut.print.title', text: 'tut.print.text', visual: { kind: 'sections', sections: ['print', 'history'] } },
  { id: 'credit', title: 'tut.credit.title', text: 'tut.credit.text', visual: { kind: 'wheel', motion: 'none' } },
];

/** The requests shown on the tactics slide: one asked for on phase 1, one to avoid on phase 4. An example, never data. */
export const EXAMPLE_MARKS: ReadonlyArray<{ want: number; avoid: number }> = Array.from({ length: 12 }, (_, i) => ({ want: i === 0 ? 1 : 0, avoid: i === 3 ? 1 : 0 }));
