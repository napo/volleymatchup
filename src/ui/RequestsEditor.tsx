// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { SystemNote } from './SystemNote';
import { useId, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { CourtPos } from '../core/rotation/types';
import { countOptionsOf, maxCountsOf, readRequests, ROLE_PREFIX } from '../core/tactics/evaluate';
import { INTENT_KINDS } from '../core/tactics/types';
import type { Intent, IntentKind, Preference, Priority, Scope } from '../core/tactics/types';
import { makeId } from '../core/team/team';
import { useApp } from './app-state';
import { RequestSummary } from './RequestSummary';
import { describeIntent } from './tactics-text';
import { Switch } from './Switch';
import { TeamPicker } from './TeamPicker';
import { useTactics, useTacticsEnv } from './tactics-state';
import type { FixedCase } from './request-cases';

export type { FixedCase } from './request-cases';

const POSITIONS: readonly CourtPos[] = [1, 2, 3, 4, 5, 6];

interface Draft {
  kind: IntentKind;
  preference: Preference;
  priority: Priority;
  mandatory: boolean;
  scopeFirst: boolean;
  scopePhases: number;
  always: boolean;
  /** 'At least N times' of a want (1 = at least once). */
  atLeast: number;
  note: string;
  myPlayerId: string;
  theirPlayerIds: string[];
  side: 'own' | 'opp';
  mine: '' | 'ATT2' | 'ATT3';
  theirs: '' | 'ATT2' | 'ATT3';
  playerId: string;
  rotations: CourtPos[];
  firstServe: '' | 'own' | 'opp';
  /** Times a matchup happens in the phases where we receive / serve ('' = any). */
  countReceive: string;
  countServe: string;
}

const emptyDraft = (): Draft => ({
  kind: 'matchup', preference: 'want', priority: 2, mandatory: false, scopeFirst: false, scopePhases: 4, always: false, atLeast: 1, note: '',
  myPlayerId: '', theirPlayerIds: [], side: 'own', mine: '', theirs: '', playerId: '', rotations: [], firstServe: '', countReceive: '', countServe: '',
});

/** The form filled with what an existing request says, to change it. */
function draftFromIntent(i: Intent): Draft {
  const d: Draft = { ...emptyDraft(), kind: i.kind, preference: i.preference, priority: i.priority, mandatory: i.mandatory, note: i.note, always: i.coverage === 'always', atLeast: i.atLeast ?? 1, scopeFirst: i.scope.kind === 'first', scopePhases: i.scope.kind === 'first' ? i.scope.phases : 4 };
  switch (i.kind) {
    case 'matchup': return { ...d, myPlayerId: i.myPlayerId, theirPlayerIds: [...i.theirPlayerIds], countReceive: i.counts?.receive == null ? '' : String(i.counts.receive), countServe: i.counts?.serve == null ? '' : String(i.counts.serve) };
    case 'structure': return { ...d, mine: i.mine ?? '', theirs: i.theirs ?? '' };
    case 'serve': return { ...d, side: i.side, playerId: i.playerId, rotations: [...i.otherRotations] };
    case 'start': return { ...d, rotations: [...i.myPositions], firstServe: i.firstServe ?? '' };
  }
}

const parseCount = (v: string): number | 'max' | null => (v === '' ? null : v === 'max' ? 'max' : Number(v));

function intentFromDraft(d: Draft): Intent | null {
  const scope: Scope = d.scopeFirst ? { kind: 'first', phases: Math.max(1, Math.min(12, d.scopePhases)) } : { kind: 'all' };
  const coverage = d.always && d.preference === 'want' && (d.kind === 'matchup' || d.kind === 'structure') ? { coverage: 'always' as const } : !d.always && d.atLeast > 1 && d.preference === 'want' && (d.kind === 'matchup' || d.kind === 'structure') ? { atLeast: d.atLeast } : {};
  const base = { id: makeId(), preference: d.preference, priority: d.priority, mandatory: d.mandatory, scope, note: d.note, ...coverage };
  switch (d.kind) {
    case 'matchup': {
      if (!d.myPlayerId || d.theirPlayerIds.length === 0) return null;
      const counts = d.countReceive !== '' || d.countServe !== '' ? { counts: { serve: parseCount(d.countServe), receive: parseCount(d.countReceive) } } : {};
      return { ...base, kind: 'matchup', myPlayerId: d.myPlayerId, theirPlayerIds: d.theirPlayerIds, ...counts };
    }
    case 'structure': return d.mine || d.theirs ? { ...base, kind: 'structure', mine: d.mine || null, theirs: d.theirs || null } : null;
    case 'serve': return d.playerId ? { ...base, kind: 'serve', side: d.side, playerId: d.playerId, otherRotations: d.rotations } : null;
    case 'start': return { ...base, kind: 'start', myPositions: d.rotations, firstServe: d.firstServe || null };
  }
}

const isRole = (id: string): boolean => id.startsWith(ROLE_PREFIX);

interface Props {
  /** Rendered at the bottom. */
  extra?: ReactNode;
  onSelectPhase?: (index: number) => void;
  selectedPhase?: number;
  /** The form is for one case only (chosen before), so the type and the side are not asked again. */
  fixed?: FixedCase;
  showList?: boolean;
  /** No form: only the list. */
  listOnly?: boolean;
  onAdded?: () => void;
  /** The request to change: the form opens filled with it. */
  edit?: Intent;
  /** A request of the list was asked to be opened for a change. */
  onOpen?: (intent: Intent) => void;
  /** With `listOnly` and `onOpen`: the full list (reading on the 12 phases, priority, must) with a button to change, not the short one. */
  richList?: boolean;
  /** The choice of teams and lineups above the form (off where the screen already has one way to change them). */
  teams?: boolean;
  /** Leaves the form without adding (back to the choice of the kind). */
  onCancel?: () => void;
}

/**
 * The form of the requests and the list of the ones already made, each read on the 12 phases of the start in the wheel.
 * Used in the window of the main page, under the wheel and in the Requests tab of the Tactics section.
 */
export function RequestsEditor({ extra, onSelectPhase, selectedPhase, fixed, showList = true, listOnly = false, onAdded, edit, onOpen, richList = false, teams = true, onCancel }: Props) {
  const { t, settings } = useApp();
  const { state, change } = useTactics();
  const env = useTacticsEnv();
  const detailsTitle = useId();
  /** The roles are folded under the athletes, unless the request being changed names one. */
  const rolesOpen = edit?.kind === 'matchup' && edit.theirPlayerIds.some(isRole);
  const start = (): Draft => ({ ...emptyDraft(), ...(fixed ? { kind: fixed.kind, side: fixed.side ?? 'own' } : {}) });
  const [draft, setDraft] = useState<Draft>(edit ? draftFromIntent(edit) : start());
  /** The kind was chosen before (`fixed`): one screen, what the request is about first, then how many times and the details, already set. */
  const oneKind = fixed !== undefined;
  /** Something is missing for the request to be read: said when the coach tries to add it. */
  const [missing, setMissing] = useState(false);
  // "How often": every count that can happen in the phases considered, given the athletes chosen (one opponent: at most 5 of 12).
  const scopeLength = draft.scopeFirst ? Math.max(1, Math.min(12, draft.scopePhases)) : 12;
  const reachable = useMemo(() => {
    if (draft.kind !== 'matchup' || !draft.myPlayerId || draft.theirPlayerIds.length === 0) return scopeLength;
    const m = maxCountsOf({ id: '', kind: 'matchup', preference: 'want', priority: 2, mandatory: false, scope: { kind: 'all' }, note: '', myPlayerId: draft.myPlayerId, theirPlayerIds: draft.theirPlayerIds }, env.ctx, scopeLength);
    return m ? Math.min(scopeLength, m.serve + m.receive) : scopeLength;
  }, [draft.kind, draft.myPlayerId, draft.theirPlayerIds, scopeLength, env.ctx]);
  const alwaysPossible = reachable >= scopeLength;
  // Matchup: every combination at the net (front row only) that some start really gives, when the two roles are known.
  const countOpts = useMemo(() => {
    if (draft.kind !== 'matchup' || !draft.myPlayerId || draft.theirPlayerIds.length === 0) return null;
    return countOptionsOf({ id: '', kind: 'matchup', preference: 'want', priority: 2, mandatory: false, scope: { kind: 'all' }, note: '', myPlayerId: draft.myPlayerId, theirPlayerIds: draft.theirPlayerIds }, env.ctx, scopeLength);
  }, [draft.kind, draft.myPlayerId, draft.theirPlayerIds, scopeLength, env.ctx]);
  const reachableTotals = countOpts ? Array.from({ length: Math.max(0, (alwaysPossible ? scopeLength - 1 : reachable) - 1) }, (_, k) => k + 2) : [];
  // A number set before the athletes or the phases changed stays in sight even when it is out of reach: never replaced in silence.
  const totals = draft.atLeast > 1 && !reachableTotals.includes(draft.atLeast) ? [...reachableTotals, draft.atLeast] : reachableTotals;
  const timesValue = draft.countReceive === '' && draft.countServe === ''
    ? (draft.always ? 'always' : draft.atLeast > 1 ? `atleast:${draft.atLeast}` : 'any')
    : countOpts?.some((o) => String(o.receive) === draft.countReceive && String(o.serve) === draft.countServe) ? `exact:${draft.countReceive}:${draft.countServe}` : 'custom';
  const pickTimes = (v: string) => {
    const [kind, x, y] = v.split(':');
    setDraft((d) => ({ ...d, always: kind === 'always', atLeast: kind === 'atleast' ? Number(x) : 1, countReceive: kind === 'exact' ? x! : kind === 'custom' ? d.countReceive : '', countServe: kind === 'exact' ? y! : kind === 'custom' ? d.countServe : '' }));
  };
  // "at least as many as the phases" is the same as "always": the last number is left to "Sempre"
  const oftenCap = alwaysPossible ? scopeLength - 1 : reachable;
  const readings = useMemo(() => readRequests(state.intents, settings.wheel, env.ctx), [state.intents, settings.wheel, env.ctx]);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]): void => { setMissing(false); setDraft((d) => ({ ...d, [key]: value })); };
  const togglePos = (p: CourtPos): void => setDraft((d) => ({ ...d, rotations: d.rotations.includes(p) ? d.rotations.filter((x) => x !== p) : [...d.rotations, p].sort() as CourtPos[] }));
  const toggleTheirs = (id: string): void => { setMissing(false); setDraft((d) => ({ ...d, theirPlayerIds: d.theirPlayerIds.includes(id) ? d.theirPlayerIds.filter((x) => x !== id) : [...d.theirPlayerIds, id] })); };
  // The athletes of the lineup first, then the six roles apart: a request on a role holds for whoever plays it.
  const players = (side: 'own' | 'opp', value: string, onChange: (v: string) => void) => {
    const all = env.playersOf(side); const athletes = all.filter((p) => !isRole(p.id)); const roles = all.filter((p) => isRole(p.id));
    const options = (list: typeof all) => list.map((p) => <option key={p.id} value={p.id}>{p.text}</option>);
    return (
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">-</option>
        {athletes.length === 0 ? options(roles) : <><optgroup label={t('groupLineup')}>{options(athletes)}</optgroup><optgroup label={t('groupRoles')}>{options(roles)}</optgroup></>}
      </select>
    );
  };
  /** No start puts my athlete in front of this opponent. Not said for the 4-2 and the 6-2, whose net matchups follow the 5-1 layout and are not exact. */
  const neverMeets = (id: string): boolean => {
    if (!draft.myPlayerId || env.ctx.ownSystem !== '5-1' || env.ctx.oppSystem !== '5-1') return false;
    const m = maxCountsOf({ id: '', kind: 'matchup', preference: 'want', priority: 2, mandatory: false, scope: { kind: 'all' }, note: '', myPlayerId: draft.myPlayerId, theirPlayerIds: [id] }, env.ctx, 12);
    return m !== null && m.serve + m.receive === 0;
  };
  const theirBoxes = (list: Array<{ id: string; text: string }>) => list.map((p) => {
    const never = neverMeets(p.id);
    return <label key={p.id} className={`check chip${never ? ' is-never' : ''}`} {...(never ? { 'data-never-meets': 'true' } : {})}><input type="checkbox" checked={draft.theirPlayerIds.includes(p.id)} onChange={() => toggleTheirs(p.id)} /><span>{p.text}{never && <small>{t('neverMeets')}</small>}</span></label>;
  });
  const athletesChosen = draft.myPlayerId !== '' && draft.theirPlayerIds.length > 0;
  const oppAthletes = env.playersOf('opp').filter((p) => !isRole(p.id));
  const oppRoles = env.playersOf('opp').filter((p) => isRole(p.id));
  const sentence = (p: Preference): string => t(p === 'want' ? 'prefWant' : 'prefAvoid');

  return (
    <div className="requests-editor" data-view="requests">
      {!listOnly && <>
      {teams && (!env.hasOwnLineup || !env.hasOppLineup) && <p className="muted">{t('tacticsNeedLineup')}</p>}
      {teams && <details>
        <summary>{t('lineupOwn')} / {t('lineupOpponent')}</summary>
        <TeamPicker />
      </details>}

      {!oneKind && <h3>{t('intentFormTitle')}</h3>}
      <form className="request-form" onSubmit={(e) => {
        e.preventDefault();
        const made = intentFromDraft(draft);
        // Nothing is silently dropped while what the request is about is missing.
        if (made === null) { setMissing(true); return; }
        const i = edit ? ({ ...made, id: edit.id } as Intent) : made;
        change({ ...state, intents: edit ? state.intents.map((x) => (x.id === edit.id ? i : x)) : [...state.intents, i] }); setDraft({ ...start(), kind: draft.kind, side: draft.side }); onAdded?.();
      }}>
        {!fixed && <div className="controls">
          <label>{t('intentType')}
            <select value={draft.kind} onChange={(e) => set('kind', e.target.value as IntentKind)}>{INTENT_KINDS.map((k) => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}</select>
          </label>
        </div>}
        <div className="request-grid">
        <section className="request-box" data-request-what="true" aria-label={t('requestWhat')}>
          <div role="group" aria-label={`${sentence('want')} / ${sentence('avoid')}`} className="segmented request-pref">
            <button type="button" aria-pressed={draft.preference === 'want'} onClick={() => set('preference', 'want')}>{sentence('want')}</button>
            <button type="button" aria-pressed={draft.preference === 'avoid'} onClick={() => set('preference', 'avoid')}>{sentence('avoid')}</button>
          </div>
          {draft.kind === 'matchup' && <p className="muted" data-matchup-meaning="true">{t('matchupMeaning')}</p>}
        <div className="controls">
          {draft.kind === 'matchup' && <>
            <label>{t('fieldMyPlayer')}{players('own', draft.myPlayerId, (v) => set('myPlayerId', v))}</label>
            <fieldset className="controls chips">
              <legend>{t('fieldTheirPlayers')}</legend>
              {theirBoxes(oppAthletes)}
              {oppAthletes.length === 0 ? theirBoxes(oppRoles) : (
                <details data-group="roles" open={rolesOpen}><summary>{t('groupRoles')}</summary><div className="chips">{theirBoxes(oppRoles)}</div></details>
              )}
            </fieldset>
          </>}
          {draft.kind === 'structure' && <>
            <SystemNote />
            <label>{t('fieldMyStructure')}<select value={draft.mine} onChange={(e) => set('mine', e.target.value as Draft['mine'])}><option value="">{t('fieldAny')}</option><option value="ATT2">{t('att2')}</option><option value="ATT3">{t('att3')}</option></select></label>
            <label>{t('fieldTheirStructure')}<select value={draft.theirs} onChange={(e) => set('theirs', e.target.value as Draft['theirs'])}><option value="">{t('fieldAny')}</option><option value="ATT2">{t('att2')}</option><option value="ATT3">{t('att3')}</option></select></label>
          </>}
          {draft.kind === 'serve' && <>
            {!fixed?.side && <label>{t('fieldServerSide')}<select value={draft.side} onChange={(e) => { set('side', e.target.value as 'own' | 'opp'); set('playerId', ''); }}><option value="own">{t('sideOwn')}</option><option value="opp">{t('sideOpp')}</option></select></label>}
            <label>{t('fieldServer')}{players(draft.side, draft.playerId, (v) => set('playerId', v))}</label>
          </>}
          {draft.kind === 'start' && (
            <label>{t('fieldFirstServe')}<select value={draft.firstServe} onChange={(e) => set('firstServe', e.target.value as Draft['firstServe'])}><option value="">{t('firstAny')}</option><option value="own">{t('firstOwn')}</option><option value="opp">{t('firstOpp')}</option></select></label>
          )}
        </div>
        {(draft.kind === 'serve' || draft.kind === 'start') && (
          <fieldset className="controls chips">
            <legend>{draft.kind === 'serve' ? t(draft.side === 'own' ? 'fieldOtherRotationsOwn' : 'fieldOtherRotationsOpp') : t('fieldMyPositions')}</legend>
            {POSITIONS.map((p) => <label key={p} className="check chip"><input type="checkbox" checked={draft.rotations.includes(p)} onChange={() => togglePos(p)} />{t('rotation', { n: p })}</label>)}
          </fieldset>
        )}
          <details><summary>{t('hintToggle')}</summary>
            <p className="muted" data-hint={draft.kind}>{t(`kindHint.${draft.kind}`)}</p>
            {draft.kind === 'matchup' && <p className="muted" data-count-hint="true">{t('fieldCountHint')}</p>}
          </details>
        </section>
        <section className="request-box" data-request-details="true" aria-labelledby={detailsTitle}>
          <h4 id={detailsTitle}>{t(draft.kind === 'matchup' ? 'requestTimesDetails' : 'requestDetails')}</h4>
          <p className="muted">{t('requestDetailsHint')}</p>
          {draft.kind === 'matchup' && !athletesChosen && <p data-times-later="true">{t('timesNeedAthletes')}</p>}
        <div className="controls">
          {draft.kind === 'matchup' && athletesChosen && countOpts && (
            <label>{t('fieldTimes')}
              <select value={timesValue} onChange={(e) => pickTimes(e.target.value)} data-times="true">
                <option value="any">{t(draft.preference === 'want' ? 'timesAnyWant' : 'timesAnyAvoid')}</option>
                {draft.preference === 'want' && totals.length > 0 && (
                  <optgroup label={t('timesTotalGroup')}>
                    {totals.map((n) => <option key={n} value={`atleast:${n}`}>{t('howOftenAtLeast', { n })}</option>)}
                  </optgroup>
                )}
                <optgroup label={t('timesExactGroup')}>
                  {countOpts.filter((o) => o.receive + o.serve > 0).map((o) => <option key={`${o.receive}-${o.serve}`} value={`exact:${o.receive}:${o.serve}`}>{t('timesExact', { r: o.receive, s: o.serve })}</option>)}
                  {timesValue === 'custom' && <option value="custom">{t('timesCustom', { r: draft.countReceive || '-', s: draft.countServe || '-' })}</option>}
                </optgroup>
                {draft.preference === 'want' && <option value="always">{alwaysPossible ? t('howOftenAlways') : t('howOftenAlwaysOut', { n: reachable, total: scopeLength })}</option>}
              </select>
            </label>
          )}
          {draft.kind === 'matchup' && athletesChosen && !countOpts && <>
            <label>{t('fieldCountReceive')}
              <select value={draft.countReceive} onChange={(e) => set('countReceive', e.target.value)} data-count="receive">
                <option value="">{t('fieldCountAny')}</option><option value="max">{t('fieldCountMax')}</option>{[0, 1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label>{t('fieldCountServe')}
              <select value={draft.countServe} onChange={(e) => set('countServe', e.target.value)} data-count="serve">
                <option value="">{t('fieldCountAny')}</option><option value="max">{t('fieldCountMax')}</option>{[0, 1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </>}
        </div>
        {draft.preference === 'want' && (draft.kind === 'structure' || (draft.kind === 'matchup' && athletesChosen && !countOpts && draft.countReceive === '' && draft.countServe === '')) && (
          <div className="controls">
            <label>{t('howOften')}
              <select value={draft.always ? 'always' : String(Math.min(draft.atLeast, oftenCap))} onChange={(e) => { const v = e.target.value; set('always', v === 'always'); set('atLeast', v === 'always' ? 1 : Number(v)); }} data-how-often="true">
                <option value="1">{t('howOftenSome')}</option>
                {Array.from({ length: Math.max(0, oftenCap - 1) }, (_, k) => k + 2).map((n) => <option key={n} value={n}>{t('howOftenAtLeast', { n })}</option>)}
                <option value="always">{alwaysPossible ? t('howOftenAlways') : t('howOftenAlwaysOut', { n: reachable, total: scopeLength })}</option>
              </select>
            </label>
          </div>
        )}
          <div className="controls">
            <label>{t('priorityLabel')}
              <select value={draft.priority} onChange={(e) => set('priority', Number(e.target.value) as Priority)}><option value={1}>{t('priorityHigh')}</option><option value={2}>{t('priorityMid')}</option><option value={3}>{t('priorityLow')}</option></select>
            </label>
            <Switch checked={draft.mandatory} onChange={(v) => set('mandatory', v)} label={t('intentMandatory')} yes={t('yes')} no={t('no')} />
            <label>{t('scopeLabel')}
              <select value={draft.scopeFirst ? 'first' : 'all'} onChange={(e) => set('scopeFirst', e.target.value === 'first')}><option value="all">{t('scopeAll')}</option><option value="first">{t('scopeFirst')}</option></select>
            </label>
            {draft.scopeFirst && <label>{t('scopeFirstN')}<input type="number" min={1} max={12} className="narrow" value={draft.scopePhases} onChange={(e) => set('scopePhases', Number(e.target.value) || 1)} /></label>}
            <label>{t('intentNote')}<input value={draft.note} onChange={(e) => set('note', e.target.value)} /></label>
          </div>
        </section>
        </div>
        {missing && <p role="alert" className="error" data-intent-missing={draft.kind}>{t(`intentMissing.${draft.kind}`)}</p>}
        <div className="buttons request-actions">
          {oneKind && onCancel && <button type="button" onClick={onCancel} data-request-back="true">{t('advisorBack')}</button>}
          <button type="submit" className="primary">{t(edit ? 'intentSave' : 'intentAdd')}</button>
        </div>
      </form>

      </>}

      {listOnly && onOpen && !richList ? (state.intents.length === 0 ? <p>{t('intentNone')}</p> : (
        <ul className="intent-list" data-intent-list="true">
          {state.intents.map((i, n) => (
            <li key={i.id}>
              <button type="button" className="intent-open" onClick={() => onOpen(i)} data-intent-open={i.id}>{describeIntent(i, t, env.nameOf)}</button>
              <button type="button" aria-label={t('intentDelete', { n: n + 1 })} onClick={() => change({ ...state, intents: state.intents.filter((x) => x.id !== i.id) })}>{t('intentDeleteShort')}</button>
            </li>
          ))}
        </ul>
      )) : !showList ? null : state.intents.length === 0 ? <p>{t('intentNone')}</p> : (
        <ol className="intents">
          {readings.map((reading, n) => {
            const i = reading.intent;
            const patch = (p: Partial<Intent>): void => change({ ...state, intents: state.intents.map((x) => (x.id === i.id ? ({ ...x, ...p } as Intent) : x)) });
            return (
              <li key={i.id}>
                <RequestSummary reading={reading} nameOf={env.nameOf} {...(onSelectPhase ? { onSelectPhase } : {})} {...(selectedPhase !== undefined ? { selectedPhase } : {})} />
                <div className="controls">
                  <label>{t('priorityLabel')}
                    <select value={i.priority} onChange={(e) => patch({ priority: Number(e.target.value) as Priority })}><option value={1}>{t('priorityHigh')}</option><option value={2}>{t('priorityMid')}</option><option value={3}>{t('priorityLow')}</option></select>
                  </label>
                  <Switch checked={i.mandatory} onChange={(v) => patch({ mandatory: v })} label={t('intentMandatory')} yes={t('yes')} no={t('no')} />
                  {onOpen && <button type="button" aria-label={t('intentEdit', { n: n + 1 })} onClick={() => onOpen(i)} data-intent-open={i.id}>{t('intentEditShort')}</button>}
                  <button type="button" aria-label={t('intentDelete', { n: n + 1 })} onClick={() => change({ ...state, intents: state.intents.filter((x) => x.id !== i.id) })}>{t('intentDeleteShort')}</button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {extra}
      {!listOnly && !oneKind && <details>
        <summary>{t('notesTitle')}</summary>
        <p className="muted">{t('notesHelp')}</p>
        <textarea rows={4} className="notes" aria-label={t('notesTitle')} value={state.notes} onChange={(e) => change({ ...state, notes: e.target.value })} />
      </details>}
    </div>
  );
}
