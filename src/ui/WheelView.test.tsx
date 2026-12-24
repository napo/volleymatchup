// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs';
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { countClashes, phasesOf } from '../core/clash/phases';
import { DB_NAME, closeDatabase } from '../storage/db';
import { App } from './App';
import { rotationIndexFromSetterPosition } from '../core/rotation/types';
import { emptyTactics } from '../core/tactics/types';
import { saveTactics } from '../storage/tactics';
import { makeRecord, saveMatch } from '../storage/matches';
import { sample } from '../core/stats/test-data';

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => {
  cleanup();
  await closeDatabase();
  indexedDB.deleteDatabase(DB_NAME);
});

const chooseLanguage = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name: /^(Lingua|Language):/ }));
  fireEvent.click(await screen.findByRole('menuitemradio', { name }));
};

async function open() {
  render(<App />);
  const group = await screen.findByRole('group', { name: /Rotellina matchup/ });
  return group;
}
/** The phase counter under the wheel (the court shows the same counter above it). */
const wheelCounter = (text?: string) => {
  const strong = document.querySelector('[data-phase-summary] strong');
  return text === undefined ? strong : strong?.textContent === text ? strong : null;
};
const clashCounts = () => Object.fromEntries([...document.querySelectorAll('[data-clash]')].map((li) => [li.getAttribute('data-clash'), Number(li.getAttribute('data-count'))]));
const selectedSlots = (container: HTMLElement) => [...container.querySelectorAll('.wheel-stage [data-mark="selected"]')];

