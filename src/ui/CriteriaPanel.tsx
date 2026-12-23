// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { sequenceOf } from '../core/roles';
import { useEffect, useMemo, useState } from 'react';
import { combine, CRITERIA, ranksOf, sortBy, type CombinedRow, type Criterion } from '../core/combined/combine';
import { COACH_ENGINE_VERSION, MIN_DECISIONS, sameStart, type DecisionRecord, type StartKey } from '../core/coach/coach';
import { setterPositionOfRotation } from '../core/rotation/types';
import { estimateStarts, hasStats, teamStatsFromData } from '../core/stats/profile';
import type { Candidate, Filter } from '../core/tactics/evaluate';
import { toCsv } from '../exchange/csv';
import { downloadBytes } from '../platform/download';
import { STATS_ENGINE_VERSION } from '../core/stats/profile';
import { loadStats, type StatsByTeam } from '../storage/stats';
import { useApp } from './app-state';
import { makeId, useCoach } from './coach-state';
import { useNav } from './nav';
import { useRoster } from './roster-state';
import { useWeights } from './weights-state';

const pct = (v: number | null): string => (v === null ? '-' : `${Math.round(v * 100)}%`);
const key = (r: { ra0: number; aServesFirst: boolean }): string => `${r.ra0}-${r.aServesFirst}`;

/** The criteria that cannot be computed without the data of both teams. */
const NEEDS_DATA: readonly Criterion[] = ['stats', 'compromise', 'robust'];

/**
 * The starts judged by several criteria at once: the coach's requests, the data, a compromise and the worst case.
 * It opens on the requests, the one criterion that needs no data. `onRequests` sends to the place where requests are written.
 */
