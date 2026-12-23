// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Intent } from '../core/tactics/types';
import { useApp } from './app-state';
import { RequestsEditor } from './RequestsEditor';
import { CASE_FORM, CASE_KEYS, CASE_LABEL, caseOf } from './request-cases';
import type { CaseKey } from './request-cases';
import { useTactics } from './tactics-state';

type RequestForm = null | 'kind' | { caseKey: CaseKey; edit: Intent | null };

interface Props {
  /** Above the list, when there is at least one request. */
  intro?: ReactNode;
  /** In place of the list, when there is no request (without it the list says so in its own words). */
  empty?: ReactNode;
  /** Tapping a phase in the reading of a request chooses that phase (the wheel and the court beside the list). */
  onSelectPhase?: (index: number) => void;
  selectedPhase?: number;
  /** The form opens or closes: what stands around the list can step aside. */
  onFormChange?: (open: boolean) => void;
}

/**
 * The one way to write the requests, in the Tactics section and under the wheel: the list first, each request read on the start
 * of the wheel; "new request" asks the kind, then the form goes in steps (who, how many times, the details) with a way back;
 * "change" opens the same form filled with the request.
 */
export function RequestsFlow({ intro, empty, onSelectPhase, selectedPhase, onFormChange }: Props) {
  const { t } = useApp();
  const { state } = useTactics();
  const [form, setForm] = useState<RequestForm>(null);
  const [done, setDone] = useState<'' | 'added' | 'saved'>('');
  const listRef = useRef<HTMLDivElement>(null);
  const newRef = useRef<HTMLButtonElement>(null);
  const kindTitle = useId();
  // The form closes on the list: the request just written is the last one, brought in sight, and the focus goes back to the button.
  useEffect(() => {
    if (!done) return;
    if (done === 'added') { const items = listRef.current?.querySelectorAll('ol.intents > li'); items?.[items.length - 1]?.scrollIntoView?.({ block: 'nearest' }); }
    newRef.current?.focus({ preventScroll: true });
  }, [done]);
  const show = (next: RequestForm): void => { setForm(next); onFormChange?.(next !== null); };
  const open = (next: RequestForm): void => { setDone(''); show(next); };
  const phase = { ...(onSelectPhase ? { onSelectPhase } : {}), ...(selectedPhase !== undefined ? { selectedPhase } : {}) };

  return (<>
    {form === null && (<>
      {state.intents.length > 0 && intro}
      {state.intents.length === 0 && empty
        ? empty
        : <div ref={listRef}><RequestsEditor listOnly richList onOpen={(i) => open({ caseKey: caseOf(i), edit: i })} {...phase} /></div>}
      {done && <p role="status" data-request-done={done}>{t(done === 'added' ? 'intentAdded' : 'intentSaved')}</p>}
      <div className="buttons"><button type="button" className="primary" ref={newRef} onClick={() => open('kind')} data-new-request="true">{t('intentFormTitle')}</button></div>
    </>)}
    {form === 'kind' && (
      <div data-request-form="kind">
        <h3 id={kindTitle}>{t('intentFormTitle')}: {t('intentKindAsk')}</h3>
        <div className="advisor-cases" role="group" aria-labelledby={kindTitle}>
          {CASE_KEYS.map((k) => <button key={k} type="button" onClick={() => open({ caseKey: k, edit: null })} data-request-kind={k}>{t(CASE_LABEL[k])}</button>)}
        </div>
        <div className="buttons"><button type="button" onClick={() => open(null)} data-request-cancel="true">{t('advisorCaseCancel')}</button></div>
      </div>
    )}
    {form !== null && form !== 'kind' && (
      <div data-request-form={form.caseKey}>
        <h3>{t(form.edit ? 'intentEditTitle' : 'intentFormTitle')}: {t(CASE_LABEL[form.caseKey])}</h3>
        <RequestsEditor key={`${form.caseKey}-${form.edit?.id ?? 'new'}`} fixed={CASE_FORM[form.caseKey]} showList={false} teams={false}
          onAdded={() => { show(null); setDone(form.edit ? 'saved' : 'added'); }} {...(form.edit ? { edit: form.edit } : { onCancel: () => open('kind') })} />
        <div className="buttons"><button type="button" onClick={() => open(null)} data-request-cancel="true">{t('advisorCaseCancel')}</button></div>
      </div>
    )}
  </>);
}
