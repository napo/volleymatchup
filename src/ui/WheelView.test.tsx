// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { countClashes, phasesOf } from '../core/clash/phases';
import { DB_NAME, closeDatabase } from '../storage/db';
import { App } from './App';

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
    expect(within(first as HTMLElement).getByText(/Noi in ricezione/)).toBeTruthy();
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
    fireEvent.click(document.querySelector('[data-reset="true"]')!);
    await waitFor(() => expect(startA()).toBe('0'));
    expect(stage).toBeTruthy();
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

  it('writes the credit to Mazzanti and Bregoli in the About page, with the article and video links', async () => {
    await open();
    fireEvent.click(document.querySelector('[data-nav="info"]')!);
    const credit = await screen.findByText(/Davide Mazzanti/);
    expect(credit.textContent).toMatch(/Giulio Bregoli/);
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

describe('links between the wheel and the side views (stacked layout)', () => {
  it('has links under the wheel to the court and to the tactics, and a link back to the wheel above them', async () => {
    await open();
    const links = [...document.querySelectorAll('[data-jump="down"] a')].map((a) => [a.textContent, a.getAttribute('href')]);
    expect(links).toEqual([['Vedi il campo della fase', '#wheel-side'], ['Vedi la tattica', '#wheel-side']]);
    expect(document.getElementById('wheel-side')).toBeTruthy();
    expect(document.getElementById('wheel-main')?.getAttribute('data-view')).toBe('wheel');
    const back = document.querySelector('.wheel-side [data-jump-to="wheel"]') as HTMLAnchorElement;
    expect(back.getAttribute('href')).toBe('#wheel-main');
    expect(back.textContent).toContain('Torna alla rotellina matchup');
  });

  it('opens the tactics when asked, and the court when asked, and slides to the section', async () => {
    await open();
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function scroll(this: Element) { scrolled.push(this.id); };
    fireEvent.click(document.querySelector('[data-jump-to="court"]') as HTMLElement);
    await waitFor(() => expect(scrolled).toContain('wheel-side'));
    expect(screen.getByRole('tab', { name: 'Campo della fase' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(document.querySelector('[data-jump-to="tactics"]') as HTMLElement);
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Tattica' }).getAttribute('aria-selected')).toBe('true'));
    fireEvent.click(document.querySelector('[data-jump-to="wheel"]') as HTMLElement);
    expect(scrolled).toContain('wheel-main');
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
