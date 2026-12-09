// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// What every printed page of MatchUp carries: a header with the name and the credit of the idea, and a footer that says where
// the file comes from (logo, address, free software, who made it), as the files of OpenVolleyScout do. The cover of a booklet
// has the logo large in the middle. The texts come from the caller (translated); the logo is the vector drawing of logo-data.ts.

import { LOGO_VIEWBOX, logoGroup } from '../brand/logo';
import { LOGO_NODES } from '../brand/logo-data';
import type { Node } from '../scene';

export interface BrandStrings {
  /** "MatchUp - the art of matchups in volleyball - from an idea by Davide Mazzanti": top of every page but the cover. */
  header: string;
  /** "Created with MatchUp on 09/12/2026 - software developed by napo". */
  created: string;
  /** Address of the web app, with the protocol. */
  url: string;
  /** "Free software" and "GNU AGPL v3 or later (AGPL-3.0-or-later)". */
  free: string;
  license: string;
  /** The sentence of the cover under the address. */
  credit: string;
}

/** Height reserved at the bottom of a page for the footer, in mm. */
export const FOOTER_HEIGHT = 13;
/** Greedy line breaking by an average character width (Helvetica in the PDF, sans-serif in the SVG). */
function wrap(value: string, size: number, maxWidth: number): string[] {
  const perLine = Math.max(8, Math.floor(maxWidth / (size * 0.5)));
  const lines: string[] = [];
  let cur = '';
  for (const word of value.split(/\s+/)) {
    if (cur && (cur + ' ' + word).length > perLine) { lines.push(cur); cur = word; } else cur = cur ? cur + ' ' + word : word;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function pageHeader(width: number, brand: BrandStrings, muted = '#4b5a65'): Node {
  return { kind: 'text', x: width / 2, y: 4.8, text: brand.header, size: 2.5, anchor: 'middle', fill: muted, attrs: { 'data-brand': 'header' } };
}

/** Logo at the left, then where the file comes from. `reserveRight` keeps room for the page counter. */
export function pageFooter(width: number, height: number, brand: BrandStrings, margin: number, reserveRight = 20, muted = '#4b5a65', rule = '#9aa6ae'): Node[] {
  const logoWidth = 17;
  const textX = margin + logoWidth + 3;
  const lines = [brand.created, `${brand.url} - ${brand.free} - ${brand.license}`].flatMap((l) => wrap(l, 2.3, width - textX - margin - reserveRight));
  const top = height - FOOTER_HEIGHT + 3;
  const nodes: Node[] = [
    { kind: 'line', x1: margin, y1: top - 1.5, x2: width - margin, y2: top - 1.5, stroke: rule, strokeWidth: 0.15 },
    logoGroup(LOGO_NODES, margin, top + 0.5, logoWidth),
    ...lines.slice(0, 4).map((text, i): Node => ({ kind: 'text', x: textX, y: top + 2.6 + i * 2.9, text, size: 2.3, fill: muted, attrs: { 'data-brand': 'footer' } })),
  ];
  return nodes;
}

/** The cover: the logo large in the middle, the address under it, then the sentence of the idea. */
export function coverBlock(width: number, brand: BrandStrings, top: number, ink = '#19242c', muted = '#4b5a65'): Node[] {
  const logoWidth = Math.min(110, width - 30);
  const logoHeight = (logoWidth * LOGO_VIEWBOX.height) / LOGO_VIEWBOX.width;
  const y = top + logoHeight + 12;
  const lines = wrap(brand.credit, 4, width - 36);
  return [
    logoGroup(LOGO_NODES, (width - logoWidth) / 2, top, logoWidth),
    { kind: 'text', x: width / 2, y, text: brand.url, size: 5.2, bold: true, anchor: 'middle', fill: '#087F76', attrs: { 'data-brand': 'cover-url' } },
    ...lines.map((text, i): Node => ({ kind: 'text', x: width / 2, y: y + 13 + i * 6, text, size: 4, anchor: 'middle', fill: i === 0 ? ink : muted, attrs: { 'data-brand': 'cover-credit' } })),
  ];
}
