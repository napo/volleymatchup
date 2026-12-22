// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { resolve } from 'path';
import { describe, expect, it, vi } from 'vitest';
import { DvwError } from '../datavolley/rotations';
import { parseTiebreakDatabase } from './parser';
import { readTiebreak } from './rotations';
import { buildDb } from './synthetic-db';

vi.mock('sql.js/dist/sql-wasm.wasm?url', () => ({ default: resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm') }));

const buffer = async (): Promise<ArrayBuffer> => { const b = await buildDb(); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };

// The parser alone, on the invented database of synthetic-db.ts (no real Tiebreak Tech file is in the repository).
describe('Tiebreak Tech parser', () => {
  it('reads the teams, the players and the sets of a game', async () => {
    const match = await parseTiebreakDatabase(await buffer());
    expect(match.teams.map((t) => t.name).sort()).toEqual(['Aurora Volley', 'Boreal Club']);
    expect(match.players.length).toBeGreaterThan(0);
    expect(match.sets.filter((s) => s.played).length).toBeGreaterThan(0);
  });

  it('fails on a database without the Tiebreak tables, and the adapter turns it into "not a Tiebreak file"', async () => {
    const initSqlJs = (await import('sql.js')).default;
    const SQL = await initSqlJs({ locateFile: () => resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm') });
    const db = new SQL.Database();
    const bytes = db.export();
    db.close();
    await expect(parseTiebreakDatabase(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)).rejects.toThrow();
    await expect(readTiebreak(bytes, 1)).rejects.toBeInstanceOf(DvwError);
  });
});
