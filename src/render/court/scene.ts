// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The court as a Scene: both teams, the net between them, jersey tokens and, on the net, a tag for each
// pair that meets there. The same Scene feeds the screen, the SVG export and the PDF.
//
// Drawing choices follow OpenVolleyScout (model/svg/court-svg.ts, commit 9afb5997, same author): team A
// below (or on the left) with filled tokens, team B above (or on the right) with outlined ones; a solid
// second ring marks the setter; the server stands behind the end line with a ball; a pair that meets
// at the net has a tag ON the net (B's player above the line, A's below) and a halo on the two players.
// No line ties a player to his tag: the tokens stand where the players are BEFORE the exchange of roles.
// Colour is never the only carrier: filled/outlined tokens, solid/dashed team contour, text on the tags.
//
// Zones keep their meaning in both orientations: each team looks at the net, zone 4 on its left hand.
// Spot coordinates are half-court percentages: x from zone 4 (0) to zone 2 (100), y from the net (0)
// to the end line (100). A y above 100 is behind the end line.

import { group } from '../scene';
import type { Node, Scene } from '../scene';
import type { Spot } from '../../core/schemes/faults';

export type Orientation = 'vertical' | 'horizontal';
export type Side = 'A' | 'B';

export interface CourtToken {
  /** Language-neutral key, written as data-role. */
  key: string;
  spot: Spot;
  /** Text inside the token (jersey number, or a role code when there is no player). */
  jersey: string;
  /** Caption beside the token (description or role), optional. */
  caption?: string;
  setter?: boolean;
  libero?: boolean;
  /** Stands behind the end line, with a ball. His spot is ignored. */
  server?: boolean;
  /** Takes part in a pair at the net: halo. */
  paired?: boolean;
  /** Chosen by the user: dashed ring. */
  selected?: boolean;
  /** A positional fault involves this token (dashed outline, and listed by the UI). */
  fault?: boolean;
}

export interface CourtSideInput {
  tokens: CourtToken[];
  /** Name of the team, written in its header: "My team". */
  name?: string;
  /** Rotation box after the name: "in P4". */
  tag?: string;
  /** What the team is doing: "Reception". */
  action?: string;
}

export interface CourtPair {
  /** Net positions: 4 faces 2, 3 faces 3, 2 faces 4. */
  netA: 2 | 3 | 4;
  netB: 2 | 3 | 4;
  /** Text of the tag for each player (jersey or role code). */
  a: string;
  b: string;
}

export interface CourtOptions {
  orientation: Orientation;
  a: CourtSideInput;
  b?: CourtSideInput | null;
  pairs?: CourtPair[];
  title?: string;
  description?: string;
  /** Colours (any CSS colour). Defaults are neutral. */
  colors?: { court?: string; line?: string; own?: string; opponent?: string; text?: string; muted?: string; accent?: string };
}

export const COURT_W = 270;
export const COURT_HALF = 270;
const LEFT = 30;
const HEADER = 38;
const SERVICE = 44;
const DOT_R = 15.5;
const NET_X: Record<2 | 3 | 4, number> = { 4: 18, 3: 50, 2: 82 };
const SERVER_Y = 100 + ((DOT_R + 6) / COURT_HALF) * 100;

const DEFAULTS = { court: '#FBEBD3', line: '#1B2D3B', own: '#163B59', opponent: '#9A5A1A', text: '#1A1A1A', muted: '#555555', accent: '#B36B00' };
type Colors = typeof DEFAULTS;

/** Position in scene units of a spot of a side. Exported for tests: the zone meaning must not depend on the orientation. */
export function courtPoint(orientation: Orientation, side: Side, spot: Spot): { x: number; y: number } {
  const dx = (spot.x / 100) * COURT_W;
  const dy = (spot.y / 100) * COURT_HALF;
  if (orientation === 'vertical') {
    const netY = HEADER + SERVICE + COURT_HALF;
    return side === 'A' ? { x: LEFT + dx, y: netY + dy } : { x: LEFT + COURT_W - dx, y: netY - dy };
  }
  const netX = SERVICE + COURT_HALF;
  return side === 'A' ? { x: netX - dy, y: HEADER + dx } : { x: netX + dy, y: HEADER + COURT_W - dx };
}

