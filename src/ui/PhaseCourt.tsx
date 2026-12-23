// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useState } from 'react';
import { ROTATING_ROLES } from '../core/roles';
import type { Role } from '../core/roles';
import type { CourtPos } from '../core/rotation/types';
import type { SchemeChoice } from '../core/schemes/schemes';
import type { Orientation } from '../render/court/scene';
import { sceneToSvg } from '../render/svg';
import { useApp } from './app-state';
import { PhaseSentence } from './PhaseSentence';
import { CourtPdfCard } from './CourtPdfCard';
import { CourtStage } from './CourtStage';
import { Modal } from './Modal';
import { TeamPicker } from './TeamPicker';
import { buildCourt, playerName } from './court-model';
import type { Selection } from './court-model';
import { sidesOf, useRoster, useSideNames } from './roster-state';

interface Props {
  /** Setter position of our team and of the opponent in the selected phase of the wheel. */
  ownSetter: CourtPos;
  oppSetter: CourtPos;
  ownServes: boolean;
  /** Phase chosen on the wheel (0..11), shown above the court with the arrows to the previous and next one. */
  phase: number;
  onPrevious: () => void;
  onNext: () => void;
}

/** Court of the phase chosen on the wheel: it follows who serves and the two rotations. */
export function PhaseCourt({ ownSetter, oppSetter, ownServes, phase, onPrevious, onNext }: Props) {
  const { t } = useApp();
  const roster = useRoster();
  const names = useSideNames({ own: t('courtOwnName'), opp: t('courtOppName') });
  const [orientation, setOrientation] = useState<Orientation>('horizontal');
  const [selection, setSelection] = useState<Selection | null>(null);
  const [liberoOn, setLiberoOn] = useState(true);
  const [captions, setCaptions] = useState(true);
  const [exportOpen, setExportOpen] = useState(false);
  const roleCode = (r: Role): string => t(`role.${r}`);
  const { own, opp } = sidesOf(roster, ownSetter, oppSetter);
  const actionLabel = (c: SchemeChoice): string => {
    if (c.view === 'reception') return t('action.reception');
    if (c.view === 'defense') return c.context === 'afterReception' ? t('action.defense') : t('action.serveDefense');
    return '';
  };
  const built = buildCourt({
    moment: 'start', aServes: ownServes, own, opp, orientation, liberoOn, captions, pairsOn: true, selection,
    labels: { ownName: names.own, oppName: names.opp, tag: (n) => t('inRotation', { n }), action: actionLabel, roleCode, title: t('phaseCourtTitle'), description: t('courtDescription') },
  });
  const toggle = (s: Selection): void => setSelection((cur) => (cur?.side === s.side && cur.role === s.role ? null : s));
  return (
    <section className="card" data-view="phase-court" aria-label={t('phaseCourtTitle')}>
      <h2 className="visually-hidden">{t('phaseCourtTitle')}</h2>
      {/* the court first: it is what is looked at; who is where in words, the options and the help follow */}
      <CourtStage svg={sceneToSvg(built.scene)} orientation={orientation} label={t('courtDescription')} onToggle={(side, role) => toggle({ side, role })} />
      <div className="court-nav" data-court-nav="true">
        <button type="button" onClick={onPrevious} aria-label={t('phasePrev')} data-court-nav-button="previous">{'←'}</button>
        <p className="court-nav-title" aria-live="polite"><strong>{t('phaseCounter', { n: phase + 1, total: 12 })}</strong> <span><PhaseSentence ownServes={ownServes} ownSetter={ownSetter} oppSetter={oppSetter} /></span></p>
        <button type="button" onClick={onNext} aria-label={t('phaseNext')} data-court-nav-button="next">{'→'}</button>
      </div>
      <div className="controls">
        <div role="group" aria-label={t('orientation')} className="segmented">
          <button type="button" aria-pressed={orientation === 'vertical'} onClick={() => setOrientation('vertical')}>{t('orientVertical')}</button>
          <button type="button" aria-pressed={orientation === 'horizontal'} onClick={() => setOrientation('horizontal')}>{t('orientHorizontal')}</button>
        </div>
        <label className="check"><input type="checkbox" checked={liberoOn} onChange={(e) => setLiberoOn(e.target.checked)} />{t('courtLibero')}</label>
        <label className="check"><input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} />{t('courtCaptions')}</label>
        {/* The export is where the courts are: the PDF with the courts of the 12 phases, in the format chosen in the window. */}
        <button type="button" className="court-export" data-court-export aria-haspopup="dialog" aria-expanded={exportOpen} onClick={() => setExportOpen(true)}>
          <svg viewBox="0 0 20 24" width="16" height="19" aria-hidden="true" focusable="false"><path d="M2 1h10l6 6v16H2z M12 1v6h6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
          <span>PDF</span><span className="visually-hidden"> - {t('courtsExport')}</span>
        </button>
      </div>
      <p className="muted">{t('courtSelectHint')} {t('courtMarks')}</p>
      <p className="muted">{t('phaseCourtHelp')}</p>
      <div className="buttons">
        {ROTATING_ROLES.map((r) => <button key={`A${r}`} type="button" aria-pressed={selection?.side === 'A' && selection.role === r} onClick={() => toggle({ side: 'A', role: r })}>{playerName(own, r, roleCode)}</button>)}
        {ROTATING_ROLES.map((r) => <button key={`B${r}`} type="button" aria-pressed={selection?.side === 'B' && selection.role === r} onClick={() => toggle({ side: 'B', role: r })}>{t('opponentShort')}: {playerName(opp, r, roleCode)}</button>)}
        {selection && <button type="button" onClick={() => setSelection(null)}>{t('courtClear')}</button>}
      </div>
      <details>
        <summary>{t('lineupOwn')} / {t('lineupOpponent')}</summary>
        <TeamPicker onChange={() => setSelection(null)} />
      </details>
      {exportOpen && <Modal title={t('courtsExport')} onClose={() => setExportOpen(false)}><CourtPdfCard /></Modal>}
    </section>
  );
}
