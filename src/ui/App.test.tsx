// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DB_NAME, STORAGE_ERROR_EVENT, closeDatabase } from '../storage/db';
import { App } from './App';

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { cleanup(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

describe('app shell', () => {
  it('opens the section named by the hash and follows navigation into the hash', async () => {
    window.location.hash = '#/faq';
    render(<App />);
    await waitFor(() => expect(document.querySelector('[data-loading-section]')).toBeNull());
    expect(screen.getByRole('button', { name: 'FAQ' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(screen.getByRole('button', { name: 'Squadre' }));
    expect(window.location.hash).toBe('#/teams');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Squadre' }).getAttribute('aria-current')).toBe('page'));
  });

  it('says so when saving on the device fails, instead of losing work silently', async () => {
    render(<App />);
    await screen.findByRole('button', { name: 'Squadre' });
    expect(document.querySelector('[data-storage-error]')).toBeNull();
    fireEvent(window, new Event(STORAGE_ERROR_EVENT));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Non riesco a salvare sul dispositivo');
    fireEvent.click(screen.getByRole('button', { name: 'Chiudi' }));
    expect(document.querySelector('[data-storage-error]')).toBeNull();
  });
});

describe('the notice after an update', () => {
  afterEach(() => { localStorage.clear(); });
  it('thanks once with the donation and the notes, not on the first start', async () => {
    localStorage.clear();
    render(<App />);
    await screen.findByRole('button', { name: 'FAQ' });
    expect(document.querySelector('[data-updated-notice]')).toBeNull();
    cleanup();
    localStorage.setItem('matchup.last-version', '0.0.1');
    render(<App />);
    await waitFor(() => expect(document.querySelector('[data-updated-notice]')).toBeTruthy());
    const notice = document.querySelector('[data-updated-notice]') as HTMLElement;
    expect(notice.textContent).toContain('donazione');
    expect(notice.querySelector('[data-donate]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Chiudi' }));
    expect(document.querySelector('[data-updated-notice]')).toBeNull();
    cleanup();
    render(<App />);
    await screen.findByRole('button', { name: 'FAQ' });
    expect(document.querySelector('[data-updated-notice]')).toBeNull();
  });
});
