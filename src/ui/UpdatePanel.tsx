// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useState } from 'react';
import { APP_VERSION, RELEASES_URL, externalUrl } from '../config';
import { checkForUpdate, installUpdate, isTauriApp, mobilePlatform, openInSystemBrowser, setUpdateChecksEnabled, updateChecksEnabled, type UpdateInfo } from '../platform/updates';
import { useApp } from './app-state';

type State = { kind: 'idle' } | { kind: 'checking' } | { kind: 'none' } | { kind: 'error' } | { kind: 'found'; info: UpdateInfo } | { kind: 'installing'; progress: number | null };

/** Version, update check and the choice to check at start. The user always confirms; web is always the latest. */
export function UpdatePanel() {
  const { t } = useApp();
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [auto, setAuto] = useState(updateChecksEnabled());
  const app = isTauriApp();

  const check = async (): Promise<void> => {
    setState({ kind: 'checking' });
    try {
      const info = await checkForUpdate(APP_VERSION);
      setState(info ? { kind: 'found', info } : { kind: 'none' });
    } catch {
      setState({ kind: 'error' });
    }
  };
  const install = async (info: Extract<UpdateInfo, { kind: 'desktop' }>): Promise<void> => {
    setState({ kind: 'installing', progress: null });
    try { await installUpdate(info, (progress) => setState({ kind: 'installing', progress })); } catch { setState({ kind: 'error' }); }
  };
  const open = (url: string): void => { const safe = externalUrl(url); if (!safe) return; if (app) void openInSystemBrowser(safe); else window.open(safe, '_blank', 'noopener,noreferrer'); };

  return (
    <div data-view="updates">
      <h3>{t('upd.title')}</h3>
      {!app && <p>{t('upd.web')}</p>}
      {app && (
        <>
          <div className="buttons">
            <button type="button" onClick={() => void check()} disabled={state.kind === 'checking' || state.kind === 'installing'}>{t('upd.check')}</button>
            <button type="button" onClick={() => open(RELEASES_URL)}>{t('upd.openRelease')}</button>
          </div>
          <div role="status">
            {state.kind === 'checking' && t('upd.checking')}
            {state.kind === 'none' && t('upd.none', { v: APP_VERSION })}
            {state.kind === 'error' && t('upd.error')}
            {state.kind === 'installing' && (state.progress === null ? t('upd.installingUnknown') : t('upd.installing', { p: Math.round(state.progress * 100) }))}
            {state.kind === 'found' && (
              <p>
                {t('upd.available', { v: state.info.version })}{' '}
                {state.info.kind === 'desktop'
                  ? <button type="button" className="primary" onClick={() => void install(state.info as Extract<UpdateInfo, { kind: 'desktop' }>)}>{t('upd.install')}</button>
                  : <button type="button" className="primary" onClick={() => open((state.info as Extract<UpdateInfo, { kind: 'mobile' }>).url)}>{mobilePlatform() === 'android' ? t('upd.downloadApk') : t('upd.openRelease')}</button>}
              </p>
            )}
          </div>
          <label className="check"><input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); setUpdateChecksEnabled(e.target.checked); }} /> {t('upd.auto')}</label>
          <p className="muted">{t('upd.autoNote')}</p>
        </>
      )}
    </div>
  );
}
