// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import type { Node, Scene } from '../scene';
import { A5, buildBookletPages, imposeBooklet, wrapText } from './court-booklet';
import type { SheetRow } from './court-sheets';

const court: Scene = { width: 628, height: 324, children: [{ kind: 'circle', cx: 100, cy: 50, r: 15, fill: '#fff' }] };
const rows: SheetRow[] = Array.from({ length: 12 }, (_, i) => ({ title: `${i + 1}. phase`, courts: [{ caption: 'a', scene: court }, { caption: 'b', scene: court }] }));
const opts = { heading: 'H', keysTitle: 'Keys', keys: ['one', 'two'], notesTitle: 'Notes', pageOf: (p: number, n: number) => `${p}/${n}` };
const tag = (n: number): Scene => ({ width: A5.width, height: A5.height, children: [{ kind: 'text', x: 1, y: 1, text: `P${n}`, size: 3 }] });
const label = (s: Scene): string => {
  const find = (nodes: Node[]): string[] => nodes.flatMap((n) => (n.kind === 'group' ? find(n.children) : n.kind === 'text' && /^P\d+$/.test(n.text) ? [n.text] : []));
  return find(s.children).join('');
};

describe('booklet', () => {
  it('has cover, keys, the 12 phases and notes, padded to a multiple of 4 (16 pages)', () => {
    const pages = buildBookletPages(rows, opts);
    expect(pages).toHaveLength(16);
    for (const p of pages) { expect(p.width).toBe(148); expect(p.height).toBe(210); }
    const texts = (s: Scene) => s.children.filter((n): n is Extract<Node, { kind: 'text' }> => n.kind === 'text').map((n) => n.text);
    expect(pages.flatMap(texts).filter((t) => /^\d+\. phase$/.test(t))).toHaveLength(12);
    expect(texts(pages[1]!)).toContain('Keys');
    expect(texts(pages[14]!)).toContain('Notes');
  });

  it('imposes the pages as a saddle-stitched booklet: last|first, second|second last, ...', () => {
    const sheets = imposeBooklet(Array.from({ length: 16 }, (_, i) => tag(i + 1)));
    expect(sheets).toHaveLength(8);
    const order = sheets.map((s) => (s.children.filter((n) => n.kind === 'group') as Extract<Node, { kind: 'group' }>[]).map((g) => label({ ...s, children: g.children })).join('|'));
    expect(order).toEqual(['P16|P1', 'P2|P15', 'P14|P3', 'P4|P13', 'P12|P5', 'P6|P11', 'P10|P7', 'P8|P9']);
    for (const s of sheets) { expect(s.width).toBe(296); expect(s.height).toBe(210); }
  });

  it('refuses a page count that cannot be folded', () => {
    expect(() => imposeBooklet([tag(1), tag(2), tag(3)])).toThrow();
  });

  it('breaks lines without losing words', () => {
    const lines = wrapText('uno due tre quattro cinque sei sette otto nove dieci', 4, 40);
    expect(lines.join(' ')).toBe('uno due tre quattro cinque sei sette otto nove dieci');
    expect(lines.length).toBeGreaterThan(1);
  });
});
