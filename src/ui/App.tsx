// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { APP_VERSION } from '../config';
import { applyUpdate, registerWorker } from '../platform/pwa';
import { checkForUpdate, justUpdated, openExternal, releasePageOf, swapLastVersion, updateChecksEnabled } from '../platform/updates';
import { DonateButton } from './DonateButton';
import { AppStateProvider, useApp } from './app-state';
import { LineupsView } from './LineupsView';
import { NavContext, hashForSection, sectionFromHash } from './nav';
import { requestInfoTab } from './info-tab';
import type { Section } from './nav';
import { REMOTE_CHANGE_EVENT, STORAGE_ERROR_EVENT } from '../storage/db';
import { Header } from './Header';
import { CoachProvider } from './coach-state';
import { RosterProvider } from './roster-state';
import { AutoRosters } from './AutoRosters';
import { TacticsProvider } from './tactics-state';
import { TeamsView } from './TeamsView';
import { WheelView } from './WheelView';
import './app.css';
import { WeightsProvider } from './weights-state';

// The wheel, teams and lineups are the first screen and stay in the main chunk;
// the other sections load on first opening (and are then cached by the PWA).
const TacticsView = lazy(() => import('./TacticsView').then((m) => ({ default: m.TacticsView })));
const StatsView = lazy(() => import('./StatsView').then((m) => ({ default: m.StatsView })));
const HistoryView = lazy(() => import('./HistoryView').then((m) => ({ default: m.HistoryView })));
const PrintView = lazy(() => import('./PrintView').then((m) => ({ default: m.PrintView })));
const InfoView = lazy(() => import('./InfoView').then((m) => ({ default: m.InfoView })));
const FaqView = lazy(() => import('./FaqView').then((m) => ({ default: m.FaqView })));


function Shell() {
  const { t } = useApp();
  // The section lives in the hash (#/stats): deep links and the back button work,
  // and a reload reopens where the coach was.
  const [section, setSection] = useState<Section>(() => sectionFromHash(window.location.hash) ?? 'wheel');
  const [newVersion, setNewVersion] = useState<string | null>(null);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [remoteChange, setRemoteChange] = useState(false);
  // the first start after an update (web or app): once per version, never on the first install
  const [updatedTo, setUpdatedTo] = useState<string | null>(() => (justUpdated(swapLastVersion(APP_VERSION), APP_VERSION) ? APP_VERSION : null));
  const go = useCallback((next: Section) => {
    setSection(next);
    if (window.location.hash !== hashForSection(next)) window.location.hash = hashForSection(next);
  }, []);
  useEffect(() => {
    const onHash = () => { const next = sectionFromHash(window.location.hash); if (next) setSection(next); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    const onError = () => setStorageError(true);
    window.addEventListener(STORAGE_ERROR_EVENT, onError);
    return () => window.removeEventListener(STORAGE_ERROR_EVENT, onError);
  }, []);
  // Cloud synchronisation: only when the user connected a service on this device; data received from another device is
  // announced, and the view is refreshed on the user's tap.
  useEffect(() => {
    // The sync code is loaded only here, after the first screen.
    void import('./sync-state').then((m) => m.resumeSync()).catch(() => undefined);
    const onRemote = () => setRemoteChange(true);
    window.addEventListener(REMOTE_CHANGE_EVENT, onRemote);
    return () => window.removeEventListener(REMOTE_CHANGE_EVENT, onRemote);
  }, []);
  // Web/PWA only, production build: offline worker; a new version waits for the user's choice.
  useEffect(() => {
    if (import.meta.env.PROD) void registerWorker(import.meta.env.BASE_URL, setWaitingWorker).catch(() => undefined);
  }, []);
  // Installed apps only: ask GitHub for the number of the latest version once at start, unless the user turned it off.
  useEffect(() => {
    if (!updateChecksEnabled()) return;
    let cancelled = false;
    void checkForUpdate(APP_VERSION).then((u) => { if (!cancelled && u) setNewVersion(u.version); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);
  return (
    <NavContext.Provider value={go}>
      <Header section={section} onSelect={go} />
      {/* rosters and automatic lineups in step with the imported files, read again at each section */}
      <AutoRosters key={section} />
      {newVersion && (
        <div className="update-notice" role="status" data-update-notice="true">
          <span>{t('upd.notice', { v: newVersion })}</span>
          <button type="button" onClick={() => { go('info'); setNewVersion(null); }}>{t('upd.details')}</button>
          <DonateButton />
          <button type="button" onClick={() => setNewVersion(null)}>{t('upd.later')}</button>
        </div>
      )}
      {updatedTo && (
        <div className="update-notice" role="status" data-updated-notice={updatedTo}>
          <span>{t('upd.updated', { v: updatedTo })} {t('upd.support')}</span>
          <button type="button" onClick={() => openExternal(releasePageOf(updatedTo))}>{t('upd.whatsNew')}</button>
          <DonateButton />
          <button type="button" onClick={() => setUpdatedTo(null)}>{t('close')}</button>
        </div>
      )}
      {remoteChange && (
        <div className="update-notice" role="status" data-remote-change="true">
          <span>{t('sync.remoteChanged')}</span>
          <button type="button" onClick={() => window.location.reload()}>{t('sync.reload')}</button>
          <button type="button" onClick={() => setRemoteChange(false)}>{t('close')}</button>
        </div>
      )}
      {storageError && (
        <div className="update-notice" role="alert" data-storage-error="true">
          <span>{t('storageError')}</span>
          <button type="button" onClick={() => setStorageError(false)}>{t('close')}</button>
        </div>
      )}
      {waitingWorker && (
        <div className="update-notice" role="status" data-pwa-update="true">
          <span>{t('upd.pwaNotice')}</span>
          <button type="button" onClick={() => applyUpdate(waitingWorker)}>{t('upd.pwaApply')}</button>
          <DonateButton />
          <button type="button" onClick={() => setWaitingWorker(null)}>{t('upd.later')}</button>
        </div>
      )}
      <main>
        {section === 'wheel' && <WheelView />}
        {section === 'teams' && <TeamsView />}
        {section === 'lineups' && <LineupsView />}
        <Suspense fallback={<p role="status" data-loading-section="true">{t('loadingSection')}</p>}>
          {section === 'tactics' && <TacticsView />}
          {section === 'stats' && <StatsView />}
          {section === 'history' && <HistoryView />}
          {section === 'print' && <PrintView />}
          {section === 'info' && <InfoView />}
          {section === 'faq' && <FaqView />}
        </Suspense>
      </main>
      {/* which version this is, at the foot of every page: it leads to Information */}
      <footer className="app-foot">
        <button type="button" className="text-link" aria-label={t('versionLineHint', { v: APP_VERSION })} title={t('versionLineHint', { v: APP_VERSION })} onClick={() => { requestInfoTab('about'); go('info'); }} data-version-line={APP_VERSION}>{t('versionLine', { v: APP_VERSION })}</button>
      </footer>
    </NavContext.Provider>
  );
}

export function App() {
  return <AppStateProvider><RosterProvider><TacticsProvider><WeightsProvider><CoachProvider><Shell /></CoachProvider></WeightsProvider></TacticsProvider></RosterProvider></AppStateProvider>;
}
