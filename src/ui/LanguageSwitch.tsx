// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useId, useRef, useState } from 'react';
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

/** Drop-down of the languages, each with its flag and code (as in VolleyReport): it closes on a choice, on Escape and on a tap elsewhere. */
export function LanguageSwitch({ value, onChange, label }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const list = useId();
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div className="lang-menu" ref={root}>
      <button type="button" className="lang-current" aria-haspopup="true" aria-expanded={open} aria-controls={open ? list : undefined} aria-label={`${label}: ${NAMES[value]}`} onClick={() => setOpen(!open)} data-lang-current={value}>
        <Flag language={value} />
        {value.toUpperCase()}
      </button>
      {open && (
        <ul id={list} role="menu" aria-label={label}>
          {LANGUAGES.map((l) => (
            <li key={l} role="none">
              <button type="button" role="menuitemradio" aria-checked={l === value} lang={l} title={NAMES[l]} aria-label={NAMES[l]} data-lang={l} onClick={() => { onChange(l); setOpen(false); }}>
                <Flag language={l} />
                {l.toUpperCase()}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
