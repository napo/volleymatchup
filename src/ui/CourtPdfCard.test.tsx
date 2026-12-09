// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DB_NAME, closeDatabase } from '../storage/db';
import { App } from './App';

const downloads: Array<{ name: string; type: string; size: number }> = [];
vi.mock('../platform/download', () => ({ downloadBytes: (name: string, data: Uint8Array | string, type: string) => { downloads.push({ name, type, size: typeof data === 'string' ? data.length : data.length }); } }));

beforeEach(() => { downloads.length = 0; Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { cleanup(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

const open = async () => {
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Squadre' }));
  fireEvent.click(screen.getByRole('button', { name: 'Carica squadre dimostrative' }));
  fireEvent.click(screen.getByRole('button', { name: 'Fai da te' }));
  return screen.findByRole('group', { name: 'Formato' });
};

describe('courts PDF in the Print section', () => {
  it('offers four formats, with the booklet chosen first, and says how to fold it', async () => {
    const group = await open();
    const radios = [...group.querySelectorAll('input[type="radio"]')] as HTMLInputElement[];
    expect(radios.map((r) => r.value)).toEqual(['booklet', 'portrait', 'landscape', 'booklet-reading']);
    expect(radios[0]!.checked).toBe(true);
    expect(screen.getByText(/girando sul lato corto/)).toBeTruthy();
    fireEvent.click(radios[1]!);
    expect(radios[1]!.checked).toBe(true);
    expect(screen.queryByText(/girando sul lato corto/)).toBeNull();
  });

  it('downloads a PDF named after the format and the language, with the two chosen teams on the page', async () => {
    await open();
    expect(screen.getByText('Noi: Hollywood Blockers. Avversari: Melodic Spikers.')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /A4 orizzontale/ }));
    fireEvent.click(document.querySelector('[data-download="courts-pdf"]') as HTMLElement);
    await waitFor(() => expect(downloads.some((d) => d.name === 'matchup-courts-landscape-it.pdf')).toBe(true));
    const pdf = downloads.find((d) => d.name.endsWith('.pdf'))!;
    expect(pdf.type).toBe('application/pdf');
    expect(pdf.size).toBeGreaterThan(5000);
  });
});
