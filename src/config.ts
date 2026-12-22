// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Identity and links of the project. Only http(s) links are ever opened.

declare const __APP_VERSION__: string;

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
export const APP_ID = 'io.github.napo.volleymatchup';
export const SOURCE_REPOSITORY = 'https://github.com/napo/volleymatchup';
export const ISSUES_URL = `${SOURCE_REPOSITORY}/issues`;
export const RELEASES_URL = `${SOURCE_REPOSITORY}/releases`;
/** Latest release (only the version and the file names are read, nothing is sent). */
export const RELEASES_API = 'https://api.github.com/repos/napo/volleymatchup/releases/latest';
export const LICENSE_NAME = 'GNU AGPL v3 or later (AGPL-3.0-or-later)';
export const LICENSE_URL = 'https://www.gnu.org/licenses/agpl-3.0.html';
/** Voluntary donation link, the same as the other projects of the author. */
export const PAYPAL_DONATION_URL = 'https://paypal.me/MNapolitano570';
export const MAZZANTI_ARTICLE_URL = 'https://dal15al25.gazzetta.it/2017/09/27/la-lavagnetta-magica-di-mazzanti/';
export const MAZZANTI_VIDEO_URL = 'https://www.youtube.com/watch?v=2zjC1N8WP1A';
export const OPENVOLLEYSCOUT_URL = 'https://github.com/napo/openvolleyscout';
/** Services of the same author that the app mentions. */
/** The address of the web app: written on the pages of the PDFs. */
export const APP_URL = 'https://matchup.volleyserve.it';
export const OPENVOLLEYSCOUT_APP_URL = 'https://scout.volleyserve.it';
export const REFERTO_VOLLEY_URL = 'https://refertogara.volleyserve.it';

export function externalUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/*
 * OAuth clients of MatchUp for the cloud synchronisation chosen by the user (Google Drive, Dropbox, OneDrive). One client per
 * platform, as the services require; none of these is a secret (an installed app cannot keep one, RFC 8252). They are read at
 * build time (.env.local, GitHub secrets); an empty value hides that service on that platform, and with none the synchronisation
 * is not offered. How to create them: docs/cloud-sync.md.
 */
const env = (name: string): string => {
  const v = (import.meta as { env?: Record<string, unknown> }).env?.[name];
  return typeof v === 'string' ? v.trim() : '';
};

export const GOOGLE_OAUTH = {
  /** "Web application" client, origin https://matchup.volleyserve.it (and localhost for development). */
  web: env('VITE_GOOGLE_WEB_CLIENT_ID'),
  /** "Desktop app" client: sign-in in the system browser, back to 127.0.0.1; its "secret" is public by design but kept out of git. */
  desktop: { clientId: env('VITE_GOOGLE_DESKTOP_CLIENT_ID'), clientSecret: env('VITE_GOOGLE_DESKTOP_CLIENT_SECRET') },
  /** "Android" client: package io.github.napo.volleymatchup and SHA-1 of the signing certificate. Play services finds it alone. */
  android: env('VITE_GOOGLE_ANDROID_CLIENT_ID'),
  ios: '',
} as const;

/** App key of the MatchUp Dropbox app (App folder, public client). */
export const DROPBOX_OAUTH: { readonly appKey: string } = { appKey: env('VITE_DROPBOX_APP_KEY') };

/** Client id of the MatchUp Microsoft app (personal accounts, public client). */
export const ONEDRIVE_OAUTH: { readonly clientId: string } = { clientId: env('VITE_ONEDRIVE_CLIENT_ID') };
