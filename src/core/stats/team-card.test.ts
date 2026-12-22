// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import type { MatchRecord } from './archive';
import type { MatchSequence } from './sequence';
import { teamCard } from './team-card';
import { sample } from './test-data';

const rec = (id: string, data = sample('Trento', 0.6, 0.4, 20, 3), sequence?: MatchSequence): MatchRecord => ({
  id, teamId: 't', teamName: 'Trento', opponentName: null, source: 'dvw', playedOn: null, importedAt: '', data, ...(sequence ? { sequence } : {}),
});

describe('teamCard', () => {
  it('lists the best rotations in receive and the worst in serve from the counts', () => {
    const data = sample('Trento', 0.6, 0.4, 20, 3);
    data.rotations[0]!.cp.won = 18; // P1 best in receive
    data.rotations[4]!.bp.won = 2; // P5 worst in serve
    const c = teamCard([rec('a', data)]);
    expect(c.bestReceive[0]).toMatchObject({ setterPosition: 1, rallies: 20, won: 18 });
    expect(c.bestReceive.map((x) => x.setterPosition)).not.toContain(3);
    expect(c.worstServe[0]).toMatchObject({ setterPosition: 5, won: 2 });
    expect(c.withSequence).toBe(0);
    expect(c.lapsPerMatch).toBeNull();
    expect(c.servers).toEqual([]);
  });

  it('sums the sequences: laps per match, servers with enough turns, most frequent starts', () => {
    const a: MatchSequence = { version: 1, serveTurns: 30, starts: [{ set: 1, setterPosition: 1, serving: true }, { set: 2, setterPosition: 4, serving: false }, { set: 3, setterPosition: 1, serving: true }], servers: [{ number: '7', turns: 4, serves: 12 }, { number: '9', turns: 2, serves: 10 }, { number: '3', turns: 5, serves: 10 }] };
    const b: MatchSequence = { version: 1, serveTurns: 18, starts: [{ set: 1, setterPosition: 6, serving: true }, { set: 2, setterPosition: null, serving: false }], servers: [{ number: '9', turns: 2, serves: 4 }] };
    const c = teamCard([rec('a', undefined, a), rec('b', undefined, b), rec('c')]);
    expect(c.withSequence).toBe(2);
    expect(c.lapsPerMatch).toBe(4);
    expect(c.servers.map((x) => x.number)).toEqual(['9', '7', '3']);
    expect(c.servers[0]).toEqual({ number: '9', turns: 4, serves: 14, average: 3.5 });
    expect(c.startsServe).toEqual([{ setterPosition: 1, sets: 2 }, { setterPosition: 6, sets: 1 }]);
    expect(c.startsReceive).toEqual([{ setterPosition: 4, sets: 1 }]);
    expect(c.setsServeFirst).toBe(3);
    expect(c.setsReceiveFirst).toBe(2);
  });
});

describe('team card ranking', () => {
  it('does not put a rotation with one rally won above one with many', async () => {
    const { teamCard } = await import('./team-card');
    const rot = (p: number, won: number, rallies: number) => ({ setterPosition: p, cp: { won, rallies }, bp: { won: 0, rallies: 0 } });
    const record = { data: { sample: { rallies: 101 }, rotations: [rot(1, 1, 1), rot(2, 60, 100)] } } as unknown as Parameters<typeof teamCard>[0][number];
    const card = teamCard([record]);
    expect(card.bestReceive[0]!.setterPosition).toBe(2);
    expect(card.bestReceive[1]!.rate).toBe(1);
  });
});
