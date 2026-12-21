// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Reads a Referto Volley archive (.zrv) away from the page: a large archive takes seconds to unzip and parse, and the page stays
// alive meanwhile. Same code as in the page (readZrvSides); only the counts, or the error code of each team, come back.
import { readZrvSides, ZrvError, type ZrvErrorCode } from './zrv';

type Answer = { ok: true; own: unknown; other: unknown } | { ok: false; code: ZrvErrorCode };
const codeOf = (e: unknown): ZrvErrorCode => (e instanceof ZrvError ? e.code : 'damaged');

self.onmessage = async (event: MessageEvent<Uint8Array>) => {
  let answer: Answer;
  try {
    const both = await readZrvSides(event.data);
    const side = (d: unknown) => (d instanceof Error ? { error: codeOf(d) } : { data: d });
    answer = { ok: true, own: side(both.own), other: side(both.other) };
  } catch (e) {
    answer = { ok: false, code: codeOf(e) };
  }
  (self as unknown as { postMessage: (a: Answer) => void }).postMessage(answer);
};
