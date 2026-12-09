// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useMemo, useState } from 'react';
import type { Role } from '../core/roles';
import { roleAtPosition } from '../core/roles';
import { rotationIndexFromSetterPosition, setterPositionOfRotation } from '../core/rotation/types';
import type { CourtPos, RotationIndex } from '../core/rotation/types';
import { buildCandidates, checkCompatibility, explainCandidate } from '../core/tactics/evaluate';
import type { Candidate, Explanation, Filter } from '../core/tactics/evaluate';
import { hasStats, phaseVisits, referenceCpOf, teamStatsFromData } from '../core/stats/profile';
import { loadStats, type StatsByTeam } from '../storage/stats';
import { RequestsEditor } from './RequestsEditor';
import { useTactics, useTacticsEnv } from './tactics-state';
import { useApp } from './app-state';
import { useNav } from './nav';
import { sidesOf, useRoster } from './roster-state';
import { CriteriaPanel } from './CriteriaPanel';
import { TeamPicker } from './TeamPicker';
import { describeIntent, reasonText } from './tactics-text';

const POSITIONS: readonly CourtPos[] = [1, 2, 3, 4, 5, 6];
type SortKey = 'score' | 'worst' | 'best' | 'met' | 'start';

type TacticsTab = 'setup' | 'requests' | 'compare' | 'criteria' | 'detail';
const TACTICS_TABS: TacticsTab[] = ['setup', 'requests', 'compare', 'criteria', 'detail'];

