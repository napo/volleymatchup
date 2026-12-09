// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useMemo, useRef, useState } from 'react';
import { ROTATING_ROLES, roleAtPosition } from '../core/roles';
import type { Role } from '../core/roles';
import { rotationIndexFromSetterPosition, setterPositionOfRotation } from '../core/rotation/types';
import type { CourtPos, RotationIndex } from '../core/rotation/types';
import { buildCandidates, checkCompatibility, explainCandidate } from '../core/tactics/evaluate';
import type { Candidate, Explanation, Filter } from '../core/tactics/evaluate';
import { INTENT_KINDS, emptyTactics } from '../core/tactics/types';
import type { Intent, IntentKind, Preference, Priority, Scope, TacticsState } from '../core/tactics/types';
import { makeId } from '../core/team/team';
import { hasStats, phaseVisits, referenceCpOf, teamStatsFromData } from '../core/stats/profile';
import { loadStats, type StatsByTeam } from '../storage/stats';
import { loadTactics, saveTactics } from '../storage/tactics';
import { useApp } from './app-state';
import { useNav } from './nav';
import { sidesOf, useRoster } from './roster-state';
import { CriteriaPanel } from './CriteriaPanel';
import { TeamPicker } from './TeamPicker';
import { describeIntent, reasonText } from './tactics-text';

const POSITIONS: readonly CourtPos[] = [1, 2, 3, 4, 5, 6];
type SortKey = 'score' | 'worst' | 'best' | 'met' | 'start';

interface Draft {
  kind: IntentKind;
  preference: Preference;
  priority: Priority;
  mandatory: boolean;
  scopeFirst: boolean;
  scopePhases: number;
  always: boolean;
  note: string;
  myPlayerId: string;
  theirPlayerId: string;
  side: 'own' | 'opp';
  facingPlayerId: string;
  mine: '' | 'ATT2' | 'ATT3';
  theirs: '' | 'ATT2' | 'ATT3';
  playerId: string;
  rotations: CourtPos[];
  firstServe: '' | 'own' | 'opp';
}

const emptyDraft = (): Draft => ({
  kind: 'structure', preference: 'want', priority: 2, mandatory: false, scopeFirst: false, scopePhases: 4, always: false, note: '',
  myPlayerId: '', theirPlayerId: '', side: 'own', facingPlayerId: '', mine: '', theirs: '', playerId: '', rotations: [], firstServe: '',
});

function intentFromDraft(d: Draft): Intent | null {
  const scope: Scope = d.scopeFirst ? { kind: 'first', phases: Math.max(1, Math.min(12, d.scopePhases)) } : { kind: 'all' };
  const coverage = d.always && d.preference === 'want' && (d.kind === 'matchup' || d.kind === 'setterAtNet' || d.kind === 'structure') ? { coverage: 'always' as const } : {};
  const base = { id: makeId(), preference: d.preference, priority: d.priority, mandatory: d.mandatory, scope, note: d.note, ...coverage };
  switch (d.kind) {
    case 'matchup': return d.myPlayerId && d.theirPlayerId ? { ...base, kind: 'matchup', myPlayerId: d.myPlayerId, theirPlayerId: d.theirPlayerId } : null;
    case 'setterAtNet': return { ...base, kind: 'setterAtNet', side: d.side, facingPlayerId: d.facingPlayerId || null };
    case 'structure': return d.mine || d.theirs ? { ...base, kind: 'structure', mine: d.mine || null, theirs: d.theirs || null } : null;
    case 'serve': return d.playerId ? { ...base, kind: 'serve', side: d.side, playerId: d.playerId, otherRotations: d.rotations } : null;
    case 'start': return { ...base, kind: 'start', myPositions: d.rotations, firstServe: d.firstServe || null };
  }
}

type TacticsTab = 'setup' | 'requests' | 'compare' | 'criteria' | 'detail';
const TACTICS_TABS: TacticsTab[] = ['setup', 'requests', 'compare', 'criteria', 'detail'];

