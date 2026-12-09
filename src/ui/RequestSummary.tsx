// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { RequestReading } from '../core/tactics/evaluate';
import { useApp } from './app-state';
import { describeIntent, reasonText } from './tactics-text';

interface Props {
  reading: RequestReading;
  nameOf: (side: 'own' | 'opp', id: string) => string;
  /** Selecting a phase of the strip (the wheel and the court follow). Absent: the strip is only read. */
  onSelectPhase?: (index: number) => void;
  selectedPhase?: number;
}

const countText = (t: ReturnType<typeof useApp>['t'], n: number): string => (n === 0 ? t('tacticNever') : n === 1 ? t('structureCountOne') : t('structureCount', { n }));

/**
 * One request of the coach, read on the 12 phases of the start in the wheel: how many phases show it,
 * which ones (a strip of 12), and for several opposing players how many phases for each one.
 * The mark is a symbol and a word as well as a colour: ✓ the situation asked for happens, ! the one to avoid happens.
 */
export function RequestSummary({ reading, nameOf, onSelectPhase, selectedPhase }: Props) {
  const { t } = useApp();
  const { intent, result, parts } = reading;
  const mark = intent.preference === 'want' ? '✓' : '!';
  const state = t(intent.preference === 'want' ? 'stateWant' : 'stateAvoid');
  const about = intent.kind === 'start';
  return (
    <div className="request" data-request={intent.id} data-count={result.resolved ? result.count : undefined}>
      <p><strong>{describeIntent(intent, t, nameOf)}</strong>{intent.note && <span className="muted"> - {intent.note}</span>}</p>
      {!result.resolved && <p className="muted" data-unresolved="true">{t('unresolvedTag')}: {reasonText(t, result.reason)}</p>}
      {result.resolved && about && <p className="muted">{result.met ? t('metTag') : t('unmetTag')}</p>}
      {result.resolved && !about && (
        <>
          <p data-phase-count="true">{countText(t, result.count)}</p>
          <ol className="phase-strip" aria-label={t('tacticStripLabel', { list: result.holds.map((i) => i + 1).join(', ') || '-' })}>
            {Array.from({ length: 12 }, (_, i) => {
              const on = result.holds.includes(i);
              const outside = i >= result.scoped;
              const body = <>{i + 1}<span aria-hidden="true">{on ? mark : ''}</span></>;
              const label = `${t('phaseCounter', { n: i + 1, total: 12 })}${on ? `: ${state}` : ''}`;
              return (
                <li key={i} className={`${on ? 'on' : ''}${outside ? ' out' : ''}`} data-phase-cell={i} data-on={on ? 'true' : 'false'}>
                  {onSelectPhase
                    ? <button type="button" onClick={() => onSelectPhase(i)} aria-label={label} aria-current={selectedPhase === i ? 'true' : undefined}>{body}</button>
                    : <span aria-label={label}>{body}</span>}
                </li>
              );
            })}
          </ol>
          {parts && parts.length > 1 && (
            <ul className="breakdown" data-breakdown="true">
              {parts.map((x) => <li key={x.playerId}>{t('tacticPerAthlete', { name: nameOf('opp', x.playerId), n: x.holds.length })}</li>)}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
