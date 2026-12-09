// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyTactics } from '../core/tactics/types';
import { closeDatabase } from './db';
import { loadTactics, sanitizeTactics, saveTactics } from './tactics';

afterEach(async () => { await closeDatabase(); indexedDB.deleteDatabase('volleymatchup'); });

describe('tactics storage', () => {
  it('starts empty and keeps what is saved, notes included', async () => {
    expect(await loadTactics()).toEqual(emptyTactics());
    const state = { ...emptyTactics(), notes: 'prima il servizio', intents: [{ id: 'a', kind: 'structure' as const, mine: 'ATT3' as const, theirs: null, preference: 'want' as const, priority: 1 as const, mandatory: true, scope: { kind: 'first' as const, phases: 4 }, note: 'x' }] };
    await saveTactics(state);
    expect(await loadTactics()).toEqual(state);
  });
  it('survives damaged data: skips what is not an intention and clamps the values', () => {
    const s = sanitizeTactics({ intents: [null, { kind: 'nope', id: 'x' }, { id: 'ok', kind: 'start', myPositions: [1, 9, 'a'], firstServe: 'maybe', scope: { kind: 'first', phases: 99 } }], weights: { 1: 50, 2: 'x' }, notes: 5 });
    expect(s.intents).toHaveLength(1);
    expect(s.intents[0]).toMatchObject({ kind: 'start', myPositions: [1], firstServe: null, scope: { kind: 'first', phases: 12 }, preference: 'want' });
    expect(s.weights).toEqual({ 1: 3, 2: 2, 3: 1 });
    expect(s.notes).toBe('');
    expect(sanitizeTactics('garbage')).toEqual(emptyTactics());
  });
  it('never turns the notes into intentions', () => {
    expect(sanitizeTactics({ notes: 'voglio il 7 davanti al 12' }).intents).toEqual([]);
  });
});
