// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useCallback, useEffect, useMemo, useState } from 'react';
import { latestMatches, recordsOfTeam, type MatchRecord } from '../core/stats/archive';
import { listMatches } from '../storage/matches';
import { loadPeriod, statsFromRecords, type StatsByTeam, type StatsPeriod } from '../storage/stats';

export interface Archive {
  loaded: boolean;
  /** The summed counts per team, over the chosen period. */
  statsByTeam: StatsByTeam;
  /** The records of one team the analysis uses (the chosen period). */
  recordsOf: (teamId: string) => MatchRecord[];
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
  return { loaded: state.loaded, statsByTeam, recordsOf, reload };
}
