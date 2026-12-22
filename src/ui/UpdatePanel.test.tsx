// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DB_NAME, closeDatabase } from '../storage/db';
import { App } from './App';

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { cleanup(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

describe('updates in the Information page', () => {
  it('the web version says it is always the latest and offers no install', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Informazioni' }));
    fireEvent.click(await screen.findByRole('tab', { name: 'Scarica' }));
    expect(await screen.findByText(/La versione web è sempre l'ultima pubblicata/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Controlla aggiornamenti' })).toBeNull();
    expect(document.querySelector('[data-update-notice]')).toBeNull();
  });
});
