// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The wheel as a Scene: one builder for the interactive wheel, the SVG export, the printable
// hexagons and the assembled wheel of the instructions.

import { group, polar, round } from '../scene';
import type { Attrs, Node, Scene } from '../scene';
import { SLOTS, WHEEL_SLICES, alignmentOf, hexRadiusAt, mod12 } from './geometry';
import type { Alignment, SliceKind, SliceSpec } from './geometry';
import { PALETTES } from './palette';
import type { PaletteName, WheelPalette } from './palette';
import { phaseSequence } from '../../core/clash/phases';
import type { MatchupStart } from '../../core/clash/phases';
import { EDGE_SIGN, type EdgeTone } from '../../core/stats/profile';
import { attackStructureOfRotation, type AttackSystem } from '../../core/rotation/types';

export const OUTER_RADIUS = 90;
export const INNER_RADIUS = 57;

export interface HexagonOptions {
  /** Group name (also the layer name in Inkscape). */
  name: string;
  team: 'A' | 'B';
  cx: number;
  cy: number;
  radius: number;
  /** Slots the hexagon is turned by (0 for the outer one). */
  offset?: number;
  palette: WheelPalette;
  /** Slices (own index) to outline: the selected phase and the first phase. */
  selectedSlice?: number | null;
  startSlice?: number | null;
  /** Text of the structure under the code, by structure: "ATT2" / "ATT3". */
  structureLabel: (structure: SliceSpec['structure']) => string;
  /** Playing system of the team of this hexagon, for ATT2/ATT3 (5-1 when absent; a 4-2 is always ATT2). */
  system?: AttackSystem;
  /** Replaces the structure text under the code with a text of the slice (for example its front-row roles). */
  lineLabel?: (slice: SliceSpec, team: 'A' | 'B') => string;
  /**
   * Scene units the labels of the four slices on the two lower slanted edges (middle at 105, 135, 225 and 255 degrees) are moved
   * towards the centre. The block of labels is widest at its bottom line, and there the edge of the hexagon closes in: centred
   * like the others, that line would cross it. Only for a hexagon that is not turned (flat top).
   */
  lowerPull?: number;
  /** Letter shown for serving and receiving slices (default: the neutral S and R). The code of the slice in the data stays S/R. */
  kindLabel?: (kind: SliceKind) => string;
  /** Front-row roles of a rotation, written under the structure (optional: the mini wheel has none). */
  rolesLabel?: (setterPosition: SliceSpec['setterPosition'], team: 'A' | 'B') => string;
  rolesSize?: number;
  /** Makes the roles smaller, or moves them, where they would leave the slice. */
  rolesFit?: boolean;
  /** Size of the code (B1) and of the structure text in mm. */
  codeSize: number;
  structureSize: number;
  /** Radius, as a fraction of the circumradius, of the baseline of the code and of the structure text. */
  codeAt?: number;
  structureAt?: number;
  /** Heavier outline of the hexagon: the line to cut. */
  cut?: boolean;
  /** Slice outline in mm. */
  edge?: number;
  /** Slices without the colour of their kind (the data estimate is drawn over them). */
  plain?: boolean;
  /** Tint of the data estimate on a slot, painted under the labels. */
  tintAt?: (slot: number) => Tint | undefined;
  /** Circumradius of the other hexagon drawn over this one: a long line of text stays clear of it. */
  coveredBy?: number;
}

interface Tint { fill: string; fillOpacity: number }

/** Width of a text in bold Arial or Helvetica, as a multiple of its size. */
export function boldWidth(text: string): number {
  return [...text].reduce((sum, char) => sum + (char === ' ' ? 0.28 : /\d/.test(char) ? 0.56 : char === 'M' ? 0.84 : char === 'O' ? 0.78 : char === '%' ? 0.89 : char === '\u2713' ? 0.85 : /[+=-]/.test(char) ? 0.58 : char === '!' ? 0.33 : 0.72), 0);
}

/**
 * Place and size of a line of text inside a slice: as it is when it fits, otherwise moved to the middle of the room there is at that
 * height and, only if that is not enough, made smaller. `y` is the middle of the text.
 */
