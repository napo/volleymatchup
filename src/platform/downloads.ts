// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The packages of the latest GitHub release, read from the GitHub API when the FAQ answer is opened: nothing is listed by hand,
 * so the list follows each new release. Only the version and the file names are requested.
 */
import { externalUrl } from '../config';
import { fetchLatestRelease, type Release } from './updates';

export type PlatformNote = 'installer' | 'disk' | 'linux' | 'apk';

interface Rule { readonly platform: string; readonly note: PlatformNote; readonly test: RegExp; readonly label: (name: string) => string }

/** Order, note and chip label of the platforms; the first matching rule wins. */
const RULES: readonly Rule[] = [
  { platform: 'Windows', note: 'installer', test: /\.(exe|msi)$/i, label: (n) => (/\.msi$/i.test(n) ? 'msi' : 'exe') },
  { platform: 'macOS', note: 'disk', test: /\.dmg$/i, label: () => 'dmg' },
  { platform: 'Linux', note: 'linux', test: /\.AppImage$/i, label: () => 'AppImage' },
  { platform: 'Linux', note: 'linux', test: /\.deb$/i, label: () => 'deb' },
  { platform: 'Linux', note: 'linux', test: /\.rpm$/i, label: () => 'rpm' },
  { platform: 'Android', note: 'apk', test: /android-universal\.apk$/i, label: () => 'apk' },
];

export interface DownloadGroup {
  readonly platform: string;
  readonly note: PlatformNote;
  readonly files: readonly { readonly name: string; readonly label: string; readonly url: string }[];
}

/** Assets grouped by platform in display order; signatures, manifests, debug builds and the like are skipped. */
export function groupDownloads(release: Release): DownloadGroup[] {
  const groups: { platform: string; note: PlatformNote; order: number; files: { name: string; label: string; url: string; order: number }[] }[] = [];
  for (const asset of release.assets ?? []) {
    const index = RULES.findIndex((rule) => rule.test.test(asset.name));
    if (index < 0) continue;
    const url = externalUrl(asset.browser_download_url);
    if (!url) continue; // only http(s) links are ever shown
    const rule = RULES[index]!;
    let group = groups.find((g) => g.platform === rule.platform);
    if (!group) groups.push((group = { platform: rule.platform, note: rule.note, order: index, files: [] }));
    group.files.push({ name: asset.name, label: rule.label(asset.name), url, order: index });
  }
  groups.sort((a, b) => a.order - b.order);
  return groups.map(({ platform, note, files }) => ({ platform, note, files: files.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)).map(({ name, label, url }) => ({ name, label, url })) }));
}

export interface LatestDownloads { readonly version: string; readonly date: string | null; readonly groups: readonly DownloadGroup[] }

/** The latest release and its packages, or null (offline, rate limit, no release yet). */
export async function fetchLatestDownloads(fetchImpl: typeof fetch = globalThis.fetch): Promise<LatestDownloads | null> {
  const release = await fetchLatestRelease(fetchImpl);
  if (!release) return null;
  return { version: release.tag_name.replace(/^v/i, ''), date: release.published_at ?? null, groups: groupDownloads(release) };
}

/** The platform of this device, when it can be told from the user agent; null when unknown (the order then stays as listed). */
export function currentPlatform(userAgent = globalThis.navigator?.userAgent ?? ''): string | null {
  if (/Android/i.test(userAgent)) return 'Android';
  if (/Windows/i.test(userAgent)) return 'Windows';
  if (/Macintosh|Mac OS X/i.test(userAgent)) return 'macOS';
  if (/Linux|X11/i.test(userAgent)) return 'Linux';
  return null;
}

/** The group of this device first, the others in their usual order: the right file is the first button. */
export function orderDownloads(groups: readonly DownloadGroup[], platform: string | null): DownloadGroup[] {
  if (!platform) return [...groups];
  return [...groups.filter((g) => g.platform === platform), ...groups.filter((g) => g.platform !== platform)];
}
