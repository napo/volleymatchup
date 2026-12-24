// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The printable board: two A4 pages as Scenes (page 1 the outer hexagon, page 2 the inner one and
// the assembly instructions). The hexagons are drawn by the same function as the interactive
// wheel (wheel/scene.ts): print only adds cut lines, centre holes, the 50 mm scale bar and the
// instructions. Colour or black and white is a palette option.

import { group, hexagonPoints, polar } from '../scene';
import type { Node, Scene } from '../scene';
import { alignmentOf } from '../wheel/geometry';
import { PALETTES } from '../wheel/palette';
import type { PaletteName, WheelPalette } from '../wheel/palette';
import { INNER_RADIUS, OUTER_RADIUS, hexagonNode } from '../wheel/scene';
import { frontRowLabel, sliceKindLabel } from '../wheel/roles-label';
import type { MessageKey, Translate } from '../../i18n/messages';
import type { RoleSequence } from '../../core/roles';
import type { AttackSystem } from '../../core/rotation/types';

export const A4 = { width: 210, height: 297 } as const;
/** Length of the scale bar in mm: the user measures it on the paper to check the print scale. */
export const SCALE_BAR_MM = 50;
export const OUTER_CENTER = { x: 105, y: 139 } as const;
export const INNER_CENTER = { x: 105, y: 97 } as const;

export interface BoardOptions {
  t: Translate;
  /** Role sequence of the inner hexagon (own team) and of the outer one (opponent). PSC when absent. */
  sequenceA?: RoleSequence;
  sequenceB?: RoleSequence;
  /** Playing system of the own team (inner) and of the opponent (outer), for ATT2/ATT3 and for the roles. 5-1 when absent. */
  systemA?: AttackSystem;
  systemB?: AttackSystem;
  /** Colours of the rotations. Black and white printing uses 'mono'. */
  palette?: PaletteName;
  /** Pure black and white: no colour anywhere, also in the drawings of the instructions. */
  blackAndWhite?: boolean;
}

interface Ctx { t: Translate; palette: WheelPalette; bw: boolean }

const ctxOf = (options: BoardOptions): Ctx => {
  const bw = options.blackAndWhite ?? false;
  // Black and white: neutral greys and pure black ink only (no bluish greys of the colour version).
  const palette: WheelPalette = bw ? { ...PALETTES.mono, ink: '#000000', muted: '#444444', line: '#000000', accent: '#000000' } : PALETTES[options.palette ?? 'neutral'];
  return { t: options.t, palette, bw };
};

/** Splits a text over lines of at most `maxChars` characters, at spaces. */
export function wrap(text: string, maxChars: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && (line + ' ' + word).length > maxChars) { lines.push(line); line = word; } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

function textLines(x: number, y: number, text: string, maxChars: number, size: number, extra: { bold?: boolean; fill?: string; anchor?: 'start' | 'middle' | 'end'; leading?: number } = {}): Node[] {
  const leading = extra.leading ?? size * 1.4;
  return wrap(text, maxChars).map((line, i) => ({
    kind: 'text' as const, x, y: y + i * leading, text: line, size, anchor: extra.anchor ?? 'start',
    ...(extra.bold ? { bold: true } : {}), fill: extra.fill ?? '#000000',
  }));
}

function header(ctx: Ctx, page: 1 | 2, title: string, subtitle: string): Node {
  const { palette } = ctx;
  return group('Header', [
    { kind: 'text', x: 12, y: 13, text: ctx.t('print.brand'), size: 3.5, bold: true, fill: palette.muted },
    { kind: 'text', x: 198, y: 13, text: `${page} / 2`, size: 3.5, bold: true, anchor: 'end', fill: palette.muted },
    { kind: 'text', x: 12, y: 27, text: title, size: 8.8, bold: true, fill: palette.ink },
    { kind: 'text', x: 12, y: 35, text: subtitle, size: 3.9, fill: palette.muted },
    { kind: 'line', x1: 12, y1: 41, x2: 198, y2: 41, stroke: ctx.bw ? '#999999' : '#BAC2C7', strokeWidth: 0.25 },
  ]);
}

