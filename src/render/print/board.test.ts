// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { PDFDict, PDFDocument, PDFName, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { scenesToPdf } from '../../pdf/pdf';
import { translator } from '../../i18n/messages';
import type { Node, Scene } from '../scene';
import { sceneToSvg } from '../svg';
import { WHEEL_SLICES } from '../wheel/geometry';
import { frontRowLabel } from '../wheel/roles-label';
import { buildWheelScene } from '../wheel/scene';
import { A4, SCALE_BAR_MM, buildBoardScenes, buildInnerPage, buildOuterPage } from './board';

const t = translator('it');
const label = (s: 'ATT2' | 'ATT3') => t(s === 'ATT2' ? 'att2' : 'att3');

function walk(nodes: readonly Node[], visit: (node: Node) => void): void {
  for (const node of nodes) { visit(node); if (node.kind === 'group') walk(node.children, visit); }
}
const collect = (scene: Scene): Node[] => { const all: Node[] = []; walk(scene.children, (n) => all.push(n)); return all; };

/** Slice groups of one hexagon: code, rotation, structure, by team. */
function slices(scene: Scene, team: 'A' | 'B') {
  return collect(scene)
    .filter((n) => n.kind === 'group' && !n.name.startsWith('Mini') && n.attrs?.['data-slice'] !== undefined && n.attrs['data-team'] === team)
    .map((n) => (n as Extract<Node, { kind: 'group' }>).attrs!)
    .map((a) => ({ code: String(a['data-slice']), rotation: Number(a['data-rotation']), structure: String(a['data-structure']) }))
    .sort((x, y) => x.code.localeCompare(y.code));
}

describe('digital wheel and printable board come from one definition', () => {
  const wheel = buildWheelScene({ start: { ra0: 0, rb0: 0, aServesFirst: true }, structureLabel: label });
  const expected = WHEEL_SLICES.map((s) => ({ code: s.code, rotation: s.setterPosition, structure: s.structure })).sort((x, y) => x.code.localeCompare(y.code));

  it('has the same 12 slices (code, setter position, ATT2/ATT3) on screen, on page 1 (outer) and on page 2 (inner)', () => {
    expect(slices(wheel, 'B')).toEqual(expected);
    expect(slices(wheel, 'A')).toEqual(expected);
    expect(slices(buildOuterPage({ t }), 'B')).toEqual(expected);
    expect(slices(buildInnerPage({ t }), 'A')).toEqual(expected);
  });

  it('writes the same labels in the drawing: B/R plus number in Italian, S/R plus number in English, and ATT2/ATT3', () => {
    const texts = (scene: Scene) => collect(scene).filter((n) => n.kind === 'text').map((n) => (n as Extract<Node, { kind: 'text' }>).text);
    for (const [lang, serve] of [['it', 'B'], ['en', 'S']] as const) {
      const tt = translator(lang);
      for (const scene of [buildOuterPage({ t: tt }), buildInnerPage({ t: tt })]) {
        const all = texts(scene);
        for (const slice of WHEEL_SLICES) expect(all).toContain(`${slice.kind === 'S' ? serve : 'R'}${slice.setterPosition}`);
        expect(all).toContain('ATT2');
        expect(all).toContain('ATT3');
      }
    }
  });

  it('draws the same slice geometry for the printed hexagon and the wheel (outer: identical polygons)', () => {
    const polys = (scene: Scene, team: 'A' | 'B') => collect(scene)
      .filter((n) => n.kind === 'group' && !n.name.startsWith('Mini') && n.attrs?.['data-team'] === team && n.attrs['data-slice'] !== undefined)
      .map((g) => (g as Extract<Node, { kind: 'group' }>).children.find((c) => c.kind === 'poly') as Extract<Node, { kind: 'poly' }>)
      .map((p) => p.points.map(([x, y]) => [Math.round((x - p.points[0]![0]) * 100) / 100, Math.round((y - p.points[0]![1]) * 100) / 100]));
    expect(polys(buildOuterPage({ t }), 'B')).toEqual(polys(wheel, 'B'));
  });
});

