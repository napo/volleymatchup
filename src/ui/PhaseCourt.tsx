// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useState } from 'react';
import { ROTATING_ROLES } from '../core/roles';
import type { Role } from '../core/roles';
import type { CourtPos } from '../core/rotation/types';
import { MOMENTS } from '../core/schemes/schemes';
import type { Moment, SchemeChoice } from '../core/schemes/schemes';
import type { Orientation } from '../render/court/scene';
import { sceneToSvg } from '../render/svg';
import { useApp } from './app-state';
import { CourtStage } from './CourtStage';
import { TeamPicker } from './TeamPicker';
import { buildCourt, playerName } from './court-model';
import type { Selection } from './court-model';
import { sidesOf, useRoster } from './roster-state';

interface Props {
  /** Setter position of our team and of the opponent in the selected phase of the wheel. */
  ownSetter: CourtPos;
  oppSetter: CourtPos;
  ownServes: boolean;
}

/** Court of the phase chosen on the wheel: it follows who serves and the two rotations. */
export function PhaseCourt({ ownSetter, oppSetter, ownServes }: Props) {
  const { t } = useApp();
  const roster = useRoster();
  const [moment, setMoment] = useState<Moment>('start');
  const [orientation, setOrientation] = useState<Orientation>('horizontal');
  const [selection, setSelection] = useState<Selection | null>(null);
  const [liberoOn, setLiberoOn] = useState(true);
  const [captions, setCaptions] = useState(true);
  const roleCode = (r: Role): string => t(`role.${r}`);
  const { own, opp } = sidesOf(roster, ownSetter, oppSetter);
  const actionLabel = (c: SchemeChoice): string => {
    if (c.view === 'reception') return t('action.reception');
    if (c.view === 'attack') return t('action.attack');
    if (c.view === 'block') return t('action.block');
    if (c.view === 'defense') return c.context === 'afterReception' ? t('action.defense') : t('action.serveDefense');
    return '';
  };
  const built = buildCourt({
    moment, aServes: ownServes, own, opp, orientation, liberoOn, captions, pairsOn: true, selection,
    labels: { ownName: t('courtOwnName'), oppName: t('courtOppName'), tag: (n) => t('inRotation', { n }), action: actionLabel, roleCode, title: t('phaseCourtTitle'), description: t('courtDescription') },
  });
  const toggle = (s: Selection): void => setSelection((cur) => (cur?.side === s.side && cur.role === s.role ? null : s));
  return (
    <section className="card" data-view="phase-court" aria-label={t('phaseCourtTitle')}>
      <h2>{t('phaseCourtTitle')}</h2>
      <p className="muted">{t('phaseCourtHelp')}</p>
      <div className="controls">
        <div role="group" aria-label={t('momentLabel')} className="segmented wrap">
          {MOMENTS.map((m) => <button key={m} type="button" aria-pressed={moment === m} onClick={() => setMoment(m)}>{t(`moment.${m}`)}</button>)}
        </div>
        <div role="group" aria-label={t('orientation')} className="segmented">
          <button type="button" aria-pressed={orientation === 'vertical'} onClick={() => setOrientation('vertical')}>{t('orientVertical')}</button>
          <button type="button" aria-pressed={orientation === 'horizontal'} onClick={() => setOrientation('horizontal')}>{t('orientHorizontal')}</button>
        </div>
      </div>
      <CourtStage svg={sceneToSvg(built.scene)} orientation={orientation} label={t('courtDescription')} onToggle={(side, role) => toggle({ side, role })} />
      <div className="controls">
        <label className="check"><input type="checkbox" checked={liberoOn} onChange={(e) => setLiberoOn(e.target.checked)} />{t('courtLibero')}</label>
        <label className="check"><input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} />{t('courtCaptions')}</label>
      </div>
      <p className="muted">{t('courtSelectHint')} {t('courtMarks')}</p>
      <div className="buttons">
        {ROTATING_ROLES.map((r) => <button key={`A${r}`} type="button" aria-pressed={selection?.side === 'A' && selection.role === r} onClick={() => toggle({ side: 'A', role: r })}>{playerName(own, r, roleCode)}</button>)}
        {ROTATING_ROLES.map((r) => <button key={`B${r}`} type="button" aria-pressed={selection?.side === 'B' && selection.role === r} onClick={() => toggle({ side: 'B', role: r })}>{t('opponentShort')}: {playerName(opp, r, roleCode)}</button>)}
        {selection && <button type="button" onClick={() => setSelection(null)}>{t('courtClear')}</button>}
      </div>
      <details>
        <summary>{t('lineupOwn')} / {t('lineupOpponent')}</summary>
        <TeamPicker onChange={() => setSelection(null)} />
      </details>
    </section>
  );
}
