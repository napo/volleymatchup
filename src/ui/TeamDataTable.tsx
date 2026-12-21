// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { StatsByTeam } from '../storage/stats';
import { useApp } from './app-state';

interface Props {
  teams: readonly { id: string; name: string }[];
  stats: StatsByTeam;
  ownId: string;
  oppId: string;
  onPick: (pick: { ownTeamId?: string; oppTeamId?: string }) => void;
}

/**
 * The teams with loaded data, one row each: which one is "my team" (the one whose starting line-up the coach decides) and which one
 * is the opponent. One team per column, and never the same team in both: picking a team in one column takes it out of the other.
 */
export function TeamDataTable({ teams, stats, ownId, oppId, onPick }: Props) {
  const { t } = useApp();
  const rows = teams.filter((x) => stats[x.id]).sort((a, b) => a.name.localeCompare(b.name));
  if (rows.length === 0) return null;
  const pickOwn = (id: string): void => onPick({ ownTeamId: id, ...(oppId === id ? { oppTeamId: '' } : {}) });
  const pickOpp = (id: string): void => onPick({ oppTeamId: id, ...(ownId === id ? { ownTeamId: '' } : {}) });
  return (
    <table className="team-data" data-team-data-table="true">
      <caption>{t('teamDataCaption')}</caption>
      <thead>
        <tr><th scope="col">{t('teamDataTeam')}</th><th scope="col">{t('teamDataMatches')}</th><th scope="col">{t('lineupOwn')}</th><th scope="col">{t('lineupOpponent')}</th></tr>
      </thead>
      <tbody>
        {rows.map((x) => {
          const e = stats[x.id]!;
          return (
            <tr key={x.id} data-team-row={x.id} className={x.id === ownId ? 'is-own' : x.id === oppId ? 'is-opp' : ''}>
              <th scope="row">{x.name}</th>
              <td>{t('teamDataMatchCount', { n: e.matches, seq: e.withSequence })}</td>
              <td><input type="radio" name="team-data-own" checked={x.id === ownId} onChange={() => pickOwn(x.id)} aria-label={`${t('lineupOwn')}: ${x.name}`} data-team-own={x.id} /></td>
              <td><input type="radio" name="team-data-opp" checked={x.id === oppId} onChange={() => pickOpp(x.id)} aria-label={`${t('lineupOpponent')}: ${x.name}`} data-team-opp={x.id} /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