/** Inverse of courtPoint: the half-court spot of a point of the scene, clamped to the half court. Used to drag tokens. */
export function courtSpot(orientation: Orientation, side: Side, point: { x: number; y: number }): Spot {
  let dx: number; let dy: number;
  if (orientation === 'vertical') {
    const netY = HEADER + SERVICE + COURT_HALF;
    dx = side === 'A' ? point.x - LEFT : LEFT + COURT_W - point.x;
    dy = side === 'A' ? point.y - netY : netY - point.y;
  } else {
    const netX = SERVICE + COURT_HALF;
    dx = side === 'A' ? point.y - HEADER : HEADER + COURT_W - point.y;
    dy = side === 'A' ? netX - point.x : point.x - netX;
  }
  const clamp = (v: number): number => Math.min(100, Math.max(0, Math.round(v * 10) / 10));
  return { x: clamp((dx / COURT_W) * 100), y: clamp((dy / COURT_HALF) * 100) };
}

export function courtSize(orientation: Orientation): { width: number; height: number } {
  return orientation === 'vertical'
    ? { width: LEFT + COURT_W + LEFT, height: 2 * (HEADER + SERVICE + COURT_HALF) }
    : { width: 2 * (SERVICE + COURT_HALF), height: HEADER + COURT_W + 16 };
}

const text = (x: number, y: number, value: string, size: number, c: Colors, extra: { anchor?: 'start' | 'middle' | 'end'; bold?: boolean; fill?: string; attrs?: Record<string, string | number> } = {}): Node => ({
  kind: 'text', x, y, text: value, size, anchor: extra.anchor ?? 'middle', bold: extra.bold ?? false, fill: extra.fill ?? c.text, ...(extra.attrs ? { attrs: extra.attrs } : {}),
});

/** Rough width of a text in scene units, to keep captions inside their space. */
const widthOf = (value: string, size: number): number => value.length * size * 0.56;
const fit = (value: string, max: number, size: number): string => {
  if (widthOf(value, size) <= max) return value;
  const keep = Math.max(1, Math.floor(max / (size * 0.56)) - 3);
  return value.slice(0, keep) + '...';
};

function clampPoint(orientation: Orientation, side: Side, p: { x: number; y: number }, clearance: number): { x: number; y: number } {
  const lo = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
  if (orientation === 'vertical') {
    const netY = HEADER + SERVICE + COURT_HALF;
    const [y0, y1] = side === 'A' ? [netY + DOT_R + clearance, netY + COURT_HALF - DOT_R] : [netY - COURT_HALF + DOT_R, netY - DOT_R - clearance];
    return { x: lo(p.x, LEFT + DOT_R, LEFT + COURT_W - DOT_R), y: lo(p.y, y0, y1) };
  }
  const netX = SERVICE + COURT_HALF;
  const [x0, x1] = side === 'A' ? [netX - COURT_HALF + DOT_R, netX - DOT_R - clearance] : [netX + DOT_R + clearance, netX + COURT_HALF - DOT_R];
  return { x: lo(p.x, x0, x1), y: lo(p.y, HEADER + DOT_R, HEADER + COURT_W - DOT_R) };
}

interface CaptionAt { x: number; y: number; anchor: 'start' | 'middle' | 'end'; /** Width allowed to the text: a long caption is cut when there is no free room for it. */ max?: number }

