// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The wheel as a Scene: one builder for the interactive wheel, the SVG export, the printable
// hexagons and the assembled wheel of the instructions.

import { group, polar, round } from '../scene';
import type { Node, Scene } from '../scene';
import { SLOTS, WHEEL_SLICES, alignmentOf, hexRadiusAt, mod12 } from './geometry';
import type { Alignment, SliceKind, SliceSpec } from './geometry';
import { PALETTES } from './palette';
import type { PaletteName, WheelPalette } from './palette';
import { phaseSequence } from '../../core/clash/phases';
import type { MatchupStart } from '../../core/clash/phases';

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
  /** Letter shown for serving and receiving slices (default: the neutral S and R). The code of the slice in the data stays S/R. */
  kindLabel?: (kind: SliceKind) => string;
  /** Front-row roles of a rotation, written under the structure (optional: the mini wheel has none). */
  rolesLabel?: (setterPosition: SliceSpec['setterPosition']) => string;
  rolesSize?: number;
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
  for (const slice of WHEEL_SLICES) {
    const a0 = slice.slice * 30;
    const a1 = a0 + 30;
    const points = [[cx, cy] as [number, number], sliceCorner(a0, radius, cx, cy, turn), sliceCorner(a1, radius, cx, cy, turn)];
    const mid = a0 + 15 + turn;
    // The two labels are one block on the same vertical, centred on the middle of the slice.
    const [px, py] = polar(cx, cy, radius * (((options.codeAt ?? 0.78) + (options.structureAt ?? 0.64)) / 2), mid);
    const withRoles = Boolean(options.rolesLabel) && (options.rolesSize ?? 0) > 0;
    const rolesSize = options.rolesSize ?? 0;
    const block = options.codeSize + 1 + options.structureSize + (withRoles ? 0.8 + rolesSize : 0);
    const top = py - block / 2;
    const [tx, ty] = [px, top + options.codeSize * 0.78 - options.codeSize * 0.35];
    const [sx, sy] = [px, top + options.codeSize + 1 + options.structureSize * 0.78 - options.structureSize * 0.35];
    const [rx, ry] = [px, top + options.codeSize + 1 + options.structureSize + 0.8 + rolesSize * 0.78];
    const fill = slice.kind === 'S' ? palette.rotation[slice.rotation] : palette.receive;
    const slot = mod12(slice.slice + (options.offset ?? 0));
    const attrs = { 'data-team': options.team, 'data-slot': slot, 'data-slice': slice.code, 'data-rotation': slice.setterPosition, 'data-structure': slice.structure };
    const parts: Node[] = [{ kind: 'poly', points, fill, stroke: palette.line, strokeWidth: edge }];
    // A drawing too small to be read (the mini wheel of the instructions) has no labels.
    if (options.codeSize > 0) {
      parts.push(
        { kind: 'text', x: round(tx), y: round(ty + options.codeSize * 0.35), text: `${(options.kindLabel ?? ((k: SliceKind) => k))(slice.kind)}${slice.setterPosition}`, size: options.codeSize, anchor: 'middle', bold: true, fill: palette.ink },
        { kind: 'text', x: round(sx), y: round(sy + options.structureSize * 0.35), text: options.structureLabel(slice.structure), size: options.structureSize, anchor: 'middle', bold: true, fill: palette.muted },
      );
      if (withRoles) {
        parts.push({ kind: 'text', x: round(rx), y: round(ry), text: options.rolesLabel!(slice.setterPosition), size: rolesSize, anchor: 'middle', fill: palette.muted, attrs: { 'data-front-roles': slice.setterPosition } });
      }
    }
    slices.push(group(`${options.name} ${slice.code}`, parts, attrs));
    // The starting phase is a green tint with a dashed outline, under the chosen phase (a heavy solid outline with a tint in another
    // colour): when they are the same slice both stay visible (colour, weight and pattern differ).
    if (options.selectedSlice === slice.slice) selectedMarks.push({ kind: 'poly', points, fill: palette.selected, fillOpacity: 0.2, stroke: palette.selected, strokeWidth: 1.7, attrs: { 'data-mark': 'selected', 'data-slice': slice.code, 'data-team': options.team } });
    if (options.startSlice === slice.slice) startMarks.push({ kind: 'poly', points, fill: palette.start, fillOpacity: 0.28, stroke: palette.start, strokeWidth: 1.4, dash: [3, 1.2], attrs: { 'data-mark': 'start', 'data-slice': slice.code, 'data-team': options.team } });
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
  /** Letter shown for serving and receiving slices (default S and R). */
  kindLabel?: (kind: SliceKind) => string;
  /** Front-row roles under ATT2/ATT3 on every slice, when given. */
  rolesLabel?: (setterPosition: SliceSpec['setterPosition']) => string;
  /** Accessible title and description. */
  title?: string;
  description?: string;
  /** Show the order of play (1..12) on the rim of the outer hexagon. */
  phaseNumbers?: boolean;
  /**
   * For each phase (index 0..11): how many requests of the coach show their situation there, the ones asked for
   * (want, written ✓) and the ones to avoid (avoid, written !). Drawn next to the phase number: a symbol and a number as well as a colour.
   * Needs `phaseNumbers`.
   */
  marks?: ReadonlyArray<{ want: number; avoid: number }>;
}

