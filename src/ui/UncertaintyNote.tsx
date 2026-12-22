// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useState } from 'react';
import type { RotationIndex } from '../core/rotation/types';
import { setterPositionOfRotation } from '../core/rotation/types';
import { referenceCpOf, type TeamStats } from '../core/stats/profile';
import { setWinUncertainty, type UncertaintyResult } from '../core/stats/uncertainty';
import { useApp } from './app-state';

interface Props {
  A: TeamStats;
  B: TeamStats;
  /** The start shown and, when given, the next best one: the second answers "how often is the first really better". */
  first: RotationIndex;
  second: RotationIndex | null;
  rb0: RotationIndex;
  aServesFirst: boolean;
  /** 25, or 15 in the tie-break. */
  target: number;
}

const pct = (x: number): string => `${Math.round(x * 100)}%`;

/**
 * How much the sample leaves open: the estimate is a help, not an oracle. Computed on request (it takes a moment), and again
 * whenever the starts compared change.
 */
export function UncertaintyNote({ A, B, first, second, rb0, aServesFirst, target }: Props) {
  const { t } = useApp();
  const [result, setResult] = useState<UncertaintyResult | null>(null);
  const [busy, setBusy] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new comparison clears the old answer
  useEffect(() => { setResult(null); }, [A, B, first, second, rb0, aServesFirst, target]);
  const run = () => {
    setBusy(true);
    // Let the button show "computing" before the work starts.
    setTimeout(() => {
      const starts = [{ ra0: first, aServesFirst }, ...(second !== null ? [{ ra0: second, aServesFirst }] : [])];
      setResult(setWinUncertainty(A, B, starts, rb0, referenceCpOf(A, B), 150, 20260101, target));
      setBusy(false);
    }, 0);
  };
  const spread = result?.spreads[0];
  return (
    <div className="uncertainty" data-uncertainty={result ? 'done' : 'idle'}>
      <p className="muted">{t('unc.notOracle')}</p>
      {!spread
        ? <button type="button" onClick={run} disabled={busy} data-uncertainty-run="true">{t(busy ? 'st.unc.computing' : 'st.unc.run')}</button>
        : (
          <>
            <p data-uncertainty-range={`${Math.round(spread.p10 * 100)}-${Math.round(spread.p90 * 100)}`}>
              {t('unc.range', { rot: t('rotation', { n: setterPositionOfRotation(first) }), lo: pct(spread.p10), hi: pct(spread.p90), n: result.draws })}
            </p>
            {second !== null && result.firstBetter !== null && (
              <p data-uncertainty-better={Math.round(result.firstBetter * 100)}>
                {t('unc.versus', { first: t('rotation', { n: setterPositionOfRotation(first) }), second: t('rotation', { n: setterPositionOfRotation(second) }), share: pct(result.firstBetter) })}
              </p>
            )}
            <p className="muted">{t('st.unc.limits')}</p>
          </>
        )}
    </div>
  );
}