function tokenNode(orientation: Orientation, side: Side, tk: CourtToken, p: { x: number; y: number }, c: Colors, caption: CaptionAt | null): Node {
  // Team A is drawn filled and team B outlined. The libero wears the opposite: outlined in A, filled in B.
  const filled = (side === 'A') !== Boolean(tk.libero);
  const kids: Node[] = [];
  if (tk.paired) kids.push({ kind: 'circle', cx: p.x, cy: p.y, r: DOT_R + 6, fill: c.accent, fillOpacity: 0.22, attrs: { 'data-pair-halo': 'true' } });
  if (tk.selected) kids.push({ kind: 'circle', cx: p.x, cy: p.y, r: DOT_R + 9, stroke: c.line, strokeWidth: 1.4, dash: [5, 3], attrs: { 'data-mark': 'selected' } });
  if (tk.setter) kids.push({ kind: 'circle', cx: p.x, cy: p.y, r: DOT_R + 3.5, stroke: c.line, strokeWidth: 1.6, attrs: { 'data-setter-ring': 'true' } });
  kids.push({
    kind: 'circle', cx: p.x, cy: p.y, r: DOT_R, fill: filled ? c.line : '#FFFFFF', stroke: c.line, strokeWidth: tk.fault ? 2.2 : filled ? 1 : 2,
    ...(tk.fault ? { dash: [4, 3] as const } : {}), ...(tk.libero ? { attrs: { 'data-libero': 'true' } } : {}),
  });
  const size = tk.jersey.length > 2 ? 12 : 17;
  kids.push(text(p.x, p.y + size * 0.36, tk.jersey, size, c, { bold: true, fill: filled ? '#FFFFFF' : c.line, attrs: { 'data-jersey': 'true' } }));
  if (tk.server) {
    const bx = orientation === 'vertical' ? p.x + (side === 'A' ? -1 : 1) * (DOT_R + 8) : p.x;
    const by = orientation === 'vertical' ? p.y : p.y + (side === 'A' ? -1 : 1) * (DOT_R + 8);
    kids.push({ kind: 'circle', cx: bx, cy: by, r: 4.5, fill: '#FFFFFF', stroke: c.line, strokeWidth: 1.4, attrs: { 'data-server-ball': 'true' } });
    kids.push({ kind: 'line', x1: bx - 4.5, y1: by, x2: bx + 4.5, y2: by, stroke: c.line, strokeWidth: 1 });
  }
  if (tk.caption && caption) kids.push(text(caption.x, caption.y, fit(tk.caption, caption.max ?? 110, 12), 12, c, { anchor: caption.anchor, attrs: { 'data-caption': 'true' } }));
  return group(`token-${side}-${tk.key}`, kids, { 'data-team': side, 'data-role': tk.key, ...(tk.setter ? { 'data-setter': 'true' } : {}), ...(tk.paired ? { 'data-paired': 'true' } : {}), ...(tk.selected ? { 'data-highlight': 'true' } : {}) });
}

// --- Keeping tokens and captions apart ---------------------------------------------------------

interface Placed { side: Side; tk: CourtToken; p: { x: number; y: number } }
interface Box { x0: number; y0: number; x1: number; y1: number }

/** Tokens of one team never touch: pushed apart, then kept inside their half court. The server stays where he is. */
function separate(orientation: Orientation, placed: Placed[], clearance: number): void {
  // Two haloed tokens (radius DOT_R + 6) must not touch either.
  const MIN = 2 * (DOT_R + 6) + 2;
  for (let iter = 0; iter < 120; iter += 1) {
    let moved = false;
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const a = placed[i]!; const b = placed[j]!;
        if (a.side !== b.side) continue;
        let dx = b.p.x - a.p.x; let dy = b.p.y - a.p.y;
        let d = Math.hypot(dx, dy);
        if (d >= MIN) continue;
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const push = (MIN - d) / d;
        const wa = a.tk.server ? 0 : b.tk.server ? 1 : 0.5;
        const wb = b.tk.server ? 0 : a.tk.server ? 1 : 0.5;
        if (!a.tk.server) a.p = { x: a.p.x - dx * push * wa, y: a.p.y - dy * push * wa };
        if (!b.tk.server) b.p = { x: b.p.x + dx * push * wb, y: b.p.y + dy * push * wb };
        moved = true;
      }
    }
    for (const q of placed) if (!q.tk.server) q.p = clampPoint(orientation, q.side, q.p, clearance);
    if (!moved) break;
  }
}

