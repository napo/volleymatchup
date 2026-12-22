// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { CustomScheme } from '../core/schemes/schemes';
import type { CourtPos } from '../core/rotation/types';
import type { Lineup, Team } from '../core/team/team';
import type { SideModel } from './court-model';
import { readSetting, writeSetting } from '../storage/db';
import { lineupFromRoster } from '../core/team/team';
import { releaseTeam } from '../storage/matches';
import { deleteLineup, deleteScheme, deleteTeam, listLineups, listSchemes, listTeams, saveLineup, saveScheme, saveTeam } from '../storage/roster';

/** Teams and lineups chosen for the match: shared by the court of the wheel and the Lineups section. */
/** The two teams of the match. `ownChampionships` / `oppChampionships`: the championships whose matches the data analysis reads, as
 *  written in the files ('' = not written), chosen by the coach (a club can play in more championships with different squads); undefined
 *  while nothing was chosen. */
export interface MatchPick { ownTeamId: string; ownLineupId: string; oppTeamId: string; oppLineupId: string; ownChampionships?: readonly string[]; oppChampionships?: readonly string[] }

interface RosterState {
  pick: MatchPick;
  setPick: (patch: Partial<MatchPick>) => void;
  teams: Team[];
  lineups: Lineup[];
  schemes: CustomScheme[];
  loaded: boolean;
  putTeam: (team: Team) => void;
  removeTeam: (id: string) => void;
  putLineup: (lineup: Lineup) => void;
  removeLineup: (id: string) => void;
  putScheme: (scheme: CustomScheme) => void;
  removeScheme: (id: string) => void;
}

const Context = createContext<RosterState | null>(null);

const PICK_KEY = 'matchPick';
const strs = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined);
/** The pick as stored, or null when missing or malformed. */
function pickOf(raw: unknown): MatchPick | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const s = (k: string) => (typeof r[k] === 'string' ? (r[k] as string) : '');
  const own = strs(r.ownChampionships), opp = strs(r.oppChampionships);
  return { ownTeamId: s('ownTeamId'), ownLineupId: s('ownLineupId'), oppTeamId: s('oppTeamId'), oppLineupId: s('oppLineupId'), ...(own ? { ownChampionships: own } : {}), ...(opp ? { oppChampionships: opp } : {}) };
}

const upsert = <T extends { id: string }>(list: T[], item: T): T[] => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]);