/** Cross and small circle at the centre: where to punch the hole. */
function centerMark(cx: number, cy: number, ink: string): Node {
  return group('Centre to punch', [
    { kind: 'line', x1: cx - 4, y1: cy, x2: cx + 4, y2: cy, stroke: ink, strokeWidth: 0.3 },
    { kind: 'line', x1: cx, y1: cy - 4, x2: cx, y2: cy + 4, stroke: ink, strokeWidth: 0.3 },
    { kind: 'circle', cx, cy, r: 1.5, fill: '#FFFFFF', stroke: ink, strokeWidth: 0.4 },
  ]);
}

function scaleBar(x: number, y: number, ctx: Ctx): Node {
  const { palette } = ctx;
  return group('Scale bar', [
    { kind: 'line', x1: x, y1: y, x2: x + SCALE_BAR_MM, y2: y, stroke: palette.ink, strokeWidth: 0.5, attrs: { 'data-scale-mm': SCALE_BAR_MM } },
    { kind: 'line', x1: x, y1: y - 2, x2: x, y2: y + 2, stroke: palette.ink, strokeWidth: 0.5 },
    { kind: 'line', x1: x + SCALE_BAR_MM, y1: y - 2, x2: x + SCALE_BAR_MM, y2: y + 2, stroke: palette.ink, strokeWidth: 0.5 },
    { kind: 'text', x, y: y + 6, text: ctx.t('print.scale'), size: 3, fill: palette.ink },
  ]);
}

const structureLabel = (t: Translate) => (structure: 'ATT2' | 'ATT3') => t(structure === 'ATT2' ? 'att2' : 'att3');

/** What ATT2 and ATT3 mean in the systems of the two hexagons: a line for each system printed, the two of the 5-1 when it is there. */
function attackLegend({ t, systemA = '5-1', systemB = '5-1' }: BoardOptions): string[] {
  const used = (system: AttackSystem) => systemA === system || systemB === system;
  return [
    ...(used('5-1') ? [t('print.legend.att2'), t('print.legend.att3')] : []),
    ...(used('4-2') ? [t('print.legend.42')] : []),
    ...(used('6-2') ? [t('print.legend.62')] : []),
    ...(used('4-2') || used('6-2') ? [t('print.legend.twoSetters')] : []),
    t('print.legend.attNote'),
  ];
}

/** Page 1: the outer hexagon (opponent). */
export function buildOuterPage(options: BoardOptions): Scene {
  const ctx = ctxOf(options);
  const { t, palette } = ctx;
  const L = (x: number, y: number, text: string, maxChars: number, size: number, extra: Parameters<typeof textLines>[5] = {}) => textLines(x, y, text, maxChars, size, { fill: palette.ink, ...extra });
  const { x: cx, y: cy } = OUTER_CENTER;
  const children: Node[] = [
    { kind: 'rect', x: 0, y: 0, width: A4.width, height: A4.height, fill: '#FFFFFF' },
    header(ctx, 1, t('print.p1.title'), `${t('print.p1.subtitle')}  ·  ${options.systemB ?? '5-1'}`),
    { kind: 'text', x: 105, y: 52, text: t('print.p1.cut'), size: 3.5, anchor: 'middle', fill: palette.ink },
    hexagonNode({
      name: 'Outer hexagon', team: 'B', cx, cy, radius: OUTER_RADIUS, palette, ...(options.systemB ? { system: options.systemB } : {}), structureLabel: structureLabel(t), kindLabel: sliceKindLabel(t), rolesLabel: frontRowLabel(t, options.sequenceB, options.systemB),
      codeSize: 7, structureSize: 3.4, rolesSize: 2.8, rolesFit: true, codeAt: 0.84, structureAt: 0.72, cut: true,
    }),
    // The area the inner hexagon covers: the matching is read in the ring around it.
    { kind: 'poly', points: hexagonPoints(cx, cy, INNER_RADIUS).map(([x, y]) => [x, y] as [number, number]), fill: '#FFFFFF', stroke: ctx.bw ? '#555555' : '#7A8388', strokeWidth: 0.25, dash: [1.06, 1.06], attrs: { 'data-role': 'inner-area' } },
    centerMark(cx, cy, palette.ink),
    { kind: 'text', x: cx, y: cy + 11, text: t('print.center'), size: 3.2, bold: true, anchor: 'middle', fill: palette.ink },
    ...L(cx, cy + 16, t('print.centerHint'), 22, 2.8, { anchor: 'middle', fill: palette.muted }),
  ];
  children.push(group('Legend', [
    { kind: 'text', x: 12, y: 232, text: t('print.legend'), size: 3.4, bold: true, fill: palette.ink },
    { kind: 'text', x: 12, y: 238, text: t('print.legend.sr'), size: 3.1, fill: palette.ink },
    ...L(12, 243, t('print.legend.number'), 70, 3.1),
    ...attackLegend(options).map((text, i): Node => ({ kind: 'text', x: 12, y: 252.5 + i * 4.6, text, size: 3.1, fill: palette.ink })),
  ]));
  children.push(group('Printing', [
    { kind: 'text', x: 118, y: 232, text: t('print.print'), size: 3.4, bold: true, fill: palette.ink },
    ...L(118, 238, t('print.print.text'), 42, 3.1),
    scaleBar(118, 256, ctx),
  ]));
  // Two lines: on one the sentence is longer than the page (130 characters of this size stay within the 186 mm between the margins).
  children.push(...L(12, 283, t('print.credit'), 130, 2.7, { fill: palette.muted }));
  return { width: A4.width, height: A4.height, children, title: t('print.p1.title') };
}

