// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Reads a Referto Volley archive (.zrv) away from the page: a large archive takes seconds to unzip and parse, and the page stays
// alive meanwhile. Same code as in the page (readZrvMatches); only the matches with their counts, or the error code, come back.
import { readZrvMatches, ZrvError, type ZrvErrorCode, type ZrvMatch } from './zrv';

type Answer = { ok: true; matches: ZrvMatch[] } | { ok: false; code: ZrvErrorCode };

self.onmessage = async (event: MessageEvent<Uint8Array>) => {
  let answer: Answer;
  try { answer = { ok: true, matches: await readZrvMatches(event.data) }; }
  catch (e) { answer = { ok: false, code: e instanceof ZrvError ? e.code : 'damaged' }; }
  (self as unknown as { postMessage: (a: Answer) => void }).postMessage(answer);
};