function fitLine(text: string, size: number, x: number, y: number, inside: (x: number, y: number) => boolean): { x: number; size: number } {
  const em = boldWidth(text);
  const STEP = 0.2;
  for (let s = size; s > 1; s -= 0.1) {
    const free = (at: number): boolean => inside(at, y - s * 0.36) && inside(at, y + s * 0.36);
    if (!free(x)) continue;
    let left = x;
    let right = x;
    while (free(left - STEP)) left -= STEP;
    while (free(right + STEP)) right += STEP;
    const half = (em * s) / 2 + 0.8;
    if (right - left < half * 2) continue;
    return { x: Math.min(Math.max(x, left + half), right - half), size: s };
  }
  return { x, size: 1 };
}

const sliceCorner = (angle: number, radius: number, cx: number, cy: number, turn: number): [number, number] =>
  polar(cx, cy, hexRadiusAt(angle, radius), angle + turn);

/** One hexagon: 12 slices (a group each, with its polygon and its two labels) and the outline. */
export function hexagonNode(options: HexagonOptions): Node {
  const { cx, cy, radius, palette } = options;
  const turn = (options.offset ?? 0) * 30;
  const edge = options.edge ?? 0.35;
  const slices: Node[] = [];
  const selectedMarks: Node[] = [];
  const startMarks: Node[] = [];
  for (const base of WHEEL_SLICES) {
    const slice: SliceSpec = { ...base, structure: attackStructureOfRotation(base.rotation, options.system ?? '5-1') };
    const a0 = slice.slice * 30;
    const a1 = a0 + 30;
    const points = [[cx, cy] as [number, number], sliceCorner(a0, radius, cx, cy, turn), sliceCorner(a1, radius, cx, cy, turn)];
    const mid = a0 + 15 + turn;
    // The two labels are one block on the same vertical, centred on the middle of the slice.
    const midRad = (mid * Math.PI) / 180;
    const pull = Math.cos(midRad) < 0 && Math.abs(Math.sin(midRad)) > 0.5 ? options.lowerPull ?? 0 : 0;
    const [px, py] = polar(cx, cy, radius * (((options.codeAt ?? 0.78) + (options.structureAt ?? 0.64)) / 2) - pull, mid);
    const withRoles = Boolean(options.rolesLabel) && (options.rolesSize ?? 0) > 0;
    const rolesSize = options.rolesSize ?? 0;
    const block = options.codeSize + 1 + options.structureSize + (withRoles ? 0.8 + rolesSize : 0);
    const top = py - block / 2;
    const [tx, ty] = [px, top + options.codeSize * 0.78 - options.codeSize * 0.35];
    const [sx, sy] = [px, top + options.codeSize + 1 + options.structureSize * 0.78 - options.structureSize * 0.35];
    const [rx, ry] = [px, top + options.codeSize + 1 + options.structureSize + 0.8 + rolesSize * 0.78];
    // With the data estimate on, the slices are plain: the only colours are the ones of the estimate.
    const fill = options.plain ? palette.paper : slice.kind === 'S' ? palette.rotation[slice.rotation] : palette.receive;
    const slot = mod12(slice.slice + (options.offset ?? 0));
    const attrs = { 'data-team': options.team, 'data-slot': slot, 'data-slice': slice.code, 'data-rotation': slice.setterPosition, 'data-structure': slice.structure };
    const parts: Node[] = [{ kind: 'poly', points, fill, stroke: palette.line, strokeWidth: edge }];
    // Every tint goes under the labels, never over them: the phase in evidence is the one that must be read best.
    const estimate = options.tintAt?.(slot);
    const tints: Tint[] = [
      ...(options.startSlice === slice.slice ? [{ fill: palette.start, fillOpacity: palette.markAlpha.start }] : []),
      ...(options.selectedSlice === slice.slice ? [{ fill: palette.selected, fillOpacity: palette.markAlpha.selected }] : []),
      ...(estimate ? [estimate] : []),
    ];
    for (const tint of tints) parts.push({ kind: 'poly', points, ...tint });
    const lineInk = tints.length > 0 ? palette.ink : palette.muted;
    // A drawing too small to be read (the mini wheel of the instructions) has no labels.
    if (options.codeSize > 0) {
      const lineText = options.lineLabel ? options.lineLabel(slice, options.team) : options.structureLabel(slice.structure);
      // A long text (the roles in English) stays inside its slice and off the other hexagon.
      const covered = options.coveredBy ?? 0;
      const inside = (x: number, y: number): boolean => {
        const angle = (Math.atan2(x - cx, cy - y) * 180) / Math.PI;
        const from = (((angle - a0 - turn) % 360) + 360) % 360;
        const distance = Math.hypot(x - cx, y - cy);
        return from <= 30 && distance <= hexRadiusAt(angle - turn, radius) && (covered === 0 || distance >= hexRadiusAt(angle - turn - 30, covered));
      };
      const line = options.lineLabel ? fitLine(lineText, options.structureSize, sx, sy, inside) : { x: sx, size: options.structureSize };
      parts.push(
        { kind: 'text', x: round(tx), y: round(ty + options.codeSize * 0.35), text: `${(options.kindLabel ?? ((k: SliceKind) => k))(slice.kind)}${slice.setterPosition}`, size: options.codeSize, anchor: 'middle', bold: true, fill: palette.ink },
      );
      if (options.structureSize > 0) parts.push({ kind: 'text', x: round(line.x), y: round(sy + line.size * 0.35), text: lineText, size: round(line.size), anchor: 'middle', bold: true, fill: lineInk });
      if (withRoles) {
        const roles = options.rolesLabel!(slice.setterPosition, options.team);
        const at = options.rolesFit ? fitLine(roles, rolesSize, rx, ry - rolesSize * 0.35, inside) : { x: rx, size: rolesSize };
        parts.push({ kind: 'text', x: round(at.x), y: round(ry), text: roles, size: round(at.size), anchor: 'middle', fill: lineInk, attrs: { 'data-front-roles': slice.setterPosition } });
      }
    }
    slices.push(group(`${options.name} ${slice.code}`, parts, attrs));
    // The starting phase is a green tint with a dashed outline, under the chosen phase (a heavy solid outline with a tint in another
    // colour; the outlines are drawn here, over the slices): when they are the same slice both stay visible (colour, weight and pattern differ).
    if (options.selectedSlice === slice.slice) selectedMarks.push({ kind: 'poly', points, stroke: palette.selected, strokeWidth: 1.7, attrs: { 'data-mark': 'selected', 'data-slice': slice.code, 'data-team': options.team } });
    if (options.startSlice === slice.slice) startMarks.push({ kind: 'poly', points, stroke: palette.start, strokeWidth: 1.4, dash: [3, 1.2], attrs: { 'data-mark': 'start', 'data-slice': slice.code, 'data-team': options.team } });
  }
  const hexagon: Array<[number, number]> = Array.from({ length: 6 }, (_, k) => sliceCorner(30 + 60 * k, radius, cx, cy, turn));
  const outline: Node = { kind: 'poly', points: hexagon, stroke: palette.line, strokeWidth: options.cut ? 0.6 : 0.5 };
  return group(options.name, [...slices, outline, ...startMarks, ...selectedMarks], { 'data-team': options.team, 'data-wheel-part': options.team === 'A' ? 'inner' : 'outer' });
}

