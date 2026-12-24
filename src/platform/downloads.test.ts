// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { currentPlatform, groupDownloads, orderDownloads } from './downloads';

describe('download groups', () => {
  it('groups the packages by platform and skips the rest', () => {
    const groups = groupDownloads({
      tag_name: 'v0.3.0',
      html_url: 'https://example.test/v0.3.0',
      assets: [
        { name: 'MatchUp_0.3.0_x64-setup.exe', browser_download_url: 'https://example.test/setup.exe' },
        { name: 'MatchUp_0.3.0_amd64.deb', browser_download_url: 'https://example.test/matchup.deb' },
        { name: 'latest.json', browser_download_url: 'https://example.test/latest.json' },
      ],
    });
    expect(groups.map((g) => g.platform)).toEqual(['Windows', 'Linux']);
    expect(groups[0]!.files[0]!.url).toBe('https://example.test/setup.exe');
  });

  it('never shows a link that is not http(s)', () => {
    const groups = groupDownloads({
      tag_name: 'v0.3.0',
      html_url: 'https://example.test/v0.3.0',
      assets: [
        { name: 'MatchUp_0.3.0_x64-setup.exe', browser_download_url: 'javascript:alert(1)' },
        { name: 'MatchUp_0.3.0_amd64.deb', browser_download_url: 'not a url' },
      ],
    });
    expect(groups).toEqual([]);
  });
  it('tells the platform of this device and puts its group first', () => {
    expect(currentPlatform('Mozilla/5.0 (Linux; Android 15)')).toBe('Android');
    expect(currentPlatform('Mozilla/5.0 (Windows NT 10.0)')).toBe('Windows');
    expect(currentPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X)')).toBe('macOS');
    expect(currentPlatform('Mozilla/5.0 (X11; Linux x86_64)')).toBe('Linux');
    expect(currentPlatform('something else')).toBeNull();
    const groups = groupDownloads({
      tag_name: 'v0.3.0', html_url: 'https://example.test/v0.3.0',
      assets: [
        { name: 'MatchUp_0.3.0_x64-setup.exe', browser_download_url: 'https://example.test/setup.exe' },
        { name: 'MatchUp_0.3.0_android-universal.apk', browser_download_url: 'https://example.test/app.apk' },
      ],
    });
    expect(orderDownloads(groups, 'Android').map((g) => g.platform)).toEqual(['Android', 'Windows']);
    expect(orderDownloads(groups, null).map((g) => g.platform)).toEqual(['Windows', 'Android']);
  });
});
