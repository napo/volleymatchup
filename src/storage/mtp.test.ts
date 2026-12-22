// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { packMtp, unpackMtp } from './mtp';

describe('mtp', () => {
  it('compresses with gzip and reads back the same text', async () => {
    const text = JSON.stringify({ format: 'matchup-backup', teams: Array.from({ length: 50 }, (_, i) => ({ id: `t${i}`, name: 'Melodic Spikers' })) });
    const bytes = await packMtp(text);
    expect([bytes[0], bytes[1]]).toEqual([0x1f, 0x8b]);
    expect(bytes.length).toBeLessThan(text.length / 3);
    expect(await unpackMtp(bytes)).toBe(text);
  });
  it('still reads plain JSON (older .json backups)', async () => {
    expect(await unpackMtp(new TextEncoder().encode('{"a":1}'))).toBe('{"a":1}');
  });
});