export interface WheelSceneOptions {
  start: MatchupStart;
  /** Phase index 0..11 to outline, or null. */
  selectedPhase?: number | null;
  palette?: PaletteName;
  structureLabel: (structure: SliceSpec['structure']) => string;
  /** Playing system of the inner (own) and outer (opponent) team, for ATT2/ATT3. 5-1 when absent. */
  systemA?: AttackSystem;
  systemB?: AttackSystem;
  /** On the screen: the text under the code of each slice, instead of ATT2 / ATT3 (for example the front-row roles "P C1 S2"). */
  lineLabel?: (slice: SliceSpec, team: 'A' | 'B') => string;
  /** Letter shown for serving and receiving slices (default S and R). */
  kindLabel?: (kind: SliceKind) => string;
  /** Front-row roles under ATT2/ATT3 on every slice, when given. */
  rolesLabel?: (setterPosition: SliceSpec['setterPosition'], team: 'A' | 'B') => string;
  /** Accessible title and description. */
  title?: string;
  description?: string;
  /** Show the order of play (1..12) on the rim of the outer hexagon. */
  phaseNumbers?: boolean;
  /** Small screens: larger labels, and no front-row roles line (too small to read there). */
  compact?: boolean;
  /** Only the code (B1, R3) in each slice, larger: the second line (structure or roles) is hidden. */
  codeOnly?: boolean;
  /** Small screens: the line under the code is a very short text ("3 att."), so both can be large. */
  shortLine?: boolean;
  /** Tablets: three lines in each slice (code, attackers, front-row roles), the roles large enough for a screen and kept inside the slice. */
  threeLines?: boolean;
  /**
   * For each phase (index 0..11): how many requests of the coach show their situation there, the ones asked for
   * (want, written ✓) and the ones to avoid (avoid, written !). Drawn next to the phase number: a symbol and a number as well as a colour.
   * Needs `phaseNumbers`.
   */
  marks?: ReadonlyArray<{ want: number; avoid: number }>;
  /**
   * For each phase (index 0..11): what the data estimate for my team. The slices are drawn plain and each phase is tinted, both
   * hexagons, with the colour of its estimate; next to the phase number a sign (+ advantage, = even, - disadvantage), so the colour is
   * never alone, and `pct` (estimated share of rallies won by my team in that phase) when given. A phase with little data has a dashed
   * outline. Needs `phaseNumbers`.
   */
  edges?: ReadonlyArray<{ tone: EdgeTone; lowData: boolean; pct?: number }>;
}


