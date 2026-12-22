// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// AGENTS.md: in Italian text the serve is "battuta", not "servizio". This script reads the Italian messages (the `it` object of
// src/i18n/messages.ts) and fails on the volleyball uses of "servizio" ("al servizio", "in servizio", "di servizio", "servizi
// vincenti"...). "servizio" for a software service (servizio di intelligenza artificiale) is allowed.
import { readFileSync } from 'node:fs';

const FILE = process.argv[2] ?? 'src/i18n/messages.ts';
const text = readFileSync(FILE, 'utf8');
const end = text.indexOf('export const en');
const italian = (end > 0 ? text.slice(0, end) : text).split('\n');
const VOLLEY = /\b(al|in|di|del|dal|nel|sul)\s+servizio\b|\bservizi?\s+(vincent|sbagliat|punto|break)|\bservizio\s*\(/i;
const SOFTWARE = /servizio\s+di\s+intelligenza|servizi\s+estern|servizio\s+estern/i;
const offenders = [];
italian.forEach((line, index) => {
  if (VOLLEY.test(line) && !SOFTWARE.test(line)) offenders.push(`${FILE}:${index + 1}`);
});
if (offenders.length) {
  console.error(`"servizio" in Italian text (write "battuta", AGENTS.md):\n${offenders.join('\n')}`);
  process.exit(1);
}
console.log('Italian texts: "battuta", never "servizio".');
