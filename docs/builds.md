<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
SPDX-License-Identifier: CC-BY-4.0
-->

# Builds and releases

Modelled on VolleyReportXLS (`docs/builds.md`, `.github/workflows/`). Status: only the web build and CI exist and are verified. The native builds, the PWA and the updater are prepared but **not built or tested yet** (Phase 6).

## Identity

- App identifier: `io.github.napo.volleymatchup`
- Repository: https://github.com/napo/volleymatchup
- Licence: AGPL-3.0-or-later (code), CC-BY-4.0 (docs, graphics), REUSE.

## Version

One source, `package.json`. `npm run release:version -- <patch|minor|major|X.Y.Z>` writes it to `package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` and `Cargo.lock`. `npm run check:version [-- vX.Y.Z]` fails if any differs (also in CI). Semantic Versioning.

## Workflows

- `ci.yml` (every push to `main` and every pull request): REUSE lint, version check, licences of the dependencies, typecheck, tests, build, standard board PDF/SVG as an artifact.
- `build-apps.yml` (a `v*` tag, or by hand from Actions, then nothing is published and the packages stay as artifacts): Windows (NSIS, MSI), macOS Apple Silicon and Intel (app, dmg, ad hoc signature), Linux (AppImage, deb, rpm), Android (universal APK, debug unless the signing secrets exist). On a tag it also publishes a GitHub Release with the packages, the standard board (PDF and SVG, in Italian and English, generated from the wheel drawing by `npm run wheel:pdf`) and the notes in `docs/releases/vX.Y.Z.md` if present, plus GitHub's own summary.
- `deploy-pages.yml` (a `v*` tag, or by hand): builds the web version (base `/`) and publishes it on GitHub Pages at https://matchup.volleyserve.it (`public/CNAME`).

None of the three native builds has been run yet: the first run will show what needs fixing. iOS is not built (not a blocking requirement of the first release).

## To publish the site (custom domain)

1. DNS of `volleyserve.it`: a `CNAME` record `matchup` pointing to `napo.github.io`.
2. GitHub, repository Settings, Pages: Source "GitHub Actions"; Custom domain `matchup.volleyserve.it`; when the certificate is ready, tick "Enforce HTTPS".
3. Run "Versione web" (Actions) or push a tag. Until the DNS record exists, the site built with base `/` does not work at `napo.github.io/volleymatchup/`.

## Release procedure

Only with the maintainer's go-ahead. Before tagging, run `build-apps.yml` by hand and check that every job is green.

```bash
npm run release:version -- <patch|minor|major|X.Y.Z>
git add -A && git commit -m "Release vX.Y.Z"
git tag -a vX.Y.Z -m "MatchUp vX.Y.Z"
git push origin main --follow-tags
```

The workflows check that the tag matches the version in `package.json`, `tauri.conf.json` and `Cargo.toml`.

## Secrets (all optional for now)

- `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: signature of the automatic updates. Without them no `.sig` files and no `latest.json` are produced, and the release goes out without the updater manifest.
- `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`: signed Android APK. Without them the release carries the debug APK, installable but not signed for the store.

## Still to do (Phase 6)

- Tauri updater on desktop with signature check. **Keys**: new keys for this project, generated when the time comes; the private key stays on the maintainer's machine and in GitHub secrets. Never reuse the keys of other projects. The public key goes in `tauri.conf.json` together with the updater endpoint and `createUpdaterArtifacts`.
- Android: check of new releases and download of the APK (the Tauri updater does not support mobile; it will not be presented as an in-app update).
- PWA: service worker with a versioned cache and a "new version available" notice.