/** The outer hexagon (180 wide, 156 high) with a margin all around: the phase numbers are written there, outside the slices. */
export const WHEEL_SCENE_SIZE = { width: 190, height: 176 } as const;

/** The assembled wheel for a start: the inner hexagon (own team) turned over the outer one (opponent). */
export function buildWheelScene(options: WheelSceneOptions): Scene {
  const palette = PALETTES[options.palette ?? 'neutral'];
  const alignment = alignmentOf(options.start);
  const compact = options.compact === true;
  const codeOnly = options.codeOnly === true;
  // Large code and a large short line under it, the same on both hexagons.
  const short = options.shortLine === true && !codeOnly ? { codeSize: 9.5, structureSize: 5.6, rolesSize: 0, lowerPull: 2 } : {};
  const cx = WHEEL_SCENE_SIZE.width / 2;
  const cy = WHEEL_SCENE_SIZE.height / 2;
  const selected = options.selectedPhase !== undefined && options.selectedPhase !== null ? alignment.phaseSlots[options.selectedPhase] ?? null : null;
  const plain = Boolean(options.edges);
  const tintAt = options.edges && ((slot: number): Tint => {
    const tone = options.edges![alignment.phaseSlots.indexOf(slot)]?.tone ?? 'even';
    return { fill: palette.edge[tone], fillOpacity: tone === 'even' ? 0.35 : 0.45 };
  });
  const common = { palette, plain, ...(tintAt ? { tintAt } : {}), structureLabel: options.structureLabel, ...(options.lineLabel ? { lineLabel: options.lineLabel } : {}), ...(options.kindLabel ? { kindLabel: options.kindLabel } : {}), ...(options.rolesLabel ? { rolesLabel: options.rolesLabel } : {}), cx, cy };
  const outer = hexagonNode({
    ...common, ...(options.systemB ? { system: options.systemB } : {}), name: 'Outer', team: 'B', coveredBy: INNER_RADIUS, lowerPull: codeOnly ? 0 : compact ? 4 : 2, radius: OUTER_RADIUS, codeSize: codeOnly ? (compact ? 11 : 9) : compact ? 8 : 7, structureSize: codeOnly ? 0 : options.lineLabel ? (compact ? 4.6 : 3.8) : compact ? 4.2 : 3.4, rolesSize: compact ? 0 : 2.8, codeAt: codeOnly ? 0.78 : 0.86, structureAt: codeOnly ? 0.78 : 0.74,
    selectedSlice: selected, startSlice: alignment.startSlot, ...short, ...(options.shortLine ? { codeAt: 0.79, structureAt: 0.79 } : {}),
    ...(options.threeLines ? { codeSize: 6.6, structureSize: 3.8, rolesSize: 3.6, rolesFit: true, codeAt: 0.79, structureAt: 0.79, lowerPull: 0 } : {}),
  });
  const innerSlice = (slot: number | null): number | null => (slot === null ? null : mod12(slot - alignment.offset));
  const inner = hexagonNode({
    ...common, ...(options.systemA ? { system: options.systemA } : {}), name: 'Inner', team: 'A', radius: INNER_RADIUS, offset: alignment.offset, codeSize: codeOnly ? (compact ? 11 : 8) : compact ? 8.5 : 6, structureSize: codeOnly ? 0 : options.lineLabel ? (compact ? 4.6 : 3.6) : compact ? 5 : 3, rolesSize: compact ? 0 : 2.6,
    codeAt: codeOnly ? 0.62 : compact ? 0.82 : 0.8, structureAt: codeOnly ? 0.62 : compact ? 0.58 : 0.6, selectedSlice: innerSlice(selected), startSlice: innerSlice(alignment.startSlot), edge: 0.4, ...short, ...(options.shortLine ? { codeSize: 8.5, structureSize: 5.2, codeAt: 0.73, structureAt: 0.73, lowerPull: 0 } : {}),
    ...(options.threeLines ? { codeSize: 5.8, structureSize: 3.6, rolesSize: 3.3, rolesFit: true, codeAt: 0.7, structureAt: 0.7 } : {}),
  });
  const children: Node[] = [{ kind: 'rect', x: 0, y: 0, width: WHEEL_SCENE_SIZE.width, height: WHEEL_SCENE_SIZE.height, fill: palette.paper }, outer];
  children.push(inner);
  // Over both hexagons: the outline of the whole phase (the opponent's slice and mine); its colour is in the slices, under the labels.
  if (options.edges) children.push(edgeOutlines(alignment, cx, cy, palette, options.edges));
  // Phase 1, where the set starts, stays in view over the colours of the estimate: the same green dashed mark as the wheel without
  // data, with a thicker outline, over both hexagons.
  if (options.edges) children.push(startOutline(alignment, cx, cy));
  if (options.phaseNumbers) children.push(phaseNumbers(alignment, cx, cy, palette, options.marks, compact ? 5.6 : 3.4, options.edges));
  return {
    width: WHEEL_SCENE_SIZE.width,
    height: WHEEL_SCENE_SIZE.height,
    children,
    ...(options.title ? { title: options.title } : {}),
    ...(options.description ? { description: options.description } : {}),
  };
}