const palette2 = (ctx: Ctx) => ({ ink: ctx.palette.ink, soft: ctx.bw ? '#E6E6E6' : '#EEF1F4', card: ctx.bw ? '#D0D0D0' : '#D9B98A', accent: ctx.bw ? '#000000' : ctx.palette.accent });

const arrowHead = (x: number, y: number, angleFromTop: number, size: number, fill: string): Node => ({
  kind: 'poly',
  points: [polar(x, y, size, angleFromTop), polar(x, y, size, angleFromTop + 140), polar(x, y, size * 0.4, angleFromTop + 180), polar(x, y, size, angleFromTop - 140)].map(([px, py]) => [px, py] as [number, number]),
  fill,
});

/** A straight arrow from (x1,y1) to (x2,y2). */
function arrow(x1: number, y1: number, x2: number, y2: number, color: string): Node {
  const angleFromTop = (Math.atan2(x2 - x1, -(y2 - y1)) * 180) / Math.PI;
  return group('Arrow', [
    { kind: 'line', x1, y1, x2, y2, stroke: color, strokeWidth: 0.7 },
    arrowHead(x2, y2, angleFromTop, 2.2, color),
  ]);
}

/** A circular arrow around (cx,cy): an open arc with a head. */
function turnArrow(cx: number, cy: number, r: number, color: string): Node {
  const points: Array<[number, number]> = [];
  for (let a = 40; a <= 320; a += 10) points.push(polar(cx, cy, r, a));
  const end = points[points.length - 1]!;
  return group('Turn arrow', [
    { kind: 'poly', points, closed: false, stroke: color, strokeWidth: 0.7 },
    arrowHead(end[0], end[1], 320 + 90, 2.2, color),
  ]);
}

function miniWheel(cx: number, cy: number, outerR: number, innerR: number, ctx: Ctx, withInner: boolean, innerShift: [number, number] = [0, 0]): Node {
  const common = { palette: ctx.palette, structureLabel: structureLabel(ctx.t), codeSize: 0, structureSize: 0, edge: 0.15 };
  const alignment = alignmentOf({ ra0: 0, rb0: 0, aServesFirst: true });
  const nodes: Node[] = [hexagonNode({ ...common, name: 'Mini outer', team: 'B', cx, cy, radius: outerR })];
  if (withInner) nodes.push(hexagonNode({ ...common, name: 'Mini inner', team: 'A', cx: cx + innerShift[0], cy: cy + innerShift[1], radius: innerR, offset: alignment.offset }));
  return group('Mini wheel', nodes);
}

