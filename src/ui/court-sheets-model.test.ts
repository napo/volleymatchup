// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { phasesOf } from '../core/clash/phases';
import { demoSetup } from '../core/team/demo';
import { translator } from '../i18n/messages';
import { courtPdfScenes, localDate, phaseLine, SHEET_FORMATS, type SheetFormat } from './court-sheets-model';
import { sidesOf } from './roster-state';

const { teams, lineups } = demoSetup();
const pick = { ownTeamId: teams[0]!.id, ownLineupId: lineups.find((l) => l.teamId === teams[0]!.id)!.id, oppTeamId: teams[1]!.id, oppLineupId: lineups.find((l) => l.teamId === teams[1]!.id)!.id };
const start = { ra0: 0, rb0: 0, aServesFirst: true } as const;
const build = (format: SheetFormat, lang: 'it' | 'en' = 'it') => courtPdfScenes({ date: '09/12/2026', phases: phasesOf(0, 0, true), t: translator(lang), format, start, ownName: 'Hollywood Blockers', oppName: 'Melodic Spikers', sidesOf: (a, b) => sidesOf({ teams, lineups, pick }, a, b) });

describe('courts PDF formats', () => {
  it('offers the booklet first', () => { expect(SHEET_FORMATS[0]).toBe('booklet'); });

  it('has the pages of each format: A4 portrait 3, A4 landscape 6, booklet 8 sheets, reading order 16 A5 pages', () => {
    expect(build('portrait').map((s) => [s.width, s.height])).toEqual(Array(3).fill([210, 297]));
    expect(build('landscape').map((s) => [s.width, s.height])).toEqual(Array(6).fill([297, 210]));
    expect(build('booklet').map((s) => [s.width, s.height])).toEqual(Array(8).fill([296, 210]));
    expect(build('booklet-reading').map((s) => [s.width, s.height])).toEqual(Array(16).fill([148, 210]));
  });

  it('writes the same 12 phase titles in every format, in the language asked', () => {
    const titles = (format: SheetFormat, lang: 'it' | 'en') => JSON.stringify(build(format, lang)).match(/\d+\. (Noi|We)[^"]*/g)?.length;
    for (const f of SHEET_FORMATS) expect(titles(f, 'it')).toBeGreaterThanOrEqual(12);
    expect(JSON.stringify(build('portrait', 'en'))).toContain('We are serving in P1 - Opponents are receiving in P1');
  });

  it('says the phase like the arrows do, each side with a capital', () => {
    const phase = phasesOf(0, 0, true)[1]!;
    expect(phaseLine(translator('it'), phase)).toBe('Noi in ricezione su P1 - Avversari in battuta su P6');
  });

  it('draws the players of the chosen lineups on the courts', () => {
    const sheet = JSON.stringify(build('booklet-reading')[3]);
    expect(sheet).toContain('"10"');
    expect(sheet).not.toContain('Fogliati'); // the numbers only, never the names
  });

  it('puts the header and the footer on every page, and the logo, the address and the idea on the cover of the booklet', () => {
    const texts = (page: unknown) => (JSON.stringify(page).match(/"text":"[^"]*"/g) ?? []).map((x) => x.slice(8, -1));
    const header = "MatchUp - l'arte degli incastri nella pallavolo - da un'idea di Davide Mazzanti";
    for (const f of ['portrait', 'landscape'] as const) {
      for (const page of build(f)) {
        expect(texts(page)).toContain(header);
        expect(texts(page).some((x) => x.startsWith('Creato con MatchUp il 09/12/2026 - software sviluppato da napo'))).toBe(true);
        expect(texts(page).some((x) => x.includes('https://matchup.volleyserve.it'))).toBe(true);
        expect(texts(page).some((x) => x.includes('Software libero'))).toBe(true);
      }
    }
    const pages = build('booklet-reading');
    expect(pages).toHaveLength(16);
    // The cover: the logo as vector drawing, the address, the sentence of the idea; no header.
    const cover = texts(pages[0]);
    expect(cover).not.toContain(header);
    expect(cover).toContain('https://matchup.volleyserve.it');
    expect(cover.join(' ')).toContain('Davide Mazzanti: due esagoni concentrici');
    expect(JSON.stringify(pages[0]).match(/"kind":"(poly|path|circle|line)"/g)!.length).toBeGreaterThan(20);
    // Every page with content, from the second one, has the header; the footer is in all.
    for (const page of pages.slice(1)) expect(texts(page)).toContain(header);
    for (const page of pages) expect(texts(page).some((x) => x.startsWith('Creato con MatchUp'))).toBe(true);
  });

  it('writes the header and the footer in English when the language is English', () => {
    const all = JSON.stringify(build('portrait', 'en'));
    expect(all).toContain('MatchUp - the art of matchups in volleyball - from an idea by Davide Mazzanti');
    expect(all).toContain('Created with MatchUp on 09/12/2026 - software developed by napo');
  });

  it('writes the date in the format of the language chosen: DD/MM/YYYY in Italian, with two digits', () => {
    const day = new Date(2026, 0, 5);
    expect(localDate('it', day)).toBe('05/01/2026');
    expect(localDate('en-GB', day)).toBe('05/01/2026');
    expect(localDate('it', new Date(2026, 11, 9))).toBe('09/12/2026');
  });
});