export function CriteriaPanel({ candidates, hasIntents, filter, intents = [], onRequests }: { candidates: Candidate[]; hasIntents: boolean; filter: Filter; intents?: unknown[]; onRequests?: () => void }) {
  const { t } = useApp();
  const coach = useCoach();
  const [reason, setReason] = useState('');
  const [saved, setSaved] = useState('');
  const roster = useRoster();
  const go = useNav();
  const [stats, setStats] = useState<StatsByTeam>({});
  const [criterion, setCriterion] = useState<Criterion>('tactics');
  const weights = useWeights();
  const { tactics: wT, stats: wS } = weights.criteria;
  const setWT = (n: number) => weights.change({ ...weights, criteria: { ...weights.criteria, tactics: n } });
  const setWS = (n: number) => weights.change({ ...weights, criteria: { ...weights.criteria, stats: n } });
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => { let c = false; void loadStats().then((s) => { if (!c) setStats(s); }); return () => { c = true; }; }, []);

  const A = stats[roster.pick.ownTeamId] ? teamStatsFromData(stats[roster.pick.ownTeamId]!.data, weights.k) : null;
  const B = stats[roster.pick.oppTeamId] ? teamStatsFromData(stats[roster.pick.oppTeamId]!.data, weights.k) : null;
  const haveStats = hasStats(A) && hasStats(B);
  const statRows = useMemo(
    () => (hasStats(A) && hasStats(B) ? estimateStarts(A, B, filter.oppStart, filter.firstServe === 'both' ? 'both' : filter.firstServe === 'own') : null),
    [A, B, filter],
  );
  const rows = useMemo(() => sortBy(combine(candidates, statRows, { tactics: wT, stats: wS }, hasIntents, coach.personal ? coach.personal.weights : null), criterion), [candidates, statRows, wT, wS, hasIntents, criterion, coach.personal]);
  // Only a start the coach tapped is selected: the first of the order is never chosen in their place.
  const selected: CombinedRow | null = rows.find((r) => key(r) === chosen) ?? null;
  const startText = (r: CombinedRow): string => t('startText', { n: setterPositionOfRotation(r.ra0), who: r.aServesFirst ? t('firstOwn') : t('firstOpp') });
  const needsBoth = criterion === 'compromise' || criterion === 'robust';
  const unavailable = rows.length > 0 && rows.every((r) => r.values[criterion] === null);

  const exportCsv = (): void => {
    const header = ['start_setter_position', 'first_serve', 'tactical_index', 'set_win_estimate', 'reliability', 'min_rallies', 'compromise_0_100', 'worst_case_0_100', 'musts_missed_against_opponent_starts', 'non_dominated', 'sort_criterion', 'weight_requests', 'weight_data', 'engine_version'];
    const body = rows.map((r) => [
      setterPositionOfRotation(r.ra0), r.aServesFirst ? 'own' : 'opponent', r.tactical, r.statWin === null ? null : Math.round(r.statWin * 10000) / 10000, r.reliability, r.minRallies,
      r.values.compromise === null ? null : Math.round(r.values.compromise * 100), r.values.robust === null ? null : Math.round(r.values.robust * 100),
      r.mandatoryFailures, r.nonDominated, criterion, wT, wS, STATS_ENGINE_VERSION,
    ]);
    downloadBytes('matchup-criteria.csv', toCsv(header, body), 'text/csv');
  };
  const save = (chosenRow: CombinedRow): void => {
    const own = roster.teams.find((x) => x.id === roster.pick.ownTeamId), opp = roster.teams.find((x) => x.id === roster.pick.oppTeamId);
    const ownLineup = roster.lineups.find((x) => x.id === roster.pick.ownLineupId), oppLineup = roster.lineups.find((x) => x.id === roster.pick.oppLineupId);
    const recommended: StartKey | null = rows[0] ? { ra0: rows[0].ra0, aServesFirst: rows[0].aServesFirst } : null;
    const chosen: StartKey = { ra0: chosenRow.ra0, aServesFirst: chosenRow.aServesFirst };
    const record: DecisionRecord = {
      id: makeId(), profileId: coach.profile.id, date: new Date().toISOString(),
      ownTeamId: roster.pick.ownTeamId, ownTeamName: own?.name ?? '', oppTeamId: roster.pick.oppTeamId, oppTeamName: opp?.name ?? '',
      ownLineupId: roster.pick.ownLineupId, oppLineupId: roster.pick.oppLineupId,
      sequences: { own: own?.sequence ?? sequenceOf(ownLineup), opp: opp?.sequence ?? sequenceOf(oppLineup) },
      systems: { own: own?.system ?? ownLineup?.system ?? '5-1', opp: opp?.system ?? oppLineup?.system ?? '5-1' },
      intents: JSON.parse(JSON.stringify(intents)) as unknown[],
      statsAvailable: { own: hasStats(A), opp: hasStats(B) },
      criterion, weights: { tactics: wT, stats: wS },
      proposals: rows.map((r) => ({ ra0: r.ra0, aServesFirst: r.aServesFirst, tactical: r.tactical, statWin: r.statWin, shown: r.values[criterion], allowed: r.allowed })),
      recommended, chosen,
      discarded: rows.filter((r) => !sameStart(r, chosen)).slice(0, 3).map((r) => ({ ra0: r.ra0, aServesFirst: r.aServesFirst })),
      reason: reason.trim(), used: null, outcome: 'unknown',
      engineVersion: { coach: COACH_ENGINE_VERSION, stats: STATS_ENGINE_VERSION },
    };
    coach.addDecision(record);
    setReason('');
    setSaved(t('coach.save.done', { name: coach.profile.name }));
  };
  const lines = (r: CombinedRow): string[] => {
    const out: string[] = [];
    const ranks = ranksOf(rows, r);
    const best = [...CRITERIA, 'personal' as const].filter((c) => ranks.find((x) => x.criterion === c)?.rank === 1 && r.values[c] !== null);
    if (!r.allowed) out.push(t('cr.mustFail', { n: r.mandatoryFailures }));
    if (criterion === 'personal' && coach.personal) {
      const w = coach.personal.weights, total = w.tactics + w.stats;
      out.push(t('cr.personalWhy', { wt: Math.round((100 * w.tactics) / total), ws: Math.round((100 * w.stats) / total), st: t(`coach.src.${coach.personal.source.tactics}`), ss: t(`coach.src.${coach.personal.source.stats}`), n: coach.personal.basedOn }));
    }
    for (const x of ranks) {
      out.push(x.rank === null ? t('cr.rankNone', { name: t(`cr.c.${x.criterion}`) }) : t('cr.rank', { name: t(`cr.c.${x.criterion}`), rank: x.rank, of: x.of }));
    }
    if (best.length) out.push(t('cr.bestFor', { list: best.map((c) => t(`cr.c.${c}`)).join(', ') }));
    for (const c of [...CRITERIA, 'personal' as const]) {
      const mine = ranks.find((x) => x.criterion === c);
      if (!mine || mine.rank === null || mine.rank === 1) continue;
      const top = sortBy(rows, c)[0]!;
      if (top.allowed && (top.values[c] ?? -1) > (mine.value ?? 0)) out.push(t('cr.betterElsewhere', { name: t(`cr.c.${c}`), start: startText(top) }));
    }
    if (r.reliability === 'low') out.push(t('cr.lowSample', { n: r.minRallies ?? 0 }));
    if (r.nonDominated === false) out.push(t('cr.dominated'));
    if (r.nonDominated === true) out.push(t('cr.nonDominated'));
    return out;
  };

  return (
    <section className="card" data-view="criteria">
      <h2>{t('cr.title')}</h2>
      <p className="muted">{t('cr.intro')}</p>
      <div role="group" aria-label={t('cr.pick')} className="buttons">
        {[...CRITERIA, ...(coach.profile.personalise ? (['personal'] as const) : [])].map((c) => {
          const off = !haveStats && NEEDS_DATA.includes(c);
          return <button key={c} type="button" aria-pressed={criterion === c} disabled={off} onClick={() => setCriterion(c)} data-criterion={c}>{t(`cr.c.${c}`)}{off ? ` (${t('cr.needsData')})` : ''}</button>;
        })}
      </div>
      <p className="muted">{t(`cr.help.${criterion}`)}</p>
      {needsBoth && (
        <div className="controls">
          <label>{t('cr.wTactics')}
            <select value={wT} onChange={(e) => setWT(Number(e.target.value))}>{[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select>
          </label>
          <label>{t('cr.wStats')}
            <select value={wS} onChange={(e) => setWS(Number(e.target.value))}>{[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select>
          </label>
        </div>
      )}
      {!haveStats && <p data-criteria-nodata="true">{t('cr.noStats')} <button type="button" onClick={() => go('stats')}>{t('navStats')}</button></p>}
      {!hasIntents && <p data-criteria-norequests="true">{t('cr.noIntents')}{onRequests && <> <button type="button" onClick={onRequests}>{t('tacticsGoRequests')}</button></>}</p>}
      {unavailable ? (criterion === 'tactics' && !hasIntents ? null : <p role="status">{criterion === 'personal' ? t('cr.personalNone', { n: MIN_DECISIONS }) : t('cr.unavailable')}</p>) : (
        <div className="table-wrap">
          <table className="starts stacked" data-table="criteria">
            <thead><tr>
              <th scope="col">{t('colStart')}</th>
              <th scope="col">{t('cr.col.tactics')}</th><th scope="col">{t('cr.col.stats')}</th><th scope="col">{t('st.reliability')}</th>
              <th scope="col">{t('cr.c.compromise')}</th><th scope="col">{t('cr.c.robust')}</th><th scope="col">{t('cr.col.must')}</th><th scope="col">{t('cr.col.nd')}</th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={key(r)} data-start={key(r)} className={`${selected && key(r) === key(selected) ? 'is-selected ' : ''}${r.allowed ? '' : 'not-allowed'}`}>
                  <th scope="row"><button type="button" aria-pressed={selected ? key(r) === key(selected) : false} onClick={() => setChosen(key(r))}>{startText(r)}</button></th>
                  <td data-label={t('cr.col.tactics')}>{r.tactical === null ? t('notMeasurable') : r.tactical}</td>
                  <td data-label={t('cr.col.stats')} className={r.statWin === null ? 'no-value' : undefined}>{pct(r.statWin)}</td>
                  <td data-label={t('st.reliability')} className={r.reliability ? undefined : 'no-value'}>{r.reliability ? t(`st.rel.${r.reliability}`) : '-'}</td>
                  <td data-label={t('cr.c.compromise')} className={r.values.compromise === null ? 'no-value' : undefined}>{r.values.compromise === null ? '-' : Math.round(r.values.compromise * 100)}</td>
                  <td data-label={t('cr.c.robust')} className={r.values.robust === null ? 'no-value' : undefined}>{r.values.robust === null ? '-' : Math.round(r.values.robust * 100)}</td>
                  <td data-label={t('cr.col.must')}>{r.allowed ? t('mustNoneAsked') : t('cr.missed', { n: r.mandatoryFailures })}</td>
                  <td data-label={t('cr.col.nd')} className={r.nonDominated === null ? 'no-value' : undefined}>{r.nonDominated === null ? '-' : r.nonDominated ? t('yes') : t('no')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!unavailable && <>
        <p className="muted">{t('cr.scaleNote')}</p>
        <div className="buttons"><button type="button" onClick={exportCsv} data-download="criteria-csv">{t('cr.csv')}</button></div>
      </>}
      {!unavailable && (
        <div data-view="criteria-detail">
          {selected && <>
            <h3>{t('cr.why', { start: startText(selected) })}</h3>
            <ul>{lines(selected).map((l, n) => <li key={n}>{l}</li>)}</ul>
            <p className="muted">{t('cr.final')}</p>
          </>}
          <div data-view="coach-save">
            <h3>{t('coach.save.title')}</h3>
            {selected ? <>
              <p className="muted">{t('coach.save.help')}</p>
              {rows[0] && <p>{t('coach.save.recommended', { start: startText(rows[0]) })}{key(rows[0]) !== key(selected) ? ` ${t('coach.save.differs')}` : ''}</p>}
              <label>{t('coach.save.reason')}
                <textarea value={reason} maxLength={500} rows={2} onChange={(e) => setReason(e.target.value)} />
              </label>
              <div className="buttons">
                <button type="button" onClick={() => save(selected)} data-action="save-decision">{t('coach.save.button')}</button>
              </div>
            </> : <p data-save-pick="true">{t('coach.save.pick')}</p>}
            {saved && <p role="status">{saved}</p>}
          </div>
        </div>
      )}
    </section>
  );
}