/** The paper fastener: head and two legs. Closed = legs together, open = legs folded out. Side view, centred on x, head top at y. */
function fastener(x: number, y: number, open: boolean, ink: string, scale = 1, bw = false): Node {
  const s = scale;
  const metal = bw ? '#BDBDBD' : '#B8BEC4';
  const parts: Node[] = [{ kind: 'rect', x: x - 4 * s, y, width: 8 * s, height: 1.6 * s, radius: 0.8 * s, fill: metal, stroke: ink, strokeWidth: 0.3 }];
  if (!open) {
    parts.push({ kind: 'rect', x: x - 0.9 * s, y: y + 1.6 * s, width: 1.8 * s, height: 9 * s, fill: metal, stroke: ink, strokeWidth: 0.3 });
  } else {
    parts.push({ kind: 'rect', x: x - 0.9 * s, y: y + 1.6 * s, width: 1.8 * s, height: 5 * s, fill: metal, stroke: ink, strokeWidth: 0.3 });
    parts.push({ kind: 'poly', points: [[x - 0.9 * s, y + 6.6 * s], [x - 5.5 * s, y + 8.6 * s], [x - 5.5 * s, y + 9.6 * s], [x, y + 7.6 * s]], fill: metal, stroke: ink, strokeWidth: 0.3 });
    parts.push({ kind: 'poly', points: [[x + 0.9 * s, y + 6.6 * s], [x + 5.5 * s, y + 8.6 * s], [x + 5.5 * s, y + 9.6 * s], [x, y + 7.6 * s]], fill: metal, stroke: ink, strokeWidth: 0.3 });
  }
  return group(open ? 'Fastener open' : 'Fastener closed', parts);
}

type Drawing = (cx: number, cy: number, ctx: Ctx) => Node[];

