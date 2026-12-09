// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Sheets of courts for the bench: A4 portrait pages, one row for each phase of the wheel. A row has the title
// of the phase on top and the courts of that phase side by side (for example serve and reception on the left,
// attack and defence on the right). The courts are the Scenes drawn by the court renderer, scaled to the
// column: this file only places them (no second drawing of the court).

import { transformPath } from '../scene';
import type { Node, Scene } from '../scene';
import { FOOTER_HEIGHT, pageFooter, pageHeader } from './brand';
import type { BrandStrings } from './brand';

export const SHEET = { width: 210, height: 297 } as const;
export const SHEET_LANDSCAPE = { width: 297, height: 210 } as const;

/** A copy of a node with every length multiplied by k and moved by (dx, dy). Colours and structure are kept. */
export function placeNode(node: Node, k: number, dx: number, dy: number): Node {
  const dash = (n: { dash?: readonly [number, number] }) => (n.dash ? { dash: [n.dash[0] * k, n.dash[1] * k] as const } : {});
  const sw = (n: { strokeWidth?: number }) => (n.strokeWidth !== undefined ? { strokeWidth: n.strokeWidth * k } : {});
  switch (node.kind) {
    case 'group': return { ...node, children: node.children.map((c) => placeNode(c, k, dx, dy)) };
    case 'poly': return { ...node, points: node.points.map(([x, y]) => [x * k + dx, y * k + dy] as const), ...sw(node), ...dash(node) };
    case 'path': return { ...node, d: transformPath(node.d, k, k, dx, dy), ...sw(node), ...dash(node) };
    case 'line': return { ...node, x1: node.x1 * k + dx, y1: node.y1 * k + dy, x2: node.x2 * k + dx, y2: node.y2 * k + dy, ...sw(node), ...dash(node) };
    case 'circle': return { ...node, cx: node.cx * k + dx, cy: node.cy * k + dy, r: node.r * k, ...sw(node), ...dash(node) };
    case 'rect': return { ...node, x: node.x * k + dx, y: node.y * k + dy, width: node.width * k, height: node.height * k, ...(node.radius !== undefined ? { radius: node.radius * k } : {}), ...sw(node), ...dash(node) };
    case 'text': return { ...node, x: node.x * k + dx, y: node.y * k + dy, size: node.size * k };
  }
}

export interface SheetCourt { caption: string; scene: Scene }
export interface SheetRow { title: string; subtitle?: string; courts: readonly SheetCourt[] }
export interface SheetOptions {
  /** Title and note at the top of every page, and the page counter ("Page 1 of 3"). */
  heading: string;
  note?: string;
  pageOf: (page: number, pages: number) => string;
  rowsPerPage?: number;
  /** Header and footer of every page (the credit of the idea, where the file comes from). */
  brand?: BrandStrings;
  /** Page size in mm (default A4 portrait). */
  page?: { readonly width: number; readonly height: number };
  ink?: string;
  muted?: string;
  rule?: string;
}

const MARGIN = 8;

export function buildCourtSheets(rows: readonly SheetRow[], options: SheetOptions): Scene[] {
  const perPage = options.rowsPerPage ?? 4;
  const size = options.page ?? SHEET;
  const ink = options.ink ?? '#19242c';
  const muted = options.muted ?? '#4b5a65';
  const rule = options.rule ?? '#9aa6ae';
  const pages = Math.max(1, Math.ceil(rows.length / perPage));
  const top = 17;
  const rowHeight = (size.height - top - (options.brand ? FOOTER_HEIGHT : MARGIN)) / perPage;
  const scenes: Scene[] = [];
  for (let page = 0; page < pages; page += 1) {
    const children: Node[] = [
      { kind: 'rect', x: 0, y: 0, width: size.width, height: size.height, fill: '#FFFFFF' },
      { kind: 'text', x: MARGIN, y: 10, text: options.heading, size: 5, bold: true, fill: ink },
      { kind: 'text', x: size.width - MARGIN, y: 10, text: options.pageOf(page + 1, pages), size: 3.2, anchor: 'end', fill: muted },
      ...(options.note ? [{ kind: 'text' as const, x: MARGIN, y: 14.2, text: options.note, size: 2.8, fill: muted }] : []),
      ...(options.brand ? [pageHeader(size.width, options.brand, muted), ...pageFooter(size.width, size.height, options.brand, MARGIN, 4, muted, rule)] : []),
    ];
    rows.slice(page * perPage, (page + 1) * perPage).forEach((row, i) => {
      const y0 = top + i * rowHeight;
      children.push({ kind: 'line', x1: MARGIN, y1: y0, x2: size.width - MARGIN, y2: y0, stroke: rule, strokeWidth: 0.2 });
      children.push({ kind: 'text', x: MARGIN, y: y0 + 5.2, text: row.title, size: 4, bold: true, fill: ink });
      const colW = (size.width - 2 * MARGIN - (row.courts.length - 1) * 4) / Math.max(1, row.courts.length);
      const avail = rowHeight - 14;
      row.courts.forEach((court, c) => {
        const k = Math.min(colW / court.scene.width, avail / court.scene.height);
        const x = MARGIN + c * (colW + 4) + (colW - court.scene.width * k) / 2;
        children.push({ kind: 'text', x: MARGIN + c * (colW + 4), y: y0 + 9.6, text: court.caption, size: 2.9, fill: muted });
        children.push(...court.scene.children.map((n) => placeNode(n, k, x, y0 + 11)));
      });
    });
    scenes.push({ width: size.width, height: size.height, children, title: options.heading });
  }
  return scenes;
}
