// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { createContext, useContext } from 'react';

export type Section = 'wheel' | 'teams' | 'lineups' | 'tactics' | 'stats' | 'history' | 'print' | 'info' | 'faq';

export const SECTIONS: readonly Section[] = ['wheel', 'teams', 'lineups', 'tactics', 'stats', 'history', 'print', 'info', 'faq'];

/** The section named by a '#/stats' style hash, or null for anything else (in-page anchors included). */
export function sectionFromHash(hash: string): Section | null {
  const name = hash.startsWith('#/') ? hash.slice(2) : '';
  return (SECTIONS as readonly string[]).includes(name) ? (name as Section) : null;
}

export const hashForSection = (section: Section): string => `#/${section}`;

/** Lets a section send the user to another one (for example "open on the wheel"). */
export const NavContext = createContext<(section: Section) => void>(() => {});
export const useNav = (): ((section: Section) => void) => useContext(NavContext);
