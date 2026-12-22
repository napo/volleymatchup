// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { readSetting } from '../storage/db';
import { AppStateProvider } from './app-state';
import { RosterProvider } from './roster-state';
import { TacticsProvider } from './tactics-state';
import { WeightsPanel } from './WeightsPanel';
import { WeightsProvider } from './weights-state';

afterEach(cleanup);

const mount = () => render(<AppStateProvider><RosterProvider><TacticsProvider><WeightsProvider><WeightsPanel /></WeightsProvider></TacticsProvider></RosterProvider></AppStateProvider>);

describe('WeightsPanel', () => {
  it('opens on requests against data, saves the choice and restores the defaults', async () => {
    const { container } = mount();
    const criteria = container.querySelector<HTMLDetailsElement>('[data-weights-criteria]')!;
    expect(criteria.open).toBe(true);
    expect(container.querySelector<HTMLDetailsElement>('[data-weights-prudence]')!.open).toBe(false);
    const share = container.querySelector('[data-weights-share]')!;
    await waitFor(() => expect(share.textContent).toMatch(/50/));
    const [tactics, stats] = criteria.querySelectorAll('select');
    fireEvent.change(stats!, { target: { value: '3' } });
    await waitFor(() => expect(share.textContent).toMatch(/25.*75/));
    fireEvent.change(tactics!, { target: { value: '0' } });
    fireEvent.change(stats!, { target: { value: '0' } });
    await waitFor(() => expect(share.textContent).not.toMatch(/%/));
    fireEvent.click(container.querySelector('[data-prudence="high"]')!);
    await waitFor(async () => expect(await readSetting('weights')).toEqual({ criteria: { tactics: 0, stats: 0 }, prudence: 'high' }));
    fireEvent.click(container.querySelector('[data-weights-reset]')!);
    await waitFor(async () => expect(await readSetting('weights')).toEqual({ criteria: { tactics: 1, stats: 1 }, prudence: 'medium' }));
    expect(screen.getAllByRole('button', { pressed: true }).some((b) => b.getAttribute('data-prudence') === 'medium')).toBe(true);
  });
});
