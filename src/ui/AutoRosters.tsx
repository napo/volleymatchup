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
import { lineupFromRoster, newPlayer } from '../core/team/team';
import type { Player, Team } from '../core/team/team';
import { loadKnownSetters, type KnownSettersByTeam } from '../storage/setters';
import { useApp } from './app-state';
import { useRoster } from './roster-state';
import { useArchive } from './use-archive';

/** What the imported files say about the roster of one team: numbers missing from it, and the roles proposed from lineups and libero. */
export function useFilesRoster(team: Team, known: KnownSettersByTeam) {
  const { t } = useApp();
  const archive = useArchive();
  const imported = useMemo(() => archive.importedPlayersOf(team.id), [archive, team.id]);
  const missing = useMemo(() => imported.filter((p) => Number.isFinite(Number(p.number)) && !team.players.some((x) => String(x.jersey) === p.number)), [imported, team.players]);
  // The roles are not written in the files: proposed from the lineups (setter, then the sequence and the system of the team) and the libero changes.
  const guessed = useMemo(() => inferRoles(archive.roleFactsOf(team.id), sequenceOf(team), team.system), [archive, team]);
  const roleOf = (number: string, libero: boolean): { role: Role; note: string } => {
    if (libero) return { role: 'libero', note: '' };
    if ((known[team.id]?.setters ?? []).includes(number)) return { role: 'setter', note: '' };
    const g = guessed.get(number);
    return g ? { role: rosterRole(g), note: t('playerRoleDeduced') } : { role: 'outside1', note: t('playerRoleToCheck') };
  };
  const fromFiles: Player[] = missing.map((p) => {
    const r = roleOf(p.number, p.libero);
    return { ...newPlayer(Math.max(0, Math.min(99, Number(p.number))), r.role, p.name), notes: r.note };
  });
  // players added from the files and not touched by the coach since: their role can be proposed again (after a new import, or a new sequence)
  const reGuessable = team.players.filter((p) => (p.notes === t('playerRoleToCheck') || p.notes === t('playerRoleDeduced')) && guessed.has(String(p.jersey)) && rosterRole(guessed.get(String(p.jersey))!) !== rosterRole(p.role));
  const withGuesses = (): Team => ({ ...team, players: team.players.map((p) => (reGuessable.includes(p) ? { ...p, role: rosterRole(guessed.get(String(p.jersey))!), notes: t('playerRoleDeduced') } : p)) });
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
