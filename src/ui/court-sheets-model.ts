// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Phase } from '../core/clash/phases';
import { sequenceOf } from '../core/roles';
import type { Role } from '../core/roles';
import { setterPositionOfRotation } from '../core/rotation/types';
import type { Moment, SchemeChoice } from '../core/schemes/schemes';
import type { Translate } from '../i18n/messages';
import { APP_URL } from '../config';
import { buildBookletPages, imposeBooklet } from '../render/print/court-booklet';
import type { BrandStrings } from '../render/print/brand';
import { SHEET_LANDSCAPE, buildCourtSheets, type SheetRow } from '../render/print/court-sheets';
import { buildWheelScene } from '../render/wheel/scene';
import { frontRowLabel, sliceKindLabel } from '../render/wheel/roles-label';
import type { MatchupStart } from '../core/clash/phases';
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
  /** Date written in the footer (already formatted for the language); absent: the date of today. */
  date?: string;
}

/** Today's date in the format of the language chosen, with two digits for day and month: 09/12/2026 in Italian. */
export function localDate(language: string | undefined, when: Date = new Date()): string {
  return when.toLocaleDateString(language, { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** What every page carries: the header, the footer (where the file comes from) and the cover sentence. */
export function brandStrings(t: Translate, date?: string): BrandStrings {
  return { header: t('brand.header'), created: t('brand.created', { date: date ?? localDate(undefined) }), url: APP_URL, free: t('brand.free'), license: t('brand.license'), credit: t('print.credit') };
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
  return buildCourtSheets(courtSheetRows(input), { heading: t('sheets.heading'), note: t('sheets.note'), pageOf: (page, pages) => t('sheets.page', { page, pages }), brand: brandStrings(t, input.date) });
}

export type SheetFormat = 'portrait' | 'landscape' | 'booklet' | 'booklet-reading';
export const SHEET_FORMATS: readonly SheetFormat[] = ['booklet', 'portrait', 'landscape', 'booklet-reading'];

export interface CourtPdfInput extends CourtSheetInput {
  format: SheetFormat;
  start: MatchupStart;
  ownName: string | null;
  oppName: string | null;
}

/** The pages of the PDF for a format: A4 portrait (4 phases a page), A4 landscape (2), booklet to print and fold, or A5 pages in reading order. */
export function courtPdfScenes(input: CourtPdfInput): Scene[] {
  const { t, format } = input;
  const rows = courtSheetRows(input);
  const brand = brandStrings(t, input.date);
  const pageOf = (page: number, pages: number) => t('sheets.page', { page, pages });
  if (format === 'portrait') return buildCourtSheets(rows, { heading: t('sheets.heading'), note: t('sheets.note'), pageOf, brand });
  if (format === 'landscape') return buildCourtSheets(rows, { heading: t('sheets.heading'), note: t('sheets.note'), pageOf, rowsPerPage: 2, page: SHEET_LANDSCAPE, brand });
  const sides = input.sidesOf(1, 1);
  const systemA = sides.own.lineup?.system ?? sides.own.team?.system ?? '5-1';
  const systemB = sides.opp.lineup?.system ?? sides.opp.team?.system ?? '5-1';
  const wheel = buildWheelScene({ start: input.start, systemA, systemB, structureLabel: (s) => t(s === 'ATT2' ? 'att2' : 'att3'), kindLabel: sliceKindLabel(t), rolesLabel: (pos, team) => frontRowLabel(t, sequenceOf(team === 'A' ? sides.own.lineup : sides.opp.lineup), team === 'A' ? systemA : systemB)(pos) });
  const pages = buildBookletPages(rows, {
    heading: 'MatchUp',
    brand,
    wheel,
    cover: {
      subtitle: t('booklet.coverSub'),
      lines: [
        t('booklet.coverOwn', { team: input.ownName ?? t('booklet.noTeam'), n: setterPositionOfRotation(input.start.ra0) }),
        t('booklet.coverOpp', { team: input.oppName ?? t('booklet.noTeam'), n: setterPositionOfRotation(input.start.rb0) }),
        t(input.start.aServesFirst ? 'booklet.coverFirstServe' : 'booklet.coverFirstReceive'),
      ],
    },
    keysTitle: t('booklet.keysTitle'),
    keys: [t('booklet.key1'), t('booklet.key2'), t('booklet.key3'), t('booklet.key4'), t('booklet.key5')],
    notesTitle: t('booklet.notes'),
    pageOf,
  });
  return format === 'booklet' ? imposeBooklet(pages) : pages;
}
