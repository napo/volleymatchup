// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Role } from '../core/roles';
import { roleAtPosition, sequenceOf } from '../core/roles';
import { rotationIndexFromSetterPosition, setterPositionOfRotation } from '../core/rotation/types';
import type { CourtPos, RotationIndex } from '../core/rotation/types';
import { analyzeMatchups } from '../core/tactics/conflicts';
import { buildCandidates, checkCompatibility, explainCandidate } from '../core/tactics/evaluate';
import type { Candidate, Explanation, Filter } from '../core/tactics/evaluate';
import type { Intent } from '../core/tactics/types';
import { hasMatchupWarnings, MatchupConflicts } from './MatchupConflicts';
import { useStatsWeighting } from './use-stats-weighting';
import { RequestsEditor } from './RequestsEditor';
import { CASE_FORM, CASE_KEYS, CASE_LABEL, caseOf } from './request-cases';
import type { CaseKey } from './request-cases';
import { TACTICS_TABS, useTactics, useTacticsEnv } from './tactics-state';
import type { TacticsTab } from './tactics-state';
import { useApp } from './app-state';
import { useNav } from './nav';
import { sidesOf, useRoster } from './roster-state';
import { CriteriaPanel } from './CriteriaPanel';
import { ResetAll } from './ResetAll';
import { describeIntent } from './tactics-text';
import { explainLines } from './explain-lines';
import { requestInfoTab } from './info-tab';

const POSITIONS: readonly CourtPos[] = [1, 2, 3, 4, 5, 6];
type SortKey = 'score' | 'worst' | 'best' | 'met' | 'start';

/**
 * The Tactics section, in four tabs that are always in view: the requests of the coach, the starts compared on them, the detail of
 * the start that was tapped and the criteria (requests, data, compromise). Nothing here moves the wheel but the button of the detail.
 */
