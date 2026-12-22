// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useMemo } from 'react';
import { phasesOf } from '../core/clash/phases';
import { systemsOf } from '../core/tactics/evaluate';
import { useTacticsEnv } from './tactics-state';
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

/** The rotations of ours in the order of the board (P1, P6, P5, P4, P3, P2): the order in which the setter goes through them. */
const ROTATION_ORDER = [1, 6, 5, 4, 3, 2] as const;

const countText = (t: ReturnType<typeof useApp>['t'], n: number): string => (n === 0 ? t('tacticNever') : n === 1 ? t('structureCountOne') : t('structureCount', { n }));

/**
 * One request of the coach, read on the 12 phases of the start in the wheel: how many phases show it,
 * which ones (a strip of 12), and for several opposing players how many phases for each one.
 * The mark is a symbol and a word as well as a colour: ✓ the situation asked for happens, ! the one to avoid happens.
 */
export function RequestSummary({ reading, nameOf, onSelectPhase, selectedPhase }: Props) {
  const { t, settings } = useApp();
  const { ctx } = useTacticsEnv();
  const phases = useMemo(() => phasesOf(settings.wheel.ra0, settings.wheel.rb0, settings.wheel.aServesFirst, systemsOf(ctx)), [settings.wheel, ctx]);
  const { intent, result, parts } = reading;
  const mark = intent.preference === 'want' ? '✓' : '!';
  const state = t(intent.preference === 'want' ? 'stateWant' : 'stateAvoid');
  const about = intent.kind === 'start';
  /** A request of the serve can only hold where we serve: there the opponents receive, so the cell of the receive is not drawn. */
  const onlyServe = intent.kind === 'serve';
  return (
    <div className="request" data-request={intent.id} data-count={result.resolved ? result.count : undefined}>
      <p><strong>{describeIntent(intent, t, nameOf)}</strong>{intent.note && <span className="muted"> - {intent.note}</span>}</p>
      {!result.resolved && <p className="muted" data-unresolved="true">{t('unresolvedTag')}: {reasonText(t, result.reason)}</p>}
      {result.resolved && about && <p className="muted">{result.met ? t('metTag') : t('unmetTag')}</p>}
      {result.resolved && !about && (
        <>
          <p data-phase-count="true">{countText(t, result.count)}</p>
          {/* The 12 phases as the board shows them: one group for each rotation of ours (Px), with the phase where we receive and the one where we serve. */}
          <ol className={`phase-grid${onlyServe ? ' serve-only' : ''}`} aria-label={t('tacticStripLabel', { list: result.holds.map((i) => i + 1).join(', ') || '-' })}>
            {ROTATION_ORDER.map((position) => (
              <li key={position} className="rot" data-rotation={position}>
                <span className="rot-name">{t('rotation', { n: position })}</span>
                <span className="rot-cells">
                  {(onlyServe ? [true] as const : [false, true] as const).map((serving) => {
                    const phase = phases.find((p) => p.A.setterPosition === position && p.aServes === serving);
                    if (!phase) return null;
                    const i = phase.index;
                    const on = result.holds.includes(i);
                    const outside = i >= result.scoped;
                    const kind = t(serving ? 'kindServe' : 'kindReceive');
                    const against = onlyServe ? <span className="vs">{t('rotation', { n: phase.B.setterPosition })}</span> : null;
                    const body = <>{kind}{against}<span aria-hidden="true">{on ? mark : ''}</span></>;
                    const label = `${t('rotation', { n: position })}, ${t(serving ? 'sentence.kServe' : 'sentence.kReceive')}${onlyServe ? ` (${t('sentence.theirRotation', { n: phase.B.setterPosition })})` : ''}: ${t('phaseCounter', { n: i + 1, total: 12 })}${on ? `: ${state}` : ''}`;
                    return (
                      <span key={String(serving)} className={`cell${on ? ' on' : ''}${outside ? ' out' : ''}`} data-phase-cell={i} data-on={on ? 'true' : 'false'} data-kind={serving ? 'serve' : 'receive'}>
                        {onSelectPhase
                          ? <button type="button" onClick={() => onSelectPhase(i)} aria-label={label} aria-current={selectedPhase === i ? 'true' : undefined}>{body}</button>
                          : <span aria-label={label}>{body}</span>}
                      </span>
                    );
                  })}
                </span>
              </li>
            ))}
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
