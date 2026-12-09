// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useState } from 'react';
import { LANGUAGES } from '../i18n/messages';
import type { Language } from '../i18n/messages';
import { APP_VERSION, DOCS_URL } from '../config';
import { applyUpdate, registerWorker } from '../platform/pwa';
import { checkForUpdate, updateChecksEnabled } from '../platform/updates';
import { AppStateProvider, useApp } from './app-state';
import { InfoView } from './InfoView';
import { LineupsView } from './LineupsView';
import { NavContext } from './nav';
import type { Section } from './nav';
import { AccessibilityMenu } from './AccessibilityMenu';
import { FaqView } from './FaqView';
import { StatsView } from './StatsView';
import { TacticsView } from './TacticsView';
import { PrintView } from './PrintView';
import { CoachProvider } from './coach-state';
import { HistoryView } from './HistoryView';
import { RosterProvider } from './roster-state';
import { TeamsView } from './TeamsView';
import { WheelView } from './WheelView';
import './app.css';


function Shell() {
  const { settings, update, t } = useApp();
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
  const tabs: ReadonlyArray<[Section, string]> = [['wheel', t('navWheel')], ['teams', t('navTeams')], ['lineups', t('navLineups')], ['tactics', t('navTactics')], ['stats', t('navStats')], ['history', t('navHistory')], ['print', t('navPrint')], ['info', t('navInfo')]];
  return (
    <NavContext.Provider value={setSection}>
      <header className="topbar">
        <h1>
          <img className="brand-logo on-light" src={`${import.meta.env.BASE_URL}logo.svg`} alt={t('appName')} />
          <img className="brand-logo on-dark" src={`${import.meta.env.BASE_URL}logo-dark.svg`} alt="" aria-hidden="true" />
        </h1>
        <nav aria-label={t('navLabel')}>
          {tabs.map(([id, label]) => (
            <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => setSection(id)} data-nav={id}>{label}</button>
          ))}
        </nav>
        <div className="header-tools">
          <a href={DOCS_URL} target="_blank" rel="noopener noreferrer" className="tool-link" data-tool="docs">{t('hdr.docs')}</a>
          <button type="button" className="tool-link" aria-current={section === 'faq' ? 'page' : undefined} onClick={() => setSection('faq')} data-nav="faq">{t('hdr.faq')}</button>
          <AccessibilityMenu />
          <label className="lang">
            <span className="visually-hidden">{t('language')}</span>
            <select value={settings.language} onChange={(e) => update({ language: e.target.value as Language })}>
              {LANGUAGES.map((l) => <option key={l} value={l}>{l === 'it' ? 'Italiano' : 'English'}</option>)}
            </select>
          </label>
        </div>
      </header>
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
  return <AppStateProvider><RosterProvider><CoachProvider><Shell /></CoachProvider></RosterProvider></AppStateProvider>;
}
