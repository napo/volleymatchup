// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useApp } from './app-state';
import { sidesOf, useRoster } from './roster-state';

/** Choice of our team and lineup and of the opponent ones. Shared by the court of the wheel, the Lineups and the Tactics sections. */
export function TeamPicker({ onChange }: { onChange?: () => void }) {
  const { t } = useApp();
  const roster = useRoster();
  const { own, opp } = sidesOf(roster, null, 1);
  const team = (id: 'ownTeamId' | 'oppTeamId', lineupId: 'ownLineupId' | 'oppLineupId', label: string, teamId: string, current: string | undefined) => {
    // A team never plays itself: the team picked on the other side is not offered here.
    const otherId = id === 'ownTeamId' ? roster.pick.oppTeamId : roster.pick.ownTeamId;
    const lineups = roster.lineups.filter((l) => l.teamId === teamId);
    return (
      <>
        <label>{label}
          <select value={roster.pick[id]} onChange={(e) => { roster.setPick({ [id]: e.target.value, [lineupId]: '' }); onChange?.(); }}>
            <option value="">{t('lineupNoTeam')}</option>
            {roster.teams.filter((x) => x.id !== otherId || x.id === teamId).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </label>
        {lineups.length > 0 && (
          <label>{t('lineupSelect')}
            <select value={current ?? ''} onChange={(e) => { roster.setPick({ [lineupId]: e.target.value }); onChange?.(); }}>
              {lineups.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </label>
        )}
      </>
    );
  };
  return (
    <div className="controls">
      {team('ownTeamId', 'ownLineupId', t('lineupOwn'), roster.pick.ownTeamId, own.lineup?.id)}
      {team('oppTeamId', 'oppLineupId', t('lineupOpponent'), roster.pick.oppTeamId, opp.lineup?.id)}
    </div>
  );
}
