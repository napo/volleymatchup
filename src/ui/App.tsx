// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useState } from 'react';
import { APP_VERSION } from '../config';
import { applyUpdate, registerWorker } from '../platform/pwa';
import { checkForUpdate, updateChecksEnabled } from '../platform/updates';
import { AppStateProvider, useApp } from './app-state';
import { InfoView } from './InfoView';
import { LineupsView } from './LineupsView';
import { NavContext } from './nav';
import type { Section } from './nav';
import { FaqView } from './FaqView';
import { Header } from './Header';
import { StatsView } from './StatsView';
import { TacticsView } from './TacticsView';
import { PrintView } from './PrintView';
import { CoachProvider } from './coach-state';
import { HistoryView } from './HistoryView';
import { RosterProvider } from './roster-state';
import { TacticsProvider } from './tactics-state';
import { TeamsView } from './TeamsView';
import { WheelView } from './WheelView';
import './app.css';


function Shell() {
  const { t } = useApp();
  const [section, setSection] = useState<Section>('wheel');
  const [newVersion, setNewVersion] = useState<string | null>(null);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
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
    <NavContext.Provider value={setSection}>
      <Header section={section} onSelect={setSection} />
      {newVersion && (
        <div className="update-notice" role="status" data-update-notice="true">
          <span>{t('upd.notice', { v: newVersion })}</span>
          <button type="button" onClick={() => { setSection('info'); setNewVersion(null); }}>{t('upd.details')}</button>
          <button type="button" onClick={() => setNewVersion(null)}>{t('upd.later')}</button>
        </div>
      )}
      {waitingWorker && (
        <div className="update-notice" role="status" data-pwa-update="true">
          <span>{t('upd.pwaNotice')}</span>
          <button type="button" onClick={() => applyUpdate(waitingWorker)}>{t('upd.pwaApply')}</button>
          <button type="button" onClick={() => setWaitingWorker(null)}>{t('upd.later')}</button>
        </div>
      )}
      <main>
        {section === 'wheel' && <WheelView />}
        {section === 'teams' && <TeamsView />}
        {section === 'lineups' && <LineupsView />}
        {section === 'tactics' && <TacticsView />}
        {section === 'stats' && <StatsView />}
        {section === 'history' && <HistoryView />}
        {section === 'print' && <PrintView />}
        {section === 'info' && <InfoView />}
        {section === 'faq' && <FaqView />}
      </main>
    </NavContext.Provider>
  );
}

export function App() {
  return <AppStateProvider><RosterProvider><TacticsProvider><CoachProvider><Shell /></CoachProvider></TacticsProvider></RosterProvider></AppStateProvider>;
}
