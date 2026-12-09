// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { createContext, useContext } from 'react';

export type Section = 'wheel' | 'teams' | 'lineups' | 'tactics' | 'stats' | 'history' | 'print' | 'info' | 'faq';

/** Lets a section send the user to another one (for example "open on the wheel"). */
export const NavContext = createContext<(section: Section) => void>(() => {});
export const useNav = (): ((section: Section) => void) => useContext(NavContext);
