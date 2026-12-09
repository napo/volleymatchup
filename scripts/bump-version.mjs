#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Sets the version everywhere from one command: npm run release:version -- <patch|minor|major|X.Y.Z>
// package.json is the single source; the other files are rewritten from it. It does not commit,
// tag or push: a release is made only after the maintainer's explicit go-ahead (docs/builds.md).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const arg = process.argv[2];
if (!arg) { console.error('Usage: release:version <patch|minor|major|X.Y.Z>'); process.exit(1); }
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const [major, minor, patch] = pkg.version.split('.').map(Number);
const next = arg === 'patch' ? `${major}.${minor}.${patch + 1}` : arg === 'minor' ? `${major}.${minor + 1}.0` : arg === 'major' ? `${major + 1}.0.0` : arg;
if (!/^\d+\.\d+\.\d+$/.test(next)) { console.error(`Not a semantic version: ${next}`); process.exit(1); }

const writeJson = (file, update) => { const data = JSON.parse(readFileSync(file, 'utf8')); update(data); writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`); };
writeJson('package.json', (d) => { d.version = next; });
writeJson('package-lock.json', (d) => { d.version = next; if (d.packages?.['']) d.packages[''].version = next; });
writeJson('src-tauri/tauri.conf.json', (d) => { d.version = next; });
const cargo = readFileSync('src-tauri/Cargo.toml', 'utf8').replace(/^version = ".*"$/m, `version = "${next}"`);
writeFileSync('src-tauri/Cargo.toml', cargo);
if (existsSync('src-tauri/Cargo.lock')) {
  writeFileSync('src-tauri/Cargo.lock', readFileSync('src-tauri/Cargo.lock', 'utf8').replace(/(name = "volleymatchup"\nversion = )".*"/, `$1"${next}"`));
}
console.log(`Version set to ${next}. Review, update CHANGELOG.md, then commit and tag only after the maintainer agrees.`);
