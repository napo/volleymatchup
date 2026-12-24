// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { groupDownloads } from '../platform/downloads';
import { DB_NAME, closeDatabase } from '../storage/db';
import { App } from './App';

const release = {
  tag_name: 'v0.1.1', html_url: 'x', published_at: '2026-12-09T10:00:00Z',
  assets: ['MatchUp_0.1.1_x64-setup.exe', 'MatchUp_0.1.1_x64_en-US.msi', 'MatchUp_0.1.1_universal.dmg', 'MatchUp_0.1.1_universal.app.tar.gz', 'MatchUp_0.1.1_amd64.AppImage', 'MatchUp_0.1.1_amd64.deb', 'MatchUp-0.1.1-1.x86_64.rpm', 'MatchUp_0.1.1_android-universal.apk', 'MatchUp_0.1.1_android-universal-debug.apk', 'latest.json', 'MatchUp_0.1.1_x64-setup.exe.sig']
    .map((name) => ({ name, browser_download_url: `https://example.test/${name}` })),
};

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { cleanup(); vi.unstubAllGlobals(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });


// Sections other than wheel, teams and lineups load lazily.
const openSection = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name }));
  await waitFor(() => expect(screen.getByRole('button', { name }).getAttribute('aria-current')).toBe('page'));
  await waitFor(() => expect(document.querySelector('[data-loading-section]')).toBeNull());
};

describe('downloads of the latest release', () => {
  it('groups the packages by platform and skips signatures, manifests, updater archives and debug builds', () => {
    const groups = groupDownloads(release);
    expect(groups.map((g) => g.platform)).toEqual(['Windows', 'macOS', 'Linux', 'Android']);
    expect(groups[0]!.files.map((f) => f.label).sort()).toEqual(['exe', 'msi']);
    expect(groups[1]!.files.map((f) => f.name)).toEqual(['MatchUp_0.1.1_universal.dmg']);
    expect(groups[2]!.files.map((f) => f.label)).toEqual(['AppImage', 'deb', 'rpm']);
    expect(groups[3]!.files.map((f) => f.name)).toEqual(['MatchUp_0.1.1_android-universal.apk']);
  });

  it('shows them in the FAQ only once the question is opened, and falls back to the releases page when they cannot be read', async () => {
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Windows NT 10.0)', configurable: true });
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => release }));
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    await openSection('FAQ');
    expect(fetchMock).not.toHaveBeenCalled();
    const item = document.querySelector('[data-faq="download"]') as HTMLDetailsElement;
    item.open = true;
    fireEvent(item, new Event('toggle'));
    await waitFor(() => expect(item.querySelector('[data-platform="Android"]')).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect([...item.querySelectorAll('[data-platform]')].map((e) => e.getAttribute('data-platform'))).toEqual(['Windows', 'macOS', 'Linux', 'Android']);
    const apk = item.querySelector('[data-platform="Android"] a.download-button') as HTMLAnchorElement;
    expect(apk.textContent).toContain('Android');
    expect(apk.href).toBe('https://example.test/MatchUp_0.1.1_android-universal.apk');
    expect((item.querySelector('a[title="MatchUp_0.1.1_universal.dmg"]') as HTMLAnchorElement).href).toBe('https://example.test/MatchUp_0.1.1_universal.dmg');
    expect(item.textContent).toContain('Ultima versione: 0.1.1');
  });

  it('puts the platform of this device first, marked in words, in Information > Download', async () => {
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 15)', configurable: true });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => release })));
    render(<App />);
    await openSection('Informazioni');
    fireEvent.click(await screen.findByRole('tab', { name: 'Scarica' }));
    await waitFor(() => expect(document.querySelector('[data-platform="Android"]')).toBeTruthy());
    expect([...document.querySelectorAll('[data-platform]')].map((e) => e.getAttribute('data-platform'))).toEqual(['Android', 'Windows', 'macOS', 'Linux']);
    const current = document.querySelector('[data-current-platform="true"]') as HTMLElement;
    expect(current.getAttribute('data-platform')).toBe('Android');
    expect(current.textContent).toContain('Il tuo sistema');
  });

  it('says that the list cannot be read when offline, and still links the releases page', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    render(<App />);
    await openSection('FAQ');
    const item = document.querySelector('[data-faq="download"]') as HTMLDetailsElement;
    item.open = true;
    fireEvent(item, new Event('toggle'));
    await waitFor(() => expect(item.textContent).toContain('Non riesco a leggere'));
    expect((item.querySelector('a[href$="/releases"]') as HTMLAnchorElement)).toBeTruthy();
  });

  it('the donation shows the PayPal logo, in the FAQ and in the information page', async () => {
    render(<App />);
    await openSection('FAQ');
    expect(document.querySelector('[data-faq="cost"] .paypal-button img[alt="PayPal"]')).toBeTruthy();
    await openSection('Informazioni');
    fireEvent.click(await screen.findByRole('tab', { name: 'Crediti' }));
    expect(document.querySelector('[data-view="info"] .paypal-button img[alt="PayPal"]')).toBeTruthy();
  });

  it('says in the FAQ that the software was written with the support of artificial intelligence', async () => {
    render(<App />);
    await openSection('FAQ');
    const item = document.querySelector('[data-faq="ai"]') as HTMLElement;
    expect(item.textContent).toContain("Il software è scritto con l'intelligenza artificiale?");
    expect(item.textContent).toContain('con il supporto di strumenti di intelligenza artificiale');
    expect(item.textContent).toContain('non si collega a nessun servizio');
  });
});