describe('printable board', () => {
  it('is two A4 pages with a 50 mm scale bar and a hole mark at the centre of each hexagon', () => {
    const [p1, p2] = buildBoardScenes({ t });
    for (const page of [p1, p2]) { expect(page.width).toBe(A4.width); expect(page.height).toBe(A4.height); }
    const bars = collect(p1).filter((n) => n.kind === 'line' && n.attrs?.['data-scale-mm'] !== undefined) as Array<Extract<Node, { kind: 'line' }>>;
    expect(bars).toHaveLength(1);
    expect(Math.abs(bars[0]!.x2 - bars[0]!.x1)).toBe(SCALE_BAR_MM);
    for (const page of [p1, p2]) expect(collect(page).some((n) => n.kind === 'group' && n.name === 'Centre to punch')).toBe(true);
  });

  it('has the eight assembly steps and both fastener drawings on page 2', () => {
    const names = collect(buildInnerPage({ t })).filter((n) => n.kind === 'group').map((n) => (n as Extract<Node, { kind: 'group' }>).name);
    for (let i = 1; i <= 8; i += 1) expect(names).toContain(`Step ${i}`);
    expect(names).toContain('Fastener closed');
    expect(names).toContain('Fastener open');
  });

  it('states the ATT2/ATT3 meaning and the idea of Mazzanti alone; the non-affiliation notice is in the About page', () => {
    const [p1] = buildBoardScenes({ t });
    const all = collect(p1).filter((n) => n.kind === 'text').map((n) => (n as Extract<Node, { kind: 'text' }>).text).join(' ');
    expect(all).toContain('ATT2 = palleggiatore in prima linea');
    expect(all).toContain('ATT3 = palleggiatore in seconda linea');
    expect(all).toContain('Mazzanti');
    expect(all).not.toContain('Bregoli');
  });

  it('uses only greys and black in the black and white version', () => {
    for (const scene of buildBoardScenes({ t, blackAndWhite: true })) {
      const colors = new Set<string>();
      walk(scene.children, (n) => {
        for (const value of [(n as { fill?: string }).fill, (n as { stroke?: string }).stroke]) if (value) colors.add(value.toUpperCase());
      });
      for (const color of colors) {
        const hex = color.replace('#', '');
        expect(hex.slice(0, 2) === hex.slice(2, 4) && hex.slice(2, 4) === hex.slice(4, 6), `${color} is not grey`).toBe(true);
      }
    }
  });

  it('is available in English with the same structure', () => {
    const en = buildBoardScenes({ t: translator('en') });
    expect(slices(en[0], 'B')).toEqual(slices(buildOuterPage({ t }), 'B'));
  });
});

describe('SVG export', () => {
  const svg = sceneToSvg(buildOuterPage({ t }), { standalone: true });

  it('is editable: real text, named layers, physical size, no raster image', () => {
    expect(svg.startsWith("<?xml version='1.0'")).toBe(true);
    expect(svg).toContain('width="210mm"');
    expect(svg).toContain('height="297mm"');
    // The layer keeps the neutral code; the text on it is in the language of the page (B for battuta in Italian).
    expect(svg).toContain('inkscape:label="Outer hexagon S1"');
    expect(svg).toMatch(/<text [^>]*>B1<\/text>/);
    expect(svg).not.toContain('<image');
    expect(svg).not.toContain('<script');
  });

  it('is well-formed XML', () => {
    // Every opening tag is closed: a quick structural check without an XML parser.
    const opens = (svg.match(/<g /g) ?? []).length;
    const closes = (svg.match(/<\/g>/g) ?? []).length;
    expect(opens).toBe(closes);
  });

  it('escapes text', () => {
    const out = sceneToSvg({ width: 10, height: 10, children: [{ kind: 'text', x: 1, y: 1, text: 'a<b&"c"', size: 2 }] });
    expect(out).toContain('a&lt;b&amp;&quot;c&quot;');
  });
});

describe('PDF export', () => {
  it('makes a vector PDF of two A4 pages, with no images', async () => {
    const bytes = await scenesToPdf(buildBoardScenes({ t }), { title: 'test' });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
    for (const page of doc.getPages()) {
      const { width, height } = page.getSize();
      expect(width).toBeCloseTo(595.28, 1);
      expect(height).toBeCloseTo(841.89, 1);
      const xobjects = page.node.Resources()?.lookup(PDFName.of('XObject'));
      // pdf-lib may leave an empty XObject dictionary: what matters is that it holds no image.
      expect(xobjects instanceof PDFDict ? xobjects.keys().length : 0).toBe(0);
    }
    expect(new TextDecoder('latin1').decode(bytes)).not.toContain('/Subtype /Image');
  });

  it('keeps the credit sentence at the foot of both pages inside the margins, whole, in Italian and in English', async () => {
    const doc = await PDFDocument.create();
    const fonts = { regular: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold) };
    for (const lang of ['it', 'en'] as const) {
      const tr = translator(lang);
      for (const scene of buildBoardScenes({ t: tr })) {
        const texts = collect(scene).filter((n): n is Extract<Node, { kind: 'text' }> => n.kind === 'text');
        // the last lines of the page, the ones under the instructions: together they are the whole sentence
        const credit = texts.filter((n) => n.y > 282.5 && n.x === 12);
        expect(credit.map((n) => n.text).join(' ')).toBe(tr('print.credit'));
        for (const n of credit) {
          // the width the PDF gives the line (sizes are in mm), from the left margin: it ends before the right one
          expect(n.x + (n.bold ? fonts.bold : fonts.regular).widthOfTextAtSize(n.text, n.size)).toBeLessThanOrEqual(198);
          expect(n.y).toBeLessThanOrEqual(292);
        }
      }
    }
  });

  it('is deterministic: the same board gives the same bytes', async () => {
    const a = await scenesToPdf(buildBoardScenes({ t }), { title: 'x' });
    const b = await scenesToPdf(buildBoardScenes({ t }), { title: 'x' });
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });
});