export function TacticsView() {
  const { t, settings, update } = useApp();
  const roster = useRoster();
  const goTo = useNav();
  const [state, setState] = useState<TacticsState>(emptyTactics());
  const loaded = useRef(false);
  const [oppStart, setOppStart] = useState<'' | CourtPos>('');
  const [firstServe, setFirstServe] = useState<Filter['firstServe']>('both');
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'score', desc: true });
  const [chosen, setChosen] = useState<string | null>(null);
  const [tab, setTab] = useState<TacticsTab>('setup');
  const [statsByTeam, setStatsByTeam] = useState<StatsByTeam>({});
  useEffect(() => { let c = false; void loadStats().then((s) => { if (!c) setStatsByTeam(s); }); return () => { c = true; }; }, []);

  useEffect(() => {
    let cancelled = false;
    void loadTactics().then((s) => { if (!cancelled) { loaded.current = true; setState((cur) => (cur.intents.length || cur.notes ? cur : s)); } });
    return () => { cancelled = true; };
  }, []);
  const change = (next: TacticsState): void => { setState(next); void saveTactics(next); };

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

  const nameOf = (side: 'own' | 'opp', id: string): string => {
    const team = side === 'own' ? own.team : opp.team;
    const p = team?.players.find((x) => x.id === id);
    return p ? `#${p.jersey}${p.label ? ` ${p.label}` : ''}` : id || '?';
  };
  const playersOf = (side: 'own' | 'opp'): Array<{ id: string; text: string }> => {
    const lineup = side === 'own' ? own.lineup : opp.lineup;
    if (!lineup) return [];
    return ROTATING_ROLES.flatMap((r) => (lineup.assignment[r] ? [{ id: lineup.assignment[r]!, text: `${nameOf(side, lineup.assignment[r]!)} (${t(`role.${r}`)})` }] : []));
  };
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
  const set = <K extends keyof Draft>(key: K, value: Draft[K]): void => setDraft((d) => ({ ...d, [key]: value }));
  const togglePos = (p: CourtPos): void => setDraft((d) => ({ ...d, rotations: d.rotations.includes(p) ? d.rotations.filter((x) => x !== p) : [...d.rotations, p].sort() as CourtPos[] }));
  const players = (side: 'own' | 'opp', value: string, onChange: (v: string) => void, anyOption: boolean) => (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{anyOption ? t('fieldAny') : '-'}</option>
      {playersOf(side).map((p) => <option key={p.id} value={p.id}>{p.text}</option>)}
    </select>
  );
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
        <h2>{t('intentFormTitle')}</h2>
        <form onSubmit={(e) => { e.preventDefault(); const i = intentFromDraft(draft); if (i) { change({ ...state, intents: [...state.intents, i] }); setDraft({ ...emptyDraft(), kind: draft.kind }); } }}>
          <div className="controls">
            <label>{t('intentType')}
              <select value={draft.kind} onChange={(e) => set('kind', e.target.value as IntentKind)}>{INTENT_KINDS.map((k) => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}</select>
            </label>
            <div role="group" aria-label={`${t('prefWant')} / ${t('prefAvoid')}`} className="segmented">
              <button type="button" aria-pressed={draft.preference === 'want'} onClick={() => set('preference', 'want')}>{t('prefWant')}</button>
              <button type="button" aria-pressed={draft.preference === 'avoid'} onClick={() => set('preference', 'avoid')}>{t('prefAvoid')}</button>
            </div>
          </div>
          <p className="muted" data-hint={draft.kind}>{t(`kindHint.${draft.kind}`)}</p>
          <div className="controls">
            {draft.kind === 'matchup' && <>
              <label>{t('fieldMyPlayer')}{players('own', draft.myPlayerId, (v) => set('myPlayerId', v), false)}</label>
              <label>{t('fieldTheirPlayer')}{players('opp', draft.theirPlayerId, (v) => set('theirPlayerId', v), false)}</label>
            </>}
            {draft.kind === 'setterAtNet' && <>
              <label>{t('fieldSide')}<select value={draft.side} onChange={(e) => set('side', e.target.value as 'own' | 'opp')}><option value="own">{t('sideOwn')}</option><option value="opp">{t('sideOpp')}</option></select></label>
              <label>{t('fieldFacing')}{players(draft.side === 'own' ? 'opp' : 'own', draft.facingPlayerId, (v) => set('facingPlayerId', v), true)}</label>
            </>}
            {draft.kind === 'structure' && <>
              <label>{t('fieldMyStructure')}<select value={draft.mine} onChange={(e) => set('mine', e.target.value as Draft['mine'])}><option value="">{t('fieldAny')}</option><option value="ATT2">{t('att2')}</option><option value="ATT3">{t('att3')}</option></select></label>
              <label>{t('fieldTheirStructure')}<select value={draft.theirs} onChange={(e) => set('theirs', e.target.value as Draft['theirs'])}><option value="">{t('fieldAny')}</option><option value="ATT2">{t('att2')}</option><option value="ATT3">{t('att3')}</option></select></label>
            </>}
            {draft.kind === 'serve' && <>
              <label>{t('fieldServerSide')}<select value={draft.side} onChange={(e) => { set('side', e.target.value as 'own' | 'opp'); set('playerId', ''); }}><option value="own">{t('sideOwn')}</option><option value="opp">{t('sideOpp')}</option></select></label>
              <label>{t('fieldServer')}{players(draft.side, draft.playerId, (v) => set('playerId', v), false)}</label>
            </>}
            {draft.kind === 'start' && (
              <label>{t('fieldFirstServe')}<select value={draft.firstServe} onChange={(e) => set('firstServe', e.target.value as Draft['firstServe'])}><option value="">{t('firstAny')}</option><option value="own">{t('firstOwn')}</option><option value="opp">{t('firstOpp')}</option></select></label>
            )}
          </div>
          {(draft.kind === 'serve' || draft.kind === 'start') && (
            <fieldset className="controls">
              <legend>{draft.kind === 'serve' ? t(draft.side === 'own' ? 'fieldOtherRotationsOwn' : 'fieldOtherRotationsOpp') : t('fieldMyPositions')}</legend>
              {POSITIONS.map((p) => <label key={p} className="check"><input type="checkbox" checked={draft.rotations.includes(p)} onChange={() => togglePos(p)} />{t('rotation', { n: p })}</label>)}
            </fieldset>
          )}
          <div className="controls">
            <label>{t('priorityLabel')}
              <select value={draft.priority} onChange={(e) => set('priority', Number(e.target.value) as Priority)}><option value={1}>{t('priorityHigh')}</option><option value={2}>{t('priorityMid')}</option><option value={3}>{t('priorityLow')}</option></select>
            </label>
            <label className="check"><input type="checkbox" checked={draft.mandatory} onChange={(e) => set('mandatory', e.target.checked)} />{t('intentMandatory')}</label>
            {draft.preference === 'want' && (draft.kind === 'matchup' || draft.kind === 'setterAtNet' || draft.kind === 'structure') && (
              <label>{t('howOften')}
                <select value={draft.always ? 'always' : 'some'} onChange={(e) => set('always', e.target.value === 'always')}>
                  <option value="some">{t('howOftenSome')}</option><option value="always">{t('howOftenAlways')}</option>
                </select>
              </label>
            )}
            <label>{t('scopeLabel')}
              <select value={draft.scopeFirst ? 'first' : 'all'} onChange={(e) => set('scopeFirst', e.target.value === 'first')}><option value="all">{t('scopeAll')}</option><option value="first">{t('scopeFirst')}</option></select>
            </label>
            {draft.scopeFirst && <label>{t('scopeFirstN')}<input type="number" min={1} max={12} className="narrow" value={draft.scopePhases} onChange={(e) => set('scopePhases', Number(e.target.value) || 1)} /></label>}
            <label>{t('intentNote')}<input value={draft.note} onChange={(e) => set('note', e.target.value)} /></label>
            <button type="submit" className="primary">{t('intentAdd')}</button>
          </div>
        </form>

        {state.intents.length === 0 ? <p>{t('intentNone')}</p> : (
          <ol className="intents">
            {state.intents.map((i, n) => {
              const patch = (p: Partial<Intent>): void => change({ ...state, intents: state.intents.map((x) => (x.id === i.id ? ({ ...x, ...p } as Intent) : x)) });
              const result = selected?.evals[0]?.items[n];
              const tag = !result ? '' : !result.resolved ? `${t('unresolvedTag')}: ${reasonText(t, result.reason)}` : (selected!.metIn[n]! * 2 >= selected!.evals.length ? t('metTag') : t('unmetTag'));
              return (
                <li key={i.id}>
                  <p><strong>{describeIntent(i, t, nameOf)}</strong>{i.note && <span className="muted"> - {i.note}</span>}{tag && <span className="muted"> [{tag}]</span>}</p>
                  <div className="controls">
                    <label>{t('priorityLabel')}
                      <select value={i.priority} onChange={(e) => patch({ priority: Number(e.target.value) as Priority })}><option value={1}>{t('priorityHigh')}</option><option value={2}>{t('priorityMid')}</option><option value={3}>{t('priorityLow')}</option></select>
                    </label>
                    <label className="check"><input type="checkbox" checked={i.mandatory} onChange={(e) => patch({ mandatory: e.target.checked })} />{t('intentMandatory')}</label>
                    <button type="button" aria-label={t('intentDelete', { n: n + 1 })} onClick={() => change({ ...state, intents: state.intents.filter((x) => x.id !== i.id) })}>x</button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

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
        <details>
          <summary>{t('notesTitle')}</summary>
          <p className="muted">{t('notesHelp')}</p>
          <textarea rows={4} className="notes" aria-label={t('notesTitle')} value={state.notes} onChange={(e) => change({ ...state, notes: e.target.value })} />
        </details>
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