const overlapCircle = (r: Box, cx: number, cy: number, radius: number): boolean => {
  const nx = Math.min(r.x1, Math.max(r.x0, cx)); const ny = Math.min(r.y1, Math.max(r.y0, cy));
  return Math.hypot(cx - nx, cy - ny) < radius;
};
const overlapBox = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Where the caption of a token goes: the first place that touches no token, no tag, no other caption and not the net. */
function placeCaptions(orientation: Orientation, placed: Placed[], tags: Box[], width: number, height: number): Map<Placed, CaptionAt> {
  const out = new Map<Placed, CaptionAt>();
  // The headers (name, rotation, action) are not covered either.
  const headers: Box[] = orientation === 'vertical'
    ? [{ x0: 0, y0: 0, x1: width, y1: HEADER }, { x0: 0, y0: height - HEADER, x1: width, y1: height }]
    : [{ x0: 0, y0: 0, x1: width, y1: HEADER }];
  const courtBox: Box = orientation === 'vertical'
    ? { x0: LEFT, y0: HEADER + SERVICE, x1: LEFT + COURT_W, y1: HEADER + SERVICE + 2 * COURT_HALF }
    : { x0: SERVICE, y0: HEADER, x1: SERVICE + 2 * COURT_HALF, y1: HEADER + COURT_W };
  const taken: Box[] = [...tags, ...headers];
  const netBand: Box = orientation === 'vertical'
    ? { x0: 0, y0: HEADER + SERVICE + COURT_HALF - 4, x1: width, y1: HEADER + SERVICE + COURT_HALF + 4 }
    : { x0: SERVICE + COURT_HALF - 4, y0: 0, x1: SERVICE + COURT_HALF + 4, y1: height };
  for (const q of placed) {
    if (!q.tk.caption) continue;
    const ring = q.tk.setter ? 4 : 0;
    const { x, y } = q.p;
    const below: CaptionAt = { x, y: y + DOT_R + 14 + ring, anchor: 'middle' };
    const above: CaptionAt = { x, y: y - DOT_R - 4 - ring, anchor: 'middle' };
    const right: CaptionAt = { x: x + DOT_R + 7 + ring, y: y + 4, anchor: 'start' };
    const left: CaptionAt = { x: x - DOT_R - 7 - ring, y: y + 4, anchor: 'end' };
    // Server: beside the ball, on the side of the court centre, when the room on the other side is short.
    const beyondBall: CaptionAt = q.side === 'A' ? { x: x - DOT_R - 17, y: y + 4, anchor: 'end' } : { x: x + DOT_R + 17, y: y + 4, anchor: 'start' };
    const ballAbove = orientation === 'horizontal' && q.side === 'A';
    let order: CaptionAt[];
    if (q.tk.server) order = orientation === 'vertical' ? (q.side === 'A' ? [right, beyondBall, below, above] : [left, beyondBall, above, below]) : (ballAbove ? [below, right, left, above] : [above, right, left, below]);
    else order = orientation === 'horizontal' || q.side === 'A' ? [below, above, right, left] : [above, below, right, left];
    const boxOf = (at: CaptionAt, w: number): Box => {
      const x0 = at.anchor === 'middle' ? at.x - w / 2 : at.anchor === 'start' ? at.x : at.x - w;
      return { x0, y0: at.y - 10, x1: x0 + w, y1: at.y + 3 };
    };
    const cost = (at: CaptionAt, w: number): number => {
      const box = boxOf(at, w);
      let n = 0;
      for (const o of placed) if (overlapCircle(box, o.p.x, o.p.y, DOT_R + (o.tk.setter ? 5 : 2))) n += 10;
      for (const t of taken) if (overlapBox(box, t)) n += 10;
      if (overlapBox(box, netBand)) n += 10;
      // A caption never straddles the court line: all inside the court, or all outside.
      const inside = box.x0 >= courtBox.x0 && box.x1 <= courtBox.x1 && box.y0 >= courtBox.y0 && box.y1 <= courtBox.y1;
      if (!inside && overlapBox(box, courtBox)) n += 1;
      if (box.x0 < 0 || box.x1 > width || box.y0 < 0 || box.y1 > height) n += 10;
      return n;
    };
    let best = order[0]!; let bestCost = Infinity; let bestW = 0;
    for (const maxW of [110, 80, 56]) {
      const w = Math.min(maxW, widthOf(q.tk.caption, 12));
      for (const at of order) { const k = cost(at, w); if (k < bestCost) { best = { ...at, max: maxW }; bestCost = k; bestW = w; } if (k === 0) break; }
      if (bestCost === 0) break;
    }
    taken.push(boxOf(best, bestW));
    out.set(q, best);
  }
  return out;
}