export const WHEEL_SCENE_SIZE = { width: 190, height: 166 } as const;

/** The assembled wheel for a start: the inner hexagon (own team) turned over the outer one (opponent). */
export function buildWheelScene(options: WheelSceneOptions): Scene {
  const palette = PALETTES[options.palette ?? 'neutral'];
  const alignment = alignmentOf(options.start);
  const cx = WHEEL_SCENE_SIZE.width / 2;
  const cy = WHEEL_SCENE_SIZE.height / 2;
  const selected = options.selectedPhase !== undefined && options.selectedPhase !== null ? alignment.phaseSlots[options.selectedPhase] ?? null : null;
  const common = { palette, structureLabel: options.structureLabel, ...(options.kindLabel ? { kindLabel: options.kindLabel } : {}), ...(options.rolesLabel ? { rolesLabel: options.rolesLabel } : {}), cx, cy };
  const outer = hexagonNode({
    ...common, name: 'Outer', team: 'B', radius: OUTER_RADIUS, codeSize: 7, structureSize: 3.4, rolesSize: 2.8, codeAt: 0.86, structureAt: 0.74,
    selectedSlice: selected, startSlice: alignment.startSlot,
  });
  const innerSlice = (slot: number | null): number | null => (slot === null ? null : mod12(slot - alignment.offset));
  const inner = hexagonNode({
    ...common, name: 'Inner', team: 'A', radius: INNER_RADIUS, offset: alignment.offset, codeSize: 6, structureSize: 3, rolesSize: 2.6,
    codeAt: 0.8, structureAt: 0.6, selectedSlice: innerSlice(selected), startSlice: innerSlice(alignment.startSlot), edge: 0.4,
  });
  const children: Node[] = [{ kind: 'rect', x: 0, y: 0, width: WHEEL_SCENE_SIZE.width, height: WHEEL_SCENE_SIZE.height, fill: palette.paper }, outer, inner];
  if (options.phaseNumbers) children.push(phaseNumbers(alignment, cx, cy, palette, options.marks));
  return {
    width: WHEEL_SCENE_SIZE.width,
    height: WHEEL_SCENE_SIZE.height,
    children,
    ...(options.title ? { title: options.title } : {}),
    ...(options.description ? { description: options.description } : {}),
  };
}

/** Order of play on the rim of the outer hexagon, with the marks of the coach's requests when given. */
function phaseNumbers(alignment: Alignment, cx: number, cy: number, palette: WheelPalette, marks?: ReadonlyArray<{ want: number; avoid: number }>): Node {
  const nodes: Node[] = alignment.phaseSlots.map((slot, index): Node => {
    const [x, y] = polar(cx, cy, OUTER_RADIUS * 0.93, slot * 30 + 15);
    const m = marks?.[index];
    const want = m?.want ?? 0;
    const avoid = m?.avoid ?? 0;
    const tail = `${want ? `\u2713${want > 1 ? want : ''}` : ''}${avoid ? `${want ? ' ' : ''}!${avoid > 1 ? avoid : ''}` : ''}`;
    if (!tail) return { kind: 'text', x: round(x), y: round(y + 1.2), text: String(index + 1), size: 3.4, anchor: 'middle', fill: palette.muted, attrs: { 'data-phase': index + 1 } };
    // A longer text grows away from the wheel, so it does not cover the labels of the slices.
    const dx = x - cx;
    const anchor: 'start' | 'middle' | 'end' = dx > 25 ? 'start' : dx < -25 ? 'end' : 'middle';
    const shift = anchor === 'start' ? -2 : anchor === 'end' ? 2 : 0;
    const fill = want && !avoid ? palette.good : avoid && !want ? palette.bad : palette.ink;
    return { kind: 'text', x: round(x + shift), y: round(y + 1.2), text: `${index + 1}${tail}`, size: 3.4, anchor, bold: true, fill, attrs: { 'data-phase': index + 1, 'data-want': want, 'data-avoid': avoid } };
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
