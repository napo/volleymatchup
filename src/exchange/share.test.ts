// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { validateRotationsData } from '../core/stats/exchange';
import { sample } from '../core/stats/test-data';
import { decodeShareString, encodeShareString, extractShareString, readPasted, shareUrl } from './share';

describe('share carriers', () => {
  it('round-trips a share string and a share URL', async () => {
    const r = validateRotationsData(sample('Team A', 0.6, 0.4));
    if (!r.ok) throw new Error('invalid');
    const s = await encodeShareString(r.data);
    expect(s.startsWith('mu1.')).toBe(true);
    const back = await decodeShareString(s);
    expect(back.ok && back.data).toEqual(r.data);
    const url = shareUrl('https://example.org/app/#x', s);
    expect(extractShareString(`see ${url} thanks`)).toBe(s);
    expect((await readPasted(url)).ok).toBe(true);
    expect((await readPasted(JSON.stringify(r.data))).ok).toBe(true);
  });
  it('rejects garbage, a damaged string, an unknown prefix and a bomb', async () => {
    expect((await readPasted('hello')).ok).toBe(false);
    expect((await decodeShareString('mu1.AAAA')).ok).toBe(false);
    expect((await decodeShareString('mu9.AAAA')).ok).toBe(false);
    const z = new Blob([new Uint8Array(300000)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const bytes = new Uint8Array(await new Response(z).arrayBuffer());
    let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
    const bomb = 'mu1.' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const res = await decodeShareString(bomb);
    expect(res.ok).toBe(false);
  });
});
