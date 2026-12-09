// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Demonstration squads: Hollywood Blockers (ours) against Melodic Spikers (the opponent).
//
// Provenance: the demo match of OpenVolleyScout (github.com/napo/openvolleyscout,
// docs/melodicspikers_hollywoodblockers.dvw, same author, AGPL-3.0-or-later). Taken from it: team
// names, jersey numbers, roles and the starting lineup of the first set. The players' names are the
// playful names of that demo file; they are demo data, not real players, and the squads are clearly
// marked as demo. Changes: roles renamed to MatchUp ones (the outside hitters and the middle
// blockers are numbered 1 and 2), ids made fixed so that loading the demo twice does not duplicate it.

import type { Role } from '../roles';
import type { Lineup, Team } from './team';

type Row = readonly [jersey: number, surname: string, role: 'S' | 'O' | 'OH' | 'MB' | 'L', startPosition: number | null];

/** Hollywood Blockers: the visiting team of the demo match. Starting positions of set 1: 1 setter, 2 OH, 3 MB, 4 opposite, 5 OH, 6 MB. */
const BLOCKERS: readonly Row[] = [
  [4, 'De Angelis', 'OH', 2], [5, 'Porcaroli', 'L', null], [6, 'Pagani', 'OH', null], [7, 'Martino', 'OH', null],
  [10, 'Fogliati', 'S', 1], [11, 'Giovinazzo', 'L', null], [12, 'Scarano', 'OH', 5], [13, 'Leone', 'MB', 6],
  [14, 'Romani', 'MB', 3], [15, 'Yoshimi', 'MB', null], [16, 'Tantucci', 'MB', null], [17, 'Granno', 'O', 4],
  [18, 'Michelini', 'O', null], [23, 'Capotondi', 'S', null],
];

/** Melodic Spikers: the home team of the demo match. */
const SPIKERS: readonly Row[] = [
  [1, 'Toffoli', 'OH', 2], [4, 'Grandi', 'OH', 5], [6, 'Trodani', 'S', null], [7, 'Marrone', 'MB', null],
  [9, 'Berte', 'MB', null], [10, 'Patrizi', 'L', null], [11, 'Pausini', 'O', 4], [14, 'Scarrone', 'S', 1],
  [15, 'Sorrenti', 'O', null], [16, 'Scopelliti', 'OH', null], [17, 'Amoroso', 'OH', null], [18, 'Consoli', 'MB', 6],
  [19, 'Gozzi', 'MB', 3], [20, 'Calearo', 'L', null],
];

/** The player of the starting position p goes in the role that stands there with the setter in 1: 2 outside1, 3 middle2, 4 opposite, 5 outside2, 6 middle1. */
const ROLE_AT_START: Record<number, Role> = { 1: 'setter', 2: 'outside1', 3: 'middle2', 4: 'opposite', 5: 'outside2', 6: 'middle1' };

function build(key: string, name: string, rows: readonly Row[]): { team: Team; lineup: Lineup } {
  const bench: Record<string, number> = { OH: 0, MB: 0 };
  const assignment: Partial<Record<Role, string>> = {};
  const players = rows.map(([jersey, surname, kind, start]) => {
    const id = `demo-${key}-${jersey}`;
    let role: Role;
    if (start !== null) role = ROLE_AT_START[start]!;
    else if (kind === 'S') role = 'setter';
    else if (kind === 'O') role = 'opposite';
    else if (kind === 'L') role = 'libero';
    else { role = kind === 'OH' ? (bench.OH! % 2 === 0 ? 'outside1' : 'outside2') : (bench.MB! % 2 === 0 ? 'middle1' : 'middle2'); bench[kind]! += 1; }
    if (start !== null) assignment[role] = id;
    if (kind === 'L' && jersey === rows.find((r) => r[2] === 'L')![0]) assignment.libero = id;
    return { id, jersey, role, label: surname, notes: '' };
  });
  const when = '2026-01-01T00:00:00.000Z';
  const team: Team = { id: `demo-${key}`, name, system: '5-1', players, demo: true, notes: 'Fictitious demo data from the OpenVolleyScout demo match / dati dimostrativi fittizi dalla partita demo di OpenVolleyScout', updatedAt: when };
  const lineup: Lineup = { id: `demo-${key}-set1`, teamId: team.id, name: 'Set 1', system: '5-1', assignment, setterPosition: 1, notes: '', updatedAt: when };
  return { team, lineup };
}

/** [ours, opponent]: the squads and their first-set lineups. */
export function demoSetup(): { teams: Team[]; lineups: Lineup[] } {
  const ours = build('hollywood-blockers', 'Hollywood Blockers', BLOCKERS);
  const theirs = build('melodic-spikers', 'Melodic Spikers', SPIKERS);
  return { teams: [ours.team, theirs.team], lineups: [ours.lineup, theirs.lineup] };
}
