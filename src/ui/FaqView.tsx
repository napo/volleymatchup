// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { ISSUES_URL, MAZZANTI_ARTICLE_URL, MAZZANTI_VIDEO_URL, OPENVOLLEYSCOUT_APP_URL, REFERTO_VOLLEY_URL, SOURCE_REPOSITORY } from '../config';
import { useState } from 'react';
import { useApp } from './app-state';
import { DownloadLinks } from './DownloadLinks';
import { PaypalButton } from './PaypalButton';
import { useNav } from './nav';
import { Tutorial } from './Tutorial';

const QUESTIONS = ['what', 'quick', 'offline', 'data', 'att', 'letters', 'decide', 'index', 'stats', 'dvw', 'zrv', 'refertoClean', 'archive', 'print', 'download', 'ai', 'cost', 'help'] as const;

/** Frequent questions: one closed answer each, native disclosure (works with keyboard and screen readers). */
export function FaqView() {
  const { t } = useApp();
  const go = useNav();
  // The downloads ask GitHub for the latest release: only once their question is opened.
  const [tutorial, setTutorial] = useState(false);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const link = (href: string, text: string) => <a href={href} target="_blank" rel="noopener noreferrer">{text}</a>;
  return (
    <section className="card" data-view="faq" aria-labelledby="faq-title">
      <h2 id="faq-title">{t('faq.title')}</h2>
      <p className="muted">{t('faq.intro')}</p>
      {tutorial && <Tutorial onClose={() => setTutorial(false)} />}
      {QUESTIONS.map((q) => (
        <details key={q} className="faq-item" data-faq={q} onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) setOpened((cur) => (cur.has(q) ? cur : new Set(cur).add(q))); }}>
          <summary>{t(`faq.q.${q}`)}</summary>
          <p>{t(`faq.a.${q}`)}</p>
          {q === 'what' && <ul>
            <li>{link(MAZZANTI_ARTICLE_URL, t('faq.linkArticle'))}</li>
            <li>{link(MAZZANTI_VIDEO_URL, t('faq.linkVideo'))}</li>
            <li>{link(OPENVOLLEYSCOUT_APP_URL, 'OpenVolleyScout')}</li>
          </ul>}
          {q === 'index' && <><p>{t('faq.a.index.how')}</p><p>{t('faq.a.index.example')}</p><p>{t('faq.a.index.limits')}</p></>}
          {q === 'quick' && <p><button type="button" className="text-link" onClick={() => setTutorial(true)} data-open-tutorial="true">{t('faq.openTutorial')}</button></p>}
          {(q === 'zrv' || q === 'refertoClean') && <p>{link(REFERTO_VOLLEY_URL, 'Referto Volley')}</p>}
          {q === 'stats' && <p><button type="button" onClick={() => go('stats')}>{t('navStats')}</button></p>}
          {q === 'print' && <p><button type="button" onClick={() => go('print')}>{t('navPrint')}</button></p>}
          {q === 'download' && opened.has('download') && <DownloadLinks />}
          {q === 'cost' && <><p><PaypalButton /></p><p>{link(SOURCE_REPOSITORY, t('faq.source'))}</p></>}
          {q === 'help' && <p>{link(ISSUES_URL, t('faq.issues'))}</p>}
        </details>
      ))}
    </section>
  );
}
