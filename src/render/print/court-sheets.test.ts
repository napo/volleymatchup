// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import type { Node, Scene } from '../scene';
import { SHEET, buildCourtSheets, placeNode } from './court-sheets';

const court: Scene = { width: 628, height: 324, children: [{ kind: 'circle', cx: 100, cy: 50, r: 15, strokeWidth: 2, stroke: '#000', dash: [5, 3] }, { kind: 'text', x: 10, y: 20, text: '7', size: 10 }] };
const rows = Array.from({ length: 12 }, (_, i) => ({ title: `${i + 1}. phase`, courts: [{ caption: 'a', scene: court }, { caption: 'b', scene: court }] }));
const opts = { heading: 'H', pageOf: (p: number, n: number) => `${p}/${n}` };

describe('court sheets', () => {
  it('scales and moves every length of a node, keeping the structure', () => {
    const [circle, text] = court.children.map((n) => placeNode(n, 0.1, 5, 7)) as [Extract<Node, { kind: 'circle' }>, Extract<Node, { kind: 'text' }>];
    expect([circle.cx, circle.cy, circle.r, circle.strokeWidth]).toEqual([15, 12, 1.5, 0.2]);
    expect(circle.dash?.map((d) => Math.round(d * 100) / 100)).toEqual([0.5, 0.3]);
    expect([text.x, text.y, text.size, text.text]).toEqual([6, 9, 1, '7']);
  });

  it('puts 12 phases on 3 A4 pages, four rows each, with the title of every phase', () => {
    const pages = buildCourtSheets(rows, opts);
    expect(pages).toHaveLength(3);
    const texts = (s: Scene) => s.children.filter((n): n is Extract<Node, { kind: 'text' }> => n.kind === 'text').map((n) => n.text);
    expect(pages.flatMap(texts).filter((t) => /^\d+\. phase$/.test(t))).toHaveLength(12);
    expect(texts(pages[2]!)).toContain('3/3');
    for (const p of pages) { expect(p.width).toBe(SHEET.width); expect(p.height).toBe(SHEET.height); }
  });

  it('keeps every drawing inside the page', () => {
    for (const page of buildCourtSheets(rows, opts)) {
      const walk = (n: Node): void => {
        if (n.kind === 'group') n.children.forEach(walk);
        if (n.kind === 'circle') { expect(n.cx - n.r).toBeGreaterThanOrEqual(0); expect(n.cx + n.r).toBeLessThanOrEqual(SHEET.width); expect(n.cy + n.r).toBeLessThanOrEqual(SHEET.height); }
      };
      page.children.forEach(walk);
    }
  });
});
