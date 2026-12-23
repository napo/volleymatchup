// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DB_NAME, closeDatabase } from '../storage/db';
import { loadSettings } from '../storage/settings';
import { App } from './App';

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { cleanup(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

const chooseLanguage = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name: /^(Lingua|Language):/ }));
  fireEvent.click(await screen.findByRole('menuitemradio', { name }));
};


// Sections other than wheel, teams and lineups load lazily.
const openSection = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name }));
  await waitFor(() => expect(screen.getByRole('button', { name }).getAttribute('aria-current')).toBe('page'));
  await waitFor(() => expect(document.querySelector('[data-loading-section]')).toBeNull());
};

describe('header', () => {
  it('has FAQ, accessibility and language, and no documentation entry', async () => {
    render(<App />);
    await screen.findByRole('button', { name: 'FAQ' });
    expect(screen.queryByRole('link', { name: 'Documentazione' })).toBeNull();
    expect(screen.getByRole('button', { name: 'FAQ' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Accessibilità e aspetto' })).toBeTruthy();
    const current = screen.getByRole('button', { name: 'Lingua: Italiano' });
    expect(current.textContent).toContain('IT');
    expect(current.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(current);
    expect(screen.getByRole('menuitemradio', { name: 'Italiano' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('menuitemradio', { name: 'English' }).getAttribute('aria-checked')).toBe('false');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('opens the FAQ with closed answers, and says that data stays on the device and that the app does not decide', async () => {
    render(<App />);
    await openSection('FAQ');
    const items = [...document.querySelectorAll('[data-view="faq"] details')];
    expect(items.length).toBeGreaterThanOrEqual(10);
    expect(items.every((d) => !(d as HTMLDetailsElement).open)).toBe(true);
    expect(screen.getByText(/Solo sul tuo dispositivo/)).toBeTruthy();
    expect(screen.getByText(/La scelta resta tua/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'FAQ' }).getAttribute('aria-current')).toBe('page');
  });

  it('says in the FAQ that the project comes from a conversation with Mazzanti and links the Gazzetta article and the Bregoli video interview', async () => {
    render(<App />);
    await openSection('FAQ');
    expect(screen.getByText(/Nasce da un confronto con Davide Mazzanti/)).toBeTruthy();
    const article = screen.getByRole('link', { name: /Articolo sulla Gazzetta/ }) as HTMLAnchorElement;
    const video = screen.getByRole('link', { name: 'Video intervista a Giulio Bregoli' }) as HTMLAnchorElement;
    expect(article.href).toContain('dal15al25.gazzetta.it');
    expect(video.href).toContain('youtube.com');
  });

  it('links the services of the author that the FAQ mentions', async () => {
    render(<App />);
    await openSection('FAQ');
    const hrefs = screen.getAllByRole('link').map((a) => (a as HTMLAnchorElement).href);
    expect(hrefs).toContain('https://scout.volleyserve.it/');
    expect(hrefs).toContain('https://refertogara.volleyserve.it/');
  });

  it('changes theme, text size, motion and palette from the accessibility menu, keeps them, and closes with Escape', async () => {
    render(<App />);
    const open = await screen.findByRole('button', { name: 'Accessibilità e aspetto' });
    await waitFor(() => expect(document.documentElement.dataset.ready).toBe('true'));
    fireEvent.click(open);
    expect(open.getAttribute('aria-expanded')).toBe('true');
    fireEvent.change(screen.getByLabelText('Tema'), { target: { value: 'dark' } });
    fireEvent.click(screen.getByRole('button', { name: 'Grande' }));
    fireEvent.click(screen.getByLabelText('Niente animazioni'));
    fireEvent.change(screen.getByLabelText('Colori della rotellina'), { target: { value: 'mono' } });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.text).toBe('large');
    expect(document.documentElement.dataset.still).toBe('true');
    await waitFor(async () => { const s = await loadSettings(); expect(s).toMatchObject({ theme: 'dark', textSize: 'large', still: true, palette: 'mono' }); });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(open.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByLabelText('Tema')).toBeNull();
  });

  it('switches the language of the header', async () => {
    render(<App />);
    await chooseLanguage('English');
    expect(await screen.findByRole('button', { name: 'Accessibility and appearance' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Documentation' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Accessibility and appearance' })).toBeTruthy();
  });

  it('has no "Rotellina" entry in the bar: the logo leads to the wheel, from any section', async () => {
    render(<App />);
    expect(screen.queryByRole('button', { name: 'Rotellina' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Squadre' }));
    expect(screen.queryByRole('heading', { name: 'Rotellina matchup' })).toBeNull();
    const logo = screen.getByRole('button', { name: 'MatchUp: vai alla rotellina' });
    fireEvent.click(logo);
    expect(await screen.findByRole('heading', { name: 'Rotellina matchup' })).toBeTruthy();
    expect(logo.getAttribute('aria-current')).toBe('page');
  });

  describe('when the entries do not fit on one line', () => {
    // jsdom has no layout: the measures are given. Every entry is 100 px wide, the logo and the tools 100 px each, the bar 700 px.
    const widths = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get');
    const bar = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get');
    beforeEach(() => { widths.mockReturnValue(100); bar.mockReturnValue(700); });
    afterEach(() => { widths.mockReset(); bar.mockReset(); });

    it('keeps the first entries, left to right, and puts the others, the FAQ included, in a hamburger menu before the accessibility button', async () => {
      render(<App />);
      const more = await screen.findByRole('button', { name: 'Altre sezioni' });
      const nav = document.querySelector('.topbar nav')!;
      expect([...nav.children].map((e) => e.textContent)).toEqual(['Squadre', 'Moduli di gioco', 'Tattica']);
      expect(screen.queryByRole('button', { name: 'FAQ' })).toBeNull();
      // The hamburger comes right before the accessibility button.
      const access = screen.getByRole('button', { name: 'Accessibilità e aspetto' });
      expect(more.compareDocumentPosition(access) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(more.getAttribute('aria-expanded')).toBe('false');
      fireEvent.click(more);
      expect(more.getAttribute('aria-expanded')).toBe('true');
      const labels = screen.getAllByRole('menuitem').map((e) => e.textContent);
      expect(labels).toEqual(['Dati', 'Storico', 'Fai da te', 'Informazioni', 'FAQ']);
      fireEvent.click(screen.getByRole('menuitem', { name: 'FAQ' }));
      expect(screen.queryByRole('menu')).toBeNull();
      expect(document.querySelector('[data-view="faq"]')).toBeTruthy();
      // The section now shown lives in the hamburger menu: the button says so.
      expect(screen.getByRole('button', { name: 'Altre sezioni' }).getAttribute('aria-current')).toBe('page');
    });

    it('on a phone, where no entry fits in the bar, the menu starts with the wheel', async () => {
      bar.mockReturnValue(300);
      render(<App />);
      fireEvent.click(await screen.findByRole('button', { name: 'Altre sezioni' }));
      expect(document.querySelector('.topbar nav')!.children).toHaveLength(0);
      expect(screen.getAllByRole('menuitem').map((e) => e.textContent)).toEqual(['Rotellina', 'Squadre', 'Moduli di gioco', 'Tattica', 'Dati', 'Storico', 'Fai da te', 'Informazioni', 'FAQ']);
      expect(screen.getByRole('menuitem', { name: 'Rotellina' }).getAttribute('aria-current')).toBe('page');
      fireEvent.click(screen.getByRole('menuitem', { name: 'Squadre' }));
      expect(await screen.findByRole('heading', { name: 'Squadre e rose' })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Altre sezioni' }));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Rotellina' }));
      expect(await screen.findByRole('heading', { name: 'Rotellina matchup' })).toBeTruthy();
    });

    it('closes the hamburger menu with Escape', async () => {
      render(<App />);
      fireEvent.click(await screen.findByRole('button', { name: 'Altre sezioni' }));
      expect(screen.getByRole('menu')).toBeTruthy();
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('menu')).toBeNull();
    });
  });
  it('knows the size of the logo before the image arrives and measures the room again when the logo or the tools change width', async () => {
    const observed: Element[] = [];
    class Observer { observe(el: Element) { observed.push(el); } unobserve() {} disconnect() {} }
    vi.stubGlobal('ResizeObserver', Observer);
    try {
      render(<App />);
      await screen.findByRole('button', { name: 'FAQ' });
      const logos = [...document.querySelectorAll<HTMLImageElement>('.topbar img.brand-logo')];
      expect(logos).toHaveLength(2);
      for (const img of logos) { expect(img.getAttribute('width')).toBe('506'); expect(img.getAttribute('height')).toBe('172'); }
      expect(observed).toContain(document.querySelector('.topbar'));
      expect(observed).toContain(document.querySelector('.topbar h1'));
      expect(observed).toContain(document.querySelector('.header-fixed'));
    } finally { vi.unstubAllGlobals(); }
  });
});
