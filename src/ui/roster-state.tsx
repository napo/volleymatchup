// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { CustomScheme } from '../core/schemes/schemes';
import type { CourtPos } from '../core/rotation/types';
import type { Lineup, Team } from '../core/team/team';
import type { SideModel } from './court-model';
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
  const removeTeam = useCallback((id: string) => { setTeams((c) => c.filter((x) => x.id !== id)); setLineups((c) => c.filter((x) => x.teamId !== id)); void deleteTeam(id); }, []);
  const putLineup = useCallback((lineup: Lineup) => { setLineups((c) => upsert(c, lineup)); void saveLineup(lineup); }, []);
  const removeLineup = useCallback((id: string) => { setLineups((c) => c.filter((x) => x.id !== id)); void deleteLineup(id); }, []);
  const putScheme = useCallback((scheme: CustomScheme) => { setSchemes((c) => upsert(c, scheme)); void saveScheme(scheme); }, []);
  const removeScheme = useCallback((id: string) => { setSchemes((c) => c.filter((x) => x.id !== id)); void deleteScheme(id); }, []);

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
  const ownLineup = ownLineups.find((l) => l.id === pick.ownLineupId) ?? ownLineups[0] ?? null;
  const oppLineup = oppLineups.find((l) => l.id === pick.oppLineupId) ?? oppLineups[0] ?? null;
  return {
    own: { team: ownTeam, lineup: ownLineup, setterPosition: ownSetter ?? ownLineup?.setterPosition ?? 1 },
    opp: { team: oppTeam, lineup: oppLineup, setterPosition: oppSetter },
  };
}
