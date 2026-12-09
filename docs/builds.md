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

## What exists now

- `ci.yml`: REUSE lint, version check, licences of the dependencies, typecheck, tests, build, standard board PDF/SVG as an artifact.
- `src-tauri/`: Tauri 2 skeleton (opener, dialog and fs plugins for external links and "save as"). `cargo check` passes (Rust 1.98, with the committed `Cargo.lock`); a full `tauri build` and the bundles have not been run. No updater yet.

## Planned (Phase 6)

- `build-apps.yml`: Windows (NSIS, MSI), macOS (Intel and Apple Silicon), Linux (AppImage, deb, rpm), Android (APK), iOS unsigned (not blocking). On a `v*` tag: GitHub Release with the PDF and SVG board and `latest.json`.
- `deploy-pages.yml`: web on GitHub Pages.
- Tauri updater on desktop with signature check. **Keys**: new keys for this project, generated when the time comes; the private key stays on the maintainer's machine and in GitHub secrets (`TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`). Never reuse the keys of other projects. The public key goes in `tauri.conf.json` together with the updater endpoint.
- Android: check of new releases and download of the APK (the Tauri updater does not support mobile; it will not be presented as an in-app update).
- PWA: service worker with a "new version available" notice (VolleyReportXLS has none: to be written).

## Release rule

A release (tag, push, GitHub Release) is made only after the maintainer's explicit go-ahead.