describe('wheel, court and structure counts share one state', () => {
  it('opens on the wheel, with the wheel as the default view and phase 1 selected', async () => {
    await open();
    expect(screen.getByRole('heading', { name: 'Rotellina matchup' })).toBeTruthy();
    expect(wheelCounter()).toBeTruthy();
    expect(document.querySelector('[data-view="tactics-panel"]')).toBeTruthy();
    expect(document.querySelector('[data-view="tactical-table"]')).toBeNull();
    expect(document.querySelector('.wheel-stage svg')).toBeTruthy();
  });

  it('shows the four ATT2/ATT3 combinations with how many of the 12 phases each one has, read from the phases of the wheel', async () => {
    await open();
    const expected = countClashes(phasesOf(0, 0, true));
    expect(clashCounts()).toEqual(expected);
    expect((Object.values(clashCounts()) as number[]).reduce((a, b) => a + b, 0)).toBe(12);
    // The example of Mazzanti's board, P1 against P1 with our team serving (BP: 3,3,3,2,2,2 rows of ATT3 ...): 5 + 1 + 1 + 5.
    expect(expected).toEqual({ ATT2_ATT2: 5, ATT2_ATT3: 1, ATT3_ATT2: 1, ATT3_ATT3: 5 });
  });

  it('selecting the first phase of a combination updates the phase and the outlined slice of the wheel', async () => {
    await open();
    const phases = phasesOf(0, 0, true);
    const target = phases.find((p) => p.clash === 'ATT3_ATT2')!;
    fireEvent.click(document.querySelector('[data-clash="ATT3_ATT2"] button')!);
    await waitFor(() => expect(wheelCounter(`Fase ${target.index + 1} di 12`)).toBeTruthy());
    expect(document.querySelector('[data-clash].is-selected')?.getAttribute('data-clash')).toBe('ATT3_ATT2');
    // The outlined slices of the wheel are the pair of that phase: our code and theirs.
    const labels = selectedSlots(document.body).map((el) => el.getAttribute('data-slice'));
    expect(labels).toEqual(expect.arrayContaining([target.A.code, target.B.code]));
  });

  it('selecting a slice on the wheel marks the combination of that phase', async () => {
    await open();
    const phases = phasesOf(0, 0, true);
    const target = phases[3]!;
    const slice = document.querySelector(`.wheel-stage g[data-team="B"][data-slice="${target.B.code}"]`)!;
    fireEvent.click(slice.querySelector('polygon')!);
    await waitFor(() => expect(wheelCounter(`Fase ${target.index + 1} di 12`)).toBeTruthy());
    expect(document.querySelector('[data-clash].is-selected')?.getAttribute('data-clash')).toBe(target.clash);
  });

  it('keeps the counts in step when the first serve changes', async () => {
    await open();
    fireEvent.click(document.querySelector('[data-first-serve="B"]')!);
    await waitFor(() => expect(document.querySelector('[data-first-serve="B"]')?.getAttribute('aria-pressed')).toBe('true'));
    const first = document.querySelector('[data-phase-summary]')!;
    // one sentence says who serves: the line with BP and CP that repeated it is gone
    expect(first.querySelector('[data-phase-sentence]')?.getAttribute('data-phase-sentence')).toBe('R1-S1');
    expect(first.textContent).not.toMatch(/\(BP\)|\(CP\)/);
    expect(clashCounts()).toEqual(countClashes(phasesOf(0, 0, false)));
  });

  it('turns the inner hexagon with the keyboard and the buttons, and resets', async () => {
    const stage = await open();
    const startA = () => (document.querySelector('[data-start-select="A"]') as HTMLSelectElement).value;
    expect(startA()).toBe('0');
    fireEvent.keyDown(document.querySelector('.wheel-stage')!, { key: 'ArrowRight' });
    await waitFor(() => expect(startA()).toBe('5'));
    fireEvent.click(document.querySelector('[data-turn="back"]')!);
    await waitFor(() => expect(startA()).toBe('0'));
    fireEvent.click(document.querySelector('[data-turn="forward"]')!);
    await waitFor(() => expect(startA()).toBe('5'));
    // the button says what it does to the wheel; "Ricomincia", which removes teams and requests, is not there when there is nothing to remove
    expect(document.querySelector('[data-reset="true"]')!.textContent).toBe('Riporta a P1-P1');
    expect(document.querySelector('[data-reset-all]')).toBeNull();
    fireEvent.click(document.querySelector('[data-reset="true"]')!);
    await waitFor(() => expect(startA()).toBe('0'));
    expect(stage).toBeTruthy();
  });

  it('with no team chosen says where to begin: the Teams section and the tutorial, opened from the wheel', async () => {
    await open();
    const hint = document.querySelector('[data-first-steps]') as HTMLElement;
    expect(hint.textContent).toMatch(/Per cominciare scegli le tue squadre/);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(within(hint).getByRole('button', { name: 'Guarda il tutorial' }));
    const tutorial = await screen.findByRole('dialog');
    fireEvent.click(within(tutorial).getByRole('button', { name: 'Chiudi' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(within(hint).getByRole('button', { name: 'Vai a Squadre' }));
    expect(await screen.findByRole('heading', { name: 'Squadre e rose' })).toBeTruthy();
    // with the teams chosen the wheel has no more to say, and "Ricomincia" has something to remove
    fireEvent.click(screen.getByRole('button', { name: 'Usa le squadre di esempio' }));
    fireEvent.click(document.querySelector('[data-nav="wheel"]')!);
    expect(await screen.findByLabelText('Partenza Hollywood Blockers')).toBeTruthy();
    // the phase in words carries the same names as the starts, not "noi" and "avversari"
    fireEvent.click(screen.getByRole('tab', { name: 'Campo della fase' }));
    expect(document.querySelector('[data-court-nav] [data-phase-sentence]')!.textContent).toBe('Hollywood Blockers in battuta su P1 - Melodic Spikers in ricezione su P1');
    expect(document.querySelector('[data-first-steps]')).toBeNull();
    expect(document.querySelector('[data-reset-all]')).toBeTruthy();
  });

  it('does not give ATT2 or ATT3 a positive or negative value by itself: no rating and no judgement in the counts', async () => {
    await open();
    expect(document.querySelectorAll('.clashes select')).toHaveLength(0);
    const text = document.querySelector('[data-view="structure-counts"]')!.textContent!;
    expect(text).not.toMatch(/Favorevole|Da evitare|Neutra/);
    expect(text).toMatch(/non è favorevole in assoluto/);
  });

  it('remembers the choices when the app is opened again', async () => {
    await open();
    await waitFor(() => expect(document.documentElement.dataset.ready).toBe('true'));
    fireEvent.change(document.querySelector('[data-start-select="B"]')!, { target: { value: '3' } });
    await waitFor(() => expect((document.querySelector('[data-start-select="B"]') as HTMLSelectElement).value).toBe('3'));
    cleanup();
    await closeDatabase();
    await open();
    // The app shows at once with the defaults, then applies what was stored.
    await waitFor(() => expect((document.querySelector('[data-start-select="B"]') as HTMLSelectElement).value).toBe('3'));
  });

  it('credits the idea to Mazzanti alone in the About page, with the article and video links as references', async () => {
    await open();
    fireEvent.click(document.querySelector('[data-nav="info"]')!);
    fireEvent.click(await screen.findByRole('tab', { name: 'Crediti' }));
    const credit = await screen.findByText(/Davide Mazzanti/);
    expect(credit.textContent).not.toMatch(/Bregoli/);
    const hrefs = [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('https://dal15al25.gazzetta.it/2017/09/27/la-lavagnetta-magica-di-mazzanti/');
    expect(hrefs).toContain('https://www.youtube.com/watch?v=2zjC1N8WP1A');
  });

  it('switches to English', async () => {
    await open();
    fireEvent.click(document.querySelector('summary')!);
    await chooseLanguage('English');
    await waitFor(() => expect(wheelCounter('Phase 1 of 12')).toBeTruthy());
  });
});

describe('the inner hexagon turns instead of jumping', () => {
  type Call = { frames: Array<{ transform: string }>; options: { duration: number } };
  const calls: Call[] = [];
  beforeEach(() => {
    calls.length = 0;
    (Element.prototype as unknown as { animate: unknown }).animate = function (frames: Call['frames'], options: Call['options']) { calls.push({ frames, options }); return {}; };
  });
  afterEach(() => { delete (Element.prototype as unknown as { animate?: unknown }).animate; });

  const angle = (c: Call): number => Number(/rotate\((-?[\d.]+)deg\)/.exec(c.frames[0]!.transform)![1]);

  it('does not animate when the wheel opens, animates a turn by one position and ends at rest', async () => {
    await open();
    expect(calls).toHaveLength(0);
    fireEvent.click(document.querySelector('[data-turn="forward"]')!);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.frames[1]!.transform).toBe('rotate(0deg)');
    expect(Math.abs(angle(calls[0]!))).toBe(60);
    expect(calls[0]!.options.duration).toBeGreaterThan(100);
    fireEvent.click(document.querySelector('[data-turn="back"]')!);
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(angle(calls[1]!)).toBe(-angle(calls[0]!)); // the other way round
  });

  it('animates the one that turns: the start of the opponent does not turn the inner hexagon', async () => {
    await open();
    fireEvent.change(document.querySelector('[data-start-select="B"]')!, { target: { value: '3' } });
    await waitFor(() => expect(document.querySelector('[data-start-select="B"]')).toBeTruthy());
    // changing the opponent start moves the alignment too (the outer one is fixed): a turn is shown for the inner group
    expect(calls.every((c) => Math.abs(angle(c)) <= 180)).toBe(true);
  });

  it('does not animate with "No animations"', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Accessibilità e aspetto' }));
    fireEvent.click(screen.getByLabelText('Niente animazioni'));
    fireEvent.click(document.querySelector('[data-turn="forward"]')!);
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toHaveLength(0);
  });
});

describe('court phase arrows', () => {
  it('step the phase from above the court: the court counter, the wheel counter and the outlined slice follow', async () => {
    await open();
    fireEvent.click(screen.getByRole('tab', { name: 'Campo della fase' }));
    const next = document.querySelector('[data-court-nav-button="next"]') as HTMLElement;
    const prev = document.querySelector('[data-court-nav-button="previous"]') as HTMLElement;
    const counter = () => document.querySelector('[data-court-nav] strong')?.textContent;
    expect(counter()).toBe('Fase 1 di 12');
    fireEvent.click(next);
    await waitFor(() => expect(counter()).toBe('Fase 2 di 12'));
    expect(wheelCounter()?.textContent).toBe('Fase 2 di 12');
    fireEvent.click(prev);
    fireEvent.click(prev);
    await waitFor(() => expect(counter()).toBe('Fase 12 di 12'));
  });

  it('keeps the starting phase outlined in its own mark while another phase is chosen', async () => {
    await open();
    fireEvent.click(screen.getByRole('tab', { name: 'Campo della fase' }));
    fireEvent.click(document.querySelector('[data-court-nav-button="next"]') as HTMLElement);
    await waitFor(() => expect(wheelCounter()?.textContent).toBe('Fase 2 di 12'));
    const marks = (kind: string) => [...document.querySelectorAll(`.wheel-stage [data-mark="${kind}"]`)];
    expect(marks('start').length).toBeGreaterThan(0);
    const startSlices = marks('start').map((e) => e.getAttribute('data-slice'));
    const selectedSlices = marks('selected').map((e) => e.getAttribute('data-slice'));
    expect(selectedSlices).not.toEqual(startSlices);
    expect(marks('start')[0]!.getAttribute('stroke')).not.toBe(marks('selected')[0]!.getAttribute('stroke'));
  });
});

describe('phase sentence', () => {
  it('says the phase in words and highlights the action and the rotations, in both languages', async () => {
    await open();
    fireEvent.click(screen.getByRole('tab', { name: 'Campo della fase' }));
    const sentence = () => document.querySelector('[data-court-nav] [data-phase-sentence]') as HTMLElement;
    expect(sentence().textContent).toBe('noi in battuta su P1 - avversari in ricezione su P1');
    expect([...sentence().querySelectorAll('.hl')].map((e) => e.textContent)).toEqual(['battuta', 'P1', 'ricezione', 'P1']);
    fireEvent.click(document.querySelector('[data-court-nav-button="next"]') as HTMLElement);
    await waitFor(() => expect(sentence().textContent).toBe('noi in ricezione su P1 - avversari in battuta su P6'));
    await chooseLanguage('English');
    await waitFor(() => expect(sentence().textContent).toBe('we are receiving in P1 - opponents are serving in P6'));
  });
});

/** Makes the window say it is as large as asked (jsdom has no layout): the one-window layout of the wheel page is chosen from this. */
function fakeWindow(width: number, height: number, coarse = false): () => void {
  const before = window.matchMedia;
  window.matchMedia = ((query: string) => {
    const w = Number(/min-width: (\d+)px/.exec(query)?.[1] ?? 0);
    const h = Number(/min-height: (\d+)px/.exec(query)?.[1] ?? 0);
    const max = Number(/max-width: (\d+)px/.exec(query)?.[1] ?? Infinity);
    return { matches: query.includes('pointer') ? coarse : width >= w && height >= h && width <= max, media: query, addEventListener: () => {}, removeEventListener: () => {} };
  }) as unknown as typeof window.matchMedia;
  return () => { window.matchMedia = before; };
}

describe('the wheel page in one window (wide screens) and as a scrolling page (phones)', () => {
  it('scrolling page: the starts and the two buttons, then the hexagon and its phase row, then the three side tabs with the court first', async () => {
    await open();
    expect(document.documentElement.dataset.fit).toBeUndefined();
    expect(document.querySelector('.wheel-view')!.getAttribute('data-fit')).toBe('false');
    const main = document.getElementById('wheel-main')!;
    expect(main.getAttribute('data-view')).toBe('wheel');
    // one block of controls above the hexagon: nothing else before it but the first-step buttons
    const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const controls = main.querySelector('.wheel-controls')!;
    expect(controls.querySelector('[data-start-select="A"]')).toBeTruthy();
    expect(controls.querySelector('[data-start-select="B"]')).toBeTruthy();
    expect(controls.querySelector('[data-first-serve="A"]')).toBeTruthy();
    expect(controls.querySelector('[data-open-advisor]')!.textContent).toBe('Scegli la partenza');
    expect(controls.querySelector('[data-today-open]')!.textContent).toBe('Partita di oggi');
    const stage = main.querySelector('.wheel-stage')!;
    expect(before(main.querySelector('[data-first-steps]')!, controls)).toBe(true);
    expect(before(controls, stage)).toBe(true);
    expect(before(stage, main.querySelector('[data-turn="back"]')!)).toBe(true);
    // the phase row is the last thing of the wheel: the tabs and the court come right after it
    expect(main.lastElementChild!.lastElementChild).toBe(main.querySelector('.phase-nav'));
    const summary = main.querySelector('[data-phase-summary]')!;
    expect(summary.getAttribute('role')).toBe('region');
    expect(summary.getAttribute('aria-label')).toBe('Fase scelta');
    expect(summary.getAttribute('tabindex')).toBe('0');
    const side = document.getElementById('wheel-side')!;
    expect(side.firstElementChild!.getAttribute('role')).toBe('tablist');
    expect(screen.getAllByRole('tab').map((x) => x.textContent)).toEqual(['Campo della fase', 'Richieste', 'Partita di oggi']);
    // each panel is a named region that can take the focus (it scrolls inside itself on a wide screen)
    for (const id of ['ws-court-panel', 'ws-tactics-panel', 'ws-today-panel']) {
      const panel = document.getElementById(id)!;
      expect(panel.getAttribute('tabindex')).toBe('0');
      expect(document.getElementById(panel.getAttribute('aria-labelledby')!)!.getAttribute('role')).toBe('tab');
    }
    // in the court panel the court is first: the arrows of the phase, the orientation and the help follow it
    const court = document.querySelector('#ws-court-panel [data-testid="court"]')!;
    const card = document.querySelector('[data-view="phase-court"]')!;
    expect(card.querySelector(':scope > :not(h2)')).toBe(court);
    expect(before(court, card.querySelector('[data-court-nav]')!)).toBe(true);
    expect(before(court, screen.getByRole('group', { name: 'Orientamento' }))).toBe(true);
    expect(before(court, screen.getByText(/Il campo segue la fase scelta/))).toBe(true);
    // the links down to the court and to the requests are gone (the tabs are right under the phase row); the way back is after the panels
    expect(document.querySelector('[data-jump="down"]')).toBeNull();
    const back = side.querySelector('[data-jump-to="wheel"]') as HTMLAnchorElement;
    expect(back.getAttribute('href')).toBe('#wheel-main');
    expect(back.textContent).toContain('Torna alla rotellina matchup');
    expect(before(document.getElementById('ws-today-panel')!, back)).toBe(true);
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function scroll(this: Element) { scrolled.push(this.id); };
    fireEvent.click(back);
    expect(scrolled).toContain('wheel-main');
  });

  it('one window: the first step, the notice and the switch of the data are beside the hexagon, not above it', async () => {
    const restore = fakeWindow(1280, 800);
    try {
      await open();
      await waitFor(() => expect(document.documentElement.dataset.fit).toBe('wheel'));
      expect(document.querySelector('.wheel-view')!.getAttribute('data-fit')).toBe('true');
      const main = document.getElementById('wheel-main')!;
      const top = document.querySelector('#wheel-side > [data-side-top]')!;
      expect(top.querySelector('[data-first-steps]')!.getAttribute('role')).toBe('note');
      expect(main.querySelector('[data-first-steps]')).toBeNull();
      // above the hexagon only the row of the controls
      expect(main.querySelector(':scope > :not(h2)')!.classList.contains('wheel-controls')).toBe(true);
      // "Partita di oggi" opens in the side panel: the hexagon does not move
      fireEvent.click(screen.getByRole('button', { name: 'Partita di oggi' }));
      await waitFor(() => expect(document.querySelector('#ws-today-panel [data-today="on"]')).toBeTruthy());
      expect(screen.getByRole('tab', { name: 'Partita di oggi' }).getAttribute('aria-selected')).toBe('true');
      expect(main.querySelector('[data-today]')).toBeNull();
      // leaving the page gives the window back to the pages that scroll
      fireEvent.click(screen.getByRole('button', { name: 'Squadre' }));
      await waitFor(() => expect(document.documentElement.dataset.fit).toBeUndefined());
    } finally { restore(); }
  });

  it('is the scrolling page when the window is too low, and asks for a larger window with larger text', async () => {
    const restore = fakeWindow(1280, 600);
    try {
      await open();
      expect(document.documentElement.dataset.fit).toBeUndefined();
    } finally { restore(); cleanup(); }
    const again = fakeWindow(1200, 720);
    try {
      await open();
      await waitFor(() => expect(document.documentElement.dataset.fit).toBe('wheel'));
      fireEvent.click(screen.getByRole('button', { name: 'Accessibilità e aspetto' }));
      // 1200 x 720 is enough at the normal size (1180 x 700), not with the largest text (22 px: 1623 x 963)
      fireEvent.click(screen.getByRole('button', { name: 'Molto grande' }));
      await waitFor(() => expect(document.documentElement.dataset.fit).toBeUndefined());
    } finally { again(); }
  });

  it('names the two hexagons and the marks in short, with the whole sentence for who cannot see the drawing', async () => {
    await saveTactics({ ...emptyTactics(), intents: [{ id: 'i1', kind: 'structure', preference: 'want', priority: 1, mandatory: false, scope: { kind: 'all' }, note: '', mine: 'ATT3', theirs: 'ATT2' }] });
    await open();
    const marks = await waitFor(() => { const el = document.querySelector('.wheel-caption [data-marks-legend]'); expect(el).toBeTruthy(); return el!; });
    expect(marks.querySelector('[aria-hidden="true"]')!.textContent).toBe('✓ = favorita, ! = da evitare');
    expect(marks.querySelector('.visually-hidden')!.textContent).toMatch(/situazione favorita presente/);
    // the caption is with the drawing, after it and before the turn buttons
    const area = document.querySelector('.wheel-area')!;
    expect(area.firstElementChild!.querySelector('.wheel-stage')).toBeTruthy();
    expect(area.lastElementChild).toBe(marks.parentElement);
  });

  it('opens the requests and today\'s match in the side tabs, and slides to them on the scrolling page', async () => {
    await open();
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function scroll(this: Element) { scrolled.push(this.id); };
    fireEvent.click(screen.getByRole('tab', { name: 'Richieste' }));
    expect(screen.getByRole('tab', { name: 'Richieste' }).getAttribute('aria-selected')).toBe('true');
    expect(document.getElementById('ws-court-panel')!.hidden).toBe(true);
    fireEvent.click(document.querySelector('[data-today-open]') as HTMLElement);
    await waitFor(() => expect(scrolled).toContain('wheel-side'));
    expect(screen.getByRole('tab', { name: 'Partita di oggi' }).getAttribute('aria-selected')).toBe('true');
    expect(document.getElementById('ws-today-panel')!.hidden).toBe(false);
  });

  it('puts the PDF button next to the court of the phase and opens a window in the middle with the choice of format', async () => {
    await open();
    fireEvent.click(screen.getByRole('tab', { name: 'Campo della fase' }));
    const button = document.querySelector('[data-court-export]') as HTMLButtonElement;
    expect(button).toBeTruthy();
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    expect(button.textContent).toContain('PDF');
    expect(document.querySelector('#ws-court-panel')?.contains(button)).toBe(true);
    // To the right of "Mostra le descrizioni", in the same row.
    expect(button.parentElement!.querySelector('input[type="checkbox"]')).toBeTruthy();
    expect(button.parentElement!.lastElementChild).toBe(button);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(button);
    const dialog = screen.getByRole('dialog', { name: 'Esporta i 12 campi in PDF' });
    expect(dialog.querySelector('[data-download="courts-pdf"]')).toBeTruthy();
    expect(dialog.querySelectorAll('input[name="court-format"]')).toHaveLength(4);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('wheel help', () => {
  it('shows the front-row roles always and hides the usage text until the question mark is pressed', async () => {
    await open();
    expect(screen.queryByText(/Trascina o tocca l'esagono interno/)).toBeNull();
    expect(document.querySelector('.wheel-stage')!.textContent).toMatch(/P C1 S2|O C2 S1/);
    const toggle = screen.getByRole('button', { name: /Come si usa la rotellina/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(screen.getByText(/Trascina o tocca l'esagono interno/)).toBeTruthy();
    expect(document.querySelector('.wheel-stage')!.textContent).toMatch(/P C1 S2|O C2 S1/);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(toggle);
    expect(screen.queryByText(/Trascina o tocca l'esagono interno/)).toBeNull();
  });
});

function advance(times: number): void {
  for (let i = 0; i < times; i++) fireEvent.click(document.querySelector('[data-advisor-next-step]')!);
}

describe('tactics advisor, statistical analysis', () => {
  it('keeps a club in more championships apart, and the coach ticks which championships to use together', async () => {
    const rec = (id: string, championship: string, n: number) => makeRecord(id, sample(id, 0.6, 0.4, n, null), 'dvw', { championship, playedOn: `2026-0${n % 9 + 1}-10` });
    for (const r of [rec('demo-hollywood-blockers', 'Under 17', 1), rec('demo-hollywood-blockers', 'Coppa', 2), rec('demo-hollywood-blockers', 'Serie C', 3), rec('demo-melodic-spikers', 'Under 17', 4)]) await saveMatch(r);
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Squadre' }));
    fireEvent.click(screen.getByRole('button', { name: 'Nuova squadra' })); fireEvent.click(screen.getByRole('button', { name: 'Usa le squadre di esempio' }));
    fireEvent.click(await screen.findByRole('button', { name: 'MatchUp: vai alla rotellina' }));
    fireEvent.click(await screen.findByRole('button', { name: /Scegli la partenza: confronta/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Analisi prestazioni per rotazione/ }));
    // one row per championship, no sum
    await waitFor(() => expect(document.querySelectorAll('[data-team-row="demo-hollywood-blockers"]')).toHaveLength(3));
    const own = (c: string) => document.querySelector(`[data-team-row="demo-hollywood-blockers"][data-team-championship-row="${c}"] [data-team-own]`) as HTMLInputElement;
    // the demo teams pick it already, with no championship said: only one is used (the one with the most matches), never all
    await waitFor(() => expect(document.querySelectorAll('[data-team-row="demo-hollywood-blockers"] [data-team-own]:checked')).toHaveLength(1));
    expect(own('Coppa').checked).toBe(true);
    // the same squad in the league: ticked together
    fireEvent.click(own('Under 17'));
    await waitFor(() => expect(own('Under 17').checked).toBe(true));
    expect(own('Coppa').checked).toBe(true);
    expect(own('Serie C').checked).toBe(false);
    expect(document.querySelector('[data-team-data-picked]')!.textContent).toMatch(/Coppa, Under 17/);
    // untick one: the other stays
    fireEvent.click(own('Coppa'));
    await waitFor(() => expect(own('Coppa').checked).toBe(false));
    expect(own('Under 17').checked).toBe(true);
    // another team in the same column takes its place
    fireEvent.click(document.querySelector('[data-team-row="demo-melodic-spikers"] [data-team-own]')!);
    await waitFor(() => expect(own('Under 17').checked).toBe(false));
  });

  it('offers the analysis of the rotations: choose the teams from the archive, load more data, and turn the weighing on', async () => {
    const entry = (name: string, cp: number, bp: number) => ({ data: sample(name, cp, bp, 25, null), origin: 'manual' as const, savedAt: '' });
    for (const [id, e] of Object.entries({ 'demo-hollywood-blockers': entry('Hollywood Blockers', 0.62, 0.4), 'demo-melodic-spikers': entry('Melodic Spikers', 0.58, 0.38)})) await saveMatch(makeRecord(id, e.data, 'manual'));
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Squadre' }));
    fireEvent.click(screen.getByRole('button', { name: 'Nuova squadra' })); fireEvent.click(screen.getByRole('button', { name: 'Usa le squadre di esempio' }));
    fireEvent.click(await screen.findByRole('button', { name: 'MatchUp: vai alla rotellina' }));
    fireEvent.click(await screen.findByRole('button', { name: /Scegli la partenza: confronta/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Analisi prestazioni per rotazione/ }));
    await waitFor(() => expect(document.querySelector('[data-team-own="demo-hollywood-blockers"]')).toBeTruthy());
    fireEvent.click(document.querySelector('[data-team-own="demo-hollywood-blockers"]')!);
    fireEvent.click(document.querySelector('[data-team-opp="demo-melodic-spikers"]')!);
    // one team per column, never the same team in both
    fireEvent.click(document.querySelector('[data-team-opp="demo-hollywood-blockers"]')!);
    await waitFor(() => expect((document.querySelector('[data-team-own="demo-hollywood-blockers"]') as HTMLInputElement).checked).toBe(false));
    expect(document.querySelectorAll('[data-team-data-table] input[data-team-opp]:checked').length).toBe(1);
    fireEvent.click(document.querySelector('[data-team-own="demo-hollywood-blockers"]')!);
    fireEvent.click(document.querySelector('[data-team-opp="demo-melodic-spikers"]')!);
    await waitFor(() => expect((document.querySelector('[data-team-opp="demo-melodic-spikers"]') as HTMLInputElement).checked).toBe(true));
    // typed counts have no sequences: the card says where they come from
    fireEvent.click(document.querySelector('[data-team-card-open="demo-melodic-spikers"]')!);
    await waitFor(() => expect(document.querySelector('[data-team-card-no-sequence]')).toBeTruthy());
    expect(document.querySelector('[data-team-card]')!.textContent).toContain('Rotazioni migliori in ricezione');
    expect((document.querySelector('[data-team-own="demo-hollywood-blockers"]') as HTMLInputElement).checked).toBe(true);
    expect(document.querySelector('[data-advisor-stats-load]')).toBeTruthy();
    // the synthesis: switch serve / receive, the opponent start, the best start on the wheel with the phases read from the data
    fireEvent.click(document.querySelector('[data-stats-advisor-analyse]')!);
    await waitFor(() => expect(document.querySelector('[data-stats-advisor="synthesis"]')).toBeTruthy());
    const synthSwitch = () => within(document.querySelector('[data-stats-advisor="synthesis"]') as HTMLElement).getAllByRole('switch')[0]!;
    expect(document.querySelector('[data-synth-usual]')!.getAttribute('data-synth-usual')).toBe('none');
    expect(synthSwitch().getAttribute('aria-checked')).toBe('true');
    expect(document.querySelector('[data-synth-best]')).toBeTruthy();
    expect(document.querySelectorAll('.synth-wheel [data-edge]').length).toBe(12);
    expect(document.querySelectorAll('.synth-wheel [data-edge-sign]').length).toBe(12);
    expect(document.querySelector('[data-synth-counts]')!.textContent).toMatch(/vantaggio \(\+\) \d+/);
    fireEvent.click(document.querySelector('[data-synth-opp="4"]')!);
    expect(document.querySelector('[data-synth-opp="4"]')!.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(synthSwitch());
    expect(synthSwitch().getAttribute('aria-checked')).toBe('false');
    const best = document.querySelector('[data-synth-best]')!.getAttribute('data-synth-best');
    // the coach turns my team to see another start, then goes back to the best one
    fireEvent.click(document.querySelector('[data-synth-turn="forward"]')!);
    expect(document.querySelector('[data-synth-shown]')!.textContent).toMatch(/è la [2-6]ª delle 6 partenze/);
    // the six starts, most competitive first, the one on the hexagon marked
    expect(document.querySelectorAll('[data-synth-ladder] button')).toHaveLength(6);
    expect(document.querySelectorAll('[data-synth-ladder] button[aria-pressed="true"]')).toHaveLength(1);
    expect(document.querySelector('[data-synth-range]')!.textContent).toMatch(/6 partenze/);
    expect(document.querySelectorAll('.synth-wheel [data-edge]').length).toBe(12);
    fireEvent.click(document.querySelector('[data-synth-turn="best"]')!);
    expect(document.querySelector('[data-synth-shown]')).toBeNull();
    // the fifth set is estimated to 15, and says so
    expect(document.querySelector('[data-synth-target]')!.getAttribute('data-synth-target')).toBe('25');
    fireEvent.click(within(document.querySelector('[data-stats-advisor="synthesis"]') as HTMLElement).getAllByRole('switch')[1]!);
    expect(document.querySelector('[data-synth-target]')!.getAttribute('data-synth-target')).toBe('15');
    // the estimate is a help, not an oracle: how uncertain it is, on request
    expect(document.querySelector('.uncertainty')!.textContent).toMatch(/non un oracolo/);
    fireEvent.click(document.querySelector('[data-uncertainty-run]')!);
    await waitFor(() => expect(document.querySelector('[data-uncertainty="done"]')).toBeTruthy(), { timeout: 15000 });
    const [lo, hi] = document.querySelector('[data-uncertainty-range]')!.getAttribute('data-uncertainty-range')!.split('-').map(Number);
    expect(lo!).toBeLessThanOrEqual(hi!);
    expect(document.querySelector('[data-uncertainty-better]')).toBeTruthy();
    fireEvent.click(document.querySelector('[data-stats-advisor-apply]')!);
    await waitFor(() => expect(document.querySelector('[data-view="tactics-advisor"]')).toBeNull());
    expect(document.querySelector('.wheel-stage')!.textContent).toContain(`R${best}`);
    // back on the main wheel: the natural colours, and below the reasons of the phase from the data
    expect(document.querySelectorAll('.wheel-stage [data-edge]').length).toBe(0);
    // the panel shows the state of the rotation; the data open on request, in its place
    expect(document.querySelector('[data-phase-reasons]')).toBeNull();
    await waitFor(() => expect(document.querySelector('[data-phase-view="data"]')).toBeTruthy());
    fireEvent.click(document.querySelector('[data-phase-view="data"]')!);
    expect(document.querySelector('[data-structures]')).toBeNull();
    expect(document.querySelectorAll('[data-phase-reasons] li').length).toBe(2);
    expect(document.querySelector('[data-phase-reasons]')!.textContent).toMatch(/in ricezione \(cambio palla\)|in battuta \(break\)/);
    expect(document.querySelector('[data-phase-edge]')!.textContent).toMatch(/vince il \d+% degli scambi/);
    fireEvent.click(document.querySelector('[data-turn="forward"]')!);
    expect(document.querySelectorAll('[data-phase-reasons] li').length).toBe(2);
    fireEvent.click(document.querySelector('[data-phase-view="state"]')!);
    expect(document.querySelector('[data-phase-reasons]')).toBeNull();
    expect(document.querySelector('[data-structures]')).toBeTruthy();
    // the colours of the estimate only when the coach asks for them
    const toggle = within(document.querySelector('[data-edges-toggle]') as HTMLElement).getByRole('switch');
    fireEvent.click(toggle);
    expect(document.querySelectorAll('.wheel-stage [data-edge]').length).toBe(12);
    expect(document.querySelectorAll('.wheel-stage [data-edge-pct]').length).toBe(12);
  });
});

  it('one button loads any number of files: both teams come from each file, the weighing can be turned on, other formats are refused', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: /Scegli la partenza: confronta/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Analisi prestazioni per rotazione/ }));
    const input = document.querySelector('[data-advisor-stats-import]') as HTMLInputElement;
    expect(input.getAttribute('accept')).toBe('.pdf,.dvw,.zrv,.db,.sqlite');
    expect(input.multiple).toBe(true);
    // which files, and the link to refertogara, open from the "?" next to the button
    expect(document.querySelector('[data-advisor-referto-note]')).toBeNull();
    fireEvent.click(document.querySelector('[data-stats-advisor] [data-how-to-read]')!);
    expect(document.querySelector('[data-advisor-referto-note] a')!.getAttribute('href')).toBe('https://refertogara.volleyserve.it');
    expect(document.querySelectorAll('[data-stats-advisor] input[type="file"]').length).toBe(1);
    fireEvent.change(input, { target: { files: [new File(['x'], 'a.json')] } });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Formato non supportato'));
    const bytes = new Uint8Array(readFileSync(`${process.cwd()}/src/import/datavolley/fixtures/demo-hollywood-blockers-melodic-spikers.dvw`));
    const dvw = new File([bytes as BlobPart], 'set1.dvw');
    Object.defineProperty(dvw, 'arrayBuffer', { value: async () => bytes.buffer });
    const again = new File([bytes as BlobPart], 'set2.dvw');
    Object.defineProperty(again, 'arrayBuffer', { value: async () => bytes.buffer });
    fireEvent.change(input, { target: { files: [dvw, again] } });
    await waitFor(() => expect(document.querySelector('[data-advisor-import-done]'), document.querySelector('[data-stats-advisor]')?.textContent ?? 'none').toBeTruthy(), { timeout: 4000 });
    await waitFor(() => expect((document.querySelector('[data-stats-advisor-analyse]') as HTMLButtonElement).disabled).toBe(false));
    await waitFor(() => expect(document.querySelectorAll('[data-advisor-import-done]').length).toBe(2));
    // newest first, in a window of its own
    expect(document.querySelectorAll('[data-advisor-import-done]')[1]!.textContent).toContain('set1.dvw');
    expect(document.querySelector('[data-advisor-import-done]')!.textContent).toContain('già importato');
    expect(document.querySelector('[data-import-log] .import-log-summary')!.textContent).toContain('lette: 2');
    fireEvent.click(document.querySelector('[data-import-log-close]')!);
    expect(document.querySelector('[data-import-log]')).toBeNull();
    expect(document.querySelectorAll('[data-team-data-table] input[data-team-own]:checked').length).toBe(1);
    expect(document.querySelectorAll('[data-team-data-table] input[data-team-opp]:checked').length).toBe(1);
    expect(document.querySelector('[data-team-data-table]')!.textContent).toContain('con sequenze: 1');
    // for the phone: short headings whose full words stay the name of the column, and the championship under the name of the team
    const heads = [...document.querySelectorAll('[data-team-data-table] thead th[aria-label]')];
    expect(heads.map((h) => h.getAttribute('aria-label'))).toEqual(['Mia squadra', 'Squadra avversaria']);
    expect(heads.map((h) => h.querySelector('.if-narrow')!.textContent)).toEqual(['Mia', 'Avv.']);
    const row = document.querySelector('[data-team-data-table] tbody tr')!;
    expect(row.querySelector('[data-team-championship-line]')!.textContent).toBe(row.querySelector('[data-team-championship]')!.textContent);
    // the arrow opens the card of the team, with the lines read from the sequences
    const arrow = document.querySelector('[data-team-card-open]') as HTMLButtonElement;
    expect(arrow.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(arrow);
    await waitFor(() => expect(document.querySelector('[data-team-card-laps]')).toBeTruthy());
    expect(arrow.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelectorAll('[data-team-card-receive] li').length).toBe(2);
    expect(document.querySelectorAll('[data-team-card-starts="serve"] li, [data-team-card-starts="receive"] li').length).toBeGreaterThan(0);
    expect(document.querySelector('[data-team-card-no-sequence]')).toBeNull();
    fireEvent.click(arrow);
    expect(document.querySelector('[data-team-card]')).toBeNull();
    // with sequences the synthesis knows the usual start of the opponent
    fireEvent.click(document.querySelector('[data-stats-advisor-analyse]')!);
    await waitFor(() => expect(document.querySelector('[data-synth-usual]')).toBeTruthy());
    const usual = document.querySelector('[data-synth-usual]')!.getAttribute('data-synth-usual')!;
    expect(usual).toMatch(/^[1-6]$/);
    expect(document.querySelector(`[data-synth-opp="${usual}"]`)!.getAttribute('aria-pressed')).toBe('true');
  });

describe('tactics advisor, list of requests', () => {
  it('the first question offers the two ways; without data the analysis asks for data and cannot go on', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: /Scegli la partenza: confronta/ }));
    expect(document.querySelectorAll('[data-advisor-mode]').length).toBe(2);
    fireEvent.click(await screen.findByRole('button', { name: /Analisi prestazioni per rotazione/ }));
    await waitFor(() => expect(document.querySelector('[data-advisor-stats-empty]')).toBeTruthy());
    expect(document.querySelector('[data-team-data-table]')).toBeNull();
    expect(document.querySelector('[data-advisor-stats-import]')).toBeTruthy();
    expect((document.querySelector('[data-stats-advisor-analyse]') as HTMLButtonElement).disabled).toBe(true);
    expect(document.querySelector('[data-advisor-case-kind="stats"]')).toBeNull();
    fireEvent.click(document.querySelector('[data-stats-advisor-back]')!);
    expect(document.querySelectorAll('[data-advisor-mode]').length).toBe(2);
  });

  it('lists the requests, opens one on its own form and saves the change back to the list', async () => {
    await saveTactics({ ...emptyTactics(), intents: [{ id: 'i1', kind: 'structure', preference: 'want', priority: 1, mandatory: false, scope: { kind: 'all' }, note: '', mine: 'ATT3', theirs: 'ATT2' }] });
    await open();
    fireEvent.click(screen.getByRole('button', { name: /Scegli la partenza: confronta/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Scelta su caratteristiche di squadra/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'P1' }));
    fireEvent.click(document.querySelector('[data-advisor-opp-first="serve"]')!);
    advance(1);
    const item = await waitFor(() => { const b = document.querySelector('.advisor [data-intent-open="i1"]'); expect(b).toBeTruthy(); return b!; });
    expect(item.textContent).toMatch(/ATT3/);
    fireEvent.click(item);
    const mine = screen.getByLabelText('La mia struttura') as HTMLSelectElement;
    expect(mine.value).toBe('ATT3');
    fireEvent.change(mine, { target: { value: 'ATT2' } });
    // the whole request on one screen: the details are already there
    expect((within(screen.getByRole('dialog')).getByLabelText('Priorità') as HTMLSelectElement).value).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: 'Salva la richiesta' }));
    await waitFor(() => expect(document.querySelector('.advisor [data-intent-open="i1"]')?.textContent).toMatch(/ATT2/));
    expect(document.querySelectorAll('.advisor [data-intent-open]').length).toBe(1);
    expect(document.querySelector('.advisor form')).toBeNull();
  });
});

describe('tactics advisor', () => {
  it('when the opponent start is not known, says so and offers only the requests that do not need it', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: /Scegli la partenza: confronta/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Scelta su caratteristiche di squadra/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Non lo so' }));
    fireEvent.click(document.querySelector('[data-advisor-opp-first="serve"]')!);
    fireEvent.click(document.querySelector('[data-advisor-next-step]')!);
    expect(document.querySelector('[data-advisor-opp-unknown-note]')!.textContent).toContain('Non sapevi');
    const kinds = [...document.querySelectorAll('[data-advisor-case-kind]')].map((b) => b.getAttribute('data-advisor-case-kind'));
    expect(kinds).toEqual(['serveOwn', 'start']);
  });

  it('shows one block at a time: the start of the opponent, then the kind of request, then the proposals', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: /Scegli la partenza: confronta/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Scelta su caratteristiche di squadra/ }));
    const next = () => document.querySelector('[data-advisor-next-step]') as HTMLButtonElement;
    expect(document.querySelector('[data-advisor-step]')!.textContent).toBe('Passo 1 di 3');
    // already filled with the start on the wheel (P1 against P1, our team serving), and said
    expect(document.querySelector('[data-advisor-opp="1"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('[data-advisor-opp-first="receive"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('[data-advisor-opp-from-wheel]')).toBeTruthy();
    // the first step goes back to the first question
    expect(document.querySelector('[data-advisor-back]')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'P2' }));
    expect(document.querySelector('[data-advisor-opp="2"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('[data-advisor-opp="1"]')!.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(next());
    expect(document.querySelector('[data-advisor-opp]')).toBeNull();
    const kinds = [...document.querySelectorAll('[data-advisor-case-kind]')].map((b) => b.getAttribute('data-advisor-case-kind'));
    expect(kinds).toEqual(['matchup', 'serveOwn', 'serveOpp', 'structure', 'start']);
    // no start is in sight yet: nothing to apply here, and the way on is the main button
    expect(document.querySelector('[data-advisor-apply]')).toBeNull();
    expect(next().classList.contains('primary')).toBe(true);
    expect(document.querySelector('[data-advisor-stats]')).toBeNull();
    expect(document.querySelector('.advisor form')).toBeNull();
    fireEvent.click(document.querySelector('[data-advisor-case-kind="serveOpp"]')!);
    expect(document.querySelector('.advisor form')).toBeTruthy();
    fireEvent.click(document.querySelector('[data-request-back]')!);
    fireEvent.click(document.querySelector('[data-advisor-case-kind="matchup"]')!);
    expect(screen.queryByLabelText('Volte in ricezione (CP)')).toBeNull();
    // who comes first: without the two sides the form says so and does not ask how many times
    expect(document.querySelector('[data-times]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la richiesta' }));
    expect(document.querySelector('[data-intent-missing="matchup"]')).toBeTruthy();
    const mine = screen.getByLabelText('Atleta mia squadra') as HTMLSelectElement;
    fireEvent.change(mine, { target: { value: mine.options[1]!.value } });
    // my P never meets their P at the net (5-1): marked, not forbidden
    const theirs = [...document.querySelectorAll<HTMLInputElement>('.advisor form fieldset input[type="checkbox"]')];
    expect(theirs[0]!.closest('label')!.textContent).toContain('mai a rete');
    expect(theirs[0]!.disabled).toBe(false);
    fireEvent.click(theirs.find((b) => !b.closest('[data-never-meets]'))!);
    // the two sides named: how many times is asked on the same screen, with who still in sight
    expect(document.querySelector('[data-times]')).toBeTruthy();
    expect(screen.getByLabelText('Atleta mia squadra')).toBeTruthy();
    fireEvent.click(document.querySelector('[data-request-back]')!);
    fireEvent.click(document.querySelector('[data-advisor-case-kind="serveOpp"]')!);
    expect(screen.queryByLabelText('Che cosa vuoi?')).toBeNull();
    expect(document.querySelector('[data-advisor-case-kind]')).toBeNull();
    fireEvent.click(document.querySelector('[data-request-back]')!);
    expect(document.querySelectorAll('[data-advisor-case-kind]').length).toBe(5);
    expect(document.querySelector('.advisor form')).toBeNull();
    expect(document.querySelector('[data-advisor-apply]')).toBeNull();
    fireEvent.click(document.querySelector('[data-advisor-back]')!);
    expect(document.querySelector('[data-advisor-opp]')).toBeTruthy();
  });
  it('says there is nothing to compare when no request is written', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: /Scegli la partenza: confronta/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Scelta su caratteristiche di squadra/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'P1' }));
    fireEvent.click(document.querySelector('[data-advisor-opp-first="serve"]')!);
    advance(2);
    expect(document.querySelector('[data-advisor-empty]')).toBeTruthy();
    fireEvent.click(document.querySelector('[data-advisor-apply]')!);
    expect(document.querySelector('[data-advisor-notice]')).toBeNull();
  });
  it('turns the wheel to the best start when the window closes, and tells to go on with the study', async () => {
    await saveTactics({ ...emptyTactics(), intents: [{ id: 'i1', kind: 'structure', preference: 'want', priority: 1, mandatory: false, scope: { kind: 'all' }, note: '', mine: 'ATT3', theirs: 'ATT2' }] });
    await open();
    await waitFor(() => expect(document.querySelector('[data-marks-legend]')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Scegli la partenza: confronta/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Scelta su caratteristiche di squadra/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'P3' }));
    fireEvent.click(document.querySelector('[data-advisor-opp-first="serve"]')!);
    advance(2);
    const best = await waitFor(() => { const c = document.querySelector('[data-advisor-start]'); expect(c).toBeTruthy(); return c!; });
    expect(document.querySelector('#advisor-starts-label')!.textContent).toBe('Se partiamo in ricezione, contro P3');
    // all the starts are in one list, the highest index first
    expect(document.querySelectorAll('[data-advisor-start]').length).toBe(6);
    expect(best.getAttribute('data-advisor-top')).toBe('true');
    // nothing is chosen until the coach picks: the window says so and its button only closes
    expect(document.querySelector('[data-advisor-start].is-chosen')).toBeNull();
    expect(document.querySelector('[data-advisor-pick]')).toBeTruthy();
    expect(document.querySelector('[data-advisor-apply]')?.textContent).toBe('Chiudi');
    fireEvent.click(within(best as HTMLElement).getByRole('button'));
    expect(document.querySelector('[data-advisor-start].is-chosen')).toBeTruthy();
    expect(document.querySelector('[data-advisor-pick]')).toBeNull();
    // "Chiudi" in the head of the window, with the starts in sight, closes and leaves the wheel where it was: only the button below moves it
    const before = (document.querySelector('[data-start-select="B"]') as HTMLSelectElement).value;
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Chiudi' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((document.querySelector('[data-start-select="B"]') as HTMLSelectElement).value).toBe(before);
    expect(document.querySelector('[data-advisor-notice]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Scegli la partenza: confronta/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Scelta su caratteristiche di squadra/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'P3' }));
    fireEvent.click(document.querySelector('[data-advisor-opp-first="serve"]')!);
    advance(2);
    // a tie at the top is said with its number, and the tied starts are the first of the list
    const tied = document.querySelector('[data-advisor-tied]');
    if (tied) expect(document.querySelectorAll('[data-advisor-top]').length).toBe(Number(tied.textContent!.match(/(\d+) partenze/)![1]));
    // any start of the list can be picked, one at a time, and its reasons open under it
    const starts = [...document.querySelectorAll<HTMLElement>('[data-advisor-start]')];
    fireEvent.click(within(starts[5]!).getByRole('button'));
    expect(starts[5]!.querySelector('[data-advisor-why]')).toBeTruthy();
    fireEvent.click(within(starts[0]!).getByRole('button'));
    expect(document.querySelectorAll('[data-advisor-start].is-chosen').length).toBe(1);
    expect(document.querySelectorAll('[data-advisor-why]').length).toBe(1);
    expect(starts[0]!.querySelector('[data-advisor-why]')).toBeTruthy();
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function scroll(this: Element) { scrolled.push(this.id); };
    fireEvent.click(document.querySelector('[data-advisor-apply]')!);
    await waitFor(() => expect(document.querySelector('[data-advisor-notice]')?.textContent).toMatch(/Prosegui con lo studio/));
    // on the scrolling page the notice is above the starts: the page slides to it, or it would be out of sight
    await waitFor(() => expect(scrolled).toContain('wheel-notice'));
    expect((document.querySelector('[data-start-select="B"]') as HTMLSelectElement).value).toBe(String(rotationIndexFromSetterPosition(3)));
  });
});

