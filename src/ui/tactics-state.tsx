// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ROTATING_ROLES, playedRole, sequenceOf } from '../core/roles';
import { systemOfSide } from './court-model';
import type { Role } from '../core/roles';
import { ROLE_PREFIX, roleId } from '../core/tactics/evaluate';
import type { TacticsContext } from '../core/tactics/evaluate';
import { emptyTactics } from '../core/tactics/types';
import type { TacticsState } from '../core/tactics/types';
import type { CourtPos } from '../core/rotation/types';
import { loadTactics, saveTactics } from '../storage/tactics';
import { useApp } from './app-state';
import { sidesOf, useRoster } from './roster-state';

export const TACTICS_TABS = ['requests', 'starts', 'detail', 'criteria'] as const;
export type TacticsTab = (typeof TACTICS_TABS)[number];

/**
 * Where the coach left the Tactics section: the open tab, what is known of the opponent and the start opened in the detail.
 * Kept while the app stays open (not on the device), so that leaving the section and coming back finds it again.
 */
export interface TacticsUi {
  /** null: no tab opened yet, the section picks the first one. */
  tab: TacticsTab | null;
  oppStart: '' | CourtPos;
  firstServe: 'both' | 'own' | 'opp';
  /** The start opened in the detail ("ra0-aServesFirst"), or null when none was tapped. */
  chosen: string | null;
}
export const emptyTacticsUi = (): TacticsUi => ({ tab: null, oppStart: '', firstServe: 'both', chosen: null });

/** The coach's requests, shared by the main page (wheel) and the Tactics section. Memory first, then the device. */
interface TacticsShared {
  state: TacticsState;
  change: (next: TacticsState) => void;
  loaded: boolean;
  ui: TacticsUi;
  setUi: (patch: Partial<TacticsUi>) => void;
  /** Opens a tab only when none was opened yet: a choice made by the coach in the meantime is never overridden. */
  settleTab: (tab: TacticsTab) => void;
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
  const [ui, setUiState] = useState<TacticsUi>(emptyTacticsUi);
  const setUi = useCallback((patch: Partial<TacticsUi>) => setUiState((cur) => ({ ...cur, ...patch })), []);
  const settleTab = useCallback((tab: TacticsTab) => setUiState((cur) => (cur.tab === null ? { ...cur, tab } : cur)), []);
  const value = useMemo(() => ({ state, change, loaded, ui, setUi, settleTab }), [state, change, loaded, ui, setUi, settleTab]);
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
  const ownSystem = systemOfSide(own);
  const oppSystem = systemOfSide(opp);
  return useMemo(() => {
    const systemOf = (side: 'own' | 'opp') => (side === 'own' ? ownSystem : oppSystem);
    const lineupOf = (side: 'own' | 'opp') => (side === 'own' ? own.lineup : opp.lineup);
    /** The role an athlete plays in the lineup of the side, when there is one. */
    const roleIn = (side: 'own' | 'opp', id: string): Role | null => {
      const map = lineupOf(side)?.assignment;
      return map ? (ROTATING_ROLES.find((r) => map[r] === id) ?? null) : null;
    };
    /** "#7 Rossi (S1)": the jersey, the name and the role; or only the role ("S1") for a request made by role. */
    const twoSetters = (side: 'own' | 'opp') => systemOf(side) !== '5-1';
    const nameOf = (side: 'own' | 'opp', id: string): string => {
      if (id.startsWith(ROLE_PREFIX)) {
        const role = id.slice(ROLE_PREFIX.length) as Role;
        return t(role === 'opposite' && twoSetters(side) ? 'role.setter2' : `role.${role}`);
      }
      const team = side === 'own' ? own.team : opp.team;
      const p = team?.players.find((x) => x.id === id);
      if (!p) return id || '?';
      const role = roleIn(side, id);
      return `#${p.jersey}${p.label ? ` ${p.label}` : ''}${role ? ` (${t(`role.${playedRole(role, systemOf(side))}`)})` : ''}`;
    };
    /** What to choose from: the athletes of the lineup when there is one, and always the six roles (they need no lineup). */
    const playersOf = (side: 'own' | 'opp'): Array<{ id: string; text: string }> => {
      const lineup = lineupOf(side);
      const athletes = lineup ? ROTATING_ROLES.flatMap((r) => (lineup.assignment[r] ? [{ id: lineup.assignment[r]!, text: nameOf(side, lineup.assignment[r]!) }] : [])) : [];
      const roles = ROTATING_ROLES.map((r) => ({ id: roleId(r), text: r === 'opposite' && twoSetters(side) ? `${t('role.setter')} - ${t('roleName.setter2')}` : `${t(`role.${r}`)} - ${t(`roleName.${r}`)}` }));
      return [...athletes, ...roles];
    };
    return { ctx: { own: own.lineup?.assignment ?? null, opp: opp.lineup?.assignment ?? null, ownSequence: sequenceOf(own.lineup), oppSequence: sequenceOf(opp.lineup), ownSystem, oppSystem }, nameOf, playersOf, hasOwnLineup: !!own.lineup, hasOppLineup: !!opp.lineup };
  }, [own.team, own.lineup, opp.team, opp.lineup, ownSystem, oppSystem, t]);
}
