// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useState } from 'react';
import { ROSTER_ROLES, rosterRole, sequenceOf } from '../core/roles';
import { roleSourceOf } from '../core/team/role-source';
import type { Role, RoleSequence } from '../core/roles';
import { demoSetup } from '../core/team/demo';
import { newPlayer, newTeam } from '../core/team/team';
import type { Player, Team } from '../core/team/team';
import { HowToRead } from './HowToRead';
import { useApp } from './app-state';
import { useRoster } from './roster-state';
import { ResetAll } from './ResetAll';
import { TeamDataTable } from './TeamDataTable';
import { useArchive } from './use-archive';
import { useFilesRoster } from './AutoRosters';
import { loadKnownSetters, type KnownSettersByTeam } from '../storage/setters';

/** A new team starts with a generic six and libero, roles only and no names: the coach changes numbers and names if he wants. */
const GENERIC_ROSTER: readonly Role[] = ['setter', 'outside1', 'middle1', 'opposite', 'outside1', 'middle1', 'libero'];

/** One team: name, system, sequence, notes and roster; the roster fills itself from the imported files when empty. */
function TeamEditor({ team, known, onChange }: { team: Team; known: KnownSettersByTeam; /** A team not saved yet (the new team panel): the changes go here. */ onChange?: (next: Team) => void }) {
  const { t } = useApp();
  const { putTeam, removeTeam } = useRoster();
  const draft = onChange !== undefined;
  const edit = (next: Team): void => (onChange ?? putTeam)(next);
  const { missing, fromFiles, reGuessable, withGuesses } = useFilesRoster(team, known);
  const addMissing = () => { if (fromFiles.length > 0) edit({ ...team, players: [...team.players, ...fromFiles] }); };
  const applyGuesses = () => edit(withGuesses());
  const patchPlayer = (team: Team, id: string, patch: Partial<Player>): void => edit({ ...team, players: team.players.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  return (
    <div className="team-editor" data-team-editor={team.id}>
      {team.demo && <p className="muted">{t('teamDemoNote')}</p>}
      <div className="controls">
        <label>{t('teamName')}<input value={team.name} onChange={(e) => edit({ ...team, name: e.target.value })} /></label>
        <label>{t('systemLabel')}
          <select value={team.system} onChange={(e) => edit({ ...team, system: e.target.value as Team['system'] })}>
            <option value="5-1">5-1</option>
            <option value="4-2">4-2</option>
            <option value="6-2">6-2</option>
          </select>
        </label>
        <label>{t('sequenceLabel')}
          <select value={sequenceOf(team)} onChange={(e) => edit({ ...team, sequence: e.target.value as RoleSequence })}>
            <option value="PSC">{t('sequencePSC')}</option>
            <option value="PCS">{t('sequencePCS')}</option>
          </select>
        </label>
        <label>{t('teamNotes')}<input value={team.notes} onChange={(e) => edit({ ...team, notes: e.target.value })} /></label>
        <HowToRead label={t('systemHelpLabel')} text={t('systemHelp')} />
        {!draft && <button type="button" onClick={() => { if (window.confirm(t('teamDeleteConfirm', { name: team.name }))) removeTeam(team.id); }}>{t('teamDelete')}</button>}
      </div>
      {team.players.length === 0 && <p>{t('playerNone')}</p>}
      {reGuessable.length > 0 && (
        <div className="roster-missing" role="note" data-roster-reguess={reGuessable.length}>
          <p>{t('rosterReguess', { n: reGuessable.length })}</p>
          <button type="button" onClick={applyGuesses} data-roster-apply-guess="true">{t('rosterApplyGuess')}</button>
        </div>
      )}
      {missing.length > 0 && team.players.length > 0 && (
        <div className="roster-missing" role="note" data-roster-missing={missing.length}>
          <p>{t('rosterMissing', { list: missing.map((p) => `#${p.number}${p.name ? ` ${p.name}` : ''}`).join(', ') })}</p>
          <button type="button" onClick={addMissing} data-roster-add-missing="true">{t('rosterAddMissing', { n: missing.length })}</button>
        </div>
      )}
      <div className="table-scroll">
        <table className="roster">
          <thead><tr><th>{t('playerJersey')}</th><th>{t('playerRole')}</th><th>{t('playerLabel')}</th><th>{t('playerNotes')}</th><th /></tr></thead>
          <tbody>
            {team.players.map((p) => (
              <tr key={p.id}>
                <td><input type="number" min={0} max={99} className="narrow" aria-label={t('playerJersey')} value={p.jersey} onChange={(e) => patchPlayer(team, p.id, { jersey: Math.max(0, Math.min(99, Number(e.target.value) || 0)) })} /></td>
                <td>
                  <select aria-label={t('playerRole')} value={rosterRole(p.role)} onChange={(e) => patchPlayer(team, p.id, { role: e.target.value as Role, roleSource: 'coach' })}>
                    {ROSTER_ROLES.map((r) => <option key={r} value={r}>{t(`rosterRole.${r}`)}</option>)}
                  </select>
                  {roleSourceOf(p) !== 'coach' && (
                    <span className="muted" data-role-source={roleSourceOf(p)}>
                      {' '}{t(roleSourceOf(p) === 'deduced' ? 'playerRoleDeduced' : 'playerRoleToCheck')}{' '}
                      <button type="button" onClick={() => patchPlayer(team, p.id, { roleSource: 'coach' })}>{t('playerRoleConfirm')}</button>
                    </span>
                  )}
                </td>
                <td><input aria-label={t('playerLabel')} value={p.label} onChange={(e) => patchPlayer(team, p.id, { label: e.target.value })} /></td>
                <td><input aria-label={t('playerNotes')} value={p.notes} onChange={(e) => patchPlayer(team, p.id, { notes: e.target.value })} /></td>
                <td><button type="button" aria-label={t('playerDelete', { n: p.jersey })} onClick={() => edit({ ...team, players: team.players.filter((x) => x.id !== p.id) })}>x</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="buttons">
        <button type="button" className="primary" onClick={() => edit({ ...team, players: [...team.players, newPlayer(Math.max(0, ...team.players.map((p) => p.jersey)) + 1, 'outside1')] })}>{t('playerAdd')}</button>
      </div>
    </div>
  );
}

/**
 * The Teams section: every team in one table (one row per championship with data), sortable and
 * filterable; the arrow opens the team (name, system, sequence, notes, roster) and the card of its data.
 */
export function TeamsView() {
  const { t } = useApp();
  const { teams, putTeam, putLineup, setPick, pick } = useRoster();
  // the new team panel takes the place of the table: name, system, sequence, notes and an optional roster, saved with "Create"
  const [draft, setDraft] = useState<Team | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const archive = useArchive();
  const [known, setKnown] = useState<KnownSettersByTeam>({});
  // biome-ignore lint/correctness/useExhaustiveDependencies: read the setters again after an import (they may be new)
  useEffect(() => { void loadKnownSetters().then(setKnown); }, [archive]);
  const useDemo = () => {
    const demo = demoSetup();
    demo.teams.forEach(putTeam); demo.lineups.forEach(putLineup);
    // Hollywood Blockers are ours, Melodic Spikers the opponent, both with their first-set lineup.
    setPick({ ownTeamId: demo.teams[0]!.id, ownLineupId: demo.lineups[0]!.id, oppTeamId: demo.teams[1]!.id, oppLineupId: demo.lineups[1]!.id });
    setOpenId(demo.teams[0]!.id); setDraft(null);
  };
  /** A team made by hand takes the first empty place (mine, then the opponent): the wheel shows it at once. A place already taken stays. */
  const create = (made: Team) => {
    putTeam(made);
    if (!pick.ownTeamId) setPick({ ownTeamId: made.id }); else if (!pick.oppTeamId) setPick({ oppTeamId: made.id });
    setOpenId(made.id); setDraft(null);
  };

  return (
    <div>
      <section className="card">
        <h2>{t('teamsTitle')}</h2>
        <p className="muted">{t('teamsIntro')}</p>
        {!draft && (
          <div className="buttons">
            <button type="button" className="primary" onClick={() => setDraft({ ...newTeam(''), players: GENERIC_ROSTER.map((role, k) => newPlayer(k + 1, role)) })} data-team-new="true">{t('teamNew')}</button>
            {/* with no team yet, the example teams are offered at once: a new coach tries the app without filling a form */}
            {teams.length === 0 && <button type="button" onClick={useDemo} data-team-demo="true">{t('teamDemo')}</button>}
          </div>
        )}
        {draft && (
          <section className="team-new" aria-label={t('teamNew')} data-team-new-panel="true">
            <h3>{t('teamNew')}</h3>
            <p className="muted">{t('teamNewHelp')}</p>
            <TeamEditor team={draft} known={known} onChange={setDraft} />
            <div className="buttons">
              <button type="button" className="primary" disabled={!draft.name.trim()} onClick={() => create({ ...draft, name: draft.name.trim() })} data-team-create="true">{t('teamCreate')}</button>
              <button type="button" onClick={() => setDraft(null)}>{t('teamNewCancel')}</button>
              <button type="button" onClick={useDemo} data-team-demo="true">{t('teamDemo')}</button>
            </div>
          </section>
        )}
        {!draft && (pick.ownTeamId || pick.oppTeamId) && (
          <div className="pick-clear">
            <ResetAll />
            <p className="muted">{t('resetAllHelp')}</p>
          </div>
        )}
        {draft ? null : teams.length === 0 ? <p data-team-none="true">{t('teamNone')} {t('teamNoneNext')}</p> : (
          <TeamDataTable teams={teams} caption={t('teamsTableCaption')} includeEmpty openTeamId={openId}
            championships={archive.championships} recordsFor={archive.recordsFor} statsFor={archive.statsFor}
            ownId={pick.ownTeamId} oppId={pick.oppTeamId} {...(pick.ownChampionships ? { ownChampionships: pick.ownChampionships } : {})} {...(pick.oppChampionships ? { oppChampionships: pick.oppChampionships } : {})}
            onPick={(p) => setPick(p)}
            detail={(team) => <TeamEditor team={team} known={known} />} />
        )}
      </section>
    </div>
  );
}
