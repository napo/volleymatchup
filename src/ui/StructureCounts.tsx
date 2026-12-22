// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Phase } from '../core/clash/phases';
import { STRUCTURE_CLASHES } from '../core/clash/phases';
import { useApp } from './app-state';
import { FourTwoNote } from './FourTwoNote';

interface Props { phases: readonly Phase[]; selectedPhase: number; onSelectPhase: (index: number) => void }

/**
 * The four structural combinations (ATT2 / ATT3 of ours against ATT2 / ATT3 of theirs) and in which of the
 * 12 phases each one happens. They are read from the phases of the wheel (nothing is computed again here)
 * and carry no judgement: the colour of a structure says which one it is, never that it is good or bad.
 */
export function StructureCounts({ phases, selectedPhase, onSelectPhase }: Props) {
  const { t } = useApp();
  return (
    <section data-view="structure-counts" aria-labelledby="structure-counts-title">
      <h3 id="structure-counts-title">{t('structureTitle')}</h3>
      <p className="muted">{t('strCountsHelp')}</p>
      <FourTwoNote />
      <ul className="clashes">
        {STRUCTURE_CLASHES.map((clash) => {
          const where = phases.filter((p) => p.clash === clash);
          const name = t(`clash_${clash}`);
          const current = where.some((p) => p.index === selectedPhase);
          return (
            <li key={clash} data-clash={clash} data-count={where.length} className={current ? 'is-selected' : undefined}>
              <span className="clash-name">{clash.split('_').map((s, k) => <span key={k} className={`swatch swatch--${s}`} aria-hidden="true" />)}{name}</span>
              <span className="clash-count">{where.length === 1 ? t('structureCountOne') : t('structureCount', { n: where.length })}</span>
              {where.length > 0 && <span className="muted">{t('strPhases', { list: where.map((p) => p.index + 1).join(', ') })}</span>}
              {where.length > 0 && <button type="button" onClick={() => onSelectPhase(where[0]!.index)} aria-label={t('strShow', { name })}>{t('strGo', { n: where[0]!.index + 1 })}</button>}
            </li>
          );
        })}
      </ul>
      <ul className="help">
        <li>{t('att2Help')}</li>
        <li>{t('att3Help')}</li>
        <li>{t('attNote')}</li>
      </ul>
    </section>
  );
}
