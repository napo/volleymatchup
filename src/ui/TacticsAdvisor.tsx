// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MatchupStart } from '../core/clash/phases';
import { rotationIndexFromSetterPosition, setterPositionOfRotation } from '../core/rotation/types';
import type { CourtPos, RotationIndex } from '../core/rotation/types';
import { advise } from '../core/tactics/advise';
import { explainCandidate } from '../core/tactics/evaluate';
import type { Candidate } from '../core/tactics/evaluate';
import { useApp } from './app-state';
import { StatsAdvisor } from './StatsAdvisor';
import { explainLines } from './explain-lines';
import { Modal } from './Modal';
import { RequestsEditor } from './RequestsEditor';
import { CASE_FORM, CASE_KEYS, CASE_KEYS_OPP_UNKNOWN, CASE_LABEL, caseOf } from './request-cases';
import type { CaseKey } from './request-cases';
import type { Intent } from '../core/tactics/types';
import { useTactics, useTacticsEnv } from './tactics-state';
import { useStatsWeighting } from './use-stats-weighting';

const POSITIONS: readonly CourtPos[] = [1, 2, 3, 4, 5, 6];
const NEXT_SHOWN = 3;
type Opp = CourtPos | 'unknown' | null;
/** The phase the opponent starts in: serving or receiving. */
type OppFirst = 'serve' | 'receive';
/** The wizard shows one block at a time: the opponent's start (rotation and phase), the kind of requests, then the proposals. */
const STEPS = ['opp', 'cases', 'result'] as const;
type Step = (typeof STEPS)[number];


interface Props {
  /** Called when the window closes with a proposal chosen: the wheel goes to this start. */
  onApply: (start: MatchupStart) => void;
  onClose: () => void;
}

/**
 * The window "Choose your tactics": which rotation the opponent is expected to start with, the requests of the coach, and the
 * starts with the highest index on them, with the reasons. Only the button of the last step, where the starts are in sight, moves
 * the wheel to the chosen one (the first by index, unless the coach picks another): closing before that changes nothing.
 */
