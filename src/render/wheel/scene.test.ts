// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { sceneToSvg } from '../svg';
import { contrast, over } from './color-check';
import { hexRadiusAt } from './geometry';
import { PALETTES } from './palette';
import { INNER_RADIUS, OUTER_RADIUS, WHEEL_SCENE_SIZE, boldWidth, buildWheelScene } from './scene';

const base = { start: { ra0: 1, rb0: 1, aServesFirst: true } as never, structureLabel: () => 'ATT2', rolesLabel: () => 'x y' };
const sizes = (svg: string): number[] => [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));

describe('wheel scene, compact', () => {
  it('draws larger labels and no front-row roles line on small screens', () => {
    const normal = sceneToSvg(buildWheelScene(base), { physicalSize: false });
    const compact = sceneToSvg(buildWheelScene({ ...base, compact: true }), { physicalSize: false });
    expect(Math.max(...sizes(compact))).toBeGreaterThan(Math.max(...sizes(normal)));
    expect(normal).toContain('data-front-roles');
    expect(compact).not.toContain('data-front-roles');
  });
});

describe('phase numbers', () => {
  it('writes the 12 numbers outside the outer hexagon and inside the drawing, on the phone and on the desktop', () => {
    for (const compact of [false, true]) {
      for (const start of [{ ra0: 0, rb0: 0, aServesFirst: true }, { ra0: 3, rb0: 5, aServesFirst: false }]) {
        const svg = sceneToSvg(buildWheelScene({ ...base, start: start as never, phaseNumbers: true, compact }), { physicalSize: false });
        const texts = [...svg.matchAll(/<text[^>]*>/g)].map((m) => m[0]).filter((tag) => tag.includes('data-phase='));
        expect(texts).toHaveLength(12);
        for (const tag of texts) {
          const num = (name: string): number => Number(new RegExp(` ${name}="([\\d.-]+)"`).exec(tag)![1]);
          const [x, y, size] = [num('x'), num('y'), num('font-size')];
          // the box of two digits around the middle of the text (y is the baseline)
          const [halfW, halfH, midY] = [size * 0.6, size * 0.36, y - size * 0.35];
          expect(x - halfW).toBeGreaterThanOrEqual(0);
          expect(x + halfW).toBeLessThanOrEqual(WHEEL_SCENE_SIZE.width);
          expect(midY - halfH).toBeGreaterThanOrEqual(0);
          expect(midY + halfH).toBeLessThanOrEqual(WHEEL_SCENE_SIZE.height);
          const [dx, dy] = [x - WHEEL_SCENE_SIZE.width / 2, midY - WHEEL_SCENE_SIZE.height / 2];
          const degrees = (Math.atan2(dx, -dy) * 180) / Math.PI;
          // clear of the edge of the hexagon by at least half the height of the text
          expect(Math.hypot(dx, dy)).toBeGreaterThan(hexRadiusAt(degrees, OUTER_RADIUS) + halfH);
        }
      }
    }
  });
});

