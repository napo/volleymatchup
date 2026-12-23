// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityMenu } from './AccessibilityMenu';
import { useApp } from './app-state';
import { fitCount } from './header-fit';
import { LanguageSwitch } from './LanguageSwitch';
import type { Section } from './nav';

type Entry = { id: string; label: string; section?: Section; href?: string };

/** Three bars, the usual sign of a menu, drawn here. */
function MenuIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

/**
 * The header: the logo (it leads to the wheel), the menu entries left to right on ONE line, and the tools. The entries that
 * do not fit go in a hamburger menu placed before the accessibility button; the FAQ is an entry like the others.
 * How many fit is measured (see header-fit.ts), never guessed from the width of the screen.
 */
export function Header({ section, onSelect }: { section: Section; onSelect: (section: Section) => void }) {
  const { settings, update, t } = useApp();
  const entries: Entry[] = [
    { id: 'teams', label: t('navTeams'), section: 'teams' }, { id: 'lineups', label: t('navLineups'), section: 'lineups' },
    { id: 'tactics', label: t('navTactics'), section: 'tactics' }, { id: 'stats', label: t('navStats'), section: 'stats' },
    { id: 'history', label: t('navHistory'), section: 'history' }, { id: 'print', label: t('navPrint'), section: 'print' },
    { id: 'info', label: t('navInfo'), section: 'info' },
    { id: 'faq', label: t('hdr.faq'), section: 'faq' },
  ];
  const bar = useRef<HTMLElement>(null);
  const logo = useRef<HTMLHeadingElement>(null);
  const fixed = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(entries.length);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const labels = entries.map((e) => e.label).join('|');

  const recompute = useCallback(() => {
    const barEl = bar.current, ruler = measure.current;
    if (!barEl || !ruler || !logo.current || !fixed.current) return;
    const widths = Array.from(ruler.children).map((c) => (c as HTMLElement).offsetWidth);
    // No layout (a test environment): nothing can be measured, everything stays in the menu bar.
    if (widths.every((w) => w === 0)) { setCount(widths.length); return; }
    const style = getComputedStyle(barEl);
    const px = (v: string, fallback: number): number => { const n = parseFloat(v); return Number.isFinite(n) ? n : fallback; };
    const pad = px(style.paddingLeft, 0) + px(style.paddingRight, 0);
    const gap = px(style.columnGap, 16);
    const rem = px(getComputedStyle(document.documentElement).fontSize, 16);
    const navGap = 0.25 * rem;
    const moreGap = 0.5 * rem;
    // Room for the entries: the bar without its padding, the logo, the accessibility and language buttons and the two gaps around the entries.
    const available = barEl.clientWidth - pad - logo.current.offsetWidth - fixed.current.offsetWidth - 2 * gap - moreGap;
    const moreWidth = window.innerWidth > 600 ? 5.5 * rem : 3 * rem;
    setCount(fitCount(widths, available, navGap, moreWidth, 0));
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: labels and text size are triggers: the layout is measured again when they change
  useLayoutEffect(() => { recompute(); }, [recompute, labels, settings.textSize]);
  useEffect(() => {
    const barEl = bar.current;
    if (!barEl || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => recompute());
    observer.observe(barEl);
    // The logo gets its width when its image arrives and the tools change with the language: the bar itself does not change size then.
    if (logo.current) observer.observe(logo.current);
    if (fixed.current) observer.observe(fixed.current);
    void document.fonts?.ready.then(recompute);
    return () => observer.disconnect();
  }, [recompute]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [open]);
  useEffect(() => { if (count >= entries.length) setOpen(false); }, [count, entries.length]);

  const visible = entries.slice(0, count);
  // No entry fits in the bar (a phone): the menu is then the only list of places, and the wheel opens it. With entries in the bar the logo is enough.
  const hidden: Entry[] = [...(count === 0 ? [{ id: 'wheel', label: t('tut.navWheel'), section: 'wheel' as Section }] : []), ...entries.slice(count)];
  const current = (e: Entry): 'page' | undefined => (e.section && e.section === section ? 'page' : undefined);
  const choose = (e: Entry): void => { setOpen(false); if (e.section) onSelect(e.section); };
  const item = (e: Entry, role?: 'menuitem') => e.href
    ? <a key={e.id} href={e.href} target="_blank" rel="noopener noreferrer" className="nav-link" data-tool={e.id} role={role} onClick={() => setOpen(false)}>{e.label}</a>
    : <button key={e.id} type="button" role={role} aria-current={current(e)} onClick={() => choose(e)} data-nav={e.id}>{e.label}</button>;

  return (
    <header className="topbar" ref={bar}>
      <h1 ref={logo}>
        <button type="button" className="brand-button" aria-label={t('hdr.home')} aria-current={section === 'wheel' ? 'page' : undefined} onClick={() => onSelect('wheel')} data-nav="wheel">
          <img className="brand-logo on-light" src={`${import.meta.env.BASE_URL}logo.svg`} width={506} height={172} alt="" aria-hidden="true" />
          <img className="brand-logo on-dark" src={`${import.meta.env.BASE_URL}logo-dark.svg`} width={506} height={172} alt="" aria-hidden="true" />
        </button>
      </h1>
      <nav aria-label={t('navLabel')}>{visible.map((e) => item(e))}</nav>
      {/* Same buttons, never shown: their widths say how many fit. */}
      <div className="nav-measure" ref={measure} aria-hidden="true">
        {entries.map((e) => e.href
          ? <a key={e.id} className="nav-link" tabIndex={-1}>{e.label}</a>
          : <button key={e.id} type="button" tabIndex={-1}>{e.label}</button>)}
      </div>
      <div className="header-tools">
        {hidden.length > 0 && (
          <div className="more-menu" ref={root}>
            <button type="button" className="more-button" aria-haspopup="menu" aria-expanded={open} aria-controls={menuId} aria-label={t('hdr.menuLabel')}
              aria-current={hidden.some((e) => current(e)) ? 'page' : undefined} onClick={() => setOpen(!open)} data-more="true">
              <MenuIcon /><span className="more-text">{t('hdr.menu')}</span>
            </button>
            {open && <div className="menu-pop" id={menuId} role="menu">{hidden.map((e) => item(e, 'menuitem'))}</div>}
          </div>
        )}
        <div className="header-fixed" ref={fixed}>
          <AccessibilityMenu />
          <LanguageSwitch value={settings.language} onChange={(language) => update({ language })} label={t('language')} />
        </div>
      </div>
    </header>
  );
}
