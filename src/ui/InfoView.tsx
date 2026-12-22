// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { APP_ID, APP_VERSION, LICENSE_NAME, LICENSE_URL, MAZZANTI_ARTICLE_URL, MAZZANTI_VIDEO_URL, OPENVOLLEYSCOUT_APP_URL, OPENVOLLEYSCOUT_URL, RELEASES_URL, SOURCE_REPOSITORY } from '../config';
import { useState } from 'react';
import { useApp } from './app-state';
import { BackupPanel } from './BackupPanel';
import { PaypalButton } from './PaypalButton';
import { Tutorial } from './Tutorial';
import { UpdatePanel } from './UpdatePanel';
import { WeightsPanel } from './WeightsPanel';

export function InfoView() {
  const { t } = useApp();
  const [tutorial, setTutorial] = useState(false);
  const link = (href: string, text: string) => <a href={href} target="_blank" rel="noopener noreferrer">{text}</a>;
  return (
    <section className="card" aria-labelledby="info-title" data-view="info">
      <h2 id="info-title">{t('infoTitle')}</h2>
      <dl>
        <dt>{t('infoVersion')}</dt><dd data-app-version="true">{APP_VERSION} ({APP_ID})</dd>
        <dt>{t('infoLicense')}</dt><dd>{link(LICENSE_URL, LICENSE_NAME)}</dd>
        <dt>{t('infoSource')}</dt><dd>{link(SOURCE_REPOSITORY, SOURCE_REPOSITORY)} - {link(RELEASES_URL, 'Releases')}</dd>
      </dl>
      <p><button type="button" className="primary" onClick={() => setTutorial(true)} data-open-tutorial="true">{t('tut.open')}</button> <span className="muted">{t('tut.openHint')}</span></p>
      {tutorial && <Tutorial onClose={() => setTutorial(false)} />}
      <p>{t('infoLocal')}</p>
      <p className="muted">{t('infoUpdates')}</p>
      <WeightsPanel />
      <BackupPanel />
      <UpdatePanel />
      <h3>{t('infoCreditsTitle')}</h3>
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
    </section>
  );
}