/** The header of a side, on two lines so that nothing is cut: the name with the rotation tag, and under them what the team is doing. */
function headerNodes(orientation: Orientation, side: Side, input: CourtSideInput, c: Colors): Node[] {
  const out: Node[] = [];
  const size = 14;
  let x: number; let y: number; let span: number;
  if (orientation === 'vertical') {
    x = LEFT; span = COURT_W;
    y = side === 'B' ? 0 : HEADER + SERVICE + 2 * COURT_HALF + SERVICE;
  } else {
    span = COURT_HALF - 12; y = 0;
    x = side === 'A' ? SERVICE : SERVICE + COURT_HALF + 12;
  }
  const tagW = input.tag ? Math.max(40, widthOf(input.tag, 15) + 14) : 0;
  const name = input.name ? fit(input.name, span - (tagW > 0 ? tagW + 8 : 0), size) : '';
  if (name) out.push(text(x, y + 17, name, size, c, { anchor: 'start', bold: true, attrs: { 'data-team-name': side } }));
  let cursor = x + widthOf(name, size) + 8;
  if (input.tag) {
    const w = tagW;
    out.push(group(`rotation-tag-${side}`, [
      { kind: 'rect', x: cursor, y, width: w, height: 24, radius: 6, fill: side === 'A' ? c.own : '#FFFFFF', stroke: side === 'A' ? c.own : c.opponent, strokeWidth: 2, ...(side === 'B' ? { dash: [4, 2] as const } : {}) },
      text(cursor + w / 2, y + 17, input.tag, 15, c, { bold: true, fill: side === 'A' ? '#FFFFFF' : c.line }),
    ], { 'data-rotation-tag': side }));
    cursor += w;
  }
  if (input.action) out.push(text(x, y + 34, fit(input.action, span, 11), 11, c, { anchor: 'start', fill: c.muted, attrs: { 'data-team-action': side } }));
  return out;
}

