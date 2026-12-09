// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Phase } from '../core/clash/phases';
import type { Role } from '../core/roles';
import type { Moment, SchemeChoice } from '../core/schemes/schemes';
import type { Translate } from '../i18n/messages';
import { buildCourtSheets, type SheetRow } from '../render/print/court-sheets';
import type { Orientation } from '../render/court/scene';
import type { Scene } from '../render/scene';
import { buildCourt } from './court-model';
import type { SideModel } from './court-model';

/** Moments drawn next to each other in a row of the sheet. */
export const SHEET_MOMENTS: readonly Moment[] = ['start', 'attack'];

/** The phase in one line, like on the arrows: "We are serving in P6 - opponents are receiving in P1" (each side with a capital first letter). */
export function phaseLine(t: Translate, phase: Phase): string {
  const side = (who: 'own' | 'opp', serves: boolean, setter: number) =>
    t(`sentence.${who}.${serves ? 'serve' : 'receive'}`, { k: t(serves ? 'sentence.kServe' : 'sentence.kReceive'), p: t('rotation', { n: setter }) });
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  return `${cap(side('own', phase.aServes, phase.A.setterPosition))} - ${cap(side('opp', !phase.aServes, phase.B.setterPosition))}`;
}

const actionLabel = (t: Translate) => (c: SchemeChoice): string => {
  if (c.view === 'reception') return t('action.reception');
  if (c.view === 'attack') return t('action.attack');
  if (c.view === 'block') return t('action.block');
  if (c.view === 'defense') return c.context === 'afterReception' ? t('action.defense') : t('action.serveDefense');
  return '';
};

export interface CourtSheetInput {
  phases: readonly Phase[];
  /** Both teams of a phase: the setter positions come from the phase, the players from the chosen lineups. */
  sidesOf: (ownSetter: Phase['A']['setterPosition'], oppSetter: Phase['B']['setterPosition']) => { own: SideModel; opp: SideModel };
  t: Translate;
  orientation?: Orientation;
}

/** One row for each phase of the wheel, with the courts of SHEET_MOMENTS. The courts are the ones of the screen (buildCourt). */
export function courtSheetRows({ phases, sidesOf, t, orientation = 'horizontal' }: CourtSheetInput): SheetRow[] {
  return phases.map((phase) => {
    const { own, opp } = sidesOf(phase.A.setterPosition, phase.B.setterPosition);
    const roleCode = (r: Role): string => t(`role.${r}`);
    const courts = SHEET_MOMENTS.map((moment) => {
      const built = buildCourt({
        moment, aServes: phase.aServes, own, opp, orientation, liberoOn: true, captions: true, pairsOn: true, selection: null,
        labels: { ownName: t('courtOwnName'), oppName: t('courtOppName'), tag: (n) => t('inRotation', { n }), action: actionLabel(t), roleCode, title: t('phaseCourtTitle'), description: t('courtDescription') },
      });
      return { caption: t(`moment.${moment}`), scene: built.scene as Scene };
    });
    return { title: `${phase.index + 1}. ${phaseLine(t, phase)}`, courts };
  });
}

export function courtSheetScenes(input: CourtSheetInput): Scene[] {
  const { t } = input;
  return buildCourtSheets(courtSheetRows(input), { heading: t('sheets.heading'), note: t('sheets.note'), pageOf: (page, pages) => t('sheets.page', { page, pages }) });
}
