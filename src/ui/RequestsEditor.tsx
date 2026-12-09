// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { CourtPos } from '../core/rotation/types';
import { readRequests } from '../core/tactics/evaluate';
import { INTENT_KINDS } from '../core/tactics/types';
import type { Intent, IntentKind, Preference, Priority, Scope } from '../core/tactics/types';
import { makeId } from '../core/team/team';
import { useApp } from './app-state';
import { RequestSummary } from './RequestSummary';
import { Switch } from './Switch';
import { TeamPicker } from './TeamPicker';
import { useTactics, useTacticsEnv } from './tactics-state';

const POSITIONS: readonly CourtPos[] = [1, 2, 3, 4, 5, 6];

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
  theirPlayerIds: string[];
  side: 'own' | 'opp';
  mine: '' | 'ATT2' | 'ATT3';
  theirs: '' | 'ATT2' | 'ATT3';
  playerId: string;
  rotations: CourtPos[];
  firstServe: '' | 'own' | 'opp';
}

const emptyDraft = (): Draft => ({
  kind: 'structure', preference: 'want', priority: 2, mandatory: false, scopeFirst: false, scopePhases: 4, always: false, note: '',
  myPlayerId: '', theirPlayerIds: [], side: 'own', mine: '', theirs: '', playerId: '', rotations: [], firstServe: '',
});

function intentFromDraft(d: Draft): Intent | null {
  const scope: Scope = d.scopeFirst ? { kind: 'first', phases: Math.max(1, Math.min(12, d.scopePhases)) } : { kind: 'all' };
  const coverage = d.always && d.preference === 'want' && (d.kind === 'matchup' || d.kind === 'structure') ? { coverage: 'always' as const } : {};
  const base = { id: makeId(), preference: d.preference, priority: d.priority, mandatory: d.mandatory, scope, note: d.note, ...coverage };
  switch (d.kind) {
    case 'matchup': return d.myPlayerId && d.theirPlayerIds.length > 0 ? { ...base, kind: 'matchup', myPlayerId: d.myPlayerId, theirPlayerIds: d.theirPlayerIds } : null;
    case 'structure': return d.mine || d.theirs ? { ...base, kind: 'structure', mine: d.mine || null, theirs: d.theirs || null } : null;
    case 'serve': return d.playerId ? { ...base, kind: 'serve', side: d.side, playerId: d.playerId, otherRotations: d.rotations } : null;
    case 'start': return { ...base, kind: 'start', myPositions: d.rotations, firstServe: d.firstServe || null };
  }
}

/**
 * The form of the requests and the list of the ones already made, each read on the 12 phases of the start in the wheel.
 * Used in the window of the main page and in the Requests tab of the Tactics section. `extra` is rendered at the bottom.
 */
