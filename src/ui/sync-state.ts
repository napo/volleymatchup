// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The one synchronisation controller of the app. It is created at start only when the user connected a service on this device
// (its code is loaded then); otherwise nothing of the synchronisation runs and no service is contacted.

import { useEffect, useState } from 'react';
import { APP_VERSION } from '../config';
import type { SyncController, SyncStatus } from '../sync/controller';

let controller: Promise<SyncController> | null = null;

/** The controller, loaded on first use. */
export function syncController(): Promise<SyncController> {
  controller ??= Promise.all([import('../sync/controller'), import('../sync/local')]).then(([{ SyncController: C }, { localData }]) => new C(localData, `MatchUp ${APP_VERSION}`));
  return controller;
}

/** At start: resumes the synchronisation if this device was connected (a flag in the local data, read without loading the services). */
export async function resumeSync(): Promise<void> {
  const { localData } = await import('../sync/local');
  if (await localData.getMeta<boolean>('enabled')) await (await syncController()).init();
}

/** The status of the synchronisation, for the card and the header. */
export function useSyncStatus(): SyncStatus | null {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    void syncController().then((c) => {
      if (cancelled) return;
      setStatus(c.status);
      stop = c.subscribe(setStatus);
    });
    return () => { cancelled = true; stop?.(); };
  }, []);
  return status;
}