/** The outline of each phase read from the data, over both hexagons: no fill, so a tap reaches the slice below. */
function edgeOutlines(alignment: Alignment, cx: number, cy: number, palette: WheelPalette, edges: NonNullable<WheelSceneOptions['edges']>): Node {
  const nodes: Node[] = alignment.phaseSlots.map((slot, index): Node => {
    const e = edges[index] ?? { tone: 'even' as const, lowData: true };
    const a0 = slot * 30;
    const points: [number, number][] = [[cx, cy], polar(cx, cy, hexRadiusAt(a0, OUTER_RADIUS), a0), polar(cx, cy, hexRadiusAt(a0 + 30, OUTER_RADIUS), a0 + 30)];
    return { kind: 'poly', points, stroke: palette.edgeInk[e.tone], strokeWidth: 0.6, ...(e.lowData ? { dash: [2, 1.2] } : {}), attrs: { 'data-edge': e.tone, 'data-phase': index + 1, 'data-low-data': e.lowData ? 'true' : 'false' } };
  });
  return group('Data estimate', nodes);
}

/** The slot of phase 1 (the start) over both hexagons, drawn above the estimate. */
/** The phase the team starts from, in solid black over the tints of the estimate so it never gets lost among the colours. */
function startOutline(alignment: Alignment, cx: number, cy: number): Node {
  const a0 = alignment.startSlot * 30;
  const points: [number, number][] = [[cx, cy], polar(cx, cy, hexRadiusAt(a0, OUTER_RADIUS), a0), polar(cx, cy, hexRadiusAt(a0 + 30, OUTER_RADIUS), a0 + 30)];
  return { kind: 'poly', points, fillOpacity: 0, stroke: '#000000', strokeWidth: 2.6, attrs: { 'data-mark': 'start-phase', 'data-phase': 1 } };
}

/**
 * What stands next to a phase number, beside the wheel. On one line, growing away from the wheel; near the two side corners of the
 * hexagon, where the paper is narrow, a line that would run out of the drawing goes on two lines, one over the other, clear of the edge.
 */