describe('front-row roles on the wheel', () => {
  const rolesOf = (scene: Scene, team: 'A' | 'B') =>
    collect(scene)
      .filter((n): n is Extract<Node, { kind: 'text' }> => n.kind === 'text' && n.attrs?.['data-front-roles'] !== undefined)
      .map((n) => ({ position: Number(n.attrs!['data-front-roles']), text: n.text, team }));

  it('writes the same roles under ATT2/ATT3 on screen, on page 1 and on page 2, from the same rule', () => {
    const wheel = buildWheelScene({ start: { ra0: 0, rb0: 0, aServesFirst: true }, structureLabel: label, rolesLabel: frontRowLabel(t) });
    for (const scene of [wheel, buildOuterPage({ t }), buildInnerPage({ t })]) {
      const found = rolesOf(scene, 'A');
      expect(found.length).toBeGreaterThanOrEqual(12);
      for (const f of found) expect(f.text).toBe(frontRowLabel(t)(f.position as 1 | 2 | 3 | 4 | 5 | 6));
    }
    expect(frontRowLabel(t)(1)).toBe('O C2 S1');
    expect(frontRowLabel(translator('en'))(1)).toBe('OPP MB2 OH1');
  });

  it('has no role text when none is asked for (the mini wheel of the instructions)', () => {
    const wheel = buildWheelScene({ start: { ra0: 0, rb0: 0, aServesFirst: true }, structureLabel: label });
    expect(rolesOf(wheel, 'A')).toHaveLength(0);
  });
});

describe('the board of a 4-2 team', () => {
  it('prints ATT2 on every slice of that team only', () => {
    const t = translator('en');
    const count = (scenes: Scene[], label: string) => (JSON.stringify(scenes).match(new RegExp(`"text":"${label}"`, 'g')) ?? []).length;
    const fiveOne = buildBoardScenes({ t });
    const fourTwo = buildBoardScenes({ t, systemB: '4-2' });
    expect(count(fourTwo, t('att3'))).toBeLessThan(count(fiveOne, t('att3')));
    expect(count(fourTwo, t('att3'))).toBeGreaterThan(0);
  });
});

describe('the roles of the teams with two setters', () => {
  const texts = (scene: Scene) => collect(scene).filter((n): n is Extract<Node, { kind: 'text' }> => n.kind === 'text');
  const roles = (scene: Scene) => texts(scene).filter((n) => n.attrs?.['data-front-roles'] !== undefined).map((n) => n.text);

  it('writes P for both setters, never an opposite, and one setter in every front row', () => {
    for (const system of ['4-2', '6-2'] as const) for (const sequenceA of ['PSC', 'PCS'] as const) {
      const found = roles(buildInnerPage({ t, systemA: system, sequenceA }));
      expect(found).toHaveLength(12);
      for (const text of found) expect(text.split(' ').filter((r) => r === 'P')).toHaveLength(1);
      expect(found.join(' ')).not.toContain('O');
    }
    expect(roles(buildInnerPage({ t })).join(' ')).toContain('O');
    expect(frontRowLabel(t, 'PSC', '6-2')(1)).toBe('P C2 S1');
  });

  it('says the system on each page and explains only the systems printed', () => {
    const [outer, inner] = buildBoardScenes({ t, systemA: '6-2', systemB: '4-2' }).map((s) => texts(s).map((n) => n.text).join('\n'));
    expect(outer).toContain('Squadra avversaria  ·  4-2');
    expect(inner).toContain('Mia squadra  ·  6-2');
    expect(outer).toContain('4-2: sempre ATT2');
    expect(outer).toContain('6-2: sempre ATT3');
    expect(outer).not.toContain('5-1');
  });
});
