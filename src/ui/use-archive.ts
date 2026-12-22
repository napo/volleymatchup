// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { MatchRoleFacts } from '../core/team/infer-roles';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { championshipsOfTeam, inChampionships, latestMatches, recordsOfTeam, type MatchRecord } from '../core/stats/archive';
import { listMatches } from '../storage/matches';
import { loadPeriod, statsFromRecords, type StatsByTeam, type StatsEntry, type StatsPeriod } from '../storage/stats';

export interface Archive {
  loaded: boolean;
  /** The summed counts per team, over the chosen period. */
  statsByTeam: StatsByTeam;
  /** The records of one team the analysis uses (the chosen period). */
  recordsOf: (teamId: string) => MatchRecord[];
  /** The championships a team has matches in ('' = not written in the file), most matches first. */
  championships: (teamId: string) => string[];
  /** The records of one team in the championships chosen (undefined: all), over the chosen period. */
  recordsFor: (teamId: string, championships: readonly string[] | undefined) => MatchRecord[];
  importedPlayersOf: (teamId: string, championships?: readonly string[]) => Array<{ number: string; name: string; libero: boolean }>;
  /** What the imported files say about the roles of one team (lineups with the setter, libero changes). */
  roleFactsOf: (teamId: string, championships?: readonly string[]) => MatchRoleFacts[];
  /** The summed counts of one team in the championships chosen, null when there are none. */
  statsFor: (teamId: string, championships: readonly string[] | undefined) => StatsEntry | null;
  /** Reads the archive again (after an import). */
  reload: () => void;
}

/** The archive of matches as the analysis reads it: the same period as the Statistics screen. */
export function useArchive(): Archive {
  const [state, setState] = useState<{ records: MatchRecord[]; period: StatsPeriod; loaded: boolean }>({ records: [], period: null, loaded: false });
  const read = useCallback(() => Promise.all([listMatches(), loadPeriod()]), []);
  // A reading that ends after the component is gone is dropped.
  const mounted = useRef(true);
  const reload = useCallback(() => { void read().then(([records, period]) => { if (mounted.current) setState({ records, period, loaded: true }); }); }, [read]);
  useEffect(() => { mounted.current = true; void read().then(([records, period]) => { if (mounted.current) setState({ records, period, loaded: true }); }); return () => { mounted.current = false; }; }, [read]);
  const statsByTeam = useMemo(() => statsFromRecords(state.records, state.period), [state.records, state.period]);
  const recordsOf = useCallback((teamId: string) => latestMatches(recordsOfTeam(state.records, teamId), state.period), [state.records, state.period]);
  const championships = useCallback((teamId: string) => championshipsOfTeam(recordsOfTeam(state.records, teamId)), [state.records]);
  const recordsFor = useCallback((teamId: string, championships: readonly string[] | undefined) => latestMatches(inChampionships(recordsOfTeam(state.records, teamId), championships), state.period), [state.records, state.period]);
  const statsFor = useCallback((teamId: string, championships: readonly string[] | undefined) => statsFromRecords(inChampionships(recordsOfTeam(state.records, teamId), championships), state.period)[teamId] ?? null, [state.records, state.period]);
  /**
   * The matches of a team that roles and roster are read from: the same period and championships as the statistics, oldest first,
   * so that the latest match has the last word (a jersey number reused in a new season is not libero forever).
   */
  const rosterRecords = useCallback((teamId: string, championships?: readonly string[]) => [...latestMatches(inChampionships(recordsOfTeam(state.records, teamId), championships), state.period)]
    .sort((a, b) => (a.playedOn ?? '').localeCompare(b.playedOn ?? '') || a.importedAt.localeCompare(b.importedAt)), [state.records, state.period]);
  /** The numbers and names of one team written in its imported files (latest match wins, the libero flag too), sorted by number. */
  const importedPlayersOf = useCallback((teamId: string, championships?: readonly string[]) => {
    const byNumber = new Map<string, { name: string; libero: boolean }>();
    for (const r of rosterRecords(teamId, championships)) for (const p of r.players ?? []) {
      const n = p.number.trim(); if (!n) continue;
      const was = byNumber.get(n);
      byNumber.set(n, { name: p.name.trim() || was?.name || '', libero: !!p.libero });
    }
    return [...byNumber].map(([number, v]) => ({ number, name: v.name, libero: v.libero })).sort((a, b) => Number(a.number) - Number(b.number) || a.number.localeCompare(b.number));
  }, [rosterRecords]);
  const roleFactsOf = useCallback((teamId: string, championships?: readonly string[]) => rosterRecords(teamId, championships).flatMap((r) => (r.roleFacts ? [r.roleFacts] : [])), [rosterRecords]);
  // one object while nothing changes, so what depends on it is not computed again at every render
  return useMemo(() => ({ loaded: state.loaded, statsByTeam, recordsOf, championships, recordsFor, statsFor, importedPlayersOf, roleFactsOf, reload }), [state.loaded, statsByTeam, recordsOf, championships, recordsFor, statsFor, importedPlayersOf, roleFactsOf, reload]);
}
