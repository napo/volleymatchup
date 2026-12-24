// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useState } from 'react';
import { RELEASES_URL } from '../config';
import { currentPlatform, fetchLatestDownloads, orderDownloads, type LatestDownloads } from '../platform/downloads';
import { useApp } from './app-state';

/**
 * The files of the latest release as prominent download buttons, one per package, the platform of this
 * device first and marked in words; when they cannot be listed the releases page is the button.
 */
export function DownloadLinks() {
  const { t } = useApp();
  const [latest, setLatest] = useState<LatestDownloads | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    fetchLatestDownloads().then((found) => active && setLatest(found)).catch(() => active && setLatest(null));
    return () => { active = false; };
  }, []);
  const listed = !!latest && latest.groups.length > 0;
  const mine = currentPlatform();
  return (
    <div className="downloads" data-view="downloads">
      {latest === undefined && <p className="muted">{t('downloadsLoading')}</p>}
      {listed && (
        <>
          <p className="muted">{t('downloadsVersion', { version: latest!.version })}</p>
          <ul className="download-grid">
            {orderDownloads(latest!.groups, mine).map((group) => (
              <li key={group.platform} className={group.platform === mine ? 'download download-current' : 'download'} data-platform={group.platform} data-current-platform={group.platform === mine || undefined}>
                <strong>{group.platform}{group.platform === mine && <span className="download-badge">{t('downloadsYourPlatform')}</span>}</strong>
                <span className="muted">{t(`downloadsNote.${group.note}`)}</span>
                <span className="download-buttons">
                  {group.files.map((file) => <a key={file.name} className="download-button" href={file.url} title={file.name} target="_blank" rel="noopener noreferrer">{group.platform} · {file.label}</a>)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {latest !== undefined && !listed && <p className="muted">{t('downloadsFallback')}</p>}
      <p><a href={RELEASES_URL} target="_blank" rel="noopener noreferrer">{t('downloadsAll')}</a></p>
    </div>
  );
}