describe('phases read from the data', () => {
  it('keeps the percentages and the marks inside the drawing and off the hexagon, on the phone and on the desktop, from every start', () => {
    const edges = Array.from({ length: 12 }, (_, i) => ({ tone: (['strongAdvantage', 'even', 'strongDisadvantage'] as const)[i % 3]!, lowData: false, pct: 40 + i * 4 }));
    const marks = Array.from({ length: 12 }, () => ({ want: 2, avoid: 3 }));
    for (const compact of [false, true]) for (const ra0 of [0, 1, 2, 3, 4, 5]) for (const extra of [{ edges }, { marks }]) {
      const scene = buildWheelScene({ start: { ra0, rb0: 2, aServesFirst: ra0 % 2 === 0 } as never, structureLabel: () => '', phaseNumbers: true, compact, codeOnly: compact, ...extra });
      const svg = sceneToSvg(scene, { physicalSize: false });
      const texts = [...svg.matchAll(/<text([^>]*)>([^<]*)</g)].filter((m) => m[1]!.includes('data-phase='));
      expect(texts.map((m) => m[2]).join(' ')).toContain('edges' in extra ? '84%' : '!3');
      for (const [, tag, text] of texts) {
        const num = (name: string): number => Number(new RegExp(` ${name}="([\\d.-]+)"`).exec(tag!)![1]);
        const [x, y, size] = [num('x'), num('y'), num('font-size')];
        const w = boldWidth(text!) * size;
        const left = tag!.includes('"start"') ? x : tag!.includes('"end"') ? x - w : x - w / 2;
        expect(left).toBeGreaterThanOrEqual(0);
        expect(left + w).toBeLessThanOrEqual(WHEEL_SCENE_SIZE.width);
        expect(y - size * 0.72).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(WHEEL_SCENE_SIZE.height);
        for (const px of [left, left + w]) for (const py of [y, y - size * 0.72]) {
          const [dx, dy] = [px - WHEEL_SCENE_SIZE.width / 2, py - WHEEL_SCENE_SIZE.height / 2];
          expect(Math.hypot(dx, dy)).toBeGreaterThan(hexRadiusAt((Math.atan2(dx, -dy) * 180) / Math.PI, OUTER_RADIUS) - 0.5);
        }
      }
    }
  });
  it('tints each phase and writes its sign next to the number, dashed when the data are few', () => {
    const edges = Array.from({ length: 12 }, (_, i) => ({ tone: (['advantage', 'even', 'disadvantage'] as const)[i % 3]!, lowData: i === 0 }));
    const scene = buildWheelScene({ start: { ra0: 0, rb0: 0, aServesFirst: true }, structureLabel: () => '', phaseNumbers: true, edges });
    const flat = JSON.stringify(scene);
    expect((flat.match(/"data-edge":"advantage"/g) ?? []).length).toBe(4);
    expect((flat.match(/"data-edge-sign":"disadvantage"/g) ?? []).length).toBe(4);
    expect(flat).toContain('"text":"1+"');
    expect(flat).toContain('"text":"3-"');
    expect((flat.match(/"data-low-data":"true"/g) ?? []).length).toBe(1);
  });

  it('keeps phase 1 in view over the estimate, with a thick outline drawn last of the shapes', () => {
    const edges = Array.from({ length: 12 }, () => ({ tone: 'even' as const, lowData: false }));
    const scene = buildWheelScene({ start: { ra0: 2, rb0: 4, aServesFirst: false }, structureLabel: () => '', phaseNumbers: true, edges });
    const flat = JSON.stringify(scene);
    expect((flat.match(/"data-mark":"start-phase"/g) ?? []).length).toBe(1);
    expect(flat.indexOf('"data-mark":"start-phase"')).toBeGreaterThan(flat.lastIndexOf('"data-edge":'));
    // without the estimate the wheel is as before
    expect(JSON.stringify(buildWheelScene({ start: { ra0: 2, rb0: 4, aServesFirst: false }, structureLabel: () => '' }))).not.toContain('start-phase');
  });
});

describe('ATT2/ATT3 on the wheel', () => {
  it('follows the system of each team: a 4-2 hexagon shows ATT2 on every slice', () => {
    const scene = JSON.stringify(buildWheelScene({ start: { ra0: 0, rb0: 0, aServesFirst: true }, structureLabel: (s) => s, systemB: '4-2' }));
    const structures = (team: string) => [...scene.matchAll(new RegExp(`"data-team":"${team}"[^}]*"data-structure":"(ATT\\d)"`, 'g'))].map((m) => m[1]);
    expect(structures('B')).toHaveLength(12);
    expect(new Set(structures('B'))).toEqual(new Set(['ATT2']));
    expect(new Set(structures('A'))).toEqual(new Set(['ATT2', 'ATT3']));
    const sixTwo = JSON.stringify(buildWheelScene({ start: { ra0: 0, rb0: 0, aServesFirst: true }, structureLabel: (s) => s, systemA: '6-2' }));
    const inner = [...sixTwo.matchAll(/"data-team":"A"[^}]*"data-structure":"(ATT\d)"/g)].map((m) => m[1]);
    expect(inner).toHaveLength(12);
    expect(new Set(inner)).toEqual(new Set(['ATT3']));
  });
});

