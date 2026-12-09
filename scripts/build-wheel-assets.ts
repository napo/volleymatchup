// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Builds the standard printable board (PDF and SVG) from the same drawing code as the app, for
// the assets of a GitHub Release. Usage: npm run wheel:pdf -- [outDir] [it|en]
// Output: <outDir>/matchup-board-<lang>.pdf, ...-bw.pdf, and the SVG of both hexagons and of the assembled wheel.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { scenesToPdf } from '../src/pdf/pdf';
import { buildBoardScenes, buildInnerPage, buildOuterPage } from '../src/render/print/board';
import { sceneToSvg } from '../src/render/svg';
import { buildWheelScene } from '../src/render/wheel/scene';
import { translator } from '../src/i18n/messages';
import type { Language } from '../src/i18n/messages';

const outDir = process.argv[2] ?? 'dist-assets';
const languages: Language[] = process.argv[3] === 'it' || process.argv[3] === 'en' ? [process.argv[3]] : ['it', 'en'];
mkdirSync(outDir, { recursive: true });

for (const lang of languages) {
  const t = translator(lang);
  for (const bw of [false, true]) {
    const scenes = buildBoardScenes({ t, blackAndWhite: bw });
    const pdf = await scenesToPdf(scenes, { title: t('printTitle'), subject: 'MatchUp board', keywords: ['volleyball', 'matchup', 'rotations'] });
    writeFileSync(join(outDir, `matchup-board-${lang}${bw ? '-bw' : ''}.pdf`), pdf);
  }
  const options = { t };
  writeFileSync(join(outDir, `matchup-outer-hexagon-${lang}.svg`), sceneToSvg(buildOuterPage(options), { standalone: true }));
  writeFileSync(join(outDir, `matchup-inner-hexagon-${lang}.svg`), sceneToSvg(buildInnerPage(options), { standalone: true }));
  writeFileSync(join(outDir, `matchup-wheel-${lang}.svg`), sceneToSvg(buildWheelScene({ start: { ra0: 0, rb0: 0, aServesFirst: true }, structureLabel: (s) => t(s === 'ATT2' ? 'att2' : 'att3'), title: t('wheelTitle'), description: t('wheelDescription') }), { standalone: true }));
}
console.log(`Written to ${outDir}`);
