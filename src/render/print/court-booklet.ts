// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Bench booklet: A5 pages (148 x 210 mm), one phase of the wheel on each page with its two courts one above the other,
// a cover with the wheel, a page of keys and a page of notes. "impose" puts the pages on A4 landscape sheets in the order
// of a saddle-stitched booklet: print double sided (flip on the short edge), fold the stack in half and staple the fold.
// The courts are the Scenes of the court renderer, only placed here.

import type { Node, Scene } from '../scene';
import { placeNode } from './court-sheets';
import type { SheetRow } from './court-sheets';
import { coverBlock, pageFooter, pageHeader } from './brand';
import type { BrandStrings } from './brand';

export const A5 = { width: 148, height: 210 } as const;
const MARGIN = 9;

export interface BookletOptions {
  heading: string;
  /** The wheel Scene of the starting phase (the cover), the keys (lines of text) and the title of the notes page. */
  wheel?: Scene;
  cover?: { subtitle: string; lines: readonly string[] };
  keysTitle: string;
  keys: readonly string[];
  notesTitle: string;
  pageOf: (page: number, pages: number) => string;
  /** Header, footer and the cover with the logo. Without it the booklet is as before. */
  brand?: BrandStrings;
  ink?: string;
  muted?: string;
  rule?: string;
}

const text = (x: number, y: number, value: string, size: number, fill: string, extra: { bold?: boolean; anchor?: 'start' | 'middle' | 'end' } = {}): Node => ({ kind: 'text', x, y, text: value, size, fill, ...extra });
const page = (children: Node[]): Scene => ({ width: A5.width, height: A5.height, children: [{ kind: 'rect', x: 0, y: 0, width: A5.width, height: A5.height, fill: '#FFFFFF' }, ...children] });

