// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { PlayingSystem } from '../core/team/team';
import { useApp } from './app-state';
import { sidesOf, useRoster } from './roster-state';

/** The playing system of the two sides of the match: the lineup's, else the team's, else 5-1. */
export function useMatchSystems(): { own: PlayingSystem; opp: PlayingSystem; ownName: string; oppName: string } {
  const roster = useRoster();
  const { own, opp } = sidesOf(roster, null, 1);
  return {
    own: own.lineup?.system ?? own.team?.system ?? '5-1',
    opp: opp.lineup?.system ?? opp.team?.system ?? '5-1',
    ownName: own.team?.name ?? '',
    oppName: opp.team?.name ?? '',
  };
}

/**
 * Shown wherever ATT2/ATT3 are shown or used to decide, when a team of the match plays with two setters: in a 4-2 the counts are
 * always ATT2, in a 6-2 always ATT3, not the 5-1 alternation. It says how the number was computed, never that it is good or bad.
 * `systems` replaces the ones of the match, where they are chosen on the spot (the printable board).
 */
export function SystemNote({ systems }: { systems?: { own: PlayingSystem; opp: PlayingSystem } } = {}) {
  const { t } = useApp();
  const s = { ...useMatchSystems(), ...systems };
  const notes = (['4-2', '6-2'] as const).map((system) => ({
    system,
    names: [s.own === system ? s.ownName || t('courtOwnName') : null, s.opp === system ? s.oppName || t('courtOppName') : null].filter((x): x is string => x !== null),
  })).filter((n) => n.names.length > 0);
  if (notes.length === 0) return null;
  return <>{notes.map((n) => <p key={n.system} className="muted" role="note" data-system-note={n.system}>{t(`systemNoteTeams.${n.system}`, { names: n.names.join(', ') })}</p>)}</>;
}
