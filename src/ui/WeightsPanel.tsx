// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { DEFAULT_WEIGHTS } from '../core/tactics/types';
import { PRUDENCE_K, type Prudence } from '../core/stats/profile';
import { defaultWeightSettings } from '../storage/weights';
import { useApp } from './app-state';
import { useStatsWeighting } from './use-stats-weighting';
import { useTactics } from './tactics-state';
import { useWeights } from './weights-state';

const PRUDENCES: readonly Prudence[] = ['low', 'medium', 'high'];

/** Every weight in one place: requests against data (open first), the priorities of the requests, the caution with few rallies. */
export function WeightsPanel() {
  const { t } = useApp();
  const weights = useWeights();
  const { state, change } = useTactics();
  const { canWeigh } = useStatsWeighting(state.phaseWeighting);
  const { tactics: wT, stats: wS } = weights.criteria;
  const total = wT + wS;
  const setCriteria = (patch: Partial<typeof weights.criteria>) => weights.change({ criteria: { ...weights.criteria, ...patch }, prudence: weights.prudence });
  const reset = () => {
    weights.change(defaultWeightSettings());
    change({ ...state, weights: { ...DEFAULT_WEIGHTS }, phaseWeighting: 'equal' });
  };
  const step = (value: number, onChange: (n: number) => void) => (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))}>{[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select>
  );
  return (
    <section aria-labelledby="weights-title" data-weights="true">
      <h3 id="weights-title">{t('weights.title')}</h3>
      <p className="muted">{t('weights.intro')}</p>

      <details open data-weights-criteria="true">
        <summary>{t('weights.criteriaTitle')}</summary>
        <p className="muted">{t('weights.criteriaHelp')}</p>
        <div className="controls">
          <label>{t('cr.wTactics')} {step(wT, (n) => setCriteria({ tactics: n }))}</label>
          <label>{t('cr.wStats')} {step(wS, (n) => setCriteria({ stats: n }))}</label>
        </div>
        <p role="status" data-weights-share="true">{total > 0 ? t('weights.share', { wt: Math.round((100 * wT) / total), ws: Math.round((100 * wS) / total) }) : t('weights.noneCount')}</p>
      </details>

      <details data-weights-priorities="true">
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

      <details data-weights-prudence="true">
        <summary>{t('weights.prudenceTitle')}</summary>
        <p className="muted">{t('weights.prudenceHelp')}</p>
        <div role="group" aria-label={t('weights.prudenceTitle')} className="buttons">
          {PRUDENCES.map((p) => (
            <button key={p} type="button" aria-pressed={weights.prudence === p} onClick={() => weights.change({ criteria: weights.criteria, prudence: p })} data-prudence={p}>
              {t(`weights.prudence.${p}`, { k: PRUDENCE_K[p] })}
            </button>
          ))}
        </div>
      </details>

      <p><button type="button" onClick={reset} data-weights-reset="true">{t('weights.reset')}</button></p>
    </section>
  );
}
