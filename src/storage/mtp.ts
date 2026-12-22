// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The .mtp file of MatchUp (backup and cloud sync): the JSON of a backup compressed with gzip. Any gzip tool opens it.
// Reading also accepts plain JSON, so the .json backups of earlier versions still open.

export const MTP_EXTENSION = '.mtp';
export const MTP_MIME = 'application/gzip';

const isGzip = (b: Uint8Array): boolean => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;

async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** The text compressed; where the platform has no CompressionStream, the plain text (still readable by unpackMtp). */
export async function packMtp(text: string): Promise<Uint8Array> {
  const plain = new TextEncoder().encode(text);
  if (typeof CompressionStream === 'undefined') return plain;
  return through(plain, new CompressionStream('gzip'));
}

/** The text of a .mtp file, or of a plain JSON file. Throws when the gzip is damaged or cannot be opened here. */
export async function unpackMtp(bytes: Uint8Array): Promise<string> {
  if (!isGzip(bytes)) return new TextDecoder().decode(bytes);
  if (typeof DecompressionStream === 'undefined') throw new Error('gzip not supported');
  return new TextDecoder().decode(await through(bytes, new DecompressionStream('gzip')));
}
