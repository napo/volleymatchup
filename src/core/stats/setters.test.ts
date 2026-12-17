// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { rememberSetters, setterQuestion } from './setters';

describe('setters of a team', () => {
  it('asks about everyone for a team never seen', () => {
    expect(setterQuestion(undefined, ['1', '2', '2'])).toEqual({ setters: [], ask: ['1', '2'] });
  });
  it('asks nothing when the players are the known ones', () => {
    const known = rememberSetters(undefined, ['1', '2', '3'], ['2']);
    expect(setterQuestion(known, ['1', '3'])).toEqual({ setters: ['2'], ask: [] });
  });
  it('asks only about the new numbers of a known team', () => {
    const known = rememberSetters(undefined, ['1', '2', '3'], ['2']);
    expect(setterQuestion(known, ['1', '2', '9'])).toEqual({ setters: ['2'], ask: ['9'] });
  });
  it('asks about everyone when no setter was ever chosen', () => {
    expect(setterQuestion({ players: ['1'], setters: [] }, ['1', '2'])).toEqual({ setters: [], ask: ['1', '2'] });
  });
  it('adds to what is known and forgets nothing', () => {
    const k = rememberSetters(rememberSetters(undefined, ['1', '2'], ['2']), ['2', '9'], ['9']);
    expect(k).toEqual({ players: ['1', '2', '9'], setters: ['2', '9'] });
  });
});
