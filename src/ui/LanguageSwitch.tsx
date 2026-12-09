// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Language } from '../i18n/messages';
import { LANGUAGES } from '../i18n/messages';

/** Flags drawn as SVG (emoji flags do not render on Windows). The name is always the accessible label. */
function Flag({ language }: { language: Language }) {
  if (language === 'it') {
    return (
      <svg viewBox="0 0 24 16" width="24" height="16" aria-hidden="true" focusable="false">
        <rect width="8" height="16" fill="#009246" />
        <rect x="8" width="8" height="16" fill="#ffffff" />
        <rect x="16" width="8" height="16" fill="#ce2b37" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 16" width="24" height="16" aria-hidden="true" focusable="false">
      <rect width="24" height="16" fill="#012169" />
      <path d="M0 0L24 16M24 0L0 16" stroke="#ffffff" strokeWidth="3.2" />
      <path d="M0 0L24 16M24 0L0 16" stroke="#c8102e" strokeWidth="1.2" />
      <path d="M12 0V16M0 8H24" stroke="#ffffff" strokeWidth="5.2" />
      <path d="M12 0V16M0 8H24" stroke="#c8102e" strokeWidth="3" />
    </svg>
  );
}

const NAMES: Record<Language, string> = { it: 'Italiano', en: 'English' };

interface Props { value: Language; onChange: (language: Language) => void; label: string }

export function LanguageSwitch({ value, onChange, label }: Props) {
  return (
    <div className="lang" role="group" aria-label={label}>
      {LANGUAGES.map((l) => (
        <button key={l} type="button" className="lang-flag" lang={l} aria-pressed={value === l} aria-label={NAMES[l]} title={NAMES[l]} onClick={() => onChange(l)} data-lang={l}>
          <Flag language={l} />
        </button>
      ))}
    </div>
  );
}
