// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { sceneToSvg } from '../svg';
import { buildCourtScene, courtPoint, courtSize, courtSpot } from './scene';
import type { CourtToken } from './scene';

const tk = (key: string, x: number, y: number, extra: Partial<CourtToken> = {}): CourtToken => ({ key, spot: { x, y }, jersey: key, ...extra });

describe('court geometry', () => {
  it('keeps the meaning of the zones in both orientations: A zone 4 on its left hand, zone 2 on its right', () => {
    // Vertical: A at the bottom looks up, left hand = smaller x.
    expect(courtPoint('vertical', 'A', { x: 0, y: 50 }).x).toBeLessThan(courtPoint('vertical', 'A', { x: 100, y: 50 }).x);
    // B looks down: its zone 4 is on the RIGHT of the screen.
    expect(courtPoint('vertical', 'B', { x: 0, y: 50 }).x).toBeGreaterThan(courtPoint('vertical', 'B', { x: 100, y: 50 }).x);
    // Horizontal: A at the left looks right, its left hand is up (smaller y).
    expect(courtPoint('horizontal', 'A', { x: 0, y: 50 }).y).toBeLessThan(courtPoint('horizontal', 'A', { x: 100, y: 50 }).y);
    expect(courtPoint('horizontal', 'B', { x: 0, y: 50 }).y).toBeGreaterThan(courtPoint('horizontal', 'B', { x: 100, y: 50 }).y);
  });
  it('puts the two teams on opposite sides of the net and the net line on the same scene axis', () => {
    const v = courtSize('vertical'); const h = courtSize('horizontal');
    expect(courtPoint('vertical', 'A', { x: 50, y: 10 }).y).toBeGreaterThan(v.height / 2);
    expect(courtPoint('vertical', 'B', { x: 50, y: 10 }).y).toBeLessThan(v.height / 2);
    expect(courtPoint('horizontal', 'A', { x: 50, y: 10 }).x).toBeLessThan(h.width / 2);
    expect(courtPoint('horizontal', 'B', { x: 50, y: 10 }).x).toBeGreaterThan(h.width / 2);
  });
  it('rotates the whole court between orientations: same distance from the net', () => {
    const net = (o: 'vertical' | 'horizontal') => (o === 'vertical' ? courtSize(o).height : courtSize(o).width) / 2;
    const dv = Math.abs(courtPoint('vertical', 'A', { x: 30, y: 40 }).y - net('vertical'));
    const dh = Math.abs(courtPoint('horizontal', 'A', { x: 30, y: 40 }).x - net('horizontal'));
    expect(dv).toBeCloseTo(dh);
  });
});

describe('court drag', () => {
  it('courtSpot inverts courtPoint for both teams and orientations', () => {
    for (const o of ['vertical', 'horizontal'] as const) for (const side of ['A', 'B'] as const) {
      const spot = { x: 31.5, y: 64.2 };
      const back = courtSpot(o, side, courtPoint(o, side, spot));
      expect(back.x).toBeCloseTo(spot.x, 0); expect(back.y).toBeCloseTo(spot.y, 0);
    }
  });
  it('clamps to the half court', () => {
    expect(courtSpot('vertical', 'A', { x: -50, y: 5000 })).toEqual({ x: 0, y: 100 });
  });
});

