// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useCallback, useEffect, useMemo, useState } from 'react';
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
  /** The summed counts of one team in the championships chosen, null when there are none. */
  statsFor: (teamId: string, championships: readonly string[] | undefined) => StatsEntry | null;
  /** Reads the archive again (after an import). */
  reload: () => void;
}

/** The archive of matches as the analysis reads it: the same period as the Statistics screen. */
export function useArchive(): Archive {
  const [state, setState] = useState<{ records: MatchRecord[]; period: StatsPeriod; loaded: boolean }>({ records: [], period: null, loaded: false });
  const read = useCallback(() => Promise.all([listMatches(), loadPeriod()]), []);
  const reload = useCallback(() => { void read().then(([records, period]) => setState({ records, period, loaded: true })); }, [read]);
  useEffect(() => { let c = false; void read().then(([records, period]) => { if (!c) setState({ records, period, loaded: true }); }); return () => { c = true; }; }, [read]);
  const statsByTeam = useMemo(() => statsFromRecords(state.records, state.period), [state.records, state.period]);
  const recordsOf = useCallback((teamId: string) => latestMatches(recordsOfTeam(state.records, teamId), state.period), [state.records, state.period]);
  const championships = useCallback((teamId: string) => championshipsOfTeam(recordsOfTeam(state.records, teamId)), [state.records]);
  const recordsFor = useCallback((teamId: string, championships: readonly string[] | undefined) => latestMatches(inChampionships(recordsOfTeam(state.records, teamId), championships), state.period), [state.records, state.period]);
  const statsFor = useCallback((teamId: string, championships: readonly string[] | undefined) => statsFromRecords(inChampionships(recordsOfTeam(state.records, teamId), championships), state.period)[teamId] ?? null, [state.records, state.period]);
  // one object while nothing changes, so what depends on it is not computed again at every render
  return useMemo(() => ({ loaded: state.loaded, statsByTeam, recordsOf, championships, recordsFor, statsFor, reload }), [state.loaded, statsByTeam, recordsOf, championships, recordsFor, statsFor, reload]);
}
