// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { DOCS_URL, ISSUES_URL, MAZZANTI_ARTICLE_URL, MAZZANTI_VIDEO_URL, OPENVOLLEYSCOUT_APP_URL, PAYPAL_DONATION_URL, REFERTO_VOLLEY_URL, SOURCE_REPOSITORY } from '../config';
import { useApp } from './app-state';
import { useNav } from './nav';

const QUESTIONS = ['what', 'offline', 'data', 'att', 'letters', 'decide', 'stats', 'zrv', 'print', 'cost', 'help'] as const;

/** Frequent questions: one closed answer each, native disclosure (works with keyboard and screen readers). */
export function FaqView() {
  const { t } = useApp();
  const go = useNav();
  const link = (href: string, text: string) => <a href={href} target="_blank" rel="noopener noreferrer">{text}</a>;
  return (
    <section className="card" data-view="faq" aria-labelledby="faq-title">
      <h2 id="faq-title">{t('faq.title')}</h2>
      <p className="muted">{t('faq.intro')}</p>
      {QUESTIONS.map((q) => (
        <details key={q} className="faq-item">
          <summary>{t(`faq.q.${q}`)}</summary>
          <p>{t(`faq.a.${q}`)}</p>
          {q === 'what' && <ul>
            <li>{link(MAZZANTI_ARTICLE_URL, t('faq.linkArticle'))}</li>
            <li>{link(MAZZANTI_VIDEO_URL, t('faq.linkVideo'))}</li>
            <li>{link(OPENVOLLEYSCOUT_APP_URL, 'OpenVolleyScout')}</li>
          </ul>}
          {q === 'zrv' && <p>{link(REFERTO_VOLLEY_URL, 'Referto Volley')}</p>}
          {q === 'stats' && <p><button type="button" onClick={() => go('stats')}>{t('navStats')}</button></p>}
          {q === 'print' && <p><button type="button" onClick={() => go('print')}>{t('navPrint')}</button></p>}
          {q === 'cost' && <p>{link(PAYPAL_DONATION_URL, t('infoDonate'))} - {link(SOURCE_REPOSITORY, t('faq.source'))}</p>}
          {q === 'help' && <p>{link(ISSUES_URL, t('faq.issues'))} - {link(DOCS_URL, t('faq.docs'))}</p>}
        </details>
      ))}
    </section>
  );
}