describe('the wheel on a tablet', () => {
  it.each([[820, 1180, false, 'under'], [1080, 810, false, 'beside'], [1366, 1024, true, 'beside'], [1366, 1024, false, 'none']] as const)('at %i x %i (fingers: %s) the strip is %s', async (width, height, coarse, where) => {
    const restore = fakeWindow(width, height, coarse);
    try {
      await open();
      const strip = document.querySelector('[data-strip]');
      const wheel = document.querySelector('.wheel-stage')!.textContent!;
      if (where === 'none') {
        expect(strip).toBeNull();
        expect(wheel).not.toMatch(/att\./);
        return;
      }
      expect(strip!.parentElement!.id).toBe(where === 'under' ? 'wheel-main' : 'wheel-side');
      expect(wheel).toMatch(/3 att\./);
      // held upright the wheel is as small as on the phone: the roles are only in the strip
      expect(/O C2 S1/.test(wheel)).toBe(where === 'beside');
    } finally { restore(); }
  });
});

describe('the wheel on a phone', () => {
  it('writes the attackers in the slices, the front-row roles of the chosen phase in the strip under the wheel and says in short where to begin', async () => {
    const restore = fakeWindow(375, 812);
    try {
      await open();
      expect(document.querySelector('.wheel-stage')!.textContent).not.toMatch(/P C1 S2|O C2 S1/);
      expect(document.querySelector('.wheel-stage')!.textContent).toMatch(/3 att\./);
      expect([...document.querySelectorAll('[data-strip-roles]')].map((e) => e.textContent)).toEqual(['O C2 S1', 'O C2 S1']);
      expect([...document.querySelectorAll('[data-strip-attackers]')].map((e) => e.textContent)).toEqual(['3', '3']);
      expect(document.querySelector('[data-first-steps]')!.textContent).toMatch(/Scegli le squadre/);
    } finally { restore(); }
  });
});
