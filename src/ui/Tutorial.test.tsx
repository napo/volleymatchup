// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en, it as itMessages } from '../i18n/messages';
import { DB_NAME, closeDatabase } from '../storage/db';
import { App } from './App';
import { TUTORIAL_SLIDES } from './tutorial-slides';

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { vi.useRealTimers(); cleanup(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

const slideId = () => document.querySelector('[data-tutorial-slide]')?.getAttribute('data-tutorial-slide');
const innerOffset = () => document.querySelector('.tutorial-wheel [data-wheel-part="inner"]')?.closest('svg')?.innerHTML ?? '';

async function openTutorial() {
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Informazioni' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Guarda il tutorial' }));
}

describe('tutorial', () => {
  it('has a text in both languages for every slide', () => {
    for (const s of TUTORIAL_SLIDES) {
      for (const m of [itMessages, en] as Array<Record<string, string>>) {
        expect(m[s.title]).toBeTruthy();
        expect(m[s.text]).toBeTruthy();
      }
    }
  });

  it('goes through the slides with the example teams, and closes at the end', async () => {
    await openTutorial();
    expect(slideId()).toBe('welcome');
    expect(screen.getByText(/Melodic Spikers contro Hollywood Blockers/)).toBeTruthy();
    expect(document.querySelector('.tutorial-wheel svg')).toBeTruthy();
    for (let i = 1; i < TUTORIAL_SLIDES.length; i++) fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
    expect(slideId()).toBe('credit');
    fireEvent.click(screen.getByRole('button', { name: 'Fine' }));
    expect(document.querySelector('[data-tutorial-slide]')).toBeNull();
  });

  it('opens the section named on a slide, closing the tutorial', async () => {
    await openTutorial();
    while (slideId() !== 'teams') fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
    expect([...document.querySelectorAll('[data-tutorial-go]')].map((b) => b.textContent)).toEqual(['Apri Squadre', 'Apri Moduli di gioco']);
    fireEvent.click(screen.getByRole('button', { name: 'Apri Squadre' }));
    expect(document.querySelector('[data-tutorial-slide]')).toBeNull();
    await waitFor(() => expect(document.querySelector('[data-view="info"]')).toBeNull());
    expect(await screen.findByRole('button', { name: 'Nuova squadra' })).toBeTruthy();
  });

  it('turns the inner hexagon one step at a time, by hand and on its own', async () => {
    await openTutorial();
    vi.useFakeTimers();
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
    expect(slideId()).toBe('turn');
    const first = innerOffset();
    fireEvent.click(screen.getByRole('button', { name: 'Un passo' }));
    const second = innerOffset();
    expect(second).not.toBe(first);
    act(() => { vi.advanceTimersByTime(2100); });
    expect(innerOffset()).not.toBe(second);
    fireEvent.click(screen.getByRole('button', { name: "Ferma l'animazione" }));
    const paused = innerOffset();
    act(() => { vi.advanceTimersByTime(5000); });
    expect(innerOffset()).toBe(paused);
  });

  it('shows the court of the phase, following the phases, and says the schemes can be customised', async () => {
    await openTutorial();
    while (slideId() !== 'court') fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
    expect(document.querySelector('[data-tutorial-court="1"] svg')).toBeTruthy();
    expect(screen.getByText(/puoi personalizzarli: in Moduli di gioco/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Un passo' }));
    expect(document.querySelector('[data-tutorial-court="2"] svg')).toBeTruthy();
  });

  it('reads the demo file for the data slides, and shows the paper board with its download', async () => {
    const bytes = readFileSync(`${process.cwd()}/src/import/datavolley/fixtures/demo-hollywood-blockers-melodic-spikers.dvw`);
    const fetchMock = vi.fn(async () => new Response(bytes));
    vi.stubGlobal('fetch', fetchMock);
    try {
      await openTutorial();
      const to = (id: string) => { while (slideId() !== id) fireEvent.click(screen.getByRole('button', { name: 'Avanti' })); };
      to('dataWheel');
      await waitFor(() => expect(document.querySelector('[data-tutorial-data]')?.getAttribute('data-tutorial-data')).toBe('ready'));
      expect(document.querySelectorAll('.tutorial-wheel [data-edge]')).toHaveLength(12);
      expect(screen.getByText(/Dati del file di prova: una partita sola/)).toBeTruthy();
      to('dataLadder');
      await waitFor(() => expect(document.querySelector('[data-tutorial-ladder]')?.getAttribute('data-tutorial-ladder')).toBe('6'));
      to('diy');
      expect(document.querySelectorAll('[data-tutorial-board] [data-tutorial-page] svg')).toHaveLength(2);
      expect(document.querySelector('[data-tutorial-download="board"]')).toBeTruthy();
    } finally { vi.unstubAllGlobals(); }
  });
});
