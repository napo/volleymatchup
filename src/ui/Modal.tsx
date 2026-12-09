// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { useApp } from './app-state';

interface Props { title: string; onClose: () => void; children: ReactNode }

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A window over the page: it keeps the focus inside while open, closes with Escape or the close button,
 * and gives the focus back to what opened it. The page below is not hidden from the screen reader by
 * `aria-modal` alone on every browser, so the dialog is the only thing that takes the focus.
 */
export function Modal({ title, onClose, children }: Props) {
  const { t } = useApp();
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    opener.current = document.activeElement;
    box.current?.focus();
    return () => { if (opener.current instanceof HTMLElement) opener.current.focus(); };
  }, []);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') { event.stopPropagation(); onClose(); return; }
    if (event.key !== 'Tab' || !box.current) return;
    const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (items.length === 0) { event.preventDefault(); return; }
    const first = items[0]!; const last = items[items.length - 1]!;
    if (event.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

  return (
    <div className="modal-backdrop" data-modal-backdrop="true" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={box} onKeyDown={onKeyDown}>
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" onClick={onClose} data-modal-close="true">{t('modalClose')}</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
