// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ROTATING_ROLES } from '../core/roles';
import type { TacticsContext } from '../core/tactics/evaluate';
import { emptyTactics } from '../core/tactics/types';
import type { TacticsState } from '../core/tactics/types';
import { loadTactics, saveTactics } from '../storage/tactics';
import { useApp } from './app-state';
import { sidesOf, useRoster } from './roster-state';

/** The coach's requests, shared by the main page (wheel) and the Tactics section. Memory first, then the device. */
interface TacticsShared {
  state: TacticsState;
  change: (next: TacticsState) => void;
  loaded: boolean;
}

const Context = createContext<TacticsShared | null>(null);

export function TacticsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<TacticsState>(emptyTactics());
  const [loaded, setLoaded] = useState(false);
  const touched = useRef(false);
  useEffect(() => {
    let cancelled = false;
    void loadTactics().then((s) => { if (!cancelled) { if (!touched.current) setState(s); setLoaded(true); } });
    return () => { cancelled = true; };
  }, []);
  const change = useCallback((next: TacticsState) => { touched.current = true; setState(next); void saveTactics(next); }, []);
  const value = useMemo(() => ({ state, change, loaded }), [state, change, loaded]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useTactics(): TacticsShared {
  const value = useContext(Context);
  if (!value) throw new Error('useTactics outside TacticsProvider');
  return value;
}

export interface TacticsEnv {
  /** Who plays each role in the lineups chosen for the match (null: no lineup). Phases count the same: no data is needed here. */
  ctx: TacticsContext;
  /** "#7 Rossi" of a player of a side, or the id when it is not known. */
  nameOf: (side: 'own' | 'opp', id: string) => string;
  /** The six rotating players of the lineup of a side, to choose from. */
  playersOf: (side: 'own' | 'opp') => Array<{ id: string; text: string }>;
  hasOwnLineup: boolean;
  hasOppLineup: boolean;
}

/** The teams and lineups chosen for the match, read for the requests. */
export function useTacticsEnv(): TacticsEnv {
  const { t } = useApp();
  const roster = useRoster();
  const { own, opp } = sidesOf(roster, null, 1);
  return useMemo(() => {
    const nameOf = (side: 'own' | 'opp', id: string): string => {
      const team = side === 'own' ? own.team : opp.team;
      const p = team?.players.find((x) => x.id === id);
      return p ? `#${p.jersey}${p.label ? ` ${p.label}` : ''}` : id || '?';
    };
    const playersOf = (side: 'own' | 'opp'): Array<{ id: string; text: string }> => {
      const lineup = side === 'own' ? own.lineup : opp.lineup;
      if (!lineup) return [];
      return ROTATING_ROLES.flatMap((r) => (lineup.assignment[r] ? [{ id: lineup.assignment[r]!, text: `${nameOf(side, lineup.assignment[r]!)} (${t(`role.${r}`)})` }] : []));
    };
    return { ctx: { own: own.lineup?.assignment ?? null, opp: opp.lineup?.assignment ?? null }, nameOf, playersOf, hasOwnLineup: !!own.lineup, hasOppLineup: !!opp.lineup };
  }, [own.team, own.lineup, opp.team, opp.lineup, t]);
}
