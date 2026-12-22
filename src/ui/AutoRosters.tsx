// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The rosters and the lineups MatchUp keeps in step with the imported files, whatever section is open: an empty roster is filled
// from the numbers of the files, the starting six of the latest match is kept on the team, and the lineups MatchUp made (and the
// coach never edited) follow the team.
import { useEffect, useMemo, useState } from 'react';
import { rosterRole, sequenceOf } from '../core/roles';
import type { Role } from '../core/roles';
import { inferRoles, lineupFromFacts } from '../core/team/infer-roles';
import { reGuessablePlayers, withGuessedRoles, type RoleSource } from '../core/team/role-source';
import { lineupFromRoster, newPlayer } from '../core/team/team';
import type { Player, Team } from '../core/team/team';
import { loadKnownSetters, type KnownSettersByTeam } from '../storage/setters';
import { useRoster } from './roster-state';
import { useArchive } from './use-archive';

/** What the imported files say about the roster of one team: numbers missing from it, and the roles proposed from lineups and libero. */
export function useFilesRoster(team: Team, known: KnownSettersByTeam) {
  const archive = useArchive();
  const { pick } = useRoster();
  // the championships chosen for this team in the statistics, when it is one of the two picked
  const champs = team.id === pick.ownTeamId ? pick.ownChampionships : team.id === pick.oppTeamId ? pick.oppChampionships : undefined;
  const imported = useMemo(() => archive.importedPlayersOf(team.id, champs), [archive, team.id, champs]);
  const missing = useMemo(() => imported.filter((p) => Number.isFinite(Number(p.number)) && !team.players.some((x) => String(x.jersey) === p.number)), [imported, team.players]);
  // The roles are not written in the files: proposed from the lineups (setter, then the sequence and the system of the team) and the libero changes.
  const guessed = useMemo(() => inferRoles(archive.roleFactsOf(team.id, champs), sequenceOf(team), team.system), [archive, team, champs]);
  // the libero is written in the file and the setters are the coach's answer at the import: both are facts, not deductions
  const roleOf = (number: string, libero: boolean): { role: Role; roleSource: RoleSource } => {
    if (libero) return { role: 'libero', roleSource: 'coach' };
    if ((known[team.id]?.setters ?? []).includes(number)) return { role: 'setter', roleSource: 'coach' };
    const g = guessed.get(number);
    return g ? { role: rosterRole(g), roleSource: 'deduced' } : { role: 'outside1', roleSource: 'to-check' };
  };
  const fromFiles: Player[] = missing.map((p) => {
    const r = roleOf(p.number, p.libero);
    return { ...newPlayer(Math.max(0, Math.min(99, Number(p.number))), r.role, p.name), roleSource: r.roleSource };
  });
  // players whose role was deduced and never set by the coach: it can be proposed again (after a new import, or a new sequence)
  const reGuessable = reGuessablePlayers(team.players, guessed);
  const withGuesses = (): Team => ({ ...team, players: withGuessedRoles(team.players, guessed) });
  return { missing, fromFiles, reGuessable, withGuesses };
}

/** Fills the empty rosters from the imported files, without opening each team. */
function AutoRoster({ team, known }: { team: Team; known: KnownSettersByTeam }) {
  const { putTeam, lineups, putLineup } = useRoster();
  const archive = useArchive();
  const { fromFiles, reGuessable, withGuesses } = useFilesRoster(team, known);
  // the players added from the files and never touched take the roles deduced from lineups and libero, as soon as they are known
  // biome-ignore lint/correctness/useExhaustiveDependencies: when there is something to propose
  useEffect(() => { if (reGuessable.length > 0) putTeam(withGuesses()); }, [reGuessable.length]);
  // the starting six of the latest match, kept on the team: a lineup made for it follows the real order around the court
  const fileLineup = useMemo(() => lineupFromFacts(archive.roleFactsOf(team.id), sequenceOf(team), team.system), [archive, team]);
  const key = fileLineup ? JSON.stringify(fileLineup) : '';
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the six read from the files changes
  useEffect(() => { if (fileLineup && JSON.stringify(team.fileLineup ?? null) !== key) putTeam({ ...team, fileLineup }); }, [key]);
  // the lineups MatchUp made and the coach never edited follow the team: roster, roles, six of the files, sequence
  const rosterKey = JSON.stringify([team.players.map((p) => [p.id, p.jersey, p.role]), team.fileLineup ?? null, team.sequence ?? 'PSC', team.system]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: when the team changes
  useEffect(() => {
    for (const l of lineups.filter((x) => x.teamId === team.id && x.auto)) {
      const fresh = lineupFromRoster(team, l.name);
      if (JSON.stringify(fresh.assignment) !== JSON.stringify(l.assignment) || fresh.setterPosition !== l.setterPosition) putLineup({ ...l, assignment: fresh.assignment, setterPosition: fresh.setterPosition });
    }
  }, [rosterKey, lineups.length]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: fill an empty roster once, when the numbers of the files are known
  useEffect(() => { if (team.players.length === 0 && fromFiles.length > 0) putTeam({ ...team, players: fromFiles }); }, [team.id, team.players.length, fromFiles.length]);
  return null;
}


/** One AutoRoster per team, with the setters remembered; read again when the section changes. */
export function AutoRosters() {
  const { teams } = useRoster();
  const [known, setKnown] = useState<KnownSettersByTeam>({});
  useEffect(() => { void loadKnownSetters().then(setKnown); }, []);
  return <>{teams.map((x) => <AutoRoster key={x.id} team={x} known={known} />)}</>;
}
