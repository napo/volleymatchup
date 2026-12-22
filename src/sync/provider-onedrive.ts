// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// From VolleyReport (src/sync/provider-onedrive.ts, https://github.com/napo/volleyreportxls at 9f16211, same author and licence): names, keys and
// file adapted to MatchUp.

/** OneDrive of personal Microsoft accounts: PKCE sign-in on the web and on the desktop, the files in src/sync/onedrive.ts. */

import { ONEDRIVE_OAUTH } from '../config';
import type { CloudAuth } from './auth';
import type { PkceEndpoints } from './auth-pkce';
import { ONEDRIVE_SCOPE, OneDriveClient } from './onedrive';
import { type SyncPlatform, syncFetch } from './platform';
import type { SyncProvider } from './provider';

// No revocation: Microsoft has no endpoint for it in the documented flow, so the app only forgets the token.
const ENDPOINTS: PkceEndpoints = {
  authorize: 'https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize',
  token: 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token',
  scope: ONEDRIVE_SCOPE,
  storageKey: 'matchup.onedrive.refresh-token',
};

async function createAuth(platform: SyncPlatform): Promise<CloudAuth> {
  const [{ PkceAuth }, fetchFn] = await Promise.all([import('./auth-pkce'), syncFetch()]);
  const common = { endpoints: ENDPOINTS, clientId: ONEDRIVE_OAUTH.clientId, fetch: fetchFn };
  if (platform === 'web') {
    const { popupSignIn } = await import('./auth-popup');
    return new PkceAuth({ ...common, ...popupSignIn() });
  }
  const [{ invoke }, { openUrl }] = await Promise.all([import('@tauri-apps/api/core'), import('@tauri-apps/plugin-opener')]);
  return new PkceAuth({
    ...common,
    // Microsoft refuses an Origin outside single-page apps; an empty one makes tauri-plugin-http drop it.
    tokenHeaders: { Origin: '' },
    openBrowser: (url) => openUrl(url),
    redirect: async () => {
      // Microsoft ignores the port of a localhost address when matching it.
      const port = await invoke<number>('oauth_listen', {});
      return { uri: `http://localhost:${port}`, wait: () => invoke<string>('oauth_wait', { port }), cancel: () => void invoke('oauth_cancel', { port }).catch(() => undefined) };
    },
  });
}

export const onedrive: SyncProvider = {
  id: 'onedrive',
  // Android and iOS: the way back to the app is still to be built, as for Dropbox.
  available: (platform) => (platform === 'web' || platform === 'desktop') && ONEDRIVE_OAUTH.clientId !== '',
  createAuth,
  storage: (accessToken, fetchFn) => new OneDriveClient(accessToken, fetchFn),
  async prepare(platform) {
    if (platform === 'web') await Promise.all([import('./auth-pkce'), import('./auth-popup')]);
  },
};
