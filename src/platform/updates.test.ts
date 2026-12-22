// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { checkForUpdate, compareVersions, justUpdated, mobileDownload, mobilePlatform, releasePageOf, swapLastVersion } from './updates';

const release = (tag: string) => ({ tag_name: tag, html_url: `https://example.test/${tag}`, assets: [{ name: 'MatchUp_0.2.0_android-universal-debug.apk', browser_download_url: 'https://example.test/debug.apk' }, { name: 'MatchUp_0.2.0_android-universal.apk', browser_download_url: 'https://example.test/release.apk' }] });
const fetchOf = (body: unknown, ok = true): typeof fetch => (async () => ({ ok, json: async () => body }) as Response) as typeof fetch;

describe('versions', () => {
  it('compares dotted versions numerically and ignores the v', () => {
    expect(compareVersions('v0.2.0', '0.1.9')).toBe(1);
    expect(compareVersions('0.10.0', '0.9.0')).toBe(1);
    expect(compareVersions('1.0', '1.0.0')).toBe(0);
    expect(compareVersions('0.1.0', 'v0.1.1')).toBe(-1);
  });
  it('recognises Android and iPhone', () => {
    expect(mobilePlatform('Mozilla/5.0 (Linux; Android 14)')).toBe('android');
    expect(mobilePlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17)')).toBe('ios');
    expect(mobilePlatform('Mozilla/5.0 (X11; Linux x86_64)')).toBeNull();
  });
});

describe('update check', () => {
  it('does nothing in the web version', async () => {
    expect(await checkForUpdate('0.1.0', { app: false, fetchImpl: fetchOf(release('v9.9.9')) })).toBeNull();
  });
  it('on Android points to the signed APK of a newer release, not to the debug one', async () => {
    const u = await checkForUpdate('0.1.0', { app: true, platform: 'android', fetchImpl: fetchOf(release('v0.2.0')) });
    expect(u).toEqual({ kind: 'mobile', version: '0.2.0', url: 'https://example.test/release.apk' });
    expect(mobileDownload(release('v0.2.0'), 'android')).toBe('https://example.test/release.apk');
  });
  it('says nothing when the release is not newer or the request fails', async () => {
    expect(await checkForUpdate('0.2.0', { app: true, platform: 'android', fetchImpl: fetchOf(release('v0.2.0')) })).toBeNull();
    expect(await checkForUpdate('0.1.0', { app: true, platform: 'android', fetchImpl: fetchOf({}, false) })).toBeNull();
  });
  it('on iPhone falls back to the release page', () => {
    expect(mobileDownload(release('v0.2.0'), 'ios')).toBe('https://example.test/v0.2.0');
  });
});

describe('the notice after an update', () => {
  const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
  it('never on the first start, once per newer version, never after a downgrade', () => {
    const s = memory();
    expect(justUpdated(swapLastVersion('0.5.0', s), '0.5.0')).toBe(false);
    expect(justUpdated(swapLastVersion('0.5.0', s), '0.5.0')).toBe(false);
    expect(justUpdated(swapLastVersion('0.6.0', s), '0.6.0')).toBe(true);
    expect(justUpdated(swapLastVersion('0.6.0', s), '0.6.0')).toBe(false);
    expect(justUpdated(swapLastVersion('0.5.1', s), '0.5.1')).toBe(false);
  });
  it('points to the notes of that version', () => {
    expect(releasePageOf('0.6.0')).toMatch(/\/releases\/tag\/v0\.6\.0$/);
  });
});
