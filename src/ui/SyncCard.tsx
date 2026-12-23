// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useState } from 'react';
import type { MessageKey } from '../i18n/messages';
import type { ProviderId, SyncProvider } from '../sync/provider';
import { useApp } from './app-state';
import { syncController, useSyncStatus } from './sync-state';
import { ServiceIcon } from './ServiceIcon';
import { requestInfoTab } from './info-tab';
import { useNav } from './nav';

const NAME: Record<ProviderId, string> = { 'google-drive': 'Google Drive', dropbox: 'Dropbox', onedrive: 'OneDrive' };
const ACCOUNT: Record<ProviderId, string> = { 'google-drive': 'Google', dropbox: 'Dropbox', onedrive: 'Microsoft' };
const POINTS: Record<ProviderId, readonly MessageKey[]> = {
  'google-drive': ['sync.point.driveFolder', 'sync.point.driveOnly', 'sync.point.direct', 'sync.point.same', 'sync.point.conflict'],
  dropbox: ['sync.point.appFolder', 'sync.point.appOnly', 'sync.point.direct', 'sync.point.same', 'sync.point.conflict'],
  onedrive: ['sync.point.appFolder', 'sync.point.appOnly', 'sync.point.direct', 'sync.point.same', 'sync.point.conflict', 'sync.point.onedriveWeb'],
};

/**
 * "Sincronizza i dati": a copy of everything MatchUp keeps on the device in the user's own cloud (Google Drive, Dropbox or
 * OneDrive), kept up to date on every device connected to the same account. Off until the user connects a service, after a
 * screen that says what happens; then the data goes straight from the device to the service, with no server of the project.
 */
export function SyncCard() {
  const { t } = useApp();
  const status = useSyncStatus();
  const [providers, setProviders] = useState<readonly SyncProvider[]>([]);
  const [confirm, setConfirm] = useState<SyncProvider | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [trash, setTrash] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const go = useNav();

  useEffect(() => {
    let cancelled = false;
    void import('../sync/providers').then(({ PROVIDERS }) => import('../sync/platform').then(({ syncPlatform }) => {
      if (!cancelled) setProviders(PROVIDERS.filter((p) => p.available(syncPlatform())));
    }));
    return () => { cancelled = true; };
  }, []);

  // No client configured for this platform: the synchronisation is not offered at all.
  if (providers.length === 0 && (!status || status.state === 'off')) return null;

  const name = status ? NAME[status.provider] : '';
  const connect = async (p: SyncProvider) => {
    setBusy(true);
    setMessage(null);
    const c = await syncController();
    void import('../sync/providers').then(({ prepareSignIn }) => prepareSignIn().catch(() => undefined));
    const ok = await c.connect(p).catch(() => false);
    if (!ok) setMessage(t('sync.signInFailed', { account: ACCOUNT[p.id] }));
    setConfirm(null);
    setBusy(false);
  };
  const disconnect = async () => {
    setBusy(true);
    try { await (await syncController()).disconnect(trash); setLeaving(false); } catch { setMessage(t('sync.deleteFailed', { service: name })); }
    setBusy(false);
  };

  const problem = status?.problem ? t(`sync.problem.${status.problem}`, { service: name, account: status ? ACCOUNT[status.provider] : '' }) : null;
  const on = status && status.state !== 'off';
  return (
    <section className="card" data-view="sync" aria-labelledby="sync-title">
      <h2 id="sync-title">{t('sync.title')}</h2>
      <p>{t('sync.text')}</p>
      {!on && !confirm && (
        <>
          <p className="muted">{t('sync.exclusive')}</p>
          <p className="service-buttons">{providers.map((p) => <button key={p.id} type="button" className="service-button" onClick={() => setConfirm(p)} disabled={busy}><ServiceIcon id={p.id} size={24} />{t('sync.connect', { service: NAME[p.id] })}</button>)}</p>
        </>
      )}
      {!on && confirm && (
        <div role="region" aria-label={t('sync.confirmTitle')} data-sync-confirm={confirm.id}>
          <h3 className="service-title"><ServiceIcon id={confirm.id} size={22} />{t('sync.confirmTitle')}</h3>
          <ul>{POINTS[confirm.id].map((k) => <li key={k}>{t(k, { service: NAME[confirm.id], account: ACCOUNT[confirm.id] })}</li>)}</ul>
          <p>
            <button type="button" className="primary" onClick={() => void connect(confirm)} disabled={busy}>{t('sync.confirmButton', { account: ACCOUNT[confirm.id] })}</button>{' '}
            <button type="button" onClick={() => { if (busy) void syncController().then((c) => c.cancelSignIn()); setConfirm(null); setBusy(false); }}>{t('sync.cancel')}</button>
          </p>
        </div>
      )}
      {on && (
        <div data-sync-state={status.state}>
          <p role="status">
            <strong className="service-title"><ServiceIcon id={status.provider} />{t('sync.connected', { service: name })}</strong>{' '}
            {status.state === 'syncing' ? t('sync.syncing') : status.lastSyncedAt ? t('sync.last', { when: new Date(status.lastSyncedAt).toLocaleString() }) : t('sync.never')}
          </p>
          {problem && <p role="alert">{problem}{status.detail ? ` (${status.detail})` : ''}</p>}
          {status.conflicts > 0 && <p className="muted">{t(status.conflicts === 1 ? 'sync.conflictOne' : 'sync.conflicts', { n: status.conflicts })}</p>}
          {!leaving && (
            <p>
              <button type="button" onClick={() => void syncController().then((c) => c.syncNow(true))} disabled={status.state === 'syncing'}>{t('sync.now')}</button>{' '}
              <button type="button" onClick={() => setLeaving(true)}>{t('sync.disconnect')}</button>
            </p>
          )}
          {leaving && (
            <div role="region" aria-label={t('sync.disconnectTitle', { service: name })}>
              <p><strong>{t('sync.disconnectTitle', { service: name })}</strong> {t('sync.disconnectText', { service: name })}</p>
              <label className="check"><input type="checkbox" checked={trash} onChange={(e) => setTrash(e.target.checked)} /> {t('sync.disconnectDelete', { service: name })}</label>
              <p>
                <button type="button" onClick={() => void disconnect()} disabled={busy}>{t('sync.disconnect')}</button>{' '}
                <button type="button" onClick={() => setLeaving(false)}>{t('sync.cancel')}</button>
              </p>
            </div>
          )}
        </div>
      )}
      {message && <p role="status">{message}</p>}
      {/* the other way to keep the data, a file, is in another section: the two point at each other */}
      <p className="muted" data-sync-backup-hint="true">{t('sync.backupHint')} <button type="button" className="text-link" onClick={() => { requestInfoTab('data'); go('info'); }}>{t('sync.backupOpen')}</button></p>
    </section>
  );
}
