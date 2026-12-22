// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Prints the measures of the wheel palettes as a Markdown table (npm run check:colors), to be copied into docs/colors.md.
// The same thresholds are asserted by src/render/wheel/palette.test.ts.
import { VISIONS, closestPair, contrast, over } from '../src/render/wheel/color-check';
import { PALETTES } from '../src/render/wheel/palette';

const f = (x: number): string => x.toFixed(1);
const rows: string[] = ['| Palette | Set | Normal | Protanopia | Deuteranopia | Tritanopia | Lowest text contrast |', '|---|---|---|---|---|---|---|'];
for (const [name, p] of Object.entries(PALETTES)) {
  const sets: Array<[string, string[], number]> = [
    ['Evaluation scale', Object.values(p.edge), Math.min(...Object.values(p.edge).flatMap((e) => [p.receive, ...p.rotation].map((u) => contrast(p.ink, over(e, u, 0.45)))))],
    ['Rotations + receive', [...p.rotation, p.receive], Math.min(...[...p.rotation, p.receive].map((c) => contrast(p.ink, c)))],
  ];
  for (const [label, colors, text] of sets) rows.push(`| ${name} | ${label} | ${VISIONS.map((v) => f(closestPair(colors, v).d)).join(' | ')} | ${f(text)} |`);
}
console.log(rows.join('\n'));