const DRAWINGS: readonly Drawing[] = [
  // 1. print at 100%
  (cx, cy, ctx) => {
    const c = palette2(ctx);
    return [
      { kind: 'rect', x: cx - 10, y: cy - 12, width: 20, height: 24, fill: '#FFFFFF', stroke: c.ink, strokeWidth: 0.5 },
      miniWheel(cx, cy - 1, 7, 4.5, ctx, true),
      { kind: 'text', x: cx, y: cy + 10, text: '100%', size: 3.4, bold: true, anchor: 'middle', fill: c.ink },
    ];
  },
  // 2. glue on cardboard
  (cx, cy, ctx) => {
    const c = palette2(ctx);
    return [
      { kind: 'rect', x: cx - 15, y: cy - 8, width: 30, height: 22, fill: c.card, stroke: c.ink, strokeWidth: 0.4 },
      { kind: 'rect', x: cx - 11, y: cy - 12, width: 20, height: 24, fill: '#FFFFFF', stroke: c.ink, strokeWidth: 0.4 },
      { kind: 'poly', points: [[cx + 12, cy - 12], [cx + 18, cy - 12], [cx + 18, cy - 4], [cx + 15, cy - 1], [cx + 12, cy - 4]], fill: c.soft, stroke: c.ink, strokeWidth: 0.4 },
      arrow(cx + 5, cy - 16, cx + 5, cy - 13, c.ink),
    ];
  },
  // 3. cut
  (cx, cy, ctx) => {
    const c = palette2(ctx);
    return [
      { kind: 'poly', points: hexagonPoints(cx - 3, cy, 11), fill: c.soft, stroke: c.ink, strokeWidth: 0.5, dash: [1.6, 1.2] },
      { kind: 'line', x1: cx + 4, y1: cy - 3, x2: cx + 17, y2: cy + 9, stroke: c.ink, strokeWidth: 0.9 },
      { kind: 'line', x1: cx + 4, y1: cy + 9, x2: cx + 17, y2: cy - 3, stroke: c.ink, strokeWidth: 0.9 },
      { kind: 'circle', cx: cx + 18, cy: cy + 11, r: 2.2, stroke: c.ink, strokeWidth: 0.6 },
      { kind: 'circle', cx: cx + 18, cy: cy - 5, r: 2.2, stroke: c.ink, strokeWidth: 0.6 },
    ];
  },
  // 4. punch the centre
  (cx, cy, ctx) => {
    const c = palette2(ctx);
    return [
      { kind: 'poly', points: hexagonPoints(cx, cy + 2, 12), fill: c.soft, stroke: c.ink, strokeWidth: 0.5 },
      { kind: 'circle', cx, cy: cy + 2, r: 1.5, fill: '#FFFFFF', stroke: c.ink, strokeWidth: 0.5 },
      { kind: 'poly', points: [[cx, cy + 2], [cx + 3, cy - 8], [cx + 5, cy - 7]], fill: ctx.bw ? '#BDBDBD' : '#B8BEC4', stroke: c.ink, strokeWidth: 0.4 },
      { kind: 'rect', x: cx + 2.5, y: cy - 15, width: 4.5, height: 8, radius: 1, fill: c.card, stroke: c.ink, strokeWidth: 0.4 },
    ];
  },
  // 5. stack: inner on outer
  (cx, cy, ctx) => {
    const c = palette2(ctx);
    return [
      miniWheel(cx, cy + 3, 13, 8.2, ctx, true),
      arrow(cx + 15, cy - 14, cx + 4, cy - 3, c.ink),
    ];
  },
  // 6. insert the fastener (side view of the two layers)
  (cx, cy, ctx) => {
    const c = palette2(ctx);
    return [
      { kind: 'rect', x: cx - 14, y: cy + 4, width: 28, height: 2.4, fill: c.card, stroke: c.ink, strokeWidth: 0.4 },
      { kind: 'rect', x: cx - 9, y: cy + 1.4, width: 18, height: 2.4, fill: '#FFFFFF', stroke: c.ink, strokeWidth: 0.4 },
      fastener(cx, cy - 12, false, c.ink, 1, ctx.bw),
      arrow(cx + 9, cy - 13, cx + 9, cy - 5, c.ink),
    ];
  },
  // 7. open the tabs
  (cx, cy, ctx) => {
    const c = palette2(ctx);
    return [
      { kind: 'rect', x: cx - 14, y: cy - 8, width: 28, height: 2.4, fill: c.card, stroke: c.ink, strokeWidth: 0.4 },
      { kind: 'rect', x: cx - 9, y: cy - 10.6, width: 18, height: 2.4, fill: '#FFFFFF', stroke: c.ink, strokeWidth: 0.4 },
      fastener(cx, cy - 13, true, c.ink, 1, ctx.bw),
      arrow(cx - 3, cy + 9, cx - 11, cy + 9, c.ink),
      arrow(cx + 3, cy + 9, cx + 11, cy + 9, c.ink),
    ];
  },
  // 8. check: the inner hexagon turns freely
  (cx, cy, ctx) => {
    const c = palette2(ctx);
    return [
      miniWheel(cx, cy, 10, 6.4, ctx, true),
      turnArrow(cx, cy, 13.5, c.ink),
      { kind: 'poly', points: [[cx + 11, cy + 10], [cx + 14, cy + 13], [cx + 19, cy + 6]], closed: false, stroke: c.accent, strokeWidth: 1 },
    ];
  },
];

const STEP_KEYS: ReadonlyArray<{ title: MessageKey; body: MessageKey }> = [
  { title: 'print.step1', body: 'print.step1.text' },
  { title: 'print.step2', body: 'print.step2.text' },
  { title: 'print.step3', body: 'print.step3.text' },
  { title: 'print.step4', body: 'print.step4.text' },
  { title: 'print.step5', body: 'print.step5.text' },
  { title: 'print.step6', body: 'print.step6.text' },
  { title: 'print.step7', body: 'print.step7.text' },
  { title: 'print.step8', body: 'print.step8.text' },
];

function stepPanel(ctx: Ctx, index: number, x: number, y: number, width: number, height: number): Node {
  const { t, palette } = ctx;
  const n = index + 1;
  const step = STEP_KEYS[index]!;
  const title = t(step.title);
  const body = t(step.body);
  const cx = x + width / 2;
  return group(`Step ${n}`, [
    { kind: 'rect', x, y, width, height, radius: 2, fill: '#FFFFFF', stroke: ctx.bw ? '#999999' : '#BAC2C7', strokeWidth: 0.3 },
    { kind: 'circle', cx: x + 5.5, cy: y + 5.5, r: 3.4, fill: palette.ink },
    { kind: 'text', x: x + 5.5, y: y + 6.9, text: String(n), size: 4, bold: true, anchor: 'middle', fill: '#FFFFFF' },
    { kind: 'text', x: x + 11, y: y + 6.8, text: title, size: 4, bold: true, fill: palette.ink },
    ...DRAWINGS[index]!(cx, y + 25, ctx),
    ...textLines(x + 3, y + height - 7, body, 24, 3.1, { fill: palette.ink }),
  ]);
}

