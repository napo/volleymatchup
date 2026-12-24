// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { demoSetup } from '../core/team/demo';
import { lineupFromRoster } from '../core/team/team';
import { standardLayout } from '../core/schemes/schemes';
import type { CourtPos } from '../core/rotation/types';
import { facingOf, liberoReplaces, playerName, tokensOf } from './court-model';
import type { SideModel } from './court-model';

const team = demoSetup().teams[0]!;
const model = (sp: CourtPos): SideModel => ({ team, lineup: { ...lineupFromRoster(team, 'x'), setterPosition: sp }, setterPosition: sp });
const code = (r: string): string => r.toUpperCase().slice(0, 3);

import { buildCourt } from './court-model';
import { sceneToSvg } from '../render/svg';

const labels = { ownName: 'Mia squadra', oppName: 'Avversario', tag: (n: number) => `in P${n}`, action: () => '', roleCode: code, title: 't', description: 'd' };

describe('court of a moment', () => {
  const build = (moment: 'start' | 'block', aServes: boolean) => buildCourt({ moment, aServes, own: model(4), opp: { ...model(1), setterPosition: 1 }, orientation: 'vertical', liberoOn: true, captions: false, pairsOn: true, selection: null, labels });
  it('puts the server of the serving team behind the line and the other team in reception', () => {
    const own = sceneToSvg(build('start', true).scene);
    expect(own.match(/data-server-ball/g)).toHaveLength(1);
    expect(build('start', true).plan.B.view).toBe('reception');
    expect(build('start', false).plan.A.view).toBe('reception');
  });
  it('writes the rotation of each team after its name', () => {
    const svg = sceneToSvg(build('start', true).scene);
    expect(svg).toContain('>in P4<'); expect(svg).toContain('>in P1<');
  });
  it('puts one tag on the net for each of the three pairs, with the jerseys when there is a team', () => {
    const svg = sceneToSvg(build('block', true).scene);
    expect(svg.match(/data-pair="/g)).toHaveLength(3);
    expect(svg).toContain('data-pair-halo');
  });
});

describe('no overlaps on the court', () => {
  type N = { kind: string; r?: number; cx?: number; cy?: number; x?: number; y?: number; text?: string; anchor?: string; attrs?: Record<string, string>; children?: N[] };
  const walk = (n: N, f: (x: N) => void): void => { f(n); n.children?.forEach((k) => walk(k, f)); };
  const gather = (scene: { children: unknown[] }) => {
    const dots: Array<{ team: string; x: number; y: number }> = []; const caps: Array<{ x0: number; x1: number; y0: number; y1: number }> = [];
    for (const top of scene.children as N[]) walk(top, (n) => {
      if (n.kind === 'circle' && n.r === 15.5) dots.push({ team: '', x: n.cx!, y: n.cy! });
      if (n.kind === 'text' && n.attrs?.['data-caption']) {
        const w = Math.min(110, n.text!.length * 12 * 0.56);
        const x0 = n.anchor === 'middle' ? n.x! - w / 2 : n.anchor === 'start' ? n.x! : n.x! - w;
        caps.push({ x0, x1: x0 + w, y0: n.y! - 10, y1: n.y! + 3 });
      }
    });
    return { dots, caps };
  };
  it('keeps every token (with its ring and halo) clear of the others, in every pair of rotations, moment and orientation', () => {
    let worst = Infinity;
    for (const o of ['vertical', 'horizontal'] as const) for (const moment of ['start', 'attack', 'block', 'counter', 'rotation'] as const) for (const aServes of [true, false])
      for (const sa of [1, 2, 3, 4, 5, 6] as CourtPos[]) for (const sb of [1, 2, 3, 4, 5, 6] as CourtPos[]) for (const pairsOn of [true, false]) {
        const b = buildCourt({ moment, aServes, own: model(sa), opp: model(sb), orientation: o, liberoOn: true, captions: true, pairsOn, selection: null, labels });
        const { dots } = gather(b.scene as never);
        for (let i = 0; i < dots.length; i += 1) for (let j = i + 1; j < dots.length; j += 1) worst = Math.min(worst, Math.hypot(dots[i]!.x - dots[j]!.x, dots[i]!.y - dots[j]!.y));
      }
    expect(worst).toBeGreaterThanOrEqual(2 * (15.5 + 6));
  });
  it('keeps the captions off the tokens in most cases', () => {
    let bad = 0; let total = 0;
    for (const o of ['vertical', 'horizontal'] as const) for (const moment of ['start', 'block', 'rotation'] as const)
      for (const sa of [1, 2, 3, 4, 5, 6] as CourtPos[]) for (const sb of [1, 2, 3, 4, 5, 6] as CourtPos[]) {
        const b = buildCourt({ moment, aServes: true, own: model(sa), opp: model(sb), orientation: o, liberoOn: true, captions: true, pairsOn: true, selection: null, labels });
        const { dots, caps } = gather(b.scene as never);
        for (const c of caps) { total += 1; if (dots.some((d) => { const nx = Math.min(c.x1, Math.max(c.x0, d.x)); const ny = Math.min(c.y1, Math.max(c.y0, d.y)); return Math.hypot(d.x - nx, d.y - ny) < 15.5; })) bad += 1; }
      }
    expect(bad / total).toBeLessThan(0.01);
  });
});

describe('court model', () => {
  it('shows the jersey of the assigned player, and the role code when there is no player (geometric mode)', () => {
    const base = { side: 'A' as const, layout: standardLayout({ view: 'rotation' }, 1), serverAtLine: false, liberoOn: false, captions: true, roleCode: code, selection: null, facing: new Set<string>(), paired: new Set<string>(), faultRoles: new Set<string>() };
    const withTeam = tokensOf({ ...base, model: model(1) });
    expect(withTeam.find((x) => x.key === 'setter')).toMatchObject({ jersey: '10', setter: true, caption: 'SET' }); // the role, never the name
    const bare = tokensOf({ ...base, model: { team: null, lineup: null, setterPosition: 1 } });
    expect(bare.find((x) => x.key === 'setter')!.jersey).toBe('SET');
    expect(bare.filter((x) => x.setter)).toHaveLength(1);
  });
  it('puts the libero in place of the back-row middle, never of the server', () => {
    expect(liberoReplaces(1, false)).not.toBeNull();
    for (const sp of [1, 2, 3, 4, 5, 6] as CourtPos[]) {
      const r = liberoReplaces(sp, false);
      const tokens = tokensOf({ side: 'A', model: model(sp), layout: standardLayout({ view: 'rotation' }, sp), serverAtLine: false, liberoOn: true, captions: false, roleCode: code, selection: null, facing: new Set(), paired: new Set(), faultRoles: new Set() });
      expect(tokens.filter((x) => x.libero)).toHaveLength(r ? 1 : 0);
      if (r) expect(tokens.find((x) => x.key === r)!.jersey).toBe('5');
    }
  });
  it('finds who faces the selected front-row player and nobody for a back-row one', () => {
    // Both setters in 1: A outside (net 4) meets B opposite (net 2).
    expect([...facingOf({ side: 'A', role: 'outside1' }, 1, 1).B]).toEqual(['opposite']);
    expect([...facingOf({ side: 'B', role: 'opposite' }, 1, 1).A]).toEqual(['outside1']);
    expect(facingOf({ side: 'A', role: 'setter' }, 1, 1).B.size).toBe(0);
    expect(facingOf({ side: 'A', role: 'outside1' }, 1, null).B.size).toBe(0);
  });
  it('names a player by the jersey only', () => {
    expect(playerName(model(1), 'setter', code)).toBe('#10');
  });
});

describe('the court of a team with two setters', () => {
  it('writes P on both setters, with the ring, and never an opposite; the 5-1 keeps its opposite', () => {
    const generic = (system: '5-1' | '4-2' | '6-2'): SideModel => ({ team: null, lineup: { id: 'l', teamId: '', name: '', system, assignment: {}, setterPosition: 1, notes: '', updatedAt: '' }, setterPosition: 1 });
    const texts = (system: '5-1' | '4-2' | '6-2') => {
      const m = generic(system);
      return tokensOf({ side: 'A', model: m, layout: standardLayout({ view: 'rotation' }, 1), serverAtLine: false, liberoOn: false, captions: true, roleCode: (r) => r, selection: null, facing: new Set(), paired: new Set(), faultRoles: new Set() });
    };
    for (const system of ['4-2', '6-2'] as const) {
      expect(texts(system).filter((k) => k.setter)).toHaveLength(2);
      expect(texts(system).map((k) => k.jersey)).not.toContain('opposite');
      expect(texts(system).map((k) => k.caption)).not.toContain('opposite');
    }
    expect(texts('5-1').map((k) => k.jersey)).toContain('opposite');
    expect(texts('5-1').filter((k) => k.setter)).toHaveLength(1);
  });
});
