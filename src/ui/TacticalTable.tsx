// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Phase, StructureClash } from '../core/clash/phases';
import { STRUCTURE_CLASHES, countClashes, tacticalRows } from '../core/clash/phases';
import { frontRowRoles } from '../core/roles';
import { setterPositionOfRotation } from '../core/rotation/types';
import type { Translate } from '../i18n/messages';
import type { Rating } from '../storage/settings';

interface Props {
  phases: readonly Phase[];
  selectedPhase: number;
  onSelectPhase: (index: number) => void;
  ratings: Record<StructureClash, Rating>;
  onRate: (clash: StructureClash, rating: Rating) => void;
  t: Translate;
}

const RATINGS: readonly Rating[] = ['none', 'good', 'neutral', 'bad'];
const RATING_KEYS = { none: 'ratingNone', good: 'ratingGood', neutral: 'ratingNeutral', bad: 'ratingBad' } as const;
/** A symbol and a word: the rating never relies on colour alone. */
const RATING_MARK: Record<Rating, string> = { none: '', good: '+', neutral: '=', bad: '-' };

/**
 * The tactical table: one row for each rotation of our team, with the structure (ATT2 / ATT3) of
 * both teams when we serve (BP) and when we receive (CP). It reads the 12 phases of the wheel
 * (nothing is computed again here), and the selected phase is shared with the wheel.
 */
export function TacticalTable({ phases, selectedPhase, onSelectPhase, ratings, onRate, t }: Props) {
  const rows = tacticalRows(phases);
  const counts = countClashes(phases);
  const rotationLabel = (rotation: Phase['A']['rotation']) => t('rotation', { n: setterPositionOfRotation(rotation) });

  const cell = (phase: Phase, team: 'A' | 'B') => {
    const view = phase[team];
    const selected = phase.index === selectedPhase;
    const front = frontRowRoles(view.setterPosition).map((r) => t(`role.${r}`)).join(' ');
    return (
      <td key={`${phase.index}${team}`} className={`cell cell--${view.structure}${selected ? ' is-selected' : ''}`} data-phase={phase.index} data-team={team} data-structure={view.structure} aria-current={selected ? 'true' : undefined}>
        <button type="button" onClick={() => onSelectPhase(phase.index)} aria-label={`${t('tableSelect')}: ${view.code}, ${rotationLabel(view.rotation)}, ${view.structure}, ${t('frontRowIs', { roles: front })}`}>
          <strong>{view.structure}</strong>
          <small>{rotationLabel(view.rotation)}</small>
          <small className="front-roles" data-front-roles={front}>{front}</small>
        </button>
      </td>
    );
  };

  return (
    <section className="card" aria-labelledby="table-title" data-view="tactical-table">
      <h2 id="table-title">{t('tableTitle')}</h2>
      <p className="muted">{t('tableCaption')}</p>
      <div className="table-scroll">
        <table className="tactical">
          <thead>
            <tr>
              <th scope="col">{t('colRotation')}</th>
              <th scope="col">{t('colBpOwn')}</th>
              <th scope="col">{t('colBpOpp')}</th>
              <th scope="col">{t('colCpOwn')}</th>
              <th scope="col">{t('colCpOpp')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.ownRotation} className={row.bp.index === selectedPhase || row.cp.index === selectedPhase ? 'is-selected-row' : undefined} data-own-rotation={setterPositionOfRotation(row.ownRotation)}>
                <th scope="row">{rotationLabel(row.ownRotation)}</th>
                {cell(row.bp, 'A')}
                {cell(row.bp, 'B')}
                {cell(row.cp, 'A')}
                {cell(row.cp, 'B')}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">{t('legendBpCp')}</p>
      <ul className="help">
        <li>{t('att2Help')}</li>
        <li>{t('att3Help')}</li>
        <li>{t('attNote')}</li>
        <li>{t('frontRolesHelp')}</li>
      </ul>

      <h3>{t('structureTitle')}</h3>
      <p className="muted">{t('clashNote')}</p>
      <ul className="clashes">
        {STRUCTURE_CLASHES.map((clash) => {
          const rating = ratings[clash];
          return (
            <li key={clash} data-clash={clash} data-count={counts[clash]}>
              <span className="clash-name">{t(`clash_${clash}` as never)}</span>
              <span className="clash-count">{counts[clash] === 1 ? t('structureCountOne') : t('structureCount', { n: counts[clash] })}</span>
              <label>
                <span className="visually-hidden">{`${t('ratingLabel')}: ${t(`clash_${clash}` as never)}`}</span>
                <select value={rating} onChange={(event) => onRate(clash, event.target.value as Rating)} aria-label={`${t('ratingLabel')}: ${t(`clash_${clash}` as never)}`}>
                  {RATINGS.map((value) => <option key={value} value={value}>{`${RATING_MARK[value]} ${t(RATING_KEYS[value])}`.trim()}</option>)}
                </select>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="muted">{t('ratingSaved')}</p>
    </section>
  );
}
