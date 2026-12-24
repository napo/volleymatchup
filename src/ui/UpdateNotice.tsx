// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useState } from 'react';
import { installUpdate, mobilePlatform, openInSystemBrowser, type UpdateInfo } from '../platform/updates';
import { DonateButton } from './DonateButton';
import { useApp } from './app-state';

type State = { kind: 'idle' } | { kind: 'installing'; progress: number | null } | { kind: 'error' };

/**
 * The new-version notice at start: the prominent button acts at once (desktop downloads and installs,
 * Android opens the APK download), so the coach does not have to go looking in Information.
 * Details still leads to Information, and Later dismisses the notice.
 */
export function UpdateNotice({ info, onDetails, onLater, install = installUpdate, open = openInSystemBrowser }: {
  info: UpdateInfo;
  onDetails: () => void;
  onLater: () => void;
  install?: typeof installUpdate;
  open?: typeof openInSystemBrowser;
}) {
  const { t } = useApp();
  const [state, setState] = useState<State>({ kind: 'idle' });
  const installing = state.kind === 'installing';
  const act = async (): Promise<void> => {
    if (info.kind === 'mobile') { void open(info.url); return; }
    setState({ kind: 'installing', progress: null });
    try {
      await install(info, (progress) => setState({ kind: 'installing', progress }));
    } catch {
      setState({ kind: 'error' });
    }
  };
  const label = info.kind === 'desktop' ? t('upd.install') : mobilePlatform() === 'android' ? t('upd.downloadApk') : t('upd.openRelease');
  return (
    <div className="update-notice" role="status" data-update-notice="true">
      <span>{t('upd.notice', { v: info.version })}</span>
      <button type="button" className="primary update-action" data-update-action={info.kind} disabled={installing} onClick={() => void act()}>{label}</button>
      {installing && <span data-update-progress="true">{state.progress === null ? t('upd.installingUnknown') : t('upd.installing', { p: Math.round(state.progress * 100) })}</span>}
      {state.kind === 'error' && <span role="alert" data-update-error="true">{t('upd.installError')}</span>}
      <button type="button" onClick={onDetails}>{t('upd.details')}</button>
      <DonateButton />
      <button type="button" disabled={installing} onClick={onLater}>{t('upd.later')}</button>
    </div>
  );
}
