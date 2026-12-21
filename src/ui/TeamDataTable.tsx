// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { Fragment, useState } from 'react';
import type { MatchRecord } from '../core/stats/archive';
import { teamCard } from '../core/stats/team-card';
import type { Team } from '../core/team/team';
import type { StatsByTeam } from '../storage/stats';
import { useApp } from './app-state';
import { TeamCardView } from './TeamCardView';

/** The championships of the matches of a team, as written in the files: most matches first. */
export function championshipsOf(records: readonly MatchRecord[]): string {
  const count = new Map<string, number>();
  for (const r of records) { const c = r.championship?.trim(); if (c) count.set(c, (count.get(c) ?? 0) + 1); }
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c).join(', ');
}

interface Props {
  teams: readonly Team[];
  stats: StatsByTeam;
  recordsOf: (teamId: string) => MatchRecord[];
  ownId?: string;
  oppId?: string;
  /** Without it the table only lists the teams and their cards (the Statistics screen): no columns to pick my team and the opponent. */
  onPick?: (pick: { ownTeamId?: string; oppTeamId?: string }) => void;
  caption?: string;
}

/**
 * The teams with loaded data, one row each: which one is "my team" (the one whose starting line-up the coach decides) and which one
 * is the opponent. One team per column, and never the same team in both: picking a team in one column takes it out of the other.
 * The arrow of a row opens the card of the team, from the same matches the analysis uses.
 */
export function TeamDataTable({ teams, stats, recordsOf, ownId = '', oppId = '', onPick, caption }: Props) {
  const { t } = useApp();
  const [open, setOpen] = useState<string | null>(null);
  const rows = teams.filter((x) => stats[x.id]).sort((a, b) => a.name.localeCompare(b.name));
  if (rows.length === 0) return null;
  const pickable = onPick !== undefined;
  const pickOwn = (id: string): void => onPick?.({ ownTeamId: id, ...(oppId === id ? { oppTeamId: '' } : {}) });
  const pickOpp = (id: string): void => onPick?.({ oppTeamId: id, ...(ownId === id ? { ownTeamId: '' } : {}) });
  return (
    <table className="team-data" data-team-data-table="true">
      <caption>{caption ?? t('teamDataCaption')}</caption>
      <thead>
        <tr><th scope="col">{t('teamDataCard')}</th><th scope="col">{t('teamDataTeam')}</th><th scope="col">{t('teamDataChampionship')}</th><th scope="col">{t('teamDataMatches')}</th>{pickable && <><th scope="col">{t('lineupOwn')}</th><th scope="col">{t('lineupOpponent')}</th></>}</tr>
      </thead>
      <tbody>
        {rows.map((x) => {
          const e = stats[x.id]!;
          const isOpen = open === x.id;
          const cardId = `team-card-${x.id}`;
          return (
            <Fragment key={x.id}>
            <tr data-team-row={x.id} className={x.id === ownId ? 'is-own' : x.id === oppId ? 'is-opp' : ''}>
              <td>
                <button type="button" className="team-card-toggle" aria-expanded={isOpen} aria-controls={isOpen ? cardId : undefined} aria-label={t(isOpen ? 'teamCardClose' : 'teamCardOpen', { name: x.name })} onClick={() => setOpen(isOpen ? null : x.id)} data-team-card-open={x.id}>
                  <span aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
                </button>
              </td>
              <th scope="row">{x.name}</th>
              <td data-team-championship={x.id}>{championshipsOf(recordsOf(x.id)) || '-'}</td>
              <td>{t('teamDataMatchCount', { n: e.matches, seq: e.withSequence })}</td>
              {pickable && <><td><input type="radio" name="team-data-own" checked={x.id === ownId} onChange={() => pickOwn(x.id)} aria-label={`${t('lineupOwn')}: ${x.name}`} data-team-own={x.id} /></td>
              <td><input type="radio" name="team-data-opp" checked={x.id === oppId} onChange={() => pickOpp(x.id)} aria-label={`${t('lineupOpponent')}: ${x.name}`} data-team-opp={x.id} /></td></>}
            </tr>
            {isOpen && (
              <tr className="team-card-row">
                <td colSpan={pickable ? 6 : 4}><TeamCardView id={cardId} team={x} card={teamCard(recordsOf(x.id))} /></td>
              </tr>
            )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
