// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * How many of the menu entries (widths, left to right) stay visible in the header; the others go in the hamburger menu.
 * `available` is the room for the entries when the hamburger button is not needed; when it is, its width and the gap
 * before it are taken from that room. Entries are never cut or split on two lines: they are shown whole or moved.
 */
export function fitCount(widths: readonly number[], available: number, gap: number, moreWidth: number, moreGap: number): number {
  const need = (n: number): number => widths.slice(0, n).reduce((sum, w) => sum + w, 0) + Math.max(0, n - 1) * gap;
  if (need(widths.length) <= available) return widths.length;
  const room = available - moreWidth - moreGap;
  let n = 0;
  while (n < widths.length && need(n + 1) <= room) n += 1;
  return n;
}
