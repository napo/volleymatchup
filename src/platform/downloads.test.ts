// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { groupDownloads } from './downloads';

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
});
