// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Scene -> SVG string. Text stays real <text>, groups are named (id and inkscape:label), so the
// file is editable in Inkscape. No scripts, no external references.

import type { Attrs, Node, Scene, Style } from './scene';
import { round } from './scene';

const FONT_FAMILY = 'Helvetica, Arial, sans-serif';

export const escapeXml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const attrString = (attrs?: Attrs): string =>
  attrs ? Object.entries(attrs).map(([key, value]) => ` ${key}="${escapeXml(String(value))}"`).join('') : '';

function styleString(style: Style): string {
  const parts: string[] = [];
  parts.push(`fill="${escapeXml(style.fill ?? 'none')}"`);
  if (style.fill && style.fillOpacity !== undefined) parts.push(`fill-opacity="${round(style.fillOpacity)}"`);
  if (style.stroke) {
    parts.push(`stroke="${escapeXml(style.stroke)}"`, `stroke-width="${round(style.strokeWidth ?? 0.3)}"`);
    if (style.dash) parts.push(`stroke-dasharray="${round(style.dash[0])} ${round(style.dash[1])}"`);
    parts.push('stroke-linejoin="round"');
  }
  return parts.join(' ');
}

const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function nodeToSvg(node: Node, indent: string): string {
  switch (node.kind) {
    case 'group': {
      const inner = node.children.map((child) => nodeToSvg(child, `${indent}  `)).join('\n');
      return `${indent}<g id="${slug(node.name)}" inkscape:label="${escapeXml(node.name)}" inkscape:groupmode="layer"${attrString(node.attrs)}>\n${inner}\n${indent}</g>`;
    }
    case 'poly': {
      const points = node.points.map(([x, y]) => `${round(x)},${round(y)}`).join(' ');
      const tag = node.closed === false ? 'polyline' : 'polygon';
      return `${indent}<${tag} points="${points}" ${styleString(node)}${attrString(node.attrs)}/>`;
    }
    case 'path':
      return `${indent}<path d="${escapeXml(node.d)}" ${styleString(node)}${attrString(node.attrs)}/>`;
    case 'line':
      return `${indent}<line x1="${round(node.x1)}" y1="${round(node.y1)}" x2="${round(node.x2)}" y2="${round(node.y2)}" ${styleString({ stroke: '#000', ...node })}${attrString(node.attrs)}/>`;
    case 'circle':
      return `${indent}<circle cx="${round(node.cx)}" cy="${round(node.cy)}" r="${round(node.r)}" ${styleString(node)}${attrString(node.attrs)}/>`;
    case 'rect':
      return `${indent}<rect x="${round(node.x)}" y="${round(node.y)}" width="${round(node.width)}" height="${round(node.height)}"${node.radius ? ` rx="${round(node.radius)}"` : ''} ${styleString(node)}${attrString(node.attrs)}/>`;
    case 'text':
      return `${indent}<text x="${round(node.x)}" y="${round(node.y)}" font-size="${round(node.size)}" font-weight="${node.bold ? 700 : 400}" text-anchor="${node.anchor ?? 'start'}" fill="${escapeXml(node.fill ?? '#000')}" xml:space="preserve"${attrString(node.attrs)}>${escapeXml(node.text)}</text>`;
  }
}

export interface SvgOptions {
  /** true: width/height in mm (a file to print or edit). false: scales to its container (on screen). */
  physicalSize?: boolean;
  /** Add the XML declaration (a standalone file). */
  standalone?: boolean;
}

export function sceneToSvg(scene: Scene, options: SvgOptions = {}): string {
  const size = options.physicalSize === false ? '' : ` width="${round(scene.width)}mm" height="${round(scene.height)}mm"`;
  const label = scene.title ? ` role="img" aria-labelledby="scene-title${scene.description ? ' scene-desc' : ''}"` : '';
  const head = [
    scene.title ? `  <title id="scene-title">${escapeXml(scene.title)}</title>` : '',
    scene.description ? `  <desc id="scene-desc">${escapeXml(scene.description)}</desc>` : '',
  ].filter(Boolean).join('\n');
  const body = scene.children.map((child) => nodeToSvg(child, '  ')).join('\n');
  const xml = options.standalone ? "<?xml version='1.0' encoding='utf-8'?>\n" : '';
  return `${xml}<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"${size} viewBox="0 0 ${round(scene.width)} ${round(scene.height)}" font-family="${FONT_FAMILY}"${label}>\n${head ? `${head}\n` : ''}${body}\n</svg>\n`;
}
