// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DB_NAME, closeDatabase } from '../storage/db';
import { loadSettings } from '../storage/settings';
import { App } from './App';

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { cleanup(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

const chooseLanguage = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name: /^(Lingua|Language):/ }));
  fireEvent.click(await screen.findByRole('menuitemradio', { name }));
};

describe('header', () => {
  it('has the documentation link (opens outside, safely), FAQ, accessibility and language', async () => {
    render(<App />);
    const docs = await screen.findByRole('link', { name: 'Documentazione' });
    expect(docs.getAttribute('href')).toBe('https://github.com/napo/volleymatchup/tree/main/docs');
    expect(docs.getAttribute('rel')).toContain('noopener');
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
    fireEvent.click(await screen.findByRole('button', { name: 'FAQ' }));
    const items = [...document.querySelectorAll('[data-view="faq"] details')];
    expect(items.length).toBeGreaterThanOrEqual(10);
    expect(items.every((d) => !(d as HTMLDetailsElement).open)).toBe(true);
    expect(screen.getByText(/Solo sul tuo dispositivo/)).toBeTruthy();
    expect(screen.getByText(/La scelta resta tua/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'FAQ' }).getAttribute('aria-current')).toBe('page');
  });

  it('says in the FAQ that the project comes from a conversation with Mazzanti and links the Gazzetta article and the Bregoli video interview', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'FAQ' }));
    expect(screen.getByText(/Nasce da un confronto con Davide Mazzanti/)).toBeTruthy();
    const article = screen.getByRole('link', { name: /Articolo sulla Gazzetta/ }) as HTMLAnchorElement;
    const video = screen.getByRole('link', { name: 'Video intervista a Giulio Bregoli' }) as HTMLAnchorElement;
    expect(article.href).toContain('dal15al25.gazzetta.it');
    expect(video.href).toContain('youtube.com');
  });

  it('links the services of the author that the FAQ mentions', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'FAQ' }));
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
    expect(await screen.findByRole('link', { name: 'Documentation' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Accessibility and appearance' })).toBeTruthy();
  });
});
