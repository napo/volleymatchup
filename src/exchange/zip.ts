// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// A minimal, defensive ZIP reader: just enough to open a Referto Volley archive (.zrv) in the browser
// with no dependency. Reads the central directory, supports "stored" and "deflate" entries, refuses
// encryption, ZIP64 and anything too large (also against "zip bombs": the real size is counted while
// inflating, not trusted from the header).

export const MAX_ZIP_BYTES = 120 * 1024 * 1024;
export const MAX_ENTRY_BYTES = 30 * 1024 * 1024;

export class ZipError extends Error {
  constructor(public code: 'notZip' | 'unsupported' | 'tooLarge' | 'missing' | 'damaged') { super(code); }
}

interface Entry { name: string; method: number; compressed: number; size: number; offset: number; flags: number }

const u16 = (v: DataView, o: number): number => v.getUint16(o, true);
const u32 = (v: DataView, o: number): number => v.getUint32(o, true);

export function listEntries(bytes: Uint8Array): Map<string, Entry> {
  if (bytes.length > MAX_ZIP_BYTES) throw new ZipError('tooLarge');
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i -= 1) {
    if (u32(v, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new ZipError('notZip');
  const count = u16(v, eocd + 10);
  let at = u32(v, eocd + 16);
  if (count === 0xffff || at === 0xffffffff) throw new ZipError('unsupported');
  const out = new Map<string, Entry>();
  for (let n = 0; n < count; n += 1) {
    if (at + 46 > bytes.length || u32(v, at) !== 0x02014b50) throw new ZipError('damaged');
    const flags = u16(v, at + 8), method = u16(v, at + 10);
    const compressed = u32(v, at + 20), size = u32(v, at + 24);
    const nameLen = u16(v, at + 28), extraLen = u16(v, at + 30), commentLen = u16(v, at + 32), offset = u32(v, at + 42);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
    out.set(name, { name, method, compressed, size, offset, flags });
    at += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

export async function readEntry(bytes: Uint8Array, entries: Map<string, Entry>, name: string): Promise<Uint8Array> {
  const e = entries.get(name);
  if (!e) throw new ZipError('missing');
  if (e.flags & 1) throw new ZipError('unsupported');
  if (e.size > MAX_ENTRY_BYTES) throw new ZipError('tooLarge');
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (e.offset + 30 > bytes.length || u32(v, e.offset) !== 0x04034b50) throw new ZipError('damaged');
  const start = e.offset + 30 + u16(v, e.offset + 26) + u16(v, e.offset + 28);
  const raw = bytes.subarray(start, start + e.compressed);
  if (e.method === 0) return raw;
  if (e.method !== 8) throw new ZipError('unsupported');
  const reader = new Blob([raw as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_ENTRY_BYTES) { await reader.cancel(); throw new ZipError('tooLarge'); }
      chunks.push(value);
    }
  } catch (err) {
    if (err instanceof ZipError) throw err;
    throw new ZipError('damaged');
  }
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) { out.set(c, pos); pos += c.length; }
  return out;
}