export function TacticsView() {
  const { t, settings, update } = useApp();
  const roster = useRoster();
  const goTo = useNav();
  const { state, change } = useTactics();
  const env = useTacticsEnv();
  const [oppStart, setOppStart] = useState<'' | CourtPos>('');
  const [firstServe, setFirstServe] = useState<Filter['firstServe']>('both');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'score', desc: true });
  const [chosen, setChosen] = useState<string | null>(null);
  const [tab, setTab] = useState<TacticsTab>('setup');
  const [statsByTeam, setStatsByTeam] = useState<StatsByTeam>({});
  useEffect(() => { let c = false; void loadStats().then((s) => { if (!c) setStatsByTeam(s); }); return () => { c = true; }; }, []);

  const { own, opp } = sidesOf(roster, null, 1);
  const teamA = useMemo(() => (statsByTeam[roster.pick.ownTeamId] ? teamStatsFromData(statsByTeam[roster.pick.ownTeamId]!.data) : null), [statsByTeam, roster.pick.ownTeamId]);
  const teamB = useMemo(() => (statsByTeam[roster.pick.oppTeamId] ? teamStatsFromData(statsByTeam[roster.pick.oppTeamId]!.data) : null), [statsByTeam, roster.pick.oppTeamId]);
  const canWeigh = hasStats(teamA) && hasStats(teamB);
  const weighByVisits = state.phaseWeighting === 'visits' && canWeigh;
  const phaseWeight = useMemo(() => {
    if (!weighByVisits || !hasStats(teamA) || !hasStats(teamB)) return undefined;
    const m = referenceCpOf(teamA, teamB);
    const cache = new Map<string, number[]>();
    return (s: { ra0: RotationIndex; rb0: RotationIndex; aServesFirst: boolean }): readonly number[] => {
      const k = `${s.ra0}-${s.rb0}-${s.aServesFirst}`;
      let v = cache.get(k);
      if (!v) { v = phaseVisits(teamA, teamB, s.ra0, s.rb0, s.aServesFirst, m); cache.set(k, v); }
      return v;
    };
  }, [weighByVisits, teamA, teamB]);
  const ctx = useMemo(() => ({ own: own.lineup?.assignment ?? null, opp: opp.lineup?.assignment ?? null, ...(phaseWeight ? { phaseWeight } : {}) }), [own.lineup, opp.lineup, phaseWeight]);
  const filter: Filter = useMemo(() => ({ oppStart: oppStart === '' ? null : (rotationIndexFromSetterPosition(oppStart) as RotationIndex), firstServe }), [oppStart, firstServe]);
  const candidates = useMemo(() => buildCandidates(state.intents, ctx, filter, state.weights), [state.intents, state.weights, ctx, filter]);
  const compat = useMemo(() => checkCompatibility(state.intents, ctx, filter), [state.intents, ctx, filter]);
  const explained = useMemo(() => new Map(candidates.map((c) => [c, explainCandidate(c, candidates, state.intents)] as const)), [candidates, state.intents]);

  const { nameOf } = env;
  const label = (id: string): string => { const i = state.intents.find((x) => x.id === id); return i ? describeIntent(i, t, nameOf) : id; };
  const startText = (c: Candidate): string => t('startText', { n: setterPositionOfRotation(c.ra0), who: c.aServesFirst ? t('firstOwn') : t('firstOpp') });
  const keyOf = (c: Candidate): string => `${c.ra0}-${c.aServesFirst}`;

  const sorted = useMemo(() => {
    const val = (c: Candidate): number => {
      switch (sort.key) {
        case 'score': return c.score ?? -1;
        case 'worst': return c.worst ?? -1;
        case 'best': return c.best ?? -1;
        case 'met': return explained.get(c)!.met.length;
        case 'start': return setterPositionOfRotation(c.ra0) * 2 + (c.aServesFirst ? 0 : 1);
      }
    };
    // Starts that do not meet a must stay visible, but at the bottom.
    return [...candidates].sort((a, b) => Number(b.allowed) - Number(a.allowed) || (sort.desc ? val(b) - val(a) : val(a) - val(b)));
  }, [candidates, explained, sort]);
  const selected = sorted.find((c) => keyOf(c) === chosen) ?? sorted[0] ?? null;
  const detail = selected ? explained.get(selected)! : null;

  const setSortKey = (key: SortKey): void => setSort((cur) => ({ key, desc: cur.key === key ? !cur.desc : key !== 'start' }));
  const header = (key: SortKey, text: string) => (
    <th scope="col" aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
      <button type="button" onClick={() => setSortKey(key)} aria-label={t('sortBy', { col: text })}>{text}{sort.key === key ? (sort.desc ? ' ↓' : ' ↑') : ''}</button>
    </th>
  );
  const resolvedAny = candidates.some((c) => c.score !== null);
  const resolvedCount = state.intents.length - (detail?.unresolved.length ?? 0);
  const f1 = (x: number | null): string => (x === null ? t('notMeasurable') : String(x));
  const explainLines = (e: Explanation): string[] => {
    const lines: string[] = [t('explainMet', { n: e.met.length, total: state.intents.length - e.unresolved.length })];
    if (e.bestFor.length) lines.push(t('explainBestFor', { list: e.bestFor.map(label).join('; ') }));
    for (const w of e.worseFor) lines.push(t('explainWorse', { name: label(w.id), gap: w.gap }));
    if (e.neutral.length) lines.push(t('explainNeutral', { list: e.neutral.map(label).join('; ') }));
    if (e.unresolved.length) lines.push(t('explainUnresolved', { list: e.unresolved.map((id) => `${label(id)} (${reasonText(t, candidates[0]?.evals[0]?.items.find((i) => i.id === id)?.reason ?? null)})`).join('; ') }));
    if (e.violatedMandatory.length) lines.push(t('explainMust', { list: e.violatedMandatory.map(label).join('; ') }));
    lines.push(e.nonDominated ? t('explainPareto') : t('explainDominated'));
    for (const [id, ph] of Object.entries(e.decisivePhases)) lines.push(t('explainPhases', { name: label(id), phases: ph.join(', ') }));
    return lines;
  };

  return (
    <div className="tactics-view">
      <div role="tablist" aria-label={t('tacticsTabs')} className="subtabs">
        {TACTICS_TABS.map((k) => (
          <button key={k} type="button" role="tab" id={`tt-${k}`} aria-selected={tab === k} aria-controls="tt-panel" aria-pressed={tab === k}
            disabled={k === 'detail' && !(selected && detail)} onClick={() => setTab(k)}>
            {t(`tacticsTab.${k}`)}{k === 'requests' && state.intents.length ? ` (${state.intents.length})` : ''}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="tt-panel" aria-labelledby={`tt-${tab}`}>
      {tab === 'setup' && (
      <section className="card">
        <h2>{t('tacticsTitle')}</h2>
        <p>{t('tacticsIntro')}</p>
        <p className="muted">{canWeigh ? (weighByVisits ? t('phaseWeightedNote') : t('phaseEqualNote')) : t('tacticsNoStats')}</p>
        <TeamPicker />
        {(!own.lineup || !opp.lineup) && <p className="muted">{t('tacticsNeedLineup')}</p>}
        <h3>{t('filtersTitle')}</h3>
        <div className="controls">
          <label>{t('oppStartLabel')}
            <select value={oppStart} onChange={(e) => setOppStart(e.target.value === '' ? '' : (Number(e.target.value) as CourtPos))}>
              <option value="">{t('oppUnknown')}</option>
              {POSITIONS.map((p) => <option key={p} value={p}>{t('rotation', { n: p })}</option>)}
            </select>
          </label>
          <label>{t('firstServeLabel')}
            <select value={firstServe} onChange={(e) => setFirstServe(e.target.value as Filter['firstServe'])}>
              <option value="both">{t('bothServes')}</option><option value="own">{t('firstOwn')}</option><option value="opp">{t('firstOpp')}</option>
            </select>
          </label>
        </div>
      </section>
      )}

      {tab === 'requests' && (
      <section className="card">
        <h2>{t('tacticsTitle')}</h2>
        <RequestsEditor extra={(
        <details>
          <summary>{t('weightsTitle')}</summary>
          <p className="muted">{t('weightsHelp')}</p>
          <div className="controls">
            {([1, 2, 3] as const).map((p) => (
              <label key={p}>{t('priorityLabel')}: {t(p === 1 ? 'priorityHigh' : p === 2 ? 'priorityMid' : 'priorityLow')}
                <input type="number" min={0} max={10} className="narrow" value={state.weights[p]} onChange={(e) => change({ ...state, weights: { ...state.weights, [p]: Math.max(0, Math.min(10, Number(e.target.value) || 0)) } })} />
              </label>
            ))}
          </div>
          <h4>{t('phaseWeightTitle')}</h4>
          <p className="muted">{t('phaseWeightHelp')}</p>
          <div role="group" aria-label={t('phaseWeightTitle')} className="buttons">
            <button type="button" aria-pressed={state.phaseWeighting === 'equal'} onClick={() => change({ ...state, phaseWeighting: 'equal' })}>{t('phaseWeightEqual')}</button>
            <button type="button" aria-pressed={state.phaseWeighting === 'visits'} disabled={!canWeigh} onClick={() => change({ ...state, phaseWeighting: 'visits' })}>{t('phaseWeightVisits')}</button>
          </div>
          {!canWeigh && <p className="muted">{t('phaseWeightNeedStats')}</p>}
          {state.phaseWeighting === 'visits' && !canWeigh && <p className="muted">{t('phaseWeightFellBack')}</p>}
        </details>
        )} />
      </section>
      )}

      {tab === 'compare' && (<>
      <section className="card" aria-live="polite">
        <h2>{t('compatTitle')}</h2>
        {state.intents.length === 0 ? <p>{t('compatNone')}</p> : (
          <ul className="compat">
            {compat.mandatoryConflict.length > 0 && <li role="alert">{t('compatMandatory', { list: compat.mandatoryConflict.map(label).join('; ') })}</li>}
            {compat.impossible.map((id) => <li key={id}>{t('compatImpossible', { list: label(id) })}</li>)}
            {compat.incompatiblePairs.map(([a, b]) => <li key={`${a}${b}`}>{t('compatPair', { a: label(a), b: label(b) })}</li>)}
            {compat.mandatoryConflict.length === 0 && compat.impossible.length === 0 && compat.incompatiblePairs.length === 0 && <li>{t('compatOk')}</li>}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>{t('startsTitle')}</h2>
        <p className="muted">{t('tableHelp')}</p>
        <div className="table-scroll">
          <table className="starts">
            <thead>
              <tr>
                {header('start', t('colStart'))}{header('score', t('colScore'))}
                {oppStart === '' && header('worst', t('colWorst'))}{oppStart === '' && header('best', t('colBest'))}
                {header('met', t('colMet'))}
                <th scope="col">{t('colMust')}</th><th scope="col">{t('colPareto')}</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((c) => {
                const e = explained.get(c)!;
                const musts = state.intents.some((i) => i.mandatory);
                return (
                  <tr key={keyOf(c)} className={`${selected && keyOf(c) === keyOf(selected) ? 'is-selected ' : ''}${c.allowed ? '' : 'not-allowed'}`} data-start={keyOf(c)}>
                    <th scope="row"><button type="button" aria-pressed={selected ? keyOf(c) === keyOf(selected) : false} onClick={() => { setChosen(keyOf(c)); setTab('detail'); }}>{startText(c)}</button></th>
                    <td>{f1(c.score)}</td>
                    {oppStart === '' && <td>{f1(c.worst)}</td>}{oppStart === '' && <td>{f1(c.best)}</td>}
                    <td>{state.intents.length ? `${e.met.length}/${state.intents.length - e.unresolved.length}` : '-'}</td>
                    <td>{!musts ? t('mustNoneAsked') : c.allowed ? t('mustAllMet') : t('mustFailures', { n: c.mandatoryFailures, total: c.evals.length })}</td>
                    <td>{state.intents.length ? (c.nonDominated ? t('yes') : t('no')) : '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      </>)}

      {tab === 'criteria' && <CriteriaPanel candidates={candidates} hasIntents={resolvedAny} filter={filter} intents={state.intents} />}

      {tab === 'detail' && selected && detail && (
        <section className="card" data-view="start-detail">
          <h2>{t('detailTitle')}: {startText(selected)}</h2>
          <h3>{t('detailSix')}</h3>
          <p className="muted">{t('positionsCaption')}</p>
          <table className="six"><tbody>
            {[[4, 3, 2], [5, 6, 1]].map((row, r) => (
              <tr key={r}>{row.map((pos) => {
                const role: Role = roleAtPosition(pos as CourtPos, setterPositionOfRotation(selected.ra0));
                const id = own.lineup?.assignment[role];
                return <td key={pos}><strong>{t('rotation', { n: pos })}</strong><br />{id ? nameOf('own', id) : t(`role.${role}`)}<br /><span className="muted">{t(`roleName.${role}`)}</span></td>;
              })}</tr>
            ))}
          </tbody></table>
          <h3>{t('explainTitle')}</h3>
          {state.intents.length === 0 ? <p>{t('compatNone')}</p> : <ul>{explainLines(detail).map((l, n) => <li key={n}>{l}</li>)}</ul>}
          <p className="muted">{t('explainIndexNote')} {resolvedCount < 0 ? '' : t('detailChoice')}</p>
          <p className="muted">{weighByVisits ? t('phaseWeightedNote') : t('phaseEqualNote')}</p>
          <div className="buttons">
            <button type="button" className="primary" onClick={() => {
              update({ wheel: { ra0: selected.ra0, rb0: oppStart === '' ? settings.wheel.rb0 : (rotationIndexFromSetterPosition(oppStart) as RotationIndex), aServesFirst: selected.aServesFirst } });
              goTo('wheel');
            }}>{t('openWheel')}</button>
          </div>
        </section>
      )}
      </div>
    </div>
  );
}

