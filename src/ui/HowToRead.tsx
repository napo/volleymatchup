// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useId, useState } from 'react';
import { useApp } from './app-state';

/** A "?" button that opens and closes how to read a drawing, in small text: a tap works on a phone too, a hover would not. */
export function HowToRead({ text, label, children }: { text?: string; label?: string; children?: React.ReactNode }) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  const id = useId();
  const name = label ?? t('howToRead');
  return (
    <div className="how-to-read">
      <button type="button" className="help-toggle" aria-expanded={open} aria-controls={id} aria-label={name} title={name} onClick={() => setOpen(!open)} data-how-to-read="true">?</button>
      {!open && <span className="muted how-to-read-label">{name}</span>}
      {open && <div id={id} className="how-to-read-text" role="note">{text && <p>{text}</p>}{children}</div>}
    </div>
  );
}