/** Page 2: the inner hexagon, the materials and the assembly instructions. */
export function buildInnerPage(options: BoardOptions): Scene {
  const ctx = ctxOf(options);
  const { t, palette } = ctx;
  const L = (x: number, y: number, text: string, maxChars: number, size: number, extra: Parameters<typeof textLines>[5] = {}) => textLines(x, y, text, maxChars, size, { fill: palette.ink, ...extra });
  const { x: cx, y: cy } = INNER_CENTER;
  const c = palette2(ctx);
  const children: Node[] = [
    { kind: 'rect', x: 0, y: 0, width: A4.width, height: A4.height, fill: '#FFFFFF' },
    header(ctx, 2, t('print.p2.title'), `${t('print.p2.subtitle')}  ·  ${options.systemA ?? '5-1'}`),
    hexagonNode({
      name: 'Inner hexagon', team: 'A', cx, cy, radius: INNER_RADIUS, palette, ...(options.systemA ? { system: options.systemA } : {}), structureLabel: structureLabel(t), kindLabel: sliceKindLabel(t), rolesLabel: frontRowLabel(t, options.sequenceA, options.systemA),
      codeSize: 6, structureSize: 3, rolesSize: 2.6, rolesFit: true, codeAt: 0.8, structureAt: 0.6, cut: true, edge: 0.4,
    }),
    centerMark(cx, cy, palette.ink),
  ];
  // Materials, at the right of the hexagon.
  const mx = 165;
  children.push(group('Materials', [
    { kind: 'text', x: mx, y: 52, text: t('print.materials'), size: 3.4, bold: true, fill: palette.ink },
    ...(['print.mat.sheets', 'print.mat.card', 'print.mat.glue', 'print.mat.cutter'] as const).map((key, i): Node => ({ kind: 'text', x: mx, y: 59 + i * 5, text: t(key), size: 3.1, fill: palette.ink })),
    ...L(mx, 80, t('print.mat.fastener'), 18, 3.1, { fill: palette.ink }),
    fastener(mx + 6, 92, false, c.ink, 0.9, ctx.bw),
    fastener(mx + 22, 92, true, c.ink, 0.9, ctx.bw),
    { kind: 'text', x: mx + 6, y: 108, text: t('print.mat.fastenerClosed'), size: 2.6, anchor: 'middle', fill: palette.muted },
    { kind: 'text', x: mx + 22, y: 108, text: t('print.mat.fastenerOpen'), size: 2.6, anchor: 'middle', fill: palette.muted },
    ...L(mx, 115, t('print.mat.note'), 18, 2.6, { fill: palette.muted }),
    ...L(mx, 126, t('print.mat.safety'), 18, 2.6, { fill: palette.muted }),
  ]));
  // Assembly: eight panels in two rows.
  const panelW = 44;
  const gap = (186 - panelW * 4) / 3;
  const panelH = 52;
  const steps: Node[] = [{ kind: 'text', x: 12, y: 156, text: t('print.assembly'), size: 3.4, bold: true, fill: palette.ink }];
  for (let i = 0; i < 8; i += 1) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    steps.push(stepPanel(ctx, i, 12 + col * (panelW + gap), 159 + row * (panelH + 3), panelW, panelH));
  }
  children.push(group('Assembly', steps));
  children.push(group('Use', [
    ...L(12, 273, `${t('print.turn')} ${t('print.use')}`, 118, 3, { fill: palette.ink }),
    ...L(12, 282, t('print.useExample'), 118, 3, { fill: palette.muted }),
  ]));
  children.push(...L(12, 287.5, t('print.credit'), 130, 2.5, { fill: palette.muted }));
  return { width: A4.width, height: A4.height, children, title: t('print.p2.title') };
}

/** The two pages of the board. */
export const buildBoardScenes = (options: BoardOptions): [Scene, Scene] => [buildOuterPage(options), buildInnerPage(options)];
