// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from './csv';

describe('csv', () => {
  it('quotes commas, quotes and line breaks, and writes numbers plainly', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
    expect(csvCell(12.5)).toBe('12.5');
    expect(csvCell(null)).toBe('');
    expect(csvCell(NaN)).toBe('');
    expect(csvCell(true)).toBe('true');
  });
  it('defuses text a spreadsheet would run as a formula', () => {
    for (const bad of ['=1+1', '+3', '-2+3', '@SUM(A1)']) expect(csvCell(bad).startsWith("'")).toBe(true);
    expect(csvCell('7 - Rossi')).toBe('7 - Rossi');
  });
  it('writes a BOM, a header and CRLF', () => {
    const out = toCsv(['a', 'b'], [[1, 'x'], [2, null]]);
    expect(out).toBe('﻿a,b\r\n1,x\r\n2,\r\n');
  });
});
