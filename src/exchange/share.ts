// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Carriers of the "matchup-rotations" contract: a JSON text, a share string ("mu1." + deflate-raw
// + base64url) and a share URL (fragment "#matchup=<string>": the data never goes to a server).
// Sizes are limited before and after decompression.

import { MAX_EXCHANGE_CHARS, parseRotationsJson, type ExchangeResult, type MatchupRotationsData } from '../core/stats/exchange';

export const SHARE_PREFIX = 'mu1.';
const MAX_ENCODED = 40000;

const toB64Url = (bytes: Uint8Array): string => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64Url = (text: string): Uint8Array => {
  const b = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i += 1) out[i] = b.charCodeAt(i);
  return out;
};

async function pipeBytes(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit: number): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(stream).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) { await reader.cancel(); throw new Error('tooLarge'); }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

export async function encodeShareString(data: MatchupRotationsData): Promise<string> {
  const packed = await pipeBytes(new TextEncoder().encode(JSON.stringify(data)), new CompressionStream('deflate-raw'), MAX_ENCODED);
  return SHARE_PREFIX + toB64Url(packed);
}

export const shareUrl = (base: string, share: string): string => `${base.split('#')[0]}#matchup=${share}`;

/** Finds the share string inside a pasted text: the string itself, or a URL with #matchup=. */
export function extractShareString(text: string): string | null {
  const t = text.trim();
  if (t.startsWith(SHARE_PREFIX)) return t;
  const hit = /#matchup=(mu1\.[A-Za-z0-9_-]+)/.exec(t);
  return hit ? hit[1]! : null;
}

export async function decodeShareString(share: string): Promise<ExchangeResult> {
  if (!share.startsWith(SHARE_PREFIX) || share.length > MAX_ENCODED) return { ok: false, issues: [{ path: '', code: share.length > MAX_ENCODED ? 'tooLarge' : 'badShare' }] };
  try {
    const raw = await pipeBytes(fromB64Url(share.slice(SHARE_PREFIX.length)), new DecompressionStream('deflate-raw'), MAX_EXCHANGE_CHARS);
    return parseRotationsJson(new TextDecoder().decode(raw));
  } catch (e) {
    return { ok: false, issues: [{ path: '', code: e instanceof Error && e.message === 'tooLarge' ? 'tooLarge' : 'badShare' }] };
  }
}

/** Reads whatever the user pasted: JSON, a share string or a share URL. */
export async function readPasted(text: string): Promise<ExchangeResult> {
  const t = text.trim();
  if (t.startsWith('{')) return parseRotationsJson(t);
  const share = extractShareString(t);
  if (share) return decodeShareString(share);
  return { ok: false, issues: [{ path: '', code: 'unrecognised' }] };
}
