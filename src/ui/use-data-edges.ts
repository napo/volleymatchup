// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useMemo } from 'react';
import type { MatchupStart } from '../core/clash/phases';
import { hasStats, phaseEdges, teamStatsFromData, type PhaseEdge, type TeamStats } from '../core/stats/profile';
import { useArchive } from './use-archive';
import { useRoster } from './roster-state';
import { useWeights } from './weights-state';

export interface DataEdges {
  /** Both teams picked, with data: the estimate can be made. */
  ready: boolean;
  A: TeamStats | null;
  B: TeamStats | null;
  ownName: string;
  oppName: string;
  /** The estimate of each phase of a start (index 0..11), null when it cannot be made. */
  edgesOf: (start: MatchupStart) => PhaseEdge[] | null;
  archive: ReturnType<typeof useArchive>;
}

/** The data estimate of my team against the opponent, phase by phase, for any start: the same numbers in the advisor and on the wheel. */
export function useDataEdges(): DataEdges {
  const roster = useRoster();
  const archive = useArchive();
  const { k } = useWeights();
  const ownId = roster.pick.ownTeamId;
  const oppId = roster.pick.oppTeamId;
  // only the matches of the championships chosen for each team
  const ownChamp = roster.pick.ownChampionships;
  const oppChamp = roster.pick.oppChampionships;
  const A = useMemo(() => { const e = ownId ? archive.statsFor(ownId, ownChamp) : null; return e ? teamStatsFromData(e.data, k) : null; }, [archive, ownId, ownChamp, k]);
  const B = useMemo(() => { const e = oppId ? archive.statsFor(oppId, oppChamp) : null; return e ? teamStatsFromData(e.data, k) : null; }, [archive, oppId, oppChamp, k]);
  const ready = ownId !== '' && oppId !== '' && ownId !== oppId && hasStats(A) && hasStats(B);
  const edgesOf = useMemo(() => (start: MatchupStart) => (ready && A && B ? phaseEdges(A, B, start) : null), [ready, A, B]);
  return {
    ready, A, B, edgesOf, archive,
    ownName: roster.teams.find((x) => x.id === ownId)?.name ?? '',
    oppName: roster.teams.find((x) => x.id === oppId)?.name ?? '',
  };
}

/** The estimate as the wheel draws it: the tone, little data, and the share of rallies my team is estimated to win. */
export const wheelEdges = (edges: readonly PhaseEdge[]) => edges.map((e) => ({ tone: e.tone, lowData: e.lowData, pct: Math.round(e.pA * 100) }));