export function buildCourtScene(options: CourtOptions): Scene {
  const c: Colors = { ...DEFAULTS, ...options.colors };
  const { orientation } = options;
  const { width, height } = courtSize(orientation);
  const vertical = orientation === 'vertical';
  const nodes: Node[] = [];
  const pairs = options.b ? options.pairs ?? [] : [];

  nodes.push({ kind: 'rect', x: 0, y: 0, width, height, fill: '#FFFFFF', attrs: { 'data-paper': 'true' } });
  const courtTop = HEADER + SERVICE;
  const netY = courtTop + COURT_HALF;
  const netX = SERVICE + COURT_HALF;
  const third = COURT_HALF / 3;
  const court: Node[] = [];
  if (vertical) {
    court.push({ kind: 'rect', x: LEFT, y: courtTop, width: COURT_W, height: 2 * COURT_HALF, fill: c.court, stroke: c.line, strokeWidth: 1.5, attrs: { 'data-court': 'true' } });
    for (const y of [netY - third, netY + third]) court.push({ kind: 'line', x1: LEFT, y1: y, x2: LEFT + COURT_W, y2: y, stroke: c.line, strokeWidth: 1, dash: [4, 3] });
    court.push({ kind: 'rect', x: LEFT, y: courtTop, width: COURT_W, height: COURT_HALF, stroke: c.opponent, strokeWidth: 3.5, dash: [9, 5], attrs: { 'data-team-contour': 'B' } });
    court.push({ kind: 'rect', x: LEFT, y: netY, width: COURT_W, height: COURT_HALF, stroke: c.own, strokeWidth: 3.5, attrs: { 'data-team-contour': 'A' } });
    court.push({ kind: 'line', x1: LEFT - 8, y1: netY, x2: LEFT + COURT_W + 8, y2: netY, stroke: c.line, strokeWidth: 4, attrs: { 'data-net': 'true' } });
  } else {
    court.push({ kind: 'rect', x: SERVICE, y: HEADER, width: 2 * COURT_HALF, height: COURT_W, fill: c.court, stroke: c.line, strokeWidth: 1.5, attrs: { 'data-court': 'true' } });
    for (const x of [netX - third, netX + third]) court.push({ kind: 'line', x1: x, y1: HEADER, x2: x, y2: HEADER + COURT_W, stroke: c.line, strokeWidth: 1, dash: [4, 3] });
    court.push({ kind: 'rect', x: SERVICE, y: HEADER, width: COURT_HALF, height: COURT_W, stroke: c.own, strokeWidth: 3.5, attrs: { 'data-team-contour': 'A' } });
    court.push({ kind: 'rect', x: netX, y: HEADER, width: COURT_HALF, height: COURT_W, stroke: c.opponent, strokeWidth: 3.5, dash: [9, 5], attrs: { 'data-team-contour': 'B' } });
    court.push({ kind: 'line', x1: netX, y1: HEADER - 8, x2: netX, y2: HEADER + COURT_W + 8, stroke: c.line, strokeWidth: 4, attrs: { 'data-net': 'true' } });
  }
  nodes.push(group('court', court));

  // Without tags the two teams still keep their rings and halos (up to DOT_R + 6) off each other across the net.
  const clearance = pairs.length > 0 ? (vertical ? 17 : 26) : 8;
  const sides: ReadonlyArray<readonly [Side, CourtSideInput | null | undefined]> = [['B', options.b], ['A', options.a]];
  const placed: Placed[] = [];
  for (const [side, input] of sides) {
    if (!input) continue;
    nodes.push(group(`header-${side}`, headerNodes(orientation, side, input, c)));
    for (const tk of input.tokens) {
      const p = tk.server
        ? courtPoint(orientation, side, { x: NET_X[2], y: SERVER_Y })
        : clampPoint(orientation, side, courtPoint(orientation, side, tk.spot), clearance);
      placed.push({ side, tk, p });
    }
  }
  separate(orientation, placed, clearance);
  const tagBoxes: Box[] = pairs.map((pr) => {
    const q = courtPoint(orientation, 'A', { x: NET_X[pr.netA], y: 0 });
    return vertical ? { x0: q.x - 14, y0: q.y - 15, x1: q.x + 14, y1: q.y + 15 } : { x0: q.x - 24, y0: q.y - 14, x1: q.x + 24, y1: q.y + 14 };
  });
  const captionAt = placeCaptions(orientation, placed, tagBoxes, width, height);
  for (const [side, input] of sides) {
    if (!input) continue;
    nodes.push(group(`team-${side}`, placed.filter((q) => q.side === side).map((q) => tokenNode(orientation, side, q.tk, q.p, c, captionAt.get(q) ?? null)), { 'data-team': side }));
  }

  if (pairs.length > 0) {
    const tags: Node[] = [];
    for (const pr of pairs) {
      const ax = courtPoint(orientation, 'A', { x: NET_X[pr.netA], y: 0 });
      const cx = ax.x; const cy = ax.y;
      const kids: Node[] = [];
      if (vertical) {
        kids.push({ kind: 'rect', x: cx - 14, y: cy - 15, width: 28, height: 30, radius: 5, fill: '#FFFFFF', stroke: c.accent, strokeWidth: 2 });
        kids.push({ kind: 'line', x1: cx - 14, y1: cy, x2: cx + 14, y2: cy, stroke: c.line, strokeWidth: 1.5 });
        kids.push(text(cx, cy - 4, fit(pr.b, 24, 11), 11, c, { bold: true, attrs: { 'data-pair-tag': 'B' } }));
        kids.push(text(cx, cy + 11.5, fit(pr.a, 24, 11), 11, c, { bold: true, attrs: { 'data-pair-tag': 'A' } }));
      } else {
        kids.push({ kind: 'rect', x: cx - 24, y: cy - 14, width: 48, height: 28, radius: 5, fill: '#FFFFFF', stroke: c.accent, strokeWidth: 2 });
        kids.push({ kind: 'line', x1: cx, y1: cy - 14, x2: cx, y2: cy + 14, stroke: c.line, strokeWidth: 1.5 });
        kids.push(text(cx - 12, cy + 4, fit(pr.a, 20, 11), 11, c, { bold: true, attrs: { 'data-pair-tag': 'A' } }));
        kids.push(text(cx + 12, cy + 4, fit(pr.b, 20, 11), 11, c, { bold: true, attrs: { 'data-pair-tag': 'B' } }));
      }
      tags.push(group(`pair-${pr.netA}-${pr.netB}`, kids, { 'data-pair': `A${pr.netA}:B${pr.netB}` }));
    }
    nodes.push(group('net-pairs', tags));
  }

  return { width, height, children: nodes, title: options.title ?? 'Court', ...(options.description ? { description: options.description } : {}) };
}
