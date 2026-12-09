// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useId, useRef, useState } from 'react';
import type { PaletteName } from '../render/wheel/palette';
import type { TextSize, Theme } from '../storage/settings';
import { useApp } from './app-state';

const PALETTE_KEYS = { neutral: 'paletteNeutral', classic: 'paletteClassic', mono: 'paletteMono' } as const;

/** A person with open arms in a circle, the usual sign of accessibility, drawn here. */
function AccessIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="12" r="10" /><circle cx="12" cy="7" r="1.4" fill="currentColor" stroke="none" />
      <path d="M7 10l5 1 5-1M12 11v4M12 15l-2.5 4M12 15l2.5 4" />
    </svg>
  );
}

/** Theme, text size, motion and the colours of the wheel, in a small panel next to the language. Escape and a tap outside close it. */
export function AccessibilityMenu() {
  const { settings, update, t } = useApp();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panel = useId();
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div className="a11y-menu" ref={root}>
      <button type="button" aria-expanded={open} aria-controls={panel} aria-label={t('a11y.label')} title={t('a11y.label')} onClick={() => setOpen(!open)}><AccessIcon /></button>
      {open && (
        <div id={panel} className="a11y-panel" role="group" aria-label={t('a11y.label')}>
          <p className="muted">{t('a11y.intro')}</p>
          <label>{t('theme')}
            <select value={settings.theme} onChange={(e) => update({ theme: e.target.value as Theme })}>
              <option value="system">{t('themeSystem')}</option><option value="light">{t('themeLight')}</option>
              <option value="dark">{t('themeDark')}</option><option value="contrast">{t('themeContrast')}</option>
            </select>
          </label>
          <fieldset>
            <legend>{t('textSize')}</legend>
            <div className="buttons">
              {(['normal', 'large', 'xlarge'] as TextSize[]).map((k) => (
                <button key={k} type="button" aria-pressed={settings.textSize === k} onClick={() => update({ textSize: k })}>{t(k === 'normal' ? 'textNormal' : k === 'large' ? 'textLarge' : 'textXLarge')}</button>
              ))}
            </div>
          </fieldset>
          <label>{t('a11y.palette')}
            <select value={settings.palette} onChange={(e) => update({ palette: e.target.value as PaletteName })}>
              {(Object.keys(PALETTE_KEYS) as PaletteName[]).map((k) => <option key={k} value={k}>{t(PALETTE_KEYS[k])}</option>)}
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={settings.still} onChange={(e) => update({ still: e.target.checked })} /> {t('a11y.still')}</label>
          <p className="muted">{t('a11y.note')}</p>
        </div>
      )}
    </div>
  );
}
