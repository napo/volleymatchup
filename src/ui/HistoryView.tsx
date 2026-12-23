// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useState } from 'react';
import { COACH_ENGINE_VERSION, MIN_DECISIONS, startKey, type DecisionRecord, type Habit, type HabitOverrides, type Outcome, type StartKey } from '../core/coach/coach';
import { setterPositionOfRotation, ROTATION_INDEXES } from '../core/rotation/types';
import { downloadBytes } from '../platform/download';
import type { MessageKey } from '../i18n/messages';
import { useApp } from './app-state';
import { useCoach } from './coach-state';
import { useNav } from './nav';
import { useTactics } from './tactics-state';
import { useArchive } from './use-archive';

const HABITS: ReadonlyArray<{ id: 'followsTactics' | 'followsData' | 'followsRecommendation' | 'startsServing'; fixable: keyof HabitOverrides | null }> = [
  { id: 'followsTactics', fixable: 'followsTactics' },
  { id: 'followsData', fixable: 'followsData' },
  { id: 'followsRecommendation', fixable: null },
  { id: 'startsServing', fixable: null },
];
const SHARES = [0, 0.25, 0.5, 0.75, 1];

/** The coach's profile, the preferences (declared and inferred, kept apart) and the history of the choices. */
export function HistoryView() {
  const { t, settings } = useApp();
  const c = useCoach();
  const go = useNav();
  const { setUi } = useTactics();
  const archive = useArchive();
  /** A set of today's match whose match was imported later: same team, same day, same opponent. Pointed out, never merged. */
  const importedMatch = (d: DecisionRecord) => {
    if (d.criterion !== 'today' || !d.ownTeamId) return null;
    const day = d.date.slice(0, 10);
    const opp = d.oppTeamName.trim().toLowerCase();
    return archive.recordsOf(d.ownTeamId).find((r) => r.playedOn === day && (!r.opponentName || r.opponentName.trim().toLowerCase() === opp)) ?? null;
  };
  const [newName, setNewName] = useState('');
  const [confirm, setConfirm] = useState<'profile' | 'history' | `decision:${string}` | null>(null);
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<'history' | 'prefs'>('history');

  const startText = (s: StartKey): string => t('startText', { n: setterPositionOfRotation(s.ra0), who: s.aServesFirst ? t('firstOwn') : t('firstOpp') });
  const criterionLabel = (c: string): string => {
    const keys: Record<string, MessageKey> = { tactics: 'cr.c.tactics', stats: 'cr.c.stats', compromise: 'cr.c.compromise', robust: 'cr.c.robust', personal: 'cr.c.personal', today: 'coach.c.today' };
    const key = keys[c];
    return key ? t(key) : c;
  };
  const pct = (v: number | null): string => (v === null ? '-' : `${Math.round(v * 100)}%`);
  const when = (iso: string): string => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(settings.language); };
  const habitOf = (id: (typeof HABITS)[number]['id']): Habit => c.inferred[id];
  const personalNeeded = c.inferred.followsTactics.n < MIN_DECISIONS && c.inferred.followsData.n < MIN_DECISIONS;

  const exportJson = (): void => {
    const payload = { format: 'matchup-coach-history', version: 1, exportedAt: new Date().toISOString(), engineVersion: COACH_ENGINE_VERSION, profiles: c.profiles, history: c.history };
    downloadBytes('matchup-history.json', JSON.stringify(payload, null, 2), 'application/json');
  };
  const setUsed = (d: DecisionRecord, value: string): void => c.patchDecision(d.id, { used: value === '' ? null : { ra0: Number(value.split('-')[0]) as StartKey['ra0'], aServesFirst: value.endsWith('true') } });
  const usedOptions: StartKey[] = ROTATION_INDEXES.flatMap((r) => [{ ra0: r, aServesFirst: true }, { ra0: r, aServesFirst: false }]);

  return (
    <div className="history-view">
      <div role="tablist" aria-label={t('coach.tabs')} className="subtabs">
        <button type="button" role="tab" id="hv-history" aria-selected={tab === 'history'} aria-pressed={tab === 'history'} aria-controls="hv-history-panel" data-tab="history" onClick={() => setTab('history')}>{t('coach.tabHistory')}</button>
        <button type="button" role="tab" id="hv-prefs" aria-selected={tab === 'prefs'} aria-pressed={tab === 'prefs'} aria-controls="hv-prefs-panel" data-tab="prefs" onClick={() => setTab('prefs')}>{t('coach.tabPrefs')}</button>
      </div>
      <div role="tabpanel" id="hv-history-panel" aria-labelledby="hv-history" hidden={tab !== 'history'}>
      <section className="card" data-view="coach-profile">
        <h2>{t('coach.title')}</h2>
        <p className="muted">{t('coach.intro')}</p>
        <div className="controls">
          <label>{t('coach.profile')}
            <select value={c.profile.id} onChange={(e) => { c.setActive(e.target.value); setConfirm(null); }}>
              {c.profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label>{t('coach.profileRename')}
            <input type="text" value={c.profile.name} maxLength={80} onChange={(e) => c.patchProfile({ name: e.target.value })} />
          </label>
          <label>{t('coach.profileNew')}
            <input type="text" value={newName} maxLength={80} onChange={(e) => setNewName(e.target.value)} />
          </label>
          <button type="button" onClick={() => { c.addProfile(newName); setNewName(''); }}>{t('coach.profileAdd')}</button>
        </div>
        <div className="buttons">
          {c.profiles.length > 1 && (confirm === 'profile'
            ? <button type="button" className="danger" onClick={() => { c.removeProfile(); setConfirm(null); }}>{t('coach.profileDeleteConfirm')}</button>
            : <button type="button" onClick={() => setConfirm('profile')}>{t('coach.profileDelete')}</button>)}
        </div>
      </section>


      <section className="card" data-view="coach-history">
        <h2>{t('coach.hist.title')}</h2>
        <p className="muted">{t('coach.outcomeNote')}</p>
        {c.mine.length === 0 ? (
          <div data-history-empty="true">
            <p>{t('coach.hist.empty')}</p>
            <div className="buttons"><button type="button" onClick={() => { setUi({ tab: 'criteria' }); go('tactics'); }} data-open-criteria="true">{t('coach.hist.openCriteria')}</button></div>
          </div>
        ) : (
          <ul className="decisions">
            {c.mine.map((d) => (
              <li key={d.id} data-decision={d.id}>
                <h3>{when(d.date)} - {d.ownTeamName || '?'} / {d.oppTeamName || '?'}</h3>
                <dl>
                  <dt>{t('coach.f.recommended')}</dt><dd>{d.recommended ? startText(d.recommended) : '-'}</dd>
                  <dt>{t('coach.f.chosen')}</dt><dd>{startText(d.chosen)}</dd>
                  {d.discarded.length > 0 && (<><dt>{t('coach.f.discarded')}</dt><dd>{d.discarded.map(startText).join('; ')}</dd></>)}
                  <dt>{t('coach.f.reason')}</dt><dd>{d.reason || '-'}</dd>
                </dl>
                {(() => { const m = importedMatch(d); return m ? <p className="muted" data-decision-imported={m.id}>{t('coach.todayImported', { src: t(`st.src.${m.source}`) })}</p> : null; })()}
                <p className="muted">
                  {t('coach.criterionUsed', { c: criterionLabel(d.criterion) })}. {t('coach.intentsCount', { n: d.intents.length })}. {t('coach.statsAtTime', { own: d.statsAvailable.own ? t('yes') : t('no'), opp: d.statsAvailable.opp ? t('yes') : t('no') })}. {t('coach.engine', { coach: d.engineVersion.coach || '-', stats: d.engineVersion.stats || '-' })}.
                </p>
                <div className="controls">
                  <label>{t('coach.f.used')}
                    <select value={d.used ? startKey(d.used) : ''} onChange={(e) => setUsed(d, e.target.value)}>
                      <option value="">{t('coach.used.none')}</option>
                      {usedOptions.map((s) => <option key={startKey(s)} value={startKey(s)}>{startText(s)}</option>)}
                    </select>
                  </label>
                  <label>{t('coach.f.outcome')}
                    <select value={d.outcome} onChange={(e) => c.patchDecision(d.id, { outcome: e.target.value as Outcome })}>
                      {(['unknown', 'won', 'lost'] as const).map((o) => <option key={o} value={o}>{t(`coach.outcome.${o}`)}</option>)}
                    </select>
                  </label>
                  {confirm === `decision:${d.id}`
                    ? <><button type="button" className="danger" onClick={() => { c.removeDecision(d.id); setConfirm(null); }} data-decision-delete-confirm="true">{t('coach.hist.deleteConfirm')}</button><button type="button" onClick={() => setConfirm(null)}>{t('teamNewCancel')}</button></>
                    : <button type="button" onClick={() => setConfirm(`decision:${d.id}`)} data-decision-delete="true">{t('coach.hist.delete')}</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="buttons">
          <button type="button" onClick={exportJson} data-download="coach-json">{t('coach.export')}</button>
          {c.mine.length > 0 && (confirm === 'history'
            ? <button type="button" className="danger" onClick={() => { c.clearHistory(); setConfirm(null); }}>{t('coach.hist.clearConfirm')}</button>
            : <button type="button" onClick={() => setConfirm('history')}>{t('coach.hist.clear')}</button>)}
        </div>
      </section>
      </div>
      <div role="tabpanel" id="hv-prefs-panel" aria-labelledby="hv-prefs" hidden={tab !== 'prefs'}>
      <section className="card" data-view="coach-prefs">
        <h2>{t('coach.prefs.title')}</h2>
        <label className="check"><input type="checkbox" checked={c.profile.personalise} onChange={(e) => c.patchProfile({ personalise: e.target.checked })} /> {t('coach.personalise')}</label>

        <h3>{t('coach.declared.title')}</h3>
        <div className="controls">
          {(['tactics', 'stats'] as const).map((k) => (
            <label key={k}>{t(`coach.declared.${k}`)}
              <select value={c.profile.declared[k] === undefined ? '' : String(c.profile.declared[k])}
                onChange={(e) => { const next = { ...c.profile.declared }; if (e.target.value === '') delete next[k]; else next[k] = Number(e.target.value); c.patchProfile({ declared: next }); }}>
                <option value="">{t('coach.declared.unset')}</option>
                {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          ))}
        </div>

        <h3>{t('coach.inferred.title')}</h3>
        <p className="muted">{t('coach.inferred.note')}</p>
        {personalNeeded && <p role="status">{t('coach.notEnough', { min: MIN_DECISIONS, n: c.inferred.decisions })}</p>}
        <div className="table-wrap">
          <table className="starts stacked" data-table="habits">
            <thead><tr><th scope="col">{t('coach.col.habit')}</th><th scope="col">{t('coach.col.share')}</th><th scope="col">{t('coach.col.cases')}</th><th scope="col">{t('coach.col.rel')}</th><th scope="col">{t('coach.col.fix')}</th></tr></thead>
            <tbody>
              {HABITS.map(({ id, fixable }) => {
                const h = habitOf(id);
                const fixed = fixable ? c.profile.overrides[fixable] : undefined;
                return (
                  <tr key={id} data-habit={id}>
                    <th scope="row">{t(`coach.habit.${id}`)}</th>
                    <td data-label={t('coach.col.share')}>{pct(h.share)}</td><td data-label={t('coach.col.cases')}>{h.n}</td><td data-label={t('coach.col.rel')}>{t(`coach.rel.${h.reliability}`)}</td>
                    <td data-label={t('coach.col.fix')}>{fixable ? (
                      <select aria-label={`${t('coach.col.fix')}: ${t(`coach.habit.${id}`)}`} value={fixed === undefined ? '' : String(fixed)}
                        onChange={(e) => { const next = { ...c.profile.overrides }; if (e.target.value === '') delete next[fixable]; else next[fixable] = Number(e.target.value); c.patchProfile({ overrides: next }); }}>
                        <option value="">{t('coach.fix.none')}</option>
                        {SHARES.map((v) => <option key={v} value={v}>{pct(v)}</option>)}
                      </select>) : '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="buttons">
          <button type="button" onClick={() => { c.resetLearning(); setNotice(t('coach.resetDone')); }} data-action="reset-learning">{t('coach.reset')}</button>
        </div>
        {notice && <p role="status">{notice}</p>}
      </section>
      </div>
    </div>
  );
}
