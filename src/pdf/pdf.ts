// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Scene -> PDF, vector only (pdf-lib). One page for each Scene, page size = Scene size in mm.
// Text uses the standard Helvetica of the PDF format (WinAnsi: Italian and English are covered).

import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { transformPath } from '../render/scene';
import type { Node, Scene, Style } from '../render/scene';

const MM = 72 / 25.4;

function color(hex: string) {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const n = Number.parseInt(full, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Characters outside WinAnsi would make pdf-lib throw: replace them with a close ASCII look-alike. */
export function winAnsiSafe(text: string): string {
  return text
    .replace(/[‐-―−]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/→/g, '->')
    .replace(/[^\u0000-ÿŒœŠšŸŽžƒˆ˜–\u2014‘’‚“”„†‡•…‰‹›€™]/g, '?');
}

interface Fonts { regular: PDFFont; bold: PDFFont }

function drawNode(page: PDFPage, node: Node, fonts: Fonts, height: number): void {
  const X = (x: number) => x * MM;
  const Y = (y: number) => (height - y) * MM;
  const common = (style: Style) => ({
    ...(style.fill ? { color: color(style.fill), opacity: style.fillOpacity ?? 1 } : {}),
    ...(style.stroke ? { borderColor: color(style.stroke), borderWidth: (style.strokeWidth ?? 0.3) * MM } : { borderWidth: 0 }),
    ...(style.dash ? { borderDashArray: [style.dash[0] * MM, style.dash[1] * MM] } : {}),
  });
  switch (node.kind) {
    case 'group':
      for (const child of node.children) drawNode(page, child, fonts, height);
      return;
    case 'poly': {
      const pts = node.points;
      if (pts.length < 2) return;
      const d = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${X(x)} ${y * MM}`).join(' ') + (node.closed === false ? '' : ' Z');
      // drawSvgPath has y pointing down from the origin at the page's top-left corner.
      page.drawSvgPath(d, {
        x: 0,
        y: height * MM,
        ...(node.fill ? { color: color(node.fill), opacity: node.fillOpacity ?? 1 } : {}),
        ...(node.stroke ? { borderColor: color(node.stroke), borderWidth: (node.strokeWidth ?? 0.3) * MM } : {}),
        ...(node.dash ? { borderDashArray: [node.dash[0] * MM, node.dash[1] * MM] } : {}),
      });
      return;
    }
    case 'path': {
      // Same as a polygon: drawSvgPath has y pointing down from the top-left corner of the page, lengths in points.
      page.drawSvgPath(transformPath(node.d, MM, MM, 0, 0), {
        x: 0,
        y: height * MM,
        ...(node.fill ? { color: color(node.fill), opacity: node.fillOpacity ?? 1 } : {}),
        ...(node.stroke ? { borderColor: color(node.stroke), borderWidth: (node.strokeWidth ?? 0.3) * MM } : {}),
      });
      return;
    }
    case 'line':
      page.drawLine({
        start: { x: X(node.x1), y: Y(node.y1) },
        end: { x: X(node.x2), y: Y(node.y2) },
        thickness: (node.strokeWidth ?? 0.3) * MM,
        color: color(node.stroke ?? '#000000'),
        ...(node.dash ? { dashArray: [node.dash[0] * MM, node.dash[1] * MM] } : {}),
      });
      return;
    case 'circle':
      page.drawCircle({ x: X(node.cx), y: Y(node.cy), size: node.r * MM, ...common(node) });
      return;
    case 'rect':
      page.drawRectangle({ x: X(node.x), y: Y(node.y + node.height), width: node.width * MM, height: node.height * MM, ...common(node) });
      return;
    case 'text': {
      const font = node.bold ? fonts.bold : fonts.regular;
      const size = node.size * MM;
      const text = winAnsiSafe(node.text);
      const width = font.widthOfTextAtSize(text, size);
      const dx = node.anchor === 'middle' ? width / 2 : node.anchor === 'end' ? width : 0;
      page.drawText(text, { x: X(node.x) - dx, y: Y(node.y), size, font, color: color(node.fill ?? '#000000'), rotate: degrees(0) });
    }
  }
}

export interface PdfMeta { title: string; author?: string; subject?: string; keywords?: string[] }

/** One PDF page for each scene. Deterministic: the creation date is fixed to the one given (default 2026-01-01) so a rebuild gives the same bytes. */
export async function scenesToPdf(scenes: readonly Scene[], meta: PdfMeta, date = new Date('2026-01-01T00:00:00Z')): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(meta.title);
  doc.setAuthor(meta.author ?? 'MatchUp');
  if (meta.subject) doc.setSubject(meta.subject);
  if (meta.keywords) doc.setKeywords(meta.keywords);
  doc.setProducer('MatchUp (pdf-lib)');
  doc.setCreator('MatchUp');
  doc.setCreationDate(date);
  doc.setModificationDate(date);
  const fonts: Fonts = { regular: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold) };
  for (const scene of scenes) {
    const page = doc.addPage([scene.width * MM, scene.height * MM]);
    for (const child of scene.children) drawNode(page, child, fonts, scene.height);
  }
  return doc.save();
}
