// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';
import type { MatchRecord } from '../core/stats/archive';
import { teamCard } from '../core/stats/team-card';
import type { Team } from '../core/team/team';
import type { StatsEntry } from '../storage/stats';
import { useApp } from './app-state';
import { TeamCardView } from './TeamCardView';
import { SortHeader, TableFilter, TablePager, useTableView } from './table-view';
import { useWeights } from './weights-state';

export interface TeamPick { ownTeamId?: string; oppTeamId?: string; ownChampionships?: string[]; oppChampionships?: string[] }

interface Props {
  teams: readonly Team[];
  /** Every championship a team has matches in ('' = not written in the file). */
  championships: (teamId: string) => string[];
  /** The records and the summed counts of a team in the championships given, over the chosen period. */
  recordsFor: (teamId: string, championships: readonly string[] | undefined) => MatchRecord[];
  statsFor: (teamId: string, championships: readonly string[] | undefined) => StatsEntry | null;
  ownId?: string;
  oppId?: string;
  /** The championships chosen for each team; undefined: the one with the most matches. */
  ownChampionships?: readonly string[];
  oppChampionships?: readonly string[];
  /** Without it the table only lists the teams and their cards (the Data screen): no columns to pick my team and the opponent. */
  onPick?: (pick: TeamPick) => void;
  caption?: string;
  /** Also the teams with no imported match, one row each (the Teams section lists every team). */
  includeEmpty?: boolean;
  /** What the open row shows above the data card (the Teams section: name, system, sequence, notes and roster). */
  detail?: (team: Team) => ReactNode;
  /** A row to open (a team just made). */
  openTeamId?: string | null;
  /** Said after the teams picked, when it was not the coach who picked them (an import filled the empty places). */
  pickedNote?: string;
}

/** One row: a team in one championship. */
interface Row { team: Team; championship: string; key: string; entry: StatsEntry | null }

/**
 * The teams with loaded data, one row per team and championship: a club often has the same name in more championships with different
 * squads, so the coach says which ones to use. "My team" (the one whose starting line-up the coach decides) and the opponent: one team
 * per column, never the same team in both; in a column more rows of the same team can be ticked, and their matches are used together.
 * The arrow of a row opens the card of that team in that championship.
 */
export function TeamDataTable(props: Props) {
  const rows: Row[] = [];
  for (const team of props.teams) {
    for (const championship of props.championships(team.id)) {
      const entry = props.statsFor(team.id, [championship]);
      if (entry) rows.push({ team, championship, key: `${team.id}|${championship}`, entry });
    }
    if (props.includeEmpty && !rows.some((r) => r.team.id === team.id)) rows.push({ team, championship: '', key: `${team.id}|`, entry: null });
  }
  if (rows.length === 0) return null;
  return <TeamTable {...props} rows={rows} />;
}

