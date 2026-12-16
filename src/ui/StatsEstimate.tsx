// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useMemo } from 'react';
import { rotationIndexFromSetterPosition, setterPositionOfRotation, type CourtPos, type RotationIndex } from '../core/rotation/types';
import { estimateStarts, hasStats, referenceCpOf, type Reliability, type StartRow, type TeamStats } from '../core/stats/profile';
import { setWinUncertainty, type UncertaintyResult } from '../core/stats/uncertainty';
import { useApp } from './app-state';

const POSITIONS: CourtPos[] = [1, 2, 3, 4, 5, 6];
const pct = (v: number | null): string => (v === null ? '-' : `${Math.round(v * 100)}%`);

export interface SpreadState { key: string; vs: string | null; result: UncertaintyResult }

interface Props {
  own: TeamStats | null;
  opp: TeamStats | null;
  oppStart: '' | CourtPos;
  setOppStart: (v: '' | CourtPos) => void;
  first: 'both' | 'own' | 'opp';
  setFirst: (v: 'both' | 'own' | 'opp') => void;
  chosen: string | null;
  setChosen: (v: string | null) => void;
  spread: SpreadState | null;
  setSpread: (v: SpreadState | null) => void;
  computing: boolean;
  setComputing: (v: boolean) => void;
}

/** The estimate tab of the statistics: the 12 starts compared from the observed counts, with their uncertainty. */
export function StatsEstimate({ own: A, opp: B, oppStart, setOppStart, first, setFirst, chosen, setChosen, spread, setSpread, computing, setComputing }: Props) {
  const { t } = useApp();
  const rows = useMemo(() => {
    if (!hasStats(A) || !hasStats(B)) return null;
    const opp = oppStart === '' ? null : (rotationIndexFromSetterPosition(oppStart) as RotationIndex);
    return estimateStarts(A, B, opp, first === 'both' ? 'both' : first === 'own').sort((x, y) => y.setWin - x.setWin);
  }, [A, B, oppStart, first]);
  const rowKey = (r: StartRow): string => `${r.ra0}-${r.aServesFirst}`;
  const selectedRow: StartRow | null = rows ? (rows.find((r) => rowKey(r) === chosen) ?? rows[0] ?? null) : null;
  const startLabel = (r: StartRow): string => t('startText', { n: setterPositionOfRotation(r.ra0), who: r.aServesFirst ? t('firstOwn') : t('firstOpp') });
  const runSpread = () => {
    if (!rows || !selectedRow || !hasStats(A) || !hasStats(B)) return;
    const top = rows[0]!;
    const vs = rowKey(top) !== rowKey(selectedRow) ? top : null;
    setComputing(true);
    // let the screen show "computing" before the work starts
    setTimeout(() => {
      const opp = oppStart === '' ? null : (rotationIndexFromSetterPosition(oppStart) as RotationIndex);
      const result = setWinUncertainty(A, B, vs ? [selectedRow, vs] : [selectedRow], opp, referenceCpOf(A, B), opp === null ? 100 : 150);
      setSpread({ key: rowKey(selectedRow), vs: vs ? rowKey(vs) : null, result });
      setComputing(false);
    }, 20);
  };
  const relText = (r: Reliability): string => t(`st.rel.${r}`);

  return (
<section className="card" data-view="estimate">
  <h2>{t('st.estimateTitle')}</h2>
  {!rows ? <p>{t('st.notEnough')}</p> : (
    <>
      <div className="controls">
        <label>{t('st.oppStart')}
          <select value={oppStart} onChange={(e) => setOppStart(e.target.value === '' ? '' : (Number(e.target.value) as CourtPos))}>
            <option value="">{t('st.oppUnknown')}</option>
            {POSITIONS.map((p) => <option key={p} value={p}>{t('rotation', { n: p })}</option>)}
          </select>
        </label>
        <label>{t('st.firstServe')}
          <select value={first} onChange={(e) => setFirst(e.target.value as typeof first)}>
            <option value="both">{t('bothServes')}</option>
            <option value="own">{t('firstOwn')}</option>
            <option value="opp">{t('firstOpp')}</option>
          </select>
        </label>
      </div>
      <p className="muted">{t('st.estimateHelp')}</p>
      <div className="table-wrap">
        <table className="starts">
          <thead><tr>
            <th scope="col">{t('st.start')}</th><th scope="col">{t('st.setWin')}</th><th scope="col">{t('st.worst')}</th><th scope="col">{t('st.best')}</th><th scope="col">{t('st.reliability')}</th><th scope="col">{t('st.minRallies')}</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={rowKey(r)} className={selectedRow && rowKey(r) === rowKey(selectedRow) ? 'is-selected' : ''}>
                <th scope="row"><button type="button" aria-pressed={selectedRow ? rowKey(r) === rowKey(selectedRow) : false} onClick={() => { setChosen(rowKey(r)); setSpread(null); }}>{startLabel(r)}</button></th>
                <td>{pct(r.setWin)}</td><td>{pct(r.worst)}</td><td>{pct(r.best)}</td><td>{relText(r.reliability)}</td><td>{r.minRallies}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">{t('st.note')}</p>
      {selectedRow && (
        <div data-view="uncertainty">
          <h3>{t('st.unc.title', { start: startLabel(selectedRow) })}</h3>
          <p className="muted">{t('st.unc.help')}</p>
          <div className="buttons"><button type="button" disabled={computing} onClick={runSpread}>{computing ? t('st.unc.computing') : t('st.unc.run')}</button></div>
          {spread && spread.key === rowKey(selectedRow) && (() => {
            const s0 = spread.result.spreads[0]!;
            return (
              <div role="status">
                <p>{t('st.unc.range', { mean: pct(s0.mean), lo: pct(s0.p10), hi: pct(s0.p90), n: spread.result.draws })}</p>
                {spread.vs && spread.result.firstBetter !== null && (
                  <p>{t('st.unc.versus', { share: pct(spread.result.firstBetter), top: startLabel(rows!.find((r) => rowKey(r) === spread.vs)!) })}</p>
                )}
                <p className="muted">{t('st.unc.limits')}</p>
              </div>
            );
          })()}
        </div>
      )}
    </>
  )}
</section>
  );
}
