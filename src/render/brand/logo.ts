// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The MatchUp logo as vector primitives of the scene (so it is in the SVG and in the PDF, never a picture). The drawing is
// read from public/logo.svg by `logoNodesFromSvg`; `logo-data.ts` is its output, written by `npm run logo:gen` and checked
// against the logo by a test, so the two cannot drift apart.

import { placeNode } from '../print/court-sheets';
import { group, round, transformPath } from '../scene';
import type { Node } from '../scene';

/** Size of the drawing of the logo (the viewBox of logo.svg), in its own units. */
export const LOGO_VIEWBOX = { width: 506, height: 172 } as const;

interface Matrix { sx: number; sy: number; dx: number; dy: number }
interface Inherited { fill?: string; stroke?: string; strokeWidth?: number; opacity?: number; round?: boolean }

const IDENTITY: Matrix = { sx: 1, sy: 1, dx: 0, dy: 0 };
const attr = (tag: string, name: string): string | undefined => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1];

/** translate() and scale() only, applied left to right as in SVG. */
function parseTransform(value: string | undefined): Matrix {
  let m = IDENTITY;
  for (const [, fn, args] of (value ?? '').matchAll(/(translate|scale)\(([^)]*)\)/g)) {
    const n = args!.trim().split(/[\s,]+/).map(Number);
    const t: Matrix = fn === 'translate' ? { sx: 1, sy: 1, dx: n[0]!, dy: n[1] ?? 0 } : { sx: n[0]!, sy: n[1] ?? n[0]!, dx: 0, dy: 0 };
    m = { sx: m.sx * t.sx, sy: m.sy * t.sy, dx: m.sx * t.dx + m.dx, dy: m.sy * t.dy + m.dy };
  }
  return m;
}
const compose = (outer: Matrix, inner: Matrix): Matrix => ({ sx: outer.sx * inner.sx, sy: outer.sy * inner.sy, dx: outer.sx * inner.dx + outer.dx, dy: outer.sy * inner.dy + outer.dy });

const hex = (n: number): string => Math.round(n).toString(16).padStart(2, '0').toUpperCase();
/** A colour drawn with an opacity over a known background, as one solid colour (the scene has no stroke opacity). */
function blend(fg: string, bg: string, alpha: number): string {
  const c = (h: string, i: number): number => Number.parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `#${[0, 1, 2].map((i) => hex(c(fg, i) * alpha + c(bg, i) * (1 - alpha))).join('')}`;
}
const TEAL = '#087F76';

/** The primitives of logo.svg in the units of its viewBox. Only the structure of our own logo file is read: g, polygon, polyline, path, circle. */
export function logoNodesFromSvg(svg: string): Node[] {
  const nodes: Node[] = [];
  const stack: Array<{ m: Matrix; style: Inherited }> = [{ m: IDENTITY, style: {} }];
  const point = (m: Matrix, x: number, y: number): [number, number] => [round(x * m.sx + m.dx), round(y * m.sy + m.dy)];
  for (const [, closing, name, body, selfClosing] of svg.matchAll(/<(\/?)(g|polygon|polyline|path|circle)\b([^>]*?)(\/?)>/g)) {
    if (closing) { stack.pop(); continue; }
    const top = stack[stack.length - 1]!;
    const tag = body ?? '';
    const m = compose(top.m, parseTransform(attr(tag, 'transform')));
    const style: Inherited = { ...top.style };
    const fill = attr(tag, 'fill'); if (fill) style.fill = fill === 'none' ? undefined : fill; else if (fill === undefined) { /* inherited */ }
    if (fill === 'none') delete style.fill;
    const stroke = attr(tag, 'stroke'); if (stroke) style.stroke = stroke;
    const sw = attr(tag, 'stroke-width'); if (sw) style.strokeWidth = Number(sw);
    const op = attr(tag, 'opacity'); if (op) style.opacity = Number(op);
    if (attr(tag, 'stroke-linecap') === 'round') style.round = true;
    if (name === 'g') { if (!selfClosing) stack.push({ m, style }); continue; }
    const strokeColor = style.stroke && style.opacity !== undefined && style.opacity < 1 ? blend(style.stroke, TEAL, style.opacity) : style.stroke;
    const width = style.strokeWidth !== undefined ? round(style.strokeWidth * Math.abs(m.sx)) : undefined;
    const paint = { ...(style.fill ? { fill: style.fill } : {}), ...(strokeColor ? { stroke: strokeColor } : {}), ...(width !== undefined ? { strokeWidth: width } : {}) };
    if (name === 'polygon' || name === 'polyline') {
      const pts = (attr(tag, 'points') ?? '').trim().split(/\s+/).map((p) => p.split(',').map(Number) as [number, number]).map(([x, y]) => point(m, x, y));
      nodes.push({ kind: 'poly', points: pts, ...(name === 'polyline' ? { closed: false } : {}), ...paint });
      // Round caps and joins: the scene has none, so a disc of the stroke colour at every vertex gives the same look.
      if (name === 'polyline' && style.round && strokeColor && width) for (const [x, y] of pts) nodes.push({ kind: 'circle', cx: x, cy: y, r: round(width / 2), fill: strokeColor });
    } else if (name === 'circle') {
      const [cx, cy] = point(m, Number(attr(tag, 'cx')), Number(attr(tag, 'cy')));
      nodes.push({ kind: 'circle', cx, cy, r: round(Number(attr(tag, 'r')) * Math.abs(m.sx)), ...paint });
    } else {
      const d = attr(tag, 'd') ?? '';
      if (style.fill) nodes.push({ kind: 'path', d: transformPath(d, m.sx, m.sy, m.dx, m.dy), ...paint });
      else {
        // A stroked line made of M and L: drawn as an open polygon.
        const nums = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
        const pts: Array<[number, number]> = [];
        for (let i = 0; i + 1 < nums.length; i += 2) pts.push(point(m, nums[i]!, nums[i + 1]!));
        nodes.push({ kind: 'poly', points: pts, closed: false, ...paint });
        if (style.round && strokeColor && width) for (const [x, y] of [pts[0]!, pts[pts.length - 1]!]) nodes.push({ kind: 'circle', cx: x, cy: y, r: round(width / 2), fill: strokeColor });
      }
    }
  }
  return nodes;
}

/** The logo as one group, placed with its top-left corner at (x, y) and `width` wide (the height follows). */
export function logoGroup(data: readonly Node[], x: number, y: number, width: number): Node {
  const k = width / LOGO_VIEWBOX.width;
  const place = (n: Node): Node => placeNode(n, k, x, y);
  return group('MatchUp logo', data.map(place));
}
