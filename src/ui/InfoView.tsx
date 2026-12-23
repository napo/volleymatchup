// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { APP_ID, APP_VERSION, LICENSE_NAME, LICENSE_URL, MAZZANTI_ARTICLE_URL, MAZZANTI_VIDEO_URL, OPENVOLLEYSCOUT_APP_URL, OPENVOLLEYSCOUT_URL, RELEASES_URL, SOURCE_REPOSITORY } from '../config';
import { useState } from 'react';
import { useApp } from './app-state';
import { BackupPanel } from './BackupPanel';
import { DownloadLinks } from './DownloadLinks';
import { INFO_TABS, rememberInfoTab, takeInfoTab, type InfoTab } from './info-tab';
import { PaypalButton } from './PaypalButton';
import { Tutorial } from './Tutorial';
import { UpdatePanel } from './UpdatePanel';
import { WeightsPanel } from './WeightsPanel';

const TABS = INFO_TABS;
type Tab = InfoTab;

/** Information in short tabs, above the card as in the other sections, so that no tab needs scrolling on a phone. The downloads ask GitHub only when their tab is opened. */
export function InfoView() {
  const { t } = useApp();
  const [tab, setTab] = useState<Tab>(takeInfoTab);
  const [tutorial, setTutorial] = useState(false);
  const link = (href: string, text: string) => <a href={href} target="_blank" rel="noopener noreferrer">{text}</a>;
  return (
    <div className="info-view" data-view="info">
      <div role="tablist" aria-label={t('info.tabs')} className="subtabs">
        {TABS.map((k) => (
          <button key={k} type="button" role="tab" id={`info-${k}`} aria-selected={tab === k} aria-pressed={tab === k} aria-controls={`info-${k}-panel`} data-tab={k} onClick={() => { setTab(k); rememberInfoTab(k); }}>{t(`info.tab.${k}`)}</button>
        ))}
      </div>
      <section className="card" aria-labelledby="info-title">
      <h2 id="info-title">{t('infoTitle')}</h2>
      <div role="tabpanel" id={`info-${tab}-panel`} aria-labelledby={`info-${tab}`} className="info-panel">
        {tab === 'about' && (
          <>
            <dl>
              <dt>{t('infoVersion')}</dt><dd data-app-version="true">{APP_VERSION} ({APP_ID})</dd>
              <dt>{t('infoLicense')}</dt><dd>{link(LICENSE_URL, LICENSE_NAME)}</dd>
              <dt>{t('infoSource')}</dt><dd>{link(SOURCE_REPOSITORY, 'GitHub')} - {link(RELEASES_URL, 'Releases')}</dd>
            </dl>
            <p><button type="button" className="primary" onClick={() => setTutorial(true)} data-open-tutorial="true">{t('tut.open')}</button> <span className="muted">{t('tut.openHint')}</span></p>
            <p>{t('infoLocal')}</p>
            <details><summary>{t('info.network')}</summary><p className="muted">{t('infoUpdates')}</p></details>
          </>
        )}
        {tab === 'download' && (
          <>
            <p>{t('info.downloadIntro')}</p>
            <DownloadLinks />
            <UpdatePanel />
          </>
        )}
        {tab === 'weights' && <WeightsPanel />}
        {tab === 'data' && <BackupPanel />}
        {tab === 'credits' && (
          <>
            <p data-credit="mazzanti">{t('infoCreditsMazzanti')}</p>
            <ul>
              <li>{link(MAZZANTI_ARTICLE_URL, t('infoCreditsArticle'))}</li>
              <li>{link(MAZZANTI_VIDEO_URL, t('infoCreditsVideo'))}</li>
            </ul>
            <p>{t('infoCreditsOvs')} {link(OPENVOLLEYSCOUT_URL, 'OpenVolleyScout')} ({link(OPENVOLLEYSCOUT_APP_URL, 'scout.volleyserve.it')})</p>
            <h3>{t('supportTitle')}</h3>
            <p>{t('supportText')}</p>
            <p data-support="paypal"><PaypalButton /></p>
            <p className="muted">{t('supportNote')}</p>
          </>
        )}
      </div>
      </section>
      {tutorial && <Tutorial onClose={() => setTutorial(false)} />}
    </div>
  );
}
