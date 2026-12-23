// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useState } from 'react';
import { APP_VERSION } from '../config';
import { downloadBytes } from '../platform/download';
import { applyBackup, backupFileName, exportBackup, overlapOf, readBackup, type ApplyMode, type Backup, type BackupCounts } from '../storage/backup';
import { useApp } from './app-state';
import { MTP_MIME, packMtp, unpackMtp } from '../storage/mtp';
import { clearBackupDone, noteBackupDone, readBackupDone } from './info-tab';

/** The text of a .mtp file (or of an older .json backup), also where File.arrayBuffer is missing (older WebViews). */
const textOf = async (file: File): Promise<string> => unpackMtp(new Uint8Array(typeof file.arrayBuffer === 'function' ? await file.arrayBuffer() : await new Promise<ArrayBuffer>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as ArrayBuffer);
  reader.onerror = () => reject(reader.error);
  reader.readAsArrayBuffer(file);
})));

type Checked = { backup: Backup; counts: BackupCounts; dropped: BackupCounts; overlap: BackupCounts; name: string };

/**
 * The full backup: one file with every team, lineup, scheme, match and setting of this device, to keep elsewhere or to move
 * MatchUp to another device. Reading a file shows what it holds before anything is written; the coach then chooses to replace
 * everything or to merge.
 */
export function BackupPanel() {
  const { t } = useApp();
  const [checked, setChecked] = useState<Checked | null>(null);
  const line = (c: BackupCounts) => t('backupCounts', { teams: c.teams, lineups: c.lineups, schemes: c.schemes, matches: c.matches, settings: c.settings });
  // After a merge or a replacement the page loads again: what was done is said here, once.
  const [message, setMessage] = useState<string | null>(() => { const done = readBackupDone(); return done ? t(`backupDone.${done.mode}`, { list: line(done.counts) }) : null; });
  useEffect(() => { clearBackupDone(); }, []);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      downloadBytes(backupFileName(), await packMtp(JSON.stringify(await exportBackup(`MatchUp ${APP_VERSION}`))), MTP_MIME);
      setMessage(t('backupSaved'));
    } catch { setMessage(t('backupFailed')); }
    setBusy(false);
  };

  const open = async (file: File | undefined) => {
    setChecked(null);
    setMessage(null);
    if (!file) return;
    let text: string;
    try { text = await textOf(file); } catch { setMessage(t('backupRefused.notJson')); return; }
    const reading = readBackup(text);
    if (!reading.ok) { setMessage(t(`backupRefused.${reading.reason}`)); return; }
    setChecked({ ...reading, overlap: await overlapOf(reading.backup), name: file.name });
  };

  const apply = async (mode: ApplyMode) => {
    if (!checked) return;
    if (mode === 'replace' && !window.confirm(t('backupReplaceConfirm'))) return;
    setBusy(true);
    if (await applyBackup(checked.backup, mode)) { noteBackupDone({ mode, counts: checked.counts }); window.location.reload(); }
    else { setMessage(t('backupFailed')); setBusy(false); }
  };

  const anyDropped = checked && Object.values(checked.dropped).some((n) => n > 0);
  return (
    <section data-view="backup" aria-labelledby="backup-title">
      <h3 id="backup-title">{t('backupTitle')}</h3>
      <p className="muted">{t('backupHelp')}</p>
      <p><button type="button" onClick={() => void save()} disabled={busy}>{t('backupExport')}</button></p>
      {/* the same button as "Carica dati": the browser's own control would say "no file chosen" also with the file open below */}
      <p><label className={`file${busy ? ' is-busy' : ''}`}><span>{t('backupImport')}</span><input type="file" accept=".mtp,.json,application/gzip,application/json" disabled={busy} onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} /></label></p>
      {message && <p role="status" data-backup-message="true">{message}</p>}
      {checked && (
        <div role="region" aria-label={t('backupPreview')} data-backup-preview="true">
          <p>{t('backupFile', { name: checked.name, date: checked.backup.exportedAt.slice(0, 10) || '-', app: checked.backup.app || '-' })}</p>
          <p data-backup-counts="file">{t('backupInFile', { list: line(checked.counts) })}</p>
          {anyDropped && <p className="muted" data-backup-counts="dropped">{t('backupDropped', { list: line(checked.dropped) })}</p>}
          <p className="muted" data-backup-counts="overlap">{t('backupOverlap', { list: line(checked.overlap) })}</p>
          <ul className="help">
            <li>{t('backupMergeHelp')}</li>
            <li>{t('backupReplaceHelp')}</li>
          </ul>
          <p>
            <button type="button" className="primary" onClick={() => void apply('merge')} disabled={busy}>{t('backupMerge')}</button>{' '}
            <button type="button" className="danger" onClick={() => void apply('replace')} disabled={busy}>{t('backupReplace')}</button>{' '}
            <button type="button" onClick={() => setChecked(null)} disabled={busy}>{t('backupCancel')}</button>
          </p>
        </div>
      )}
    </section>
  );
}
