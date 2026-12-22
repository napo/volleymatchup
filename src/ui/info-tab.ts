// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later

export const INFO_TABS = ['about', 'download', 'weights', 'data', 'credits'] as const;
export type InfoTab = (typeof INFO_TABS)[number];

/** The tab to show when Information opens next (for example the weights, from Tactics), apart so that it loads no view. */
let requested: InfoTab | null = null;
export const requestInfoTab = (tab: InfoTab): void => { requested = tab; };
export const takeInfoTab = (): InfoTab => { const r = requested ?? 'about'; requested = null; return r; };
