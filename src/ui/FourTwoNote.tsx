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
 * Shown wherever ATT2/ATT3 are shown or used to decide, when a team of the match plays 4-2: its counts follow the 4-2 (always
 * two front-row attackers), not the 5-1. It says how the number was computed, never that it is good or bad.
 */
export function FourTwoNote() {
  const { t } = useApp();
  const s = useMatchSystems();
  const names = [s.own === '4-2' ? s.ownName || t('courtOwnName') : null, s.opp === '4-2' ? s.oppName || t('courtOppName') : null].filter((x): x is string => x !== null);
  if (names.length === 0) return null;
  return <p className="muted" role="note" data-system-note="4-2">{t('systemNote42', { names: names.join(', ') })}</p>;
}