/** Greedy line breaking by an average character width (the PDF font is Helvetica, the SVG one is sans-serif). */
export function wrapText(value: string, size: number, maxWidth: number): string[] {
  const perLine = Math.max(8, Math.floor(maxWidth / (size * 0.5)));
  const lines: string[] = [];
  let cur = '';
  for (const word of value.split(/\s+/)) {
    if (cur && (cur + ' ' + word).length > perLine) { lines.push(cur); cur = word; } else cur = cur ? cur + ' ' + word : word;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** The pages of the booklet in reading order, padded with blank pages to a multiple of 4. */
export function buildBookletPages(rows: readonly SheetRow[], o: BookletOptions): Scene[] {
  const ink = o.ink ?? '#19242c';
  const muted = o.muted ?? '#4b5a65';
  const rule = o.rule ?? '#9aa6ae';
  const pages: Scene[] = [];
  // Cover: the logo large in the middle, the address and the sentence of the idea.
  if (o.brand) pages.push(page(coverBlock(A5.width, o.brand, 62, ink, muted)));
  // The start: heading, wheel, what the start is.
  const cover: Node[] = [text(A5.width / 2, 24, o.heading, 8, ink, { bold: true, anchor: 'middle' })];
  if (o.cover) cover.push(text(A5.width / 2, 33, o.cover.subtitle, 4, muted, { anchor: 'middle' }));
  if (o.wheel) {
    const k = (A5.width - 2 * MARGIN) / o.wheel.width;
    cover.push(...o.wheel.children.map((n) => placeNode(n, k, MARGIN, 48)));
  }
  (o.cover?.lines ?? []).forEach((l, i) => cover.push(text(A5.width / 2, 48 + (o.wheel ? o.wheel.height * ((A5.width - 2 * MARGIN) / o.wheel.width) : 0) + 12 + i * 5.5, l, 3.6, ink, { anchor: 'middle' })));
  pages.push(page(cover));
  // Keys.
  const keys: Node[] = [text(MARGIN, 20, o.keysTitle, 6, ink, { bold: true })];
  let y = 32;
  for (const k of o.keys) for (const line of wrapText(k, 3.5, A5.width - 2 * MARGIN)) { keys.push(text(MARGIN, y, line, 3.5, ink)); y += 5.4; if (line === wrapText(k, 3.5, A5.width - 2 * MARGIN).at(-1)) y += 2.4; }
  pages.push(page(keys));
  // Phases: title (two lines at most), then the two courts one above the other.
  for (const row of rows) {
    const children: Node[] = [];
    const lines = wrapText(row.title, 4.3, A5.width - 2 * MARGIN).slice(0, 2);
    lines.forEach((l, i) => children.push(text(MARGIN, 15 + i * 6.4, l, 4.3, ink, { bold: true })));
    const top = 15 + lines.length * 6.4 + 2;
    const avail = (A5.height - top - 14) / row.courts.length;
    row.courts.forEach((court, i) => {
      const k = Math.min((A5.width - 2 * MARGIN) / court.scene.width, (avail - 7) / court.scene.height);
      const y0 = top + i * avail;
      children.push(text(MARGIN, y0 + 3.6, court.caption, 3.4, muted, { bold: true }));
      children.push({ kind: 'line', x1: MARGIN, y1: y0 + 5, x2: A5.width - MARGIN, y2: y0 + 5, stroke: rule, strokeWidth: 0.15 });
      children.push(...court.scene.children.map((n) => placeNode(n, k, MARGIN + (A5.width - 2 * MARGIN - court.scene.width * k) / 2, y0 + 6.5)));
    });
    pages.push(page(children));
  }
  // Notes, ruled.
  const notes: Node[] = [text(MARGIN, 20, o.notesTitle, 6, ink, { bold: true })];
  for (let y2 = 32; y2 < A5.height - (o.brand ? 17 : 12); y2 += 8) notes.push({ kind: 'line', x1: MARGIN, y1: y2, x2: A5.width - MARGIN, y2, stroke: rule, strokeWidth: 0.15 });
  pages.push(page(notes));
  while (pages.length % 4 !== 0) pages.push(page([]));
  // Page counter on the content pages (not on the cover), the header on all but the cover, the footer on all that are not blank.
  const brand = o.brand;
  return pages.map((p, i) => {
    if (p.children.length === 1) return p;
    const extra: Node[] = [];
    if (brand && i > 0) extra.push(pageHeader(A5.width, brand, muted));
    if (brand) extra.push(...pageFooter(A5.width, A5.height, brand, MARGIN, 18, muted, rule));
    if (i > 0) extra.push(text(A5.width - MARGIN, A5.height - (brand ? 3.4 : 6), o.pageOf(i + 1, pages.length), 3, muted, { anchor: 'end' }));
    return { ...p, children: [...p.children, ...extra] };
  });
}

/** Imposition: [last, first], [second, second last], ... on A4 landscape sheets (front and back alternate). */
export function imposeBooklet(pages: readonly Scene[]): Scene[] {
  if (pages.length % 4 !== 0) throw new Error('A booklet needs a multiple of 4 pages');
  const sheet = (left: Scene, right: Scene): Scene => ({
    width: 2 * A5.width, height: A5.height,
    children: [
      { kind: 'group', name: 'Left page', children: left.children },
      { kind: 'group', name: 'Right page', children: right.children.map((n) => placeNode(n, 1, A5.width, 0)) },
      { kind: 'line', x1: A5.width, y1: 0, x2: A5.width, y2: 3, stroke: '#9aa6ae', strokeWidth: 0.2 },
      { kind: 'line', x1: A5.width, y1: A5.height - 3, x2: A5.width, y2: A5.height, stroke: '#9aa6ae', strokeWidth: 0.2 },
    ],
  });
  const n = pages.length;
  const out: Scene[] = [];
  for (let i = 0; i < n / 2; i += 2) {
    out.push(sheet(pages[n - 1 - i]!, pages[i]!));       // front: last | first
    out.push(sheet(pages[i + 1]!, pages[n - 2 - i]!));   // back: second | second last
  }
  return out;
}