describe('court scene', () => {
  const opts = (o: 'vertical' | 'horizontal') => buildCourtScene({
    orientation: o,
    a: { name: 'Mia squadra', tag: 'in P4', action: 'Ricezione', tokens: [tk('setter', 80, 60, { setter: true, server: true }), tk('libero', 50, 70, { libero: true, caption: 'libero' })] },
    b: { name: 'Avversario', tag: 'in P1', action: 'Battuta e difesa', tokens: [tk('opposite', 20, 20, { fault: true, selected: true, paired: true })] },
    pairs: [{ netA: 4, netB: 2, a: '3', b: '12' }, { netA: 3, netB: 3, a: '5', b: '16' }, { netA: 2, netB: 4, a: '1', b: '13' }],
  });
  it('writes "My team in P4" and "Opponent in P1" in the headers', () => {
    for (const o of ['vertical', 'horizontal'] as const) {
      const svg = sceneToSvg(opts(o));
      expect(svg).toContain('>Mia squadra<'); expect(svg).toContain('>in P4<');
      expect(svg).toContain('>Avversario<'); expect(svg).toContain('>in P1<');
      expect(svg).toContain('>Ricezione<');
    }
  });
  it('cuts neither a long team name nor the action in the headers: the action has its own line under the name', () => {
    for (const o of ['vertical', 'horizontal'] as const) {
      const svg = sceneToSvg(buildCourtScene({ orientation: o, a: { name: 'Hollywood Blockers', tag: 'in P1', action: 'Battuta e difesa', tokens: [] }, b: { name: 'Melodic Spikers', tag: 'in P1', action: 'Serve and defence', tokens: [] }, pairs: [] }));
      for (const whole of ['Hollywood Blockers', 'Melodic Spikers', 'Battuta e difesa', 'Serve and defence']) expect(svg).toContain(`>${whole}<`);
      const y = (attr: string) => Number(new RegExp(`<text[^>]*${attr}[^>]*>`).exec(svg)![0].match(/ y="([\d.]+)"/)![1]);
      expect(y('data-team-action="A"')).toBeGreaterThan(y('data-team-name="A"'));
    }
  });
  it('draws the solid setter ring only around the setter, in both orientations', () => {
    for (const o of ['vertical', 'horizontal'] as const) {
      const svg = sceneToSvg(opts(o));
      expect(svg.match(/data-setter-ring/g)).toHaveLength(1);
      expect(svg).not.toMatch(/data-setter-ring[^>]*stroke-dasharray/);
    }
  });
  it('puts a tag with both jersey numbers on the net for each pair, and a halo on the players', () => {
    const svg = sceneToSvg(opts('vertical'));
    for (const s of ['data-pair="A4:B2"', 'data-pair="A3:B3"', 'data-pair="A2:B4"', 'data-pair-halo', '>12<', '>16<', '>13<']) expect(svg).toContain(s);
    expect(svg.match(/data-pair-tag="A"/g)).toHaveLength(3);
  });
  it('puts the tag of a pair at the net position of team A, in both orientations', () => {
    const net = (o: 'vertical' | 'horizontal') => (o === 'vertical' ? courtSize(o).height : courtSize(o).width) / 2;
    for (const o of ['vertical', 'horizontal'] as const) {
      const a4 = courtPoint(o, 'A', { x: 18, y: 0 }); const a2 = courtPoint(o, 'A', { x: 82, y: 0 });
      expect(o === 'vertical' ? a4.y : a4.x).toBeCloseTo(net(o));
      // zone 4 of A is on its left: smaller x when vertical, smaller y when horizontal
      expect(o === 'vertical' ? a4.x < a2.x : a4.y < a2.y).toBe(true);
    }
  });
  it('marks libero, server, selection and editable groups without relying on colour', () => {
    const svg = sceneToSvg(opts('vertical'));
    for (const s of ['data-libero', 'data-server-ball', 'data-highlight', 'inkscape:label="token-A-setter"', 'inkscape:label="token-B-opposite"', 'data-team-contour="A"', 'data-team-contour="B"']) expect(svg).toContain(s);
  });
  it('keeps the server behind the end line, outside the half court', () => {
    const scene = buildCourtScene({ orientation: 'vertical', a: { tokens: [tk('setter', 10, 10, { server: true })] } });
    const find = (nodes: any[]): any => { for (const n of nodes) { if (n.attrs?.['data-server-ball']) return n; if (n.children) { const f = find(n.children); if (f) return f; } } return null; };
    const ball = find(scene.children);
    const [courtBottom] = [courtPoint('vertical', 'A', { x: 0, y: 100 }).y];
    expect(ball.cy).toBeGreaterThan(courtBottom);
    expect(ball.cy).toBeLessThan(scene.height);
  });
  it('draws a single team when there is no opponent, and no pair tags', () => {
    const svg = sceneToSvg(buildCourtScene({ orientation: 'vertical', a: { tokens: [tk('setter', 50, 50)] }, pairs: [{ netA: 4, netB: 2, a: '1', b: '2' }] }));
    expect(svg).toContain('token-A-setter');
    expect(svg).not.toContain('token-B-');
    expect(svg).not.toContain('data-pair=');
  });
  it('contains no em dash', () => {
    expect(sceneToSvg(opts('vertical'))).not.toContain(String.fromCharCode(0x2014));
  });
});
