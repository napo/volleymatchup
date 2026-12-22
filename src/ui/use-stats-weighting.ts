// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useMemo } from 'react';
import type { MatchupStart } from '../core/clash/phases';
import { hasStats, phaseVisits, referenceCpOf, teamStatsFromData } from '../core/stats/profile';
import { useRoster } from './roster-state';
import { useArchive } from './use-archive';
import { useWeights } from './weights-state';

export interface StatsWeighting {
  /** Reads the archive again (after an import). */
  reload: () => void;
  /** Ids of the teams that have collected data in the archive: the ones the coach can choose from. */
  teamsWithData: readonly string[];
  /** Both teams of the match have data (from DataVolley files or match sheets), so the phases can be weighed by expected visits. */
  canWeigh: boolean;
  /** The coach asked for the weighing and it is possible. */
  weighByVisits: boolean;
  /** The weight of each of the 12 phases of a start, when the weighing is on. */
  phaseWeight: ((start: MatchupStart) => readonly number[]) | undefined;
}

/** The data of the two teams of the match, and the weight of the phases they allow (an estimate, never an observed count). */
export function useStatsWeighting(phaseWeighting: 'equal' | 'visits'): StatsWeighting {
  const roster = useRoster();
  // the same matches as every other analysis: the championships chosen for each team
  const archive = useArchive();
  const { k } = useWeights();
  const { reload, statsByTeam } = archive;
  const { ownTeamId, oppTeamId, ownChampionships, oppChampionships } = roster.pick;
  const teamA = useMemo(() => { const e = ownTeamId ? archive.statsFor(ownTeamId, ownChampionships) : null; return e ? teamStatsFromData(e.data, k) : null; }, [archive, ownTeamId, ownChampionships, k]);
  const teamB = useMemo(() => { const e = oppTeamId ? archive.statsFor(oppTeamId, oppChampionships) : null; return e ? teamStatsFromData(e.data, k) : null; }, [archive, oppTeamId, oppChampionships, k]);
  const canWeigh = hasStats(teamA) && hasStats(teamB);
  const weighByVisits = phaseWeighting === 'visits' && canWeigh;
  const phaseWeight = useMemo(() => {
    if (!weighByVisits || !hasStats(teamA) || !hasStats(teamB)) return undefined;
    const m = referenceCpOf(teamA, teamB);
    const cache = new Map<string, number[]>();
    return (s: MatchupStart): readonly number[] => {
      const k = `${s.ra0}-${s.rb0}-${s.aServesFirst}`;
      let v = cache.get(k);
      if (!v) { v = phaseVisits(teamA, teamB, s.ra0, s.rb0, s.aServesFirst, m); cache.set(k, v); }
      return v;
    };
  }, [weighByVisits, teamA, teamB]);
  const teamsWithData = useMemo(() => Object.keys(statsByTeam), [statsByTeam]);
  return { reload, teamsWithData, canWeigh, weighByVisits, phaseWeight };
}
