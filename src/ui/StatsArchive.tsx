// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
// The archive of matches: the list, the names written in the files matched to the teams of MatchUp (decided by the user, only
// suggested by the app), and the trend of each rotation match by match.
import { useState } from 'react';
import { latestMatches, normName, recordsOfTeam, suggestTeam, type MatchRecord } from '../core/stats/archive';
import type { Aliases } from '../storage/matches';
import { useApp } from './app-state';
import { SortHeader, TableFilter, TablePager, useTableView } from './table-view';

const pct = (won: number, rallies: number): string => (rallies === 0 ? '-' : `${Math.round((won / rallies) * 100)}%`);

interface Props {
  records: MatchRecord[];
  aliases: Aliases;
  teams: readonly { id: string; name: string }[];
  /** Teams whose trend is shown (the two picked in the team picker). */
  focus: readonly string[];
  onDelete: (id: string) => void;
  /** Deletes more matches at once (the names left without matches lose their match with a team). */
  onDeleteMany: (ids: readonly string[]) => void;
  onMatch: (name: string, teamId: string) => void;
  onUnmatch: (name: string) => void;
}

export function StatsArchive({ records, aliases, teams, focus, onDelete, onDeleteMany, onMatch, onUnmatch }: Props) {
  const { t } = useApp();
  const [picked, setPicked] = useState<Record<string, string>>({});
  // Matches flagged for deletion, and the second step that asks to confirm (nothing is deleted with one tap).
  const [flagged, setFlagged] = useState<ReadonlySet<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  // The match whose own button was pressed: the row asks to confirm in place, where the finger is.
  const [asking, setAsking] = useState<string | null>(null);
  const teamName = (id: string | null): string | null => (id ? teams.find((x) => x.id === id)?.name ?? null : null);
  const ordered = latestMatches(records, null);
  const view = useTableView(ordered, [
    { key: 'date', sort: (r) => r.playedOn ?? '' },
    { key: 'team', sort: (r) => r.teamName },
    { key: 'opponent', sort: (r) => r.opponentName ?? '' },
    { key: 'championship', sort: (r) => r.championship ?? '' },
    { key: 'source', sort: (r) => r.source },
    { key: 'rallies', sort: (r) => r.data.sample.rallies },
  ], (r) => `${r.playedOn ?? ''} ${r.teamName} ${r.opponentName ?? ''} ${r.championship ?? ''} ${t(`st.src.${r.source}`)} ${teamName(r.teamId) ?? ''}`, { key: 'date', dir: 'desc' });
  const chosen = ordered.filter((r) => flagged.has(r.id));
  // "all" is every match the filter keeps, on every page: filter by a championship or a team, then delete only those
  const allFlagged = view.all.length > 0 && view.all.every((r) => flagged.has(r.id));
  const flag = (id: string) => { setConfirming(false); setFlagged((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; }); };
  const flagAll = () => { setConfirming(false); setFlagged((cur) => { const n = new Set(cur); for (const r of view.all) { if (allFlagged) n.delete(r.id); else n.add(r.id); } return n; }); };
  const deleteChosen = () => { onDeleteMany(chosen.map((r) => r.id)); setFlagged(new Set()); setConfirming(false); };
  const dateOf = (r: MatchRecord): string => r.playedOn ?? t('st.arch.unknownDate');

  const waiting = new Map<string, string>();
  for (const r of records) if (r.teamId === null || !teamName(r.teamId)) if (!waiting.has(normName(r.teamName))) waiting.set(normName(r.teamName), r.teamName);
  const matched = Object.entries(aliases).filter(([, id]) => teamName(id));
  const original = (key: string): string => records.find((r) => normName(r.teamName) === key)?.teamName ?? key;

  const trend = (id: string) => {
    const mine = recordsOfTeam(records, id).filter((r) => r.source !== 'manual');
    const chrono = [...latestMatches(mine, null)].reverse();
    const name = teamName(id) ?? id;
    return (
      <div key={id} data-view="history">
        <h3>{t('st.hist.title', { team: name })}</h3>
        {chrono.length < 2 ? <p className="muted">{t('st.hist.one')}</p> : (
          <>
            <p className="muted">{t('st.hist.help')}</p>
            {(['bp', 'cp'] as const).map((ph) => (
              <div className="table-wrap" key={ph}>
                <table className="starts">
                  <caption>{t(`st.hist.${ph}`)}</caption>
                  <thead><tr><th scope="col">{t('st.hist.match')}</th>{[1, 2, 3, 4, 5, 6].map((p) => <th key={p} scope="col">{t('rotation', { n: p })}</th>)}</tr></thead>
                  <tbody>
                    {chrono.map((r) => (
                      <tr key={r.id}>
                        <th scope="row">{dateOf(r)}{r.opponentName ? ` - ${r.opponentName}` : ''}</th>
                        {[1, 2, 3, 4, 5, 6].map((p) => {
                          const c = r.data.rotations.find((x) => x.setterPosition === p)?.[ph];
                          return <td key={p}>{c ? `${c.won}/${c.rallies} (${pct(c.won, c.rallies)})` : '-'}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </>
        )}
      </div>
    );
  };

  return (
    <>
      <section className="card" data-view="archive">
        <h2>{t('st.arch.title')}</h2>
        <p className="muted">{t('st.arch.help')}</p>
        {ordered.length === 0 ? <p>{t('st.arch.empty')}</p> : (
          <>
          <TableFilter view={view} label={t('st.arch.filter')} />
          <div className="table-wrap">
            <table className="starts stacked" data-table="archive">
              <thead><tr>
                <th scope="col"><input type="checkbox" checked={allFlagged} onChange={flagAll} aria-label={t('st.arch.selectAll')} data-arch-select-all="true" /></th>
                <SortHeader view={view} column="date">{t('st.arch.date')}</SortHeader>
                <SortHeader view={view} column="team">{t('st.arch.nameInFile')}</SortHeader>
                <SortHeader view={view} column="opponent">{t('st.arch.opponent')}</SortHeader>
                <SortHeader view={view} column="championship">{t('teamDataChampionship')}</SortHeader>
                <SortHeader view={view} column="source">{t('st.arch.source')}</SortHeader>
                <SortHeader view={view} column="rallies">{t('st.arch.rallies')}</SortHeader>
                <th scope="col">{t('st.arch.team')}</th><th scope="col" />
              </tr></thead>
              <tbody>
                {view.rows.map((r) => (
                  <tr key={r.id} className={flagged.has(r.id) ? 'is-flagged' : undefined}>
                    <td className="row-check"><input type="checkbox" checked={flagged.has(r.id)} onChange={() => flag(r.id)} aria-label={t('st.arch.selectOne', { name: r.teamName, date: dateOf(r) })} data-arch-select={r.id} /></td>
                    <th scope="row">{dateOf(r)}</th>
                    <td data-label={t('st.arch.nameInFile')}>{r.teamName}</td>
                    <td data-label={t('st.arch.opponent')}>{r.opponentName ?? '-'}</td>
                    <td data-label={t('teamDataChampionship')}>{r.championship ?? '-'}</td>
                    <td data-label={t('st.arch.source')}>{t(`st.src.${r.source}`)}</td>
                    <td data-label={t('st.arch.rallies')}>{r.data.sample.rallies}</td>
                    <td data-label={t('st.arch.team')} data-arch-team={r.id}>{teamName(r.teamId) ?? t('st.arch.unmatched')}</td>
                    <td>{asking === r.id
                      ? <span role="alert" className="row-ask" data-arch-ask={r.id}><button type="button" className="danger" onClick={() => { onDelete(r.id); setAsking(null); }} data-arch-delete-one-confirm={r.id}>{t('st.arch.confirmYes1')}</button> <button type="button" onClick={() => setAsking(null)}>{t('st.arch.confirmNo')}</button></span>
                      : <button type="button" aria-label={t('st.arch.deleteOne', { name: r.teamName, date: dateOf(r) })} onClick={() => setAsking(r.id)} data-arch-delete-one={r.id}>{t('st.arch.delete')}</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TablePager view={view} />
          </>
        )}
        {ordered.length > 0 && (
          <div className="buttons" data-arch-bulk="true">
            {!confirming ? (
              <button type="button" disabled={chosen.length === 0} onClick={() => setConfirming(true)} data-arch-delete-chosen="true">{t('st.arch.deleteChosen', { n: chosen.length })}</button>
            ) : (
              <>
                <p role="alert">{chosen.length === 1 ? t('st.arch.confirm1') : t('st.arch.confirm', { n: chosen.length })}</p>
                <button type="button" className="danger" onClick={deleteChosen} data-arch-delete-confirm="true">{chosen.length === 1 ? t('st.arch.confirmYes1') : t('st.arch.confirmYes', { n: chosen.length })}</button>
                <button type="button" onClick={() => setConfirming(false)}>{t('st.arch.confirmNo')}</button>
              </>
            )}
          </div>
        )}
      </section>

      <section className="card" data-view="names">
        <h2>{t('st.names.title')}</h2>
        <p className="muted">{t('st.names.help')}</p>
        {waiting.size === 0 ? <p>{t('st.names.none')}</p> : (
          <ul>
            {[...waiting.entries()].map(([key, name]) => {
              const suggested = suggestTeam(name, teams);
              const value = picked[key] ?? '';
              return (
                <li key={key}>
                  <label>{t('st.names.pick', { name })}
                    <select value={value} onChange={(e) => setPicked({ ...picked, [key]: e.target.value })}>
                      <option value="">{t('st.names.choose')}</option>
                      {teams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </select>
                  </label>
                  {suggested && <span className="muted"> {t('st.names.suggest', { team: teamName(suggested) ?? '' })} {value !== suggested && <button type="button" onClick={() => setPicked({ ...picked, [key]: suggested })}>{teamName(suggested)}</button>}</span>}
                  {' '}<button type="button" disabled={!value} onClick={() => { onMatch(name, value); setPicked({ ...picked, [key]: '' }); }}>{t('st.names.matchBtn')}</button>
                </li>
              );
            })}
          </ul>
        )}
        {matched.length > 0 && (
          <>
            <h3>{t('st.names.matched')}</h3>
            <ul>
              {matched.map(([key, id]) => (
                <li key={key}>
                  {t('st.names.is', { name: original(key), team: teamName(id) ?? '' })}{' '}
                  <button type="button" aria-label={t('st.names.undo', { name: original(key) })} onClick={() => onUnmatch(original(key))} data-name-unmatch="true">{t('st.names.unmatch')}</button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card">{[...new Set(focus.filter(Boolean))].map(trend)}</section>
    </>
  );
}