describe('labels of the outer hexagon', () => {
  it('keeps the line of the front-row roles inside the hexagon on every slice, on the phone and on the desktop', () => {
    const cx = WHEEL_SCENE_SIZE.width / 2, cy = WHEEL_SCENE_SIZE.height / 2;
    for (const compact of [false, true]) {
      const scene = buildWheelScene({ start: { ra0: 0, rb0: 0, aServesFirst: true } as never, structureLabel: () => 'ATT2', lineLabel: () => 'P C1 S2', compact });
      const outer = scene.children.find((n) => n.kind === 'group' && n.attrs?.['data-wheel-part'] === 'outer');
      if (outer?.kind !== 'group') throw new Error('no outer hexagon');
      let lines = 0;
      for (const slice of outer.children) {
        if (slice.kind !== 'group') continue;
        for (const node of slice.children) {
          if (node.kind !== 'text' || node.text !== 'P C1 S2') continue;
          lines += 1;
          // A bold character is about 0.56 of the size wide (measured in the browser); the letters stand on the baseline, 0.72 of the size high.
          const half = (node.text.length * node.size * 0.56) / 2;
          for (const [x, y] of [[node.x - half, node.y], [node.x + half, node.y], [node.x - half, node.y - node.size * 0.72], [node.x + half, node.y - node.size * 0.72]] as const) {
            const angle = (Math.atan2(x - cx, cy - y) * 180) / Math.PI;
            expect(Math.hypot(x - cx, y - cy)).toBeLessThan(hexRadiusAt(angle, OUTER_RADIUS) - 0.5);
          }
        }
      }
      expect(lines).toBe(12);
    }
  });
});

describe('the phase in evidence', () => {
  const edges = Array.from({ length: 12 }, () => ({ tone: 'strongDisadvantage' as const, lowData: false }));
  it('has its tints under the labels, never over them, with and without the data', () => {
    for (const data of [{}, { edges }]) {
      const scene = buildWheelScene({ start: { ra0: 0, rb0: 0, aServesFirst: true } as never, selectedPhase: 0, structureLabel: () => 'ATT2', ...data });
      const flat = JSON.stringify(scene);
      expect(flat.lastIndexOf('"fillOpacity":0.')).toBeGreaterThan(0);
      for (const hexagon of scene.children) {
        if (hexagon.kind !== 'group' || !hexagon.attrs?.['data-wheel-part']) continue;
        for (const slice of hexagon.children) {
          if (slice.kind !== 'group') { expect(slice.kind === 'poly' && slice.fill).toBeFalsy(); continue; }
          const kinds = slice.children.map((n) => n.kind);
          expect(kinds.lastIndexOf('poly')).toBeLessThan(kinds.indexOf('text'));
        }
      }
    }
  });

  it('keeps its text readable (4.5) on every rotation colour of every palette', () => {
    for (const p of Object.values(PALETTES)) for (const under of [p.receive, ...p.rotation]) {
      const start = over(p.start, under, p.markAlpha.start);
      for (const fill of [start, over(p.selected, under, p.markAlpha.selected), over(p.selected, start, p.markAlpha.selected)]) expect(contrast(p.ink, fill)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('long front-row roles (English)', () => {
  it('stay inside their slice and off the inner hexagon', () => {
    const [cx, cy] = [WHEEL_SCENE_SIZE.width / 2, WHEEL_SCENE_SIZE.height / 2];
    const scene = buildWheelScene({ start: { ra0: 0, rb0: 0, aServesFirst: true } as never, structureLabel: () => '', lineLabel: () => 'OPP MB2 OH1' });
    for (const part of ['outer', 'inner']) {
      const hexagon = scene.children.find((n) => n.kind === 'group' && n.attrs?.['data-wheel-part'] === part);
      if (hexagon?.kind !== 'group') throw new Error(part);
      let lines = 0;
      for (const slice of hexagon.children) {
        if (slice.kind !== 'group') continue;
        const slot = Number(slice.attrs!['data-slot']);
        for (const node of slice.children) {
          if (node.kind !== 'text' || node.text !== 'OPP MB2 OH1') continue;
          lines += 1;
          const half = (node.size * boldWidth(node.text)) / 2;
          for (const x of [node.x - half, node.x + half]) for (const y of [node.y, node.y - node.size * 0.7]) {
            const angle = (((Math.atan2(x - cx, cy - y) * 180) / Math.PI) + 360) % 360;
            expect(angle).toBeGreaterThan(slot * 30);
            expect(angle).toBeLessThan((slot + 1) * 30);
            const distance = Math.hypot(x - cx, y - cy);
            if (part === 'outer') { expect(distance).toBeLessThan(hexRadiusAt(angle, OUTER_RADIUS)); expect(distance).toBeGreaterThan(hexRadiusAt(angle - 30, INNER_RADIUS)); }
            else expect(distance).toBeLessThan(hexRadiusAt(angle - 30, INNER_RADIUS));
          }
        }
      }
      expect(lines).toBe(12);
    }
  });
});
