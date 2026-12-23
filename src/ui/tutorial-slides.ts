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
  | { kind: 'sections'; sections: readonly Section[] }
  /** The wheel coloured with what the demo file really observed, turning through the starts of my team. */
  | { kind: 'dataWheel' }
  /** The six starts of my team ranked by the estimate from the demo file. */
  | { kind: 'dataLadder' }
  /** The court of the phase, as it sits next to the wheel: it follows the phases one after the other. */
  | { kind: 'court' }
  /** The printable board, as it comes out of "Build it", with its download. */
  | { kind: 'board' };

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
  { id: 'court', title: 'tut.court.title', text: 'tut.court.text', visual: { kind: 'court' } },
  { id: 'att', title: 'tut.att.title', text: 'tut.att.text', visual: { kind: 'wheel', motion: 'none' } },
  { id: 'teams', title: 'tut.teams.title', text: 'tut.teams.text', visual: { kind: 'sections', sections: ['teams', 'lineups'] } },
  { id: 'data', title: 'tut.data.title', text: 'tut.data.text', visual: { kind: 'sections', sections: ['stats'] } },
  { id: 'dataWheel', title: 'tut.dataWheel.title', text: 'tut.dataWheel.text', visual: { kind: 'dataWheel' } },
  { id: 'dataLadder', title: 'tut.dataLadder.title', text: 'tut.dataLadder.text', visual: { kind: 'dataLadder' } },
  { id: 'tactics', title: 'tut.tactics.title', text: 'tut.tactics.text', visual: { kind: 'wheel', motion: 'marks' } },
  { id: 'diy', title: 'tut.diy.title', text: 'tut.diy.text', visual: { kind: 'board' } },
  { id: 'print', title: 'tut.print.title', text: 'tut.print.text', visual: { kind: 'sections', sections: ['print', 'history'] } },
  { id: 'credit', title: 'tut.credit.title', text: 'tut.credit.text', visual: { kind: 'wheel', motion: 'none' } },
];

/** The requests shown on the tactics slide: one asked for on phase 1, one to avoid on phase 4. An example, never data. */
export const EXAMPLE_MARKS: ReadonlyArray<{ want: number; avoid: number }> = Array.from({ length: 12 }, (_, i) => ({ want: i === 0 ? 1 : 0, avoid: i === 3 ? 1 : 0 }));