export function TacticsAdvisor({ onApply, onClose }: Props) {
  const { t, settings } = useApp();
  const { state } = useTactics();
  const env = useTacticsEnv();
  const weighting = useStatsWeighting(state.phaseWeighting);
  const [caseKey, setCaseKey] = useState<CaseKey | null>(null);
  const [editing, setEditing] = useState<Intent | null>(null);
  const backToList = (): void => { setCaseKey(null); setEditing(null); };
  const ctx = useMemo(() => ({ ...env.ctx, ...(weighting.phaseWeight ? { phaseWeight: weighting.phaseWeight } : {}) }), [env.ctx, weighting.phaseWeight]);
  const [opp, setOpp] = useState<Opp>(null);
  const [oppFirst, setOppFirst] = useState<OppFirst | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [stepNo, setStepNo] = useState(0);
  /** The first question: the analysis of the rotation performance (needs data) or the requests of the coach. */
  const [mode, setMode] = useState<'stats' | 'rules' | null>(null);
  const step: Step = STEPS[stepNo]!;
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (stepNo > 0) headingRef.current?.focus(); }, [stepNo]);
  const canNext = step === 'opp' ? opp !== null && oppFirst !== null : true;
  const [needOpp, setNeedOpp] = useState(false);
  const isLast = stepNo === STEPS.length - 1;

  const oppIndex: RotationIndex | null = typeof opp === 'number' ? (rotationIndexFromSetterPosition(opp) as RotationIndex) : null;
  const advice = useMemo(() => (opp === null || oppFirst === null ? null : advise(state.intents, ctx, oppIndex, state.weights, oppFirst === 'serve' ? 'opp' : 'own')), [opp, oppIndex, oppFirst, state.intents, state.weights, ctx]);
  const keyOf = (c: Candidate): string => `${c.ra0}-${c.aServesFirst}`;
  const chosen = advice?.best ? advice.ranking.find((c) => keyOf(c) === picked) ?? advice.best : null;
  const explanation = advice && chosen ? explainCandidate(chosen, advice.ranking, state.intents) : null;

  const vs = (c: Candidate): string => t('advisorVs', { a: setterPositionOfRotation(c.ra0), b: typeof opp === 'number' ? t('rotation', { n: opp }) : t('advisorAnyOpp') });

  // The window closes through one function that does not change, so the focus stays where the coach is typing.
  const latest = useRef({ chosen, opp, settingsRb0: settings.wheel.rb0, step });
  latest.current = { chosen, opp, settingsRb0: settings.wheel.rb0, step };
  const finish = useCallback(() => {
    const { chosen: c, opp: o, settingsRb0, step: at } = latest.current;
    if (c && at === 'result') onApply({ ra0: c.ra0, rb0: typeof o === 'number' ? (rotationIndexFromSetterPosition(o) as RotationIndex) : settingsRb0, aServesFirst: c.aServesFirst });
    onClose();
  }, [onApply, onClose]);

  const card = (c: Candidate | null, heading: string) => {
    if (!c || !advice) return null;
    const isChosen = chosen !== null && keyOf(c) === keyOf(chosen);
    return (
      <div className={`advisor-card${isChosen ? ' is-chosen' : ''}`} data-advisor-case={c.aServesFirst ? 'serve' : 'receive'}>
        <h4>{heading}{c === advice.best ? <span className="tag">{t('advisorBestTag')}</span> : null}</h4>
        <p><strong>{vs(c)}</strong></p>
        <p className="muted">{t('advisorIndex', { n: c.score ?? 0 })}{c.allowed ? '' : ` - ${t('advisorMustFail')}`}</p>
        <button type="button" aria-pressed={isChosen} onClick={() => setPicked(keyOf(c))}>{isChosen ? t('advisorChosen') : t('advisorChoose')}</button>
      </div>
    );
  };

  const next = advice && chosen ? advice.ranking.filter((c) => keyOf(c) !== keyOf(chosen)).slice(0, NEXT_SHOWN) : [];
  // A start lower in the list can meet more requests than the chosen one: the index counts in how many phases, not how many requests. Said, not hidden.
  const moreMet = advice && chosen && explanation
    ? advice.ranking.map((c) => ({ c, e: explainCandidate(c, advice.ranking, state.intents) })).find((x) => keyOf(x.c) !== keyOf(chosen) && x.c.allowed && x.e.met.length > explanation.met.length) ?? null
    : null;

  if (mode !== 'rules') {
    return (
      <Modal title={t('advisorTitle')} onClose={onClose}>
        <div className="advisor" data-view="tactics-advisor">
          {mode === null ? (
            <>
              <h3 id="advisor-mode-label">{t('advisorModeQ')}</h3>
              <div className="advisor-modes" role="group" aria-labelledby="advisor-mode-label">
                <button type="button" onClick={() => setMode('stats')} data-advisor-mode="stats"><strong>{t('advisorModeStats')}</strong><span>{t('advisorModeStatsHint')}</span></button>
                <button type="button" onClick={() => setMode('rules')} data-advisor-mode="rules"><strong>{t('advisorModeRules')}</strong><span>{t('advisorModeRulesHint')}</span></button>
              </div>
            </>
          ) : (
            <>
              <h3>{t('advisorModeStats')}</h3>
              <StatsAdvisor onBack={() => setMode(null)} onApply={(s) => { onApply(s); onClose(); }} />
            </>
          )}
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={t('advisorTitle')} onClose={finish}>
      <div className="advisor" data-view="tactics-advisor">
        <p className="muted" data-advisor-step={step}>{t('advisorStep', { n: stepNo + 1, total: STEPS.length })}</p>
        <h3 id="advisor-step-heading" ref={headingRef} tabIndex={-1}>{t(step === 'opp' ? 'advisorOppTitle' : step === 'cases' ? 'advisorRequests' : 'advisorResult')}</h3>
        {step === 'opp' && (
          <>
            <p>{t('advisorIntro')}</p>
            <p id="advisor-opp-label"><strong>{t('advisorOppQ')}</strong></p>
            <div className="segmented wrap" role="group" aria-labelledby="advisor-opp-label">
              {POSITIONS.map((p) => <button key={p} type="button" aria-pressed={opp === p} onClick={() => { setOpp(p); setNeedOpp(false); }} data-advisor-opp={p}>{t('rotation', { n: p })}</button>)}
              <button type="button" aria-pressed={opp === 'unknown'} onClick={() => { setOpp('unknown'); setNeedOpp(false); }} data-advisor-opp="unknown">{t('advisorOppUnknown')}</button>
            </div>
            <p id="advisor-first-label"><strong>{t('advisorOppFirstQ')}</strong></p>
            <div className="segmented wrap" role="group" aria-labelledby="advisor-first-label">
              {(['serve', 'receive'] as const).map((k) => (
                <button key={k} type="button" aria-pressed={oppFirst === k} onClick={() => { setOppFirst(k); setNeedOpp(false); }} data-advisor-opp-first={k}>{t(k === 'serve' ? 'advisorOppServes' : 'advisorOppReceives')}</button>
              ))}
            </div>
            {needOpp && <p role="alert" className="error" data-advisor-opp-missing="true">{t(opp === null ? 'advisorOppMissing' : 'advisorOppFirstMissing')}</p>}
          </>
        )}
        {step === 'cases' && caseKey === null && (
          <>
            {opp === 'unknown' && <p role="note" data-advisor-opp-unknown-note="true">{t('advisorOppUnknownNote')}</p>}
            <p className="muted">{t('advisorRequestsHint')}</p>
            <div className="advisor-cases" role="group" aria-labelledby="advisor-step-heading">
              {(opp === 'unknown' ? CASE_KEYS_OPP_UNKNOWN : CASE_KEYS).map((k) => (
                <button key={k} type="button" onClick={() => { setEditing(null); setCaseKey(k); }} data-advisor-case-kind={k}>{t(CASE_LABEL[k])}</button>
              ))}
            </div>
            <h4>{t('advisorYourRequests', { n: state.intents.length })}</h4>
            <RequestsEditor listOnly onOpen={(i) => { setEditing(i); setCaseKey(caseOf(i)); }} />
            {weighting.canWeigh && state.phaseWeighting === 'visits' && <p className="muted" data-advisor-stats-on="true">{t('advisorStatsActive')}</p>}
          </>
        )}
        {step === 'cases' && caseKey !== null && (
          <div data-advisor-subview={caseKey}>
            <h4>{t(CASE_LABEL[caseKey])}</h4>
            <RequestsEditor key={`${caseKey}-${editing?.id ?? 'new'}`} fixed={CASE_FORM[caseKey]} showList={false} onAdded={backToList} {...(editing ? { edit: editing } : {})} />
          </div>
        )}
        {step === 'result' && advice && (
          <section aria-live="polite" aria-label={t('advisorResult')} data-advisor-result="true">
            {!advice.best ? <p data-advisor-empty="true">{t('advisorNoRequests')}</p> : (
              <>
                <div className="advisor-cards">
                  {card(advice.bestServe, t('advisorCaseServe'))}
                  {card(advice.bestReceive, t('advisorCaseReceive'))}
                </div>
                {advice.tiedWithBest > 1 && <p className="muted" data-advisor-tied="true">{t('advisorTied', { n: advice.tiedWithBest })}</p>}
                {explanation && chosen && (
                  <>
                    <h4>{t('advisorWhy')}: {vs(chosen)}</h4>
                    <ul>{explainLines(t, explanation, state.intents, advice.ranking, env.nameOf).map((l, n) => <li key={n}>{l}</li>)}</ul>
                  </>
                )}
                {next.length > 0 && (
                  <>
                    <h4>{t('advisorNext')}</h4>
                    <ul data-advisor-next="true">
                      {next.map((c) => {
                        const e = explainCandidate(c, advice.ranking, state.intents);
                        const gap = Math.round(((chosen!.score ?? 0) - (c.score ?? 0)) * 10) / 10;
                        return (
                          <li key={keyOf(c)}>{t('advisorNextLine', { start: `${vs(c)} (${c.aServesFirst ? t('advisorCaseServe') : t('advisorCaseReceive')})`, score: c.score ?? 0, gap: Math.max(0, gap), met: e.met.length, total: state.intents.length - e.unresolved.length })}{c.allowed ? '' : ` ${t('advisorMustFail')}`}</li>
                        );
                      })}
                    </ul>
                  </>
                )}
                {moreMet && <p role="note" data-advisor-more-met="true">{t('advisorMoreMet', { start: `${vs(moreMet.c)} (${moreMet.c.aServesFirst ? t('advisorCaseServe') : t('advisorCaseReceive')})`, met: moreMet.e.met.length, total: state.intents.length - moreMet.e.unresolved.length, score: moreMet.c.score ?? 0 })}</p>}
                <p className="muted">{t('advisorNote')}</p>
              </>
            )}
          </section>
        )}
        <div className="buttons">
          {step === 'cases' && caseKey !== null ? (
            <>
              <button type="button" onClick={backToList} data-advisor-case-back="true">{t('advisorCaseCancel')}</button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => (stepNo > 0 ? setStepNo(stepNo - 1) : setMode(null))} data-advisor-back="true">{t('advisorBack')}</button>
              {!isLast && <button type="button" className="primary" onClick={() => { if (!canNext) { setNeedOpp(true); return; } setNeedOpp(false); setStepNo(stepNo + 1); }} data-advisor-next-step="true">{t(step === 'cases' ? 'advisorSeeStarts' : 'advisorNextStep')}</button>}
              {step === 'result' && <button type="button" className="primary" onClick={finish} data-advisor-apply="true">{chosen ? t('advisorApply') : t('close')}</button>}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
