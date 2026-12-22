// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// From VolleyReport (src/sync/drive.ts, https://github.com/napo/volleyreportxls at 9f16211, same author and licence): names, keys and
// file adapted to MatchUp.

/**
 * Google Drive REST API (v3), only what synchronisation needs. The app asks
 * for the drive.file scope: it sees only the files it created, a
 * "MatchUp" folder and the archive file inside it, both visible in the
 * user's Drive. They are found by a property of the app (appProperties), so
 * the user may rename or move them.
 */

import { MTP_MIME } from '../storage/mtp';
import { SYNC_FILE_NAME } from './file';
import { type Fetch, type RemoteFile, type RemoteStorage, StorageError } from './storage';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const PROPERTY = 'matchup';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export class DriveClient implements RemoteStorage {
  constructor(
    private readonly accessToken: string,
    private readonly fetchFn: Fetch = (input, init) => fetch(input, init),
  ) {}

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    const response = await this.fetchFn(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${this.accessToken}` } });
    if (!response.ok) throw new StorageError(response.status);
    return response;
  }

  private async find(value: string, extra = ''): Promise<RemoteFile | null> {
    const q = `appProperties has { key='${PROPERTY}' and value='${value}' } and trashed=false${extra}`;
    const response = await this.request(`${API}?${new URLSearchParams({ q, spaces: 'drive', fields: 'files(id,version)', orderBy: 'modifiedTime desc' })}`);
    const { files } = (await response.json()) as { files?: RemoteFile[] };
    return files?.[0] ?? null;
  }

  findArchive(): Promise<RemoteFile | null> {
    return this.find('archive');
  }

  async version(id: string): Promise<string | null> {
    try {
      const response = await this.request(`${API}/${id}?fields=version,trashed`);
      const file = (await response.json()) as { version: string; trashed?: boolean };
      return file.trashed ? null : file.version;
    } catch (e) {
      if (e instanceof StorageError && e.status === 404) return null;
      throw e;
    }
  }

  async download(id: string): Promise<Uint8Array> {
    return new Uint8Array(await (await this.request(`${API}/${id}?alt=media`)).arrayBuffer());
  }

  private async folder(): Promise<string> {
    const found = await this.find('folder', ` and mimeType='${FOLDER_MIME}'`);
    if (found) return found.id;
    const response = await this.request(`${API}?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'MatchUp', mimeType: FOLDER_MIME, appProperties: { [PROPERTY]: 'folder' } }),
    });
    return ((await response.json()) as { id: string }).id;
  }

  async create(bytes: Uint8Array): Promise<RemoteFile> {
    const metadata = { name: SYNC_FILE_NAME, parents: [await this.folder()], mimeType: MTP_MIME, appProperties: { [PROPERTY]: 'archive' } };
    const boundary = `matchup${Math.random().toString(36).slice(2)}`;
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
      `--${boundary}\r\nContent-Type: ${MTP_MIME}\r\n\r\n`,
      bytes as BlobPart,
      `\r\n--${boundary}--`,
    ]);
    const response = await this.request(`${UPLOAD}?uploadType=multipart&fields=id,version`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    });
    return (await response.json()) as RemoteFile;
  }

  /** Moves the file to the bin of the user's Drive, where it can still be restored for 30 days. */
  async trash(id: string): Promise<void> {
    await this.request(`${API}/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
  }

  /** Drive has no conditional write: the version is checked just before writing. */
  async update(id: string, bytes: Uint8Array, expected: string): Promise<RemoteFile | null> {
    if ((await this.version(id)) !== expected) return null;
    const response = await this.request(`${UPLOAD}/${id}?uploadType=media&fields=id,version`, {
      method: 'PATCH',
      headers: { 'Content-Type': MTP_MIME },
      body: new Blob([bytes as BlobPart]),
    });
    return (await response.json()) as RemoteFile;
  }
}