function besideNumber(head: string, tail: string, gap: string, x: number, y: number, cx: number, cy: number, size: number, fill: string, attrs: Attrs, phase: number): Node[] {
  const text = `${head}${gap}${tail}`;
  const dx = x - cx;
  const anchor: 'start' | 'middle' | 'end' = dx > 25 ? 'start' : dx < -25 ? 'end' : 'middle';
  const shift = anchor === 'start' ? -2 : anchor === 'end' ? 2 : 0;
  const room = anchor === 'start' ? WHEEL_SCENE_SIZE.width - 0.5 - (x + shift) : x + shift - 0.5;
  const common = { size, anchor, bold: true, fill } as const;
  if (anchor === 'middle' || boldWidth(text) * size <= room) return [{ kind: 'text', x: round(x + shift), y: round(y + 1.2), text, ...common, attrs }];
  const above = y < cy;
  const near = y + 1.2 + (above ? -1 : 1) * size * 0.15;
  const [headY, tailY] = above ? [near - size, near] : [near, near + size];
  // The end of the letters closest to the horizontal axis, where the hexagon is widest.
  const closest = above ? cy - near : near - size * 0.72 - cy;
  const edge = OUTER_RADIUS - closest * Math.tan(Math.PI / 6) + 1;
  const reach = Math.min(edge, WHEEL_SCENE_SIZE.width / 2 - 0.5 - Math.max(boldWidth(head), boldWidth(tail)) * size);
  const at = round(anchor === 'start' ? cx + reach : cx - reach);
  return [
    { kind: 'text', x: at, y: round(headY), text: head, ...common, attrs: { 'data-phase': phase } },
    { kind: 'text', x: at, y: round(tailY), text: tail, ...common, attrs },
  ];
}

/** Order of play on the rim of the outer hexagon, with the marks of the coach's requests and the sign of the data estimate when given. */
function phaseNumbers(alignment: Alignment, cx: number, cy: number, palette: WheelPalette, marks?: ReadonlyArray<{ want: number; avoid: number }>, size = 3.4, edges?: WheelSceneOptions['edges']): Node {
  const nodes: Node[] = alignment.phaseSlots.flatMap((slot, index): Node[] => {
    // Outside the hexagon, clear of its edge by a little more than half the text: a number never sits on the labels of a slice.
    const [x, y] = polar(cx, cy, hexRadiusAt(slot * 30 + 15, OUTER_RADIUS) + size * 0.7 + 0.8, slot * 30 + 15);
    const edge = edges?.[index];
    if (edge) {
      const head = `${index + 1}${EDGE_SIGN[edge.tone]}`;
      const fill = palette.edgeInk[edge.tone];
      const attrs = { 'data-phase': index + 1, 'data-edge-sign': edge.tone, ...(edge.pct !== undefined ? { 'data-edge-pct': edge.pct } : {}) };
      if (edge.pct === undefined) return [{ kind: 'text', x: round(x), y: round(y + 1.2), text: head, size: size * 1.15, anchor: 'middle', bold: true, fill, attrs }];
      return besideNumber(head, `${edge.pct}%`, ' ', x, y, cx, cy, size * 1.15, fill, attrs, index + 1);
    }
    const m = marks?.[index];
    const want = m?.want ?? 0;
    const avoid = m?.avoid ?? 0;
    const tail = `${want ? `\u2713${want > 1 ? want : ''}` : ''}${avoid ? `${want ? ' ' : ''}!${avoid > 1 ? avoid : ''}` : ''}`;
    if (!tail) return [{ kind: 'text', x: round(x), y: round(y + size * 0.35), text: String(index + 1), size, anchor: 'middle', fill: palette.muted, attrs: { 'data-phase': index + 1 } }];
    const fill = want && !avoid ? palette.good : avoid && !want ? palette.bad : palette.ink;
    return besideNumber(String(index + 1), tail, '', x, y, cx, cy, size, fill, { 'data-phase': index + 1, 'data-want': want, 'data-avoid': avoid }, index + 1);
  });
  return group('Order of play', nodes);
}

/** The same cycle read as text: the pair of codes of each phase, for tests and for the screen reader. */
export function phasePairs(start: MatchupStart): Array<{ own: string; opponent: string; slot: number }> {
  const alignment = alignmentOf(start);
  return phaseSequence(start.ra0, start.rb0, start.aServesFirst).map((step, index) => {
    const slot = alignment.phaseSlots[index]!;
    const own = WHEEL_SLICES[(step.ra * 2 + (step.aServes ? 0 : 1)) % SLOTS]!;
    const opponent = WHEEL_SLICES[(step.rb * 2 + (step.aServes ? 1 : 0)) % SLOTS]!;
    return { own: own.code, opponent: opponent.code, slot };
  });
}
