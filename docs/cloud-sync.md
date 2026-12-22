<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
SPDX-License-Identifier: CC-BY-4.0
-->

# Cloud sync

Optional. Off by default. The coach connects one service on a device (Data > Archive): Google Drive, Dropbox or OneDrive. MatchUp then keeps one file, `MatchUp.mtp` (the backup in the `.mtp` form: JSON compressed with gzip), in the coach's own space and merges it with the local data at start and after every change. No server of the project is involved: the data goes from the device to the coach's cloud and back.

## What is synced

The same content as the full backup (`docs/data-exchange.md`): teams, lineups, schemes, the match archive and the settings that are data (team aliases, known setters, tactical requests, coach profiles, history, active coach, statistics period). Interface preferences (language, theme, update check) stay on each device. The sync file adds the change times of the settings and a dated list of deletions, so that a deletion on one device is not undone by another.

Merge rules (`src/sync/merge.ts`):

- each record keeps the time of its last change; the latest change wins;
- a deletion wins over an older change and loses to a newer one;
- if the same match was changed on two devices since the last sync, both versions are kept (the older one as a copy) and the coach is told;
- the upload is conditional on the version of the file, so two devices cannot overwrite each other: the loser reads again and merges.

## Where the file is

| Service | Place | Permission asked |
| --- | --- | --- |
| Google Drive | folder `MatchUp` in My Drive | `drive.file`: only the files MatchUp creates |
| Dropbox | `Apps/MatchUp` | app folder only |
| OneDrive | `Apps/MatchUp` (app root) | `Files.ReadWrite.AppFolder`, `offline_access` |

Android offers Google Drive only (sign-in through Google Play services). Web and desktop offer all three. A service whose client id is missing from the build is not shown; with none, the sync card is hidden.

## Registering the clients (maintainer)

The clients belong to MatchUp: the coach sees "MatchUp" when connecting. The ids are public and go into repository **variables**; the Google desktop secret goes into a repository **secret**. For local builds, put the same names with the `VITE_` prefix in `.env.local` (git-ignored).

| Variable (GitHub) | Local `.env.local` |
| --- | --- |
| `GOOGLE_WEB_CLIENT_ID` | `VITE_GOOGLE_WEB_CLIENT_ID` |
| `GOOGLE_DESKTOP_CLIENT_ID` | `VITE_GOOGLE_DESKTOP_CLIENT_ID` |
| secret `GOOGLE_DESKTOP_CLIENT_SECRET` | `VITE_GOOGLE_DESKTOP_CLIENT_SECRET` |
| `GOOGLE_ANDROID_CLIENT_ID` | `VITE_GOOGLE_ANDROID_CLIENT_ID` |
| `DROPBOX_APP_KEY` | `VITE_DROPBOX_APP_KEY` |
| `ONEDRIVE_CLIENT_ID` | `VITE_ONEDRIVE_CLIENT_ID` |

The desktop "secret" of Google is not secret in practice (it ships in the app, as Google documents for installed apps), but keep it out of the repository anyway.

### Google Cloud

1. New project "MatchUp" in the Google Cloud console; enable the **Google Drive API**.
2. OAuth consent screen: app name MatchUp, logo, support e-mail, home page `https://matchup.volleyserve.it/`, privacy policy `https://matchup.volleyserve.it/privacy.html`, authorized domain `volleyserve.it` (verify it in Search Console). Scope: `.../auth/drive.file` only (not sensitive, no security review).
3. Publish the app (status "In production"); while it is in "Testing" only listed test users can connect and tokens expire after 7 days.
4. Credentials:
   - **Web application**: JavaScript origin `https://matchup.volleyserve.it` (and `http://localhost:5173` for development); redirect URI `https://matchup.volleyserve.it/oauth-callback.html` (and the localhost one).
   - **Desktop app**: no redirect to set (loopback `http://127.0.0.1:<port>`).
   - **Android**: package `io.github.napo.volleymatchup`, SHA-1 of the release signing key (and of the debug key for test builds).

### Dropbox

1. App Console: Scoped access, **App folder**, name "MatchUp".
2. Permissions: `files.content.read`, `files.content.write`, `files.metadata.read`.
3. Redirect URIs: `https://matchup.volleyserve.it/oauth-callback.html`, `http://localhost:5173/oauth-callback.html`, `http://localhost:53682/`.
4. Allow public clients (PKCE). Apply for production when more than 50 users connect.

### OneDrive (Microsoft Entra)

1. App registrations > New: name MatchUp, account type **personal Microsoft accounts only** (or "any organizational directory and personal accounts").
2. Platform **Single-page application**: redirect `https://matchup.volleyserve.it/oauth-callback.html` (and the localhost one). Platform **Mobile and desktop**: redirect `http://localhost`.
3. API permissions (Microsoft Graph, delegated): `Files.ReadWrite.AppFolder`, `offline_access`.
4. On the web the refresh token of a SPA lasts 24 hours: then the coach taps "Sync now" and signs in again.

## Code

- `src/sync/`: providers, sign-in (PKCE, popup on the web, loopback on desktop, Google Play services on Android), engine, merge, controller. Ported from VolleyReportXLS (see `docs/credits.md`).
- `src/sync/local.ts`: the bridge to MatchUp's IndexedDB stores.
- `src-tauri/src/oauth.rs`: the loopback listener of the desktop sign-in. `src-tauri/plugins/google-auth`: the Android plugin.
- `src-tauri/capabilities/*.json`: the only hosts the desktop and Android apps may reach for sync.
- `public/oauth-callback.html`: the page that receives the sign-in on the web and hands it to the app.
- `public/privacy.html`: the privacy notice the consent screens link to.
