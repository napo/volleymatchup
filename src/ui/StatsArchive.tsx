// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
// The archive of matches: the list, the names written in the files matched to the teams of MatchUp (decided by the user, only
// suggested by the app), and the trend of each rotation match by match.
import { useState } from 'react';
import { latestMatches, normName, recordsOfTeam, suggestTeam, type MatchRecord } from '../core/stats/archive';
import type { Aliases } from '../storage/matches';
import { useApp } from './app-state';

const pct = (won: number, rallies: number): string => (rallies === 0 ? '-' : `${Math.round((won / rallies) * 100)}%`);

interface Props {
  records: MatchRecord[];
  aliases: Aliases;
  teams: readonly { id: string; name: string }[];
  /** Teams whose trend is shown (the two picked in the team picker). */
  focus: readonly string[];
  onDelete: (id: string) => void;
  onMatch: (name: string, teamId: string) => void;
  onUnmatch: (name: string) => void;
}

export function StatsArchive({ records, aliases, teams, focus, onDelete, onMatch, onUnmatch }: Props) {
  const { t } = useApp();
  const [picked, setPicked] = useState<Record<string, string>>({});
  const teamName = (id: string | null): string | null => (id ? teams.find((x) => x.id === id)?.name ?? null : null);
  const ordered = latestMatches(records, null);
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
          <div className="table-wrap">
            <table className="starts">
              <thead><tr>
                <th scope="col">{t('st.arch.date')}</th><th scope="col">{t('st.arch.nameInFile')}</th><th scope="col">{t('st.arch.opponent')}</th>
                <th scope="col">{t('st.arch.source')}</th><th scope="col">{t('st.arch.rallies')}</th><th scope="col">{t('st.arch.team')}</th><th scope="col" />
              </tr></thead>
              <tbody>
                {ordered.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">{dateOf(r)}</th>
                    <td>{r.teamName}</td>
                    <td>{r.opponentName ?? '-'}</td>
                    <td>{t(`st.src.${r.source}`)}</td>
                    <td>{r.data.sample.rallies}</td>
                    <td>{teamName(r.teamId) ?? t('st.arch.unmatched')}</td>
                    <td><button type="button" aria-label={t('st.arch.deleteOne', { name: r.teamName, date: dateOf(r) })} onClick={() => onDelete(r.id)}>{t('st.arch.delete')}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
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
                  <button type="button" aria-label={t('st.names.undo', { name: original(key) })} onClick={() => onUnmatch(original(key))}>{t('st.arch.delete')}</button>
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