/** Memory first, then the device: the screen never waits for the database and still works if storage is blocked. */
export function RosterProvider({ children }: { children: ReactNode }) {
  const [teams, setTeams] = useState<Team[]>([]);
  const [lineups, setLineups] = useState<Lineup[]>([]);
  const [schemes, setSchemes] = useState<CustomScheme[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [pick, setPickState] = useState<MatchPick>({ ownTeamId: '', ownLineupId: '', oppTeamId: '', oppLineupId: '' });
  // A team never plays itself: the side just set wins, the other side is emptied.
  const setPick = useCallback((patch: Partial<MatchPick>) => setPickState((c) => {
    const n = { ...c, ...patch };
    // another team: its championship is chosen again (all of them until the coach says)
    if (patch.ownTeamId !== undefined && patch.ownTeamId !== c.ownTeamId && !('ownChampionships' in patch)) delete n.ownChampionships;
    if (patch.oppTeamId !== undefined && patch.oppTeamId !== c.oppTeamId && !('oppChampionships' in patch)) delete n.oppChampionships;
    if (n.ownTeamId && n.ownTeamId === n.oppTeamId) {
      if (patch.ownTeamId !== undefined) { n.oppTeamId = ''; n.oppLineupId = ''; delete n.oppChampionships; } else { n.ownTeamId = ''; n.ownLineupId = ''; delete n.ownChampionships; }
    }
    return n;
  }), []);

  // the two teams chosen are kept on the device: leaving and coming back, the wheel still has them
  const [pickRead, setPickRead] = useState(false);
  useEffect(() => { void readSetting<unknown>(PICK_KEY).then((raw) => { const p = pickOf(raw); if (p) setPickState((c) => (c.ownTeamId || c.oppTeamId ? c : p)); }).catch(() => {}).finally(() => setPickRead(true)); }, []);
  useEffect(() => { if (pickRead) void writeSetting(PICK_KEY, pick).catch(() => {}); }, [pick, pickRead]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([listTeams(), listLineups(), listSchemes()]).then(([t, l, s]) => {
      if (cancelled) return;
      // Merge: what the user did before the read finished wins.
      setTeams((cur) => t.reduce((acc, x) => (acc.some((y) => y.id === x.id) ? acc : [...acc, x]), cur));
      setLineups((cur) => l.reduce((acc, x) => (acc.some((y) => y.id === x.id) ? acc : [...acc, x]), cur));
      setSchemes((cur) => s.reduce((acc, x) => (acc.some((y) => y.id === x.id) ? acc : [...acc, x]), cur));
      setLoaded(true);
    });
    return () => { cancelled = true; };
  }, []);

  const putTeam = useCallback((team: Team) => { setTeams((c) => upsert(c, team)); void saveTeam(team); }, []);
  const removeTeam = useCallback((id: string) => { setTeams((c) => c.filter((x) => x.id !== id)); setLineups((c) => c.filter((x) => x.teamId !== id)); void deleteTeam(id).then(() => releaseTeam(id)); }, []);
  const putLineup = useCallback((lineup: Lineup) => { setLineups((c) => upsert(c, lineup)); void saveLineup(lineup); }, []);
  const removeLineup = useCallback((id: string) => { setLineups((c) => c.filter((x) => x.id !== id)); void deleteLineup(id); }, []);
  const putScheme = useCallback((scheme: CustomScheme) => { setSchemes((c) => upsert(c, scheme)); void saveScheme(scheme); }, []);
  const removeScheme = useCallback((id: string) => { setSchemes((c) => c.filter((x) => x.id !== id)); void deleteScheme(id); }, []);

  // a team chosen without a lineup gets one: its first lineup, or one made from its roster, so the wheel and the court can show it
  useEffect(() => {
    if (!loaded) return;
    for (const side of ['own', 'opp'] as const) {
      const teamId = side === 'own' ? pick.ownTeamId : pick.oppTeamId;
      const lineupId = side === 'own' ? pick.ownLineupId : pick.oppLineupId;
      if (!teamId || (lineupId && lineups.some((l) => l.id === lineupId && l.teamId === teamId))) continue;
      const first = lineups.find((l) => l.teamId === teamId);
      const team = teams.find((x) => x.id === teamId);
      if (first) setPickState((c) => ({ ...c, [side === 'own' ? 'ownLineupId' : 'oppLineupId']: first.id }));
      else if (team && team.players.length > 0) {
        const made = { ...lineupFromRoster(team, 'Set 1'), auto: true };
        setLineups((c) => upsert(c, made)); void saveLineup(made);
        setPickState((c) => ({ ...c, [side === 'own' ? 'ownLineupId' : 'oppLineupId']: made.id }));
      }
    }
  }, [loaded, pick.ownTeamId, pick.oppTeamId, pick.ownLineupId, pick.oppLineupId, lineups, teams]);

  const value = useMemo(() => ({ pick, setPick, teams, lineups, schemes, loaded, putTeam, removeTeam, putLineup, removeLineup, putScheme, removeScheme }), [pick, setPick, teams, lineups, schemes, loaded, putTeam, removeTeam, putLineup, removeLineup, putScheme, removeScheme]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useRoster(): RosterState {
  const value = useContext(Context);
  if (!value) throw new Error('useRoster outside RosterProvider');
  return value;
}

/** The two sides of the court from the chosen teams and lineups. With no team they are drawn by role only. */
export function sidesOf(roster: Pick<RosterState, 'teams' | 'lineups' | 'pick'>, ownSetter: CourtPos | null, oppSetter: CourtPos): { own: SideModel; opp: SideModel } {
  const { teams, lineups, pick } = roster;
  const ownTeam = teams.find((x) => x.id === pick.ownTeamId) ?? null;
  const oppTeam = teams.find((x) => x.id === pick.oppTeamId) ?? null;
  const ownLineups = lineups.filter((l) => l.teamId === ownTeam?.id);
  const oppLineups = lineups.filter((l) => l.teamId === oppTeam?.id);
  // the playing system and the role sequence belong to the team: every lineup of it follows them
  const withTeam = (l: Lineup | null, team: Team | null): Lineup | null => (l && team ? { ...l, system: team.system, sequence: team.sequence ?? l.sequence ?? 'PSC' } : l);
  const ownLineup = withTeam(ownLineups.find((l) => l.id === pick.ownLineupId) ?? ownLineups[0] ?? null, ownTeam);
  const oppLineup = withTeam(oppLineups.find((l) => l.id === pick.oppLineupId) ?? oppLineups[0] ?? null, oppTeam);
  return {
    own: { team: ownTeam, lineup: ownLineup, setterPosition: ownSetter ?? ownLineup?.setterPosition ?? 1 },
    opp: { team: oppTeam, lineup: oppLineup, setterPosition: oppSetter },
  };
}

/** The names to show for the two sides: the team chosen, or the generic label while no team is chosen. */
export function useSideNames(generic: { own: string; opp: string }): { own: string; opp: string; ownPicked: boolean; oppPicked: boolean } {
  const { pick, teams } = useRoster();
  const own = teams.find((x) => x.id === pick.ownTeamId)?.name.trim();
  const opp = teams.find((x) => x.id === pick.oppTeamId)?.name.trim();
  return { own: own || generic.own, opp: opp || generic.opp, ownPicked: !!own, oppPicked: !!opp };
}