function TeamTable({ rows, championships, recordsFor, ownId = '', oppId = '', ownChampionships, oppChampionships, onPick, caption, detail, openTeamId, pickedNote }: Props & { rows: Row[] }) {
  const { t } = useApp();
  const { k } = useWeights();
  const [open, setOpen] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: open the row of a team just made, once
  useEffect(() => { if (openTeamId) setOpen(rows.find((r) => r.team.id === openTeamId)?.key ?? null); }, [openTeamId]);
  const champText = (c: string) => c || t('teamDataNoChamp');
  const pinned = useCallback((r: Row) => !!openTeamId && r.team.id === openTeamId, [openTeamId]);
  const view = useTableView(rows, [
    { key: 'name', sort: (r) => `${r.team.name}\u0000${r.championship}` },
    { key: 'championship', sort: (r) => r.championship || '\ufffe' },
    { key: 'matches', sort: (r) => r.entry?.matches ?? 0 },
  ], (r) => `${r.team.name} ${champText(r.championship)}`, { key: 'name', dir: 'asc' }, pinned);
  const pickable = onPick !== undefined;
  // nothing chosen yet for a team: its championship with the most matches (never a sum the coach did not ask for)
  const chosen = (id: string, champs: readonly string[] | undefined): readonly string[] => champs ?? championships(id).slice(0, 1);
  const isPicked = (r: Row, id: string, champs: readonly string[] | undefined) => r.team.id === id && (!r.entry || chosen(id, champs).includes(r.championship));
  /** A tick on a row: another team takes the column with that championship; the same team adds or removes the championship. */
  const toggle = (r: Row, id: string, champs: readonly string[] | undefined): { id: string; champs: string[] } => {
    // a team with no data: no championship to choose
    if (!r.entry) return r.team.id === id ? { id: '', champs: [] } : { id: r.team.id, champs: [] };
    if (r.team.id !== id) return { id: r.team.id, champs: [r.championship] };
    const now = chosen(id, champs);
    const next = now.includes(r.championship) ? now.filter((c) => c !== r.championship) : [...now, r.championship];
    return next.length === 0 ? { id: '', champs: [] } : { id, champs: next };
  };
  const pickOwn = (r: Row): void => { const n = toggle(r, ownId, ownChampionships); onPick?.({ ownTeamId: n.id, ...(n.champs.length > 0 ? { ownChampionships: n.champs } : {}), ...(n.id && oppId === n.id ? { oppTeamId: '' } : {}) }); };
  const pickOpp = (r: Row): void => { const n = toggle(r, oppId, oppChampionships); onPick?.({ oppTeamId: n.id, ...(n.champs.length > 0 ? { oppChampionships: n.champs } : {}), ...(n.id && ownId === n.id ? { ownTeamId: '' } : {}) }); };
  const label = (id: string, champs: readonly string[] | undefined) => {
    const name = rows.find((x) => x.team.id === id)?.team.name;
    const champsShown = rows.some((x) => x.team.id === id && x.entry) ? ` (${chosen(id, champs).map(champText).join(', ')})` : '';
    return name ? `${name}${champsShown}` : undefined;
  };
  return (
    <div className="team-data-wrap">
      {/* the teams picked stay in view even when the filter or the page hides their rows */}
      {pickable && (
        <p className="team-data-picked" data-team-data-picked="true">{t('teamDataPicked', { own: label(ownId, ownChampionships) ?? t('teamDataNoPick'), opp: label(oppId, oppChampionships) ?? t('teamDataNoPick') })}{pickedNote && <span className="muted" data-team-data-picked-note="true"> {pickedNote}</span>}</p>
      )}
      {pickable && <p className="muted team-data-hint">{t('teamDataHint')}</p>}
      <TableFilter view={view} label={t('teamDataFilter')} />
      <div className="table-wrap">
        <table className="team-data" data-team-data-table="true">
          <caption>{caption ?? t('teamDataCaption')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('teamDataCard')}</th>
              <SortHeader view={view} column="name">{t('teamDataTeam')}</SortHeader>
              <SortHeader view={view} column="championship">{t('teamDataChampionship')}</SortHeader>
              <SortHeader view={view} column="matches">{t('teamDataMatches')}</SortHeader>
              {/* on a phone the two headings are short, so the ticks stay on the screen: the full words are still the name of the column */}
              {pickable && (['lineupOwn', 'lineupOpponent'] as const).map((key) => (
                <th key={key} scope="col" aria-label={t(key)}><span className="if-wide">{t(key)}</span><span className="if-narrow" aria-hidden="true">{t(key === 'lineupOwn' ? 'teamDataOwnShort' : 'teamDataOppShort')}</span></th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.rows.map((r) => {
              const isOpen = open === r.key;
              const cardId = `team-card-${r.key.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
              const own = isPicked(r, ownId, ownChampionships);
              const opp = isPicked(r, oppId, oppChampionships);
              const name = `${r.team.name} (${champText(r.championship)})`;
              return (
                <Fragment key={r.key}>
                <tr data-team-row={r.team.id} data-team-championship-row={r.championship} className={own ? 'is-own' : opp ? 'is-opp' : ''}>
                  <td>
                    <button type="button" className="team-card-toggle" aria-expanded={isOpen} aria-controls={isOpen ? cardId : undefined} aria-label={t(isOpen ? 'teamCardClose' : 'teamCardOpen', { name })} onClick={() => setOpen(isOpen ? null : r.key)} data-team-card-open={r.team.id}>
                      <span aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
                    </button>
                  </td>
                  <th scope="row">{r.team.name}{r.entry && <span className="if-narrow muted" data-team-championship-line="true">{champText(r.championship)}</span>}</th>
                  <td data-team-championship={r.team.id}>{r.entry ? champText(r.championship) : '-'}</td>
                  <td>{r.entry?.matches ?? 0}{r.entry && r.entry.withSequence > 0 && <> <span className="team-data-seq">{t('teamDataSeq', { seq: r.entry.withSequence })}</span></>}</td>
                  {pickable && <><td><input type="checkbox" checked={own} onChange={() => pickOwn(r)} aria-label={`${t('lineupOwn')}: ${name}`} data-team-own={r.team.id} /></td>
                  <td><input type="checkbox" checked={opp} onChange={() => pickOpp(r)} aria-label={`${t('lineupOpponent')}: ${name}`} data-team-opp={r.team.id} /></td></>}
                </tr>
                {isOpen && (
                  <tr className="team-card-row">
                    <td colSpan={pickable ? 6 : 4}>
                      <div className="team-card-detail">
                        {detail?.(r.team)}
                        {r.entry && <TeamCardView id={cardId} team={r.team} card={teamCard(recordsFor(r.team.id, [r.championship]), k)} />}
                      </div>
                    </td>
                  </tr>
                )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <TablePager view={view} />
    </div>
  );
}
