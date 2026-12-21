// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MatchupStart } from '../core/clash/phases';
import { hasStats, phaseVisits, referenceCpOf, reliabilityOf, teamStatsFromData } from '../core/stats/profile';
import type { TeamStats } from '../core/stats/profile';
import { loadStats } from '../storage/stats';
import type { StatsByTeam } from '../storage/stats';
import { useRoster } from './roster-state';

/** What the archive holds for one chosen team: observed counts, shown to the coach before the weighing. */
export interface TeamDataSummary {
  name: string;
  matches: number;
  rallies: number;
  /** Fewest rallies (receive or serve) in a single rotation: the weakest point of the estimate. */
  fewestInRotation: number;
  /** True when some rotation has too few rallies for a reliable estimate. */
  thin: boolean;
}

function summaryOf(t: TeamStats | null, matches: number): TeamDataSummary | null {
  if (!t) return null;
  const fewest = t.rotations.length === 6 ? Math.min(...t.rotations.map((r) => Math.min(r.cp.rallies, r.bp.rallies))) : 0;
  return { name: t.name, matches, rallies: t.totalCpRallies + t.totalBpRallies, fewestInRotation: fewest, thin: reliabilityOf(fewest) === 'low' };
}

export interface StatsWeighting {
  /** Observed counts of the two chosen teams, null for a team without data. */
  summary: { own: TeamDataSummary | null; opp: TeamDataSummary | null };
  /** Reads the archive again (after an import). */
  reload: () => void;
  /** Ids of the teams that have collected data in the archive: the ones the coach can choose from. */
  teamsWithData: readonly string[];
  /** The collected data per team, as summed for the analysis. */
  statsByTeam: StatsByTeam;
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
  const [statsByTeam, setStatsByTeam] = useState<StatsByTeam>({});
  const reload = useCallback(() => { void loadStats().then(setStatsByTeam); }, []);
  useEffect(() => { let c = false; void loadStats().then((s) => { if (!c) setStatsByTeam(s); }); return () => { c = true; }; }, []);
  const teamA = useMemo(() => (statsByTeam[roster.pick.ownTeamId] ? teamStatsFromData(statsByTeam[roster.pick.ownTeamId]!.data) : null), [statsByTeam, roster.pick.ownTeamId]);
  const teamB = useMemo(() => (statsByTeam[roster.pick.oppTeamId] ? teamStatsFromData(statsByTeam[roster.pick.oppTeamId]!.data) : null), [statsByTeam, roster.pick.oppTeamId]);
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
  const summary = useMemo(() => ({
    own: summaryOf(teamA, statsByTeam[roster.pick.ownTeamId]?.matches ?? 0),
    opp: summaryOf(teamB, statsByTeam[roster.pick.oppTeamId]?.matches ?? 0),
  }), [teamA, teamB, statsByTeam, roster.pick.ownTeamId, roster.pick.oppTeamId]);
  return { reload, summary, statsByTeam, teamsWithData, canWeigh, weighByVisits, phaseWeight };
}
