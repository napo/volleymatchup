// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useState } from 'react';
import { ALL_ROLES } from '../core/roles';
import type { Role } from '../core/roles';
import { demoSetup } from '../core/team/demo';
import { newPlayer, newTeam } from '../core/team/team';
import type { Player, Team } from '../core/team/team';
import { useApp } from './app-state';
import { useRoster } from './roster-state';

export function TeamsView() {
  const { t } = useApp();
  const { teams, putTeam, removeTeam, putLineup, setPick } = useRoster();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const team = teams.find((x) => x.id === selectedId) ?? teams[0] ?? null;

  const edit = (next: Team): void => putTeam(next);
  const patchPlayer = (team: Team, id: string, patch: Partial<Player>): void => edit({ ...team, players: team.players.map((p) => (p.id === id ? { ...p, ...patch } : p)) });

  return (
    <div>
      <section className="card">
        <h2>{t('teamsTitle')}</h2>
        <p className="muted">{t('teamsIntro')}</p>
        <form className="controls" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; const created = newTeam(name.trim()); putTeam(created); setSelectedId(created.id); setName(''); }}>
          <label>{t('teamName')}<input value={name} onChange={(e) => setName(e.target.value)} /></label>
          <button type="submit" className="primary">{t('teamNew')}</button>
          <button type="button" onClick={() => {
            const demo = demoSetup();
            demo.teams.forEach(putTeam); demo.lineups.forEach(putLineup);
            // Hollywood Blockers are ours, Melodic Spikers the opponent, both with their first-set lineup.
            setPick({ ownTeamId: demo.teams[0]!.id, ownLineupId: demo.lineups[0]!.id, oppTeamId: demo.teams[1]!.id, oppLineupId: demo.lineups[1]!.id });
            setSelectedId(demo.teams[0]!.id);
          }}>{t('teamDemo')}</button>
        </form>
        {teams.length === 0 ? <p>{t('teamNone')}</p> : (
          <div className="controls">
            <label>{t('teamSelect')}
              <select value={team?.id ?? ''} onChange={(e) => setSelectedId(e.target.value)}>
                {teams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label>
          </div>
        )}
      </section>
      {team && (
        <section className="card" aria-label={team.name}>
          <h2>{team.name}</h2>
          {team.demo && <p className="muted">{t('teamDemoNote')}</p>}
          <div className="controls">
            <label>{t('teamName')}<input value={team.name} onChange={(e) => edit({ ...team, name: e.target.value })} /></label>
            <label>{t('teamNotes')}<input value={team.notes} onChange={(e) => edit({ ...team, notes: e.target.value })} /></label>
            <label>{t('systemLabel')}
              <select value={team.system} onChange={(e) => edit({ ...team, system: e.target.value as Team['system'] })}>
                <option value="5-1">5-1</option>
                <option value="6-2">6-2</option>
              </select>
            </label>
            <button type="button" onClick={() => { removeTeam(team.id); setSelectedId(null); }}>{t('teamDelete')}</button>
          </div>
          {team.players.length === 0 && <p>{t('playerNone')}</p>}
          <div className="table-scroll">
            <table className="roster">
              <thead><tr><th>{t('playerJersey')}</th><th>{t('playerRole')}</th><th>{t('playerLabel')}</th><th>{t('playerNotes')}</th><th /></tr></thead>
              <tbody>
                {team.players.map((p) => (
                  <tr key={p.id}>
                    <td><input type="number" min={0} max={99} className="narrow" aria-label={t('playerJersey')} value={p.jersey} onChange={(e) => patchPlayer(team, p.id, { jersey: Math.max(0, Math.min(99, Number(e.target.value) || 0)) })} /></td>
                    <td>
                      <select aria-label={t('playerRole')} value={p.role} onChange={(e) => patchPlayer(team, p.id, { role: e.target.value as Role })}>
                        {ALL_ROLES.map((r) => <option key={r} value={r}>{t(`role.${r}`)} - {t(`roleName.${r}`)}</option>)}
                      </select>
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
        </section>
      )}
    </div>
  );
}