export function TacticsView() {
  const { t, settings, update } = useApp();
  const roster = useRoster();
  const goTo = useNav();
  const { state, loaded, ui, setUi } = useTactics();
  const env = useTacticsEnv();
  const { oppStart, firstServe } = ui;
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'score', desc: true });
  const { canWeigh, weighByVisits, phaseWeight } = useStatsWeighting(state.phaseWeighting);
  const tab: TacticsTab = ui.tab ?? 'requests';
  const tabsRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLHeadingElement>(null);
  /** A start was just opened: the tabs go to the top of the screen and the title of the detail takes the focus. */
  const opening = useRef(false);

  // First visit of this run of the app: the requests when there are none, the starts when some were already written. After that the tab is the coach's.
  const hasRequests = state.intents.length > 0;
  useEffect(() => { if (loaded && ui.tab === null) setUi({ tab: hasRequests ? 'starts' : 'requests' }); }, [loaded, ui.tab, hasRequests, setUi]);
  useEffect(() => {
    if (tab !== 'detail' || !opening.current) return;
    opening.current = false;
    tabsRef.current?.scrollIntoView?.({ behavior: settings.still ? 'auto' : 'smooth', block: 'start' });
    detailRef.current?.focus({ preventScroll: true });
  }, [tab, settings.still]);

  const { own, opp } = sidesOf(roster, null, 1);
  const ctx = useMemo(() => ({ own: own.lineup?.assignment ?? null, opp: opp.lineup?.assignment ?? null, ownSequence: sequenceOf(own.lineup), oppSequence: sequenceOf(opp.lineup), ownSystem: own.lineup?.system ?? own.team?.system ?? '5-1', oppSystem: opp.lineup?.system ?? opp.team?.system ?? '5-1', ...(phaseWeight ? { phaseWeight } : {}) }), [own.lineup, opp.lineup, own.team?.system, opp.team?.system, phaseWeight]);
  const filter: Filter = useMemo(() => ({ oppStart: oppStart === '' ? null : (rotationIndexFromSetterPosition(oppStart) as RotationIndex), firstServe }), [oppStart, firstServe]);
  const candidates = useMemo(() => buildCandidates(state.intents, ctx, filter, state.weights), [state.intents, state.weights, ctx, filter]);
  const compat = useMemo(() => checkCompatibility(state.intents, ctx, filter), [state.intents, ctx, filter]);
  const matchups = useMemo(() => analyzeMatchups(state.intents, ctx, filter), [state.intents, ctx, filter]);
  const explained = useMemo(() => new Map(candidates.map((c) => [c, explainCandidate(c, candidates, state.intents)] as const)), [candidates, state.intents]);

  const { nameOf } = env;
  const label = (id: string): string => { const i = state.intents.find((x) => x.id === id); return i ? describeIntent(i, t, nameOf) : id; };
  const whoFirst = (ownFirst: boolean): string => (ownFirst ? t('firstOwn') : t('firstOpp'));
  const startText = (c: Candidate): string => t('startText', { n: setterPositionOfRotation(c.ra0), who: whoFirst(c.aServesFirst) });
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
  // Only a start the coach tapped is "selected": the first of the order is never chosen in their place.
  const selected = sorted.find((c) => keyOf(c) === ui.chosen) ?? null;
  const detail = selected ? explained.get(selected)! : null;

  const setSortKey = (key: SortKey): void => setSort((cur) => ({ key, desc: cur.key === key ? !cur.desc : key !== 'start' }));
  const header = (key: SortKey, text: string, className?: string) => (
    <th scope="col" className={className} aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
      <button type="button" onClick={() => setSortKey(key)} aria-label={t('sortBy', { col: text })}>{text}{sort.key === key ? (sort.desc ? ' ↓' : ' ↑') : ''}</button>
    </th>
  );
  const resolvedAny = candidates.some((c) => c.score !== null);
  const f1 = (x: number | null): string => (x === null ? t('notMeasurable') : String(x));
  const lines = (e: Explanation): string[] => explainLines(t, e, state.intents, candidates, nameOf);
  const musts = state.intents.some((i) => i.mandatory);
  const mustText = (c: Candidate): string => (!musts ? t('mustNoneAsked') : c.allowed ? t('mustAllMet') : c.evals.length === 1 ? t('mustNotMet') : t('mustFailures', { n: c.mandatoryFailures, total: c.evals.length }));
  const metText = (e: Explanation): string => (hasRequests ? `${e.met.length}/${state.intents.length - e.unresolved.length}` : '-');
  const compatWarn = compat.mandatoryConflict.length > 0 || compat.impossible.length > 0 || compat.incompatiblePairs.length > 0;
  const warn = compatWarn || hasMatchupWarnings(matchups);
  // Every start with the same index and the same musts: the requests do not tell them apart, and the order of the table means nothing.
  const allTied = hasRequests && resolvedAny && candidates.length > 1 && candidates.every((c) => c.score === candidates[0]!.score && c.allowed === candidates[0]!.allowed);

  const wheelOpp = setterPositionOfRotation(settings.wheel.rb0);
  const wheelFirst: Filter['firstServe'] = settings.wheel.aServesFirst ? 'own' : 'opp';
  const sameAsWheel = oppStart === wheelOpp && firstServe === wheelFirst;
  const openStart = (c: Candidate): void => { opening.current = true; setUi({ chosen: keyOf(c), tab: 'detail' }); };
  const bothTeams = !!own.team && !!opp.team;

  return (
    <div className="tactics-view">
      <header className="tactics-head" data-tactics-summary="true">
        <h2 data-tactics-teams="true">{t('tacticsVs', { own: own.team?.name ?? t('lineupOwn'), opp: opp.team?.name ?? t('lineupOpponent') })}</h2>
        <button type="button" className="link" onClick={() => goTo('teams')} data-tactics-teams-change="true">{t(bothTeams ? 'tacticsChange' : 'tacticsChooseTeams')}</button>
        {!bothTeams && <p className="muted" data-tactics-no-teams="true">{t('tacticsSummaryNoTeams')}</p>}
        {canWeigh && <p className="muted" data-tactics-data="true">{weighByVisits ? t('phaseWeightedNote') : t('tacticsDataEqual')}</p>}
        {(!own.lineup || !opp.lineup) && <p className="muted" data-tactics-need-lineup="true">{t('tacticsNeedLineup')}</p>}
      </header>

      <div role="tablist" aria-label={t('tacticsTabs')} className="subtabs" ref={tabsRef}>
        {TACTICS_TABS.map((k) => (
          <button key={k} type="button" role="tab" id={`tt-${k}`} aria-selected={tab === k} aria-controls="tt-panel" aria-pressed={tab === k} data-tab={k} onClick={() => setUi({ tab: k })}>
            {t(`tacticsTab.${k}`)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="tt-panel" aria-labelledby={`tt-${tab}`}>
        {tab === 'requests' && <RequestsTab />}

        {tab === 'starts' && (<>
          <section className="card" data-view="opponent-known">
            <h2>{t('filtersTitle')}</h2>
            <div className="controls">
              <label>{t('oppStartLabel')}
                <select value={oppStart} onChange={(e) => setUi({ oppStart: e.target.value === '' ? '' : (Number(e.target.value) as CourtPos) })}>
                  <option value="">{t('oppUnknown')}</option>
                  {POSITIONS.map((p) => <option key={p} value={p}>{t('rotation', { n: p })}</option>)}
                </select>
              </label>
              <label>{t('firstServeLabel')}
                <select value={firstServe} onChange={(e) => setUi({ firstServe: e.target.value as Filter['firstServe'] })}>
                  <option value="both">{t('bothServes')}</option><option value="own">{t('firstOwn')}</option><option value="opp">{t('firstOpp')}</option>
                </select>
              </label>
              {!sameAsWheel && <button type="button" onClick={() => setUi({ oppStart: wheelOpp, firstServe: wheelFirst })} data-use-wheel="true">{t('oppFromWheel', { n: wheelOpp, who: whoFirst(settings.wheel.aServesFirst) })}</button>}
            </div>
          </section>

          {hasRequests && warn && (
            <section className="card" aria-live="polite" data-view="warnings">
              <h2><span aria-hidden="true">{'! '}</span>{t('warnTitle')}</h2>
              {compatWarn && (
                <ul className="compat">
                  {compat.mandatoryConflict.length > 0 && <li role="alert">{t('compatMandatory', { list: compat.mandatoryConflict.map(label).join('; ') })}</li>}
                  {compat.impossible.map((id) => <li key={id}>{t('compatImpossible', { list: label(id) })}</li>)}
                  {compat.incompatiblePairs.map(([a, b]) => <li key={`${a}${b}`}>{t('compatPair', { a: label(a), b: label(b) })}</li>)}
                </ul>
              )}
              <MatchupConflicts analysis={matchups} label={label} />
            </section>
          )}

          <section className="card" data-view="starts">
            <h2>{t('startsTitle')}</h2>
            {!hasRequests
              ? <p data-compat="none">{t('compatNone')} <button type="button" onClick={() => setUi({ tab: 'requests' })} data-go-requests="true">{t('tacticsGoRequests')}</button></p>
              : !warn && <p data-compat="ok"><span aria-hidden="true">{'\u2713 '}</span>{t('compatOk')}</p>}
            {hasRequests && !resolvedAny && <p role="note" data-none-measurable="true">{t('startsNoneMeasurable')}</p>}
            {allTied && <p role="note" data-all-tied="true">{t(oppStart === '' ? 'startsTiedUnknown' : 'startsTied')}</p>}
            <p className="muted">{t(oppStart === '' ? 'tableHelpUnknown' : 'tableHelp')}</p>
            <div className="table-scroll">
              <table className="starts stacked" data-table="starts">
                <thead>
                  <tr data-sort-label={t('sortLabel')}>
                    {header('start', t('colStart'))}{header('score', t('colScore'))}
                    {oppStart === '' && header('worst', t('colWorst'), 'wide-only')}{oppStart === '' && header('best', t('colBest'), 'wide-only')}
                    {header('met', t('colMet'))}
                    <th scope="col">{t('colMust')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((c) => {
                    const e = explained.get(c)!;
                    const isSelected = selected !== null && keyOf(c) === keyOf(selected);
                    return (
                      <tr key={keyOf(c)} className={`${isSelected ? 'is-selected ' : ''}${c.allowed ? '' : 'not-allowed'}`} data-start={keyOf(c)}>
                        <th scope="row"><button type="button" aria-pressed={isSelected} onClick={() => openStart(c)}>{startText(c)}</button></th>
                        <td data-label={t('colScore')}>{f1(c.score)}</td>
                        {oppStart === '' && <td className="wide-only" data-label={t('colWorst')}>{f1(c.worst)}</td>}{oppStart === '' && <td className="wide-only" data-label={t('colBest')}>{f1(c.best)}</td>}
                        <td data-label={t('colMet')}>{metText(e)}</td>
                        <td data-label={t('colMust')}>{mustText(c)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>)}

        {tab === 'detail' && (selected && detail ? (
          <section className="card" data-view="start-detail">
            <h2 ref={detailRef} tabIndex={-1}>{startText(selected)}</h2>
            <p className="muted" data-detail-opp="true">{oppStart === '' ? t('detailOppUnknown') : t('detailOppKnown', { n: oppStart })}</p>
            <dl className="detail-values">
              <dt>{t('colScore')}</dt><dd>{f1(selected.score)}</dd>
              {oppStart === '' && <><dt>{t('colWorst')}</dt><dd>{f1(selected.worst)}</dd><dt>{t('colBest')}</dt><dd>{f1(selected.best)}</dd></>}
              <dt>{t('colMet')}</dt><dd>{hasRequests ? t('metOf', { n: detail.met.length, total: state.intents.length - detail.unresolved.length }) : '-'}</dd>
              <dt>{t('colMust')}</dt><dd>{mustText(selected)}</dd>
            </dl>
            <h3>{t('detailSix')}</h3>
            <p className="muted">{t('positionsCaption')}</p>
            <table className="six"><tbody>
              {[[4, 3, 2], [5, 6, 1]].map((row, r) => (
                <tr key={r}>{row.map((pos) => {
                  const role: Role = roleAtPosition(pos as CourtPos, setterPositionOfRotation(selected.ra0), sequenceOf(own.lineup));
                  const id = own.lineup?.assignment[role];
                  return <td key={pos}><strong>{t('rotation', { n: pos })}</strong><br />{id ? nameOf('own', id) : t(`role.${role}`)}<br /><span className="muted">{t(`roleName.${role}`)}</span></td>;
                })}</tr>
              ))}
            </tbody></table>
            <h3>{t('explainTitle')}</h3>
            {!hasRequests ? <p>{t('compatNone')}</p> : <ul>{lines(detail).map((l, n) => <li key={n}>{l}</li>)}</ul>}
            <p className="muted">{t('explainIndexNote')} {t('detailChoice')}</p>
            {!canWeigh && <p className="muted">{t('phaseEqualNote')}</p>}
            {oppStart === '' && <p className="muted" data-detail-opp-kept="true">{t('detailWheelOppKept', { n: wheelOpp })}</p>}
            <div className="buttons">
              <button type="button" className="primary" data-use-start="true" onClick={() => {
                update({ wheel: { ra0: selected.ra0, rb0: oppStart === '' ? settings.wheel.rb0 : (rotationIndexFromSetterPosition(oppStart) as RotationIndex), aServesFirst: selected.aServesFirst } });
                goTo('wheel');
              }}>{t('useStartOnWheel')}</button>
              <button type="button" onClick={() => setUi({ tab: 'starts' })} data-back-starts="true">{t('backToStarts')}</button>
            </div>
          </section>
        ) : (
          <section className="card" data-view="start-detail-empty">
            <h2>{t('detailTitle')}</h2>
            <p>{t('detailNone')}</p>
            <div className="buttons"><button type="button" onClick={() => setUi({ tab: 'starts' })} data-back-starts="true">{t('goToStarts')}</button></div>
          </section>
        ))}

        {tab === 'criteria' && <CriteriaPanel candidates={candidates} hasIntents={resolvedAny} filter={filter} intents={state.intents} onRequests={() => setUi({ tab: 'requests' })} />}
      </div>
    </div>
  );
}

type RequestForm = null | 'kind' | { caseKey: CaseKey; edit: Intent | null };

/**
 * The tab of the requests: the list first, each one read on the start of the wheel; the form only when asked, in steps (the kind,
 * then who, how many times, the details). At the bottom, folded: the free notes, the way to the weights and "start again".
 */
function RequestsTab() {
  const { t, settings } = useApp();
  const goTo = useNav();
  const { state, change, ui, setUi } = useTactics();
  const [form, setForm] = useState<RequestForm>(null);
  const [done, setDone] = useState<'' | 'added' | 'saved'>('');
  const listRef = useRef<HTMLDivElement>(null);
  const newRef = useRef<HTMLButtonElement>(null);
  // The form closes on the list: the request just written is the last one, brought in sight, and the focus goes back to the button.
  useEffect(() => {
    if (!done) return;
    if (done === 'added') { const items = listRef.current?.querySelectorAll('ol.intents > li'); items?.[items.length - 1]?.scrollIntoView?.({ block: 'nearest' }); }
    newRef.current?.focus({ preventScroll: true });
  }, [done]);
  // Working here settles the tab: the first choice of the section (made when the saved requests are read) never moves the coach away.
  const open = (next: RequestForm): void => { if (ui.tab === null) setUi({ tab: 'requests' }); setDone(''); setForm(next); };

  return (<>
    <section className="card" data-view="tactics-requests">
      <h2>{t('tacticsRequestsTitle')}</h2>
      {form === null && (<>
        {state.intents.length > 0 && <p className="muted" data-tactics-start="true">{t('tacticsSummaryStart', { own: setterPositionOfRotation(settings.wheel.ra0), opp: setterPositionOfRotation(settings.wheel.rb0), who: settings.wheel.aServesFirst ? t('firstOwn') : t('firstOpp') })}</p>}
        <div ref={listRef}><RequestsEditor listOnly richList onOpen={(i) => open({ caseKey: caseOf(i), edit: i })} /></div>
        {done && <p role="status" data-request-done={done}>{t(done === 'added' ? 'intentAdded' : 'intentSaved')}</p>}
        <div className="buttons"><button type="button" className="primary" ref={newRef} onClick={() => open('kind')} data-new-request="true">{t('intentFormTitle')}</button></div>
      </>)}
      {form === 'kind' && (
        <div data-request-form="kind">
          <h3 id="request-kind-title">{t('intentFormTitle')}: {t('intentKindAsk')}</h3>
          <div className="advisor-cases" role="group" aria-labelledby="request-kind-title">
            {CASE_KEYS.map((k) => <button key={k} type="button" onClick={() => open({ caseKey: k, edit: null })} data-request-kind={k}>{t(CASE_LABEL[k])}</button>)}
          </div>
          <div className="buttons"><button type="button" onClick={() => open(null)} data-request-cancel="true">{t('advisorCaseCancel')}</button></div>
        </div>
      )}
      {form !== null && form !== 'kind' && (
        <div data-request-form={form.caseKey}>
          <h3>{t(form.edit ? 'intentEditTitle' : 'intentFormTitle')}: {t(CASE_LABEL[form.caseKey])}</h3>
          <RequestsEditor key={`${form.caseKey}-${form.edit?.id ?? 'new'}`} fixed={CASE_FORM[form.caseKey]} showList={false} teams={false}
            onAdded={() => { setForm(null); setDone(form.edit ? 'saved' : 'added'); }} {...(form.edit ? { edit: form.edit } : { onCancel: () => open('kind') })} />
          <div className="buttons"><button type="button" onClick={() => open(null)} data-request-cancel="true">{t('advisorCaseCancel')}</button></div>
        </div>
      )}
    </section>
    {form === null && (
      <section className="card tactics-extras" data-view="tactics-extras">
        <details>
          <summary>{t('notesTitle')}</summary>
          <p className="muted">{t('notesHelp')}</p>
          <textarea rows={4} className="notes" aria-label={t('notesTitle')} value={state.notes} onChange={(e) => change({ ...state, notes: e.target.value })} />
        </details>
        <details>
          <summary>{t('tacticsTools')}</summary>
          <p className="muted" data-weights-moved="true">{t('weights.moved')} <button type="button" onClick={() => { requestInfoTab('weights'); goTo('info'); }}>{t('weights.open')}</button></p>
          <p className="muted">{t('resetAllHelp')}</p>
          <ResetAll />
        </details>
      </section>
    )}
  </>);
}
