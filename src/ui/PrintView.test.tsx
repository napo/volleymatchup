// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DB_NAME, closeDatabase } from '../storage/db';
import { App } from './App';

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { cleanup(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

describe('the printable board', () => {
  it('lets the coach choose the system of each team without any team: roles, attackers and note follow it', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Fai da te' }));
    const own = await screen.findByLabelText('Sistema, mia squadra') as HTMLSelectElement;
    const page = (i: number) => document.querySelectorAll('.pages .page')[i]!.textContent!;
    expect(own.value).toBe('5-1');
    expect(page(1)).toContain('O C2 S1');
    fireEvent.change(own, { target: { value: '6-2' } });
    await waitFor(() => expect(page(1)).toContain('Mia squadra  ·  6-2'));
    expect(page(1)).toContain('P C2 S1');
    expect(page(1)).not.toContain('O C2 S1');
    expect(page(1)).not.toContain('ATT2');
    expect(page(0)).toContain('O C2 S1'); // the opponent keeps its own system
    expect(document.querySelector('[data-system-note="6-2"]')).toBeTruthy();
  });
});
