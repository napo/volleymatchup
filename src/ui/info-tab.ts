// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later

export const INFO_TABS = ['about', 'download', 'weights', 'data', 'credits'] as const;
export type InfoTab = (typeof INFO_TABS)[number];

/** The tab to show when Information opens next (for example the weights, from Tactics), apart so that it loads no view. */
let requested: InfoTab | null = null;
/** The tab left open (picked by hand or asked for by another screen), so that coming back to Information finds it again (for this run of the app only). */
let last: InfoTab = 'about';
export const rememberInfoTab = (tab: InfoTab): void => { last = tab; };
export const requestInfoTab = (tab: InfoTab): void => { requested = tab; };
export const takeInfoTab = (): InfoTab => { const r = requested ?? (readBackupDone() ? 'data' : last); requested = null; last = r; return r; };

/**
 * A backup was just applied and the page is about to load again: what to say afterwards, kept for this one reload (session storage,
 * so it never outlives the window). Information then opens on its Data tab, where the message is shown.
 */
export interface BackupDone { mode: 'merge' | 'replace'; counts: { teams: number; lineups: number; schemes: number; matches: number; settings: number } }
const BACKUP_DONE_KEY = 'matchup.backup-done';
export const noteBackupDone = (done: BackupDone): void => { try { sessionStorage.setItem(BACKUP_DONE_KEY, JSON.stringify(done)); } catch { /* no session storage: the reload happens without the message */ } };
export function readBackupDone(): BackupDone | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(BACKUP_DONE_KEY) ?? 'null') as BackupDone | null;
    return v && (v.mode === 'merge' || v.mode === 'replace') && typeof v.counts === 'object' && v.counts !== null ? v : null;
  } catch { return null; }
}
export const clearBackupDone = (): void => { try { sessionStorage.removeItem(BACKUP_DONE_KEY); } catch { /* nothing to clear */ } };