export function RequestsEditor({ extra, onSelectPhase, selectedPhase }: { extra?: ReactNode; onSelectPhase?: (index: number) => void; selectedPhase?: number }) {
  const { t, settings } = useApp();
  const { state, change } = useTactics();
  const env = useTacticsEnv();
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const readings = useMemo(() => readRequests(state.intents, settings.wheel, env.ctx), [state.intents, settings.wheel, env.ctx]);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]): void => setDraft((d) => ({ ...d, [key]: value }));
  const togglePos = (p: CourtPos): void => setDraft((d) => ({ ...d, rotations: d.rotations.includes(p) ? d.rotations.filter((x) => x !== p) : [...d.rotations, p].sort() as CourtPos[] }));
  const toggleTheirs = (id: string): void => setDraft((d) => ({ ...d, theirPlayerIds: d.theirPlayerIds.includes(id) ? d.theirPlayerIds.filter((x) => x !== id) : [...d.theirPlayerIds, id] }));
  const players = (side: 'own' | 'opp', value: string, onChange: (v: string) => void) => (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">-</option>
      {env.playersOf(side).map((p) => <option key={p.id} value={p.id}>{p.text}</option>)}
    </select>
  );
  const sentence = (p: Preference): string => t(p === 'want' ? 'prefWant' : 'prefAvoid');

  return (
    <div className="requests-editor" data-view="requests">
      {(!env.hasOwnLineup || !env.hasOppLineup) && <p className="muted">{t('tacticsNeedLineup')}</p>}
      <details>
        <summary>{t('lineupOwn')} / {t('lineupOpponent')}</summary>
        <TeamPicker />
      </details>

      <h3>{t('intentFormTitle')}</h3>
      <form onSubmit={(e) => { e.preventDefault(); const i = intentFromDraft(draft); if (i) { change({ ...state, intents: [...state.intents, i] }); setDraft({ ...emptyDraft(), kind: draft.kind }); } }}>
        <div className="controls">
          <label>{t('intentType')}
            <select value={draft.kind} onChange={(e) => set('kind', e.target.value as IntentKind)}>{INTENT_KINDS.map((k) => <option key={k} value={k}>{t(`kind.${k}`)}</option>)}</select>
          </label>
          <div role="group" aria-label={`${sentence('want')} / ${sentence('avoid')}`} className="segmented">
            <button type="button" aria-pressed={draft.preference === 'want'} onClick={() => set('preference', 'want')}>{sentence('want')}</button>
            <button type="button" aria-pressed={draft.preference === 'avoid'} onClick={() => set('preference', 'avoid')}>{sentence('avoid')}</button>
          </div>
        </div>
        <p className="muted" data-hint={draft.kind}>{t(`kindHint.${draft.kind}`)}</p>
        <div className="controls">
          {draft.kind === 'matchup' && <>
            <label>{t('fieldMyPlayer')}{players('own', draft.myPlayerId, (v) => set('myPlayerId', v))}</label>
            <fieldset className="controls">
              <legend>{t('fieldTheirPlayers')}</legend>
              {env.playersOf('opp').map((p) => <label key={p.id} className="check"><input type="checkbox" checked={draft.theirPlayerIds.includes(p.id)} onChange={() => toggleTheirs(p.id)} />{p.text}</label>)}
            </fieldset>
          </>}
          {draft.kind === 'structure' && <>
            <label>{t('fieldMyStructure')}<select value={draft.mine} onChange={(e) => set('mine', e.target.value as Draft['mine'])}><option value="">{t('fieldAny')}</option><option value="ATT2">{t('att2')}</option><option value="ATT3">{t('att3')}</option></select></label>
            <label>{t('fieldTheirStructure')}<select value={draft.theirs} onChange={(e) => set('theirs', e.target.value as Draft['theirs'])}><option value="">{t('fieldAny')}</option><option value="ATT2">{t('att2')}</option><option value="ATT3">{t('att3')}</option></select></label>
          </>}
          {draft.kind === 'serve' && <>
            <label>{t('fieldServerSide')}<select value={draft.side} onChange={(e) => { set('side', e.target.value as 'own' | 'opp'); set('playerId', ''); }}><option value="own">{t('sideOwn')}</option><option value="opp">{t('sideOpp')}</option></select></label>
            <label>{t('fieldServer')}{players(draft.side, draft.playerId, (v) => set('playerId', v))}</label>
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
          <Switch checked={draft.mandatory} onChange={(v) => set('mandatory', v)} label={t('intentMandatory')} yes={t('yes')} no={t('no')} />
          {draft.preference === 'want' && (draft.kind === 'matchup' || draft.kind === 'structure') && (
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
                  <button type="button" aria-label={t('intentDelete', { n: n + 1 })} onClick={() => change({ ...state, intents: state.intents.filter((x) => x.id !== i.id) })}>{t('intentDeleteShort')}</button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {extra}
      <details>
        <summary>{t('notesTitle')}</summary>
        <p className="muted">{t('notesHelp')}</p>
        <textarea rows={4} className="notes" aria-label={t('notesTitle')} value={state.notes} onChange={(e) => change({ ...state, notes: e.target.value })} />
      </details>
    </div>
  );
}
