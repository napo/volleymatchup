// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Identity and links of the project. Only http(s) links are ever opened.

declare const __APP_VERSION__: string;

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
export const APP_ID = 'io.github.napo.volleymatchup';
export const SOURCE_REPOSITORY = 'https://github.com/napo/volleymatchup';
export const DOCS_URL = `${SOURCE_REPOSITORY}/tree/main/docs`;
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
