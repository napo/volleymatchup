// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The kinds of request the coach can write, with the same names in the Tactics section and in the window of the wheel.

import type { Intent, IntentKind } from '../core/tactics/types';

/** One case of the form: the kind and, for a serve, the side, so neither is asked again. */
export interface FixedCase { kind: IntentKind; side?: 'own' | 'opp' }

export type CaseKey = 'matchup' | 'serveOwn' | 'serveOpp' | 'structure' | 'start';
export const CASE_KEYS: readonly CaseKey[] = ['matchup', 'serveOwn', 'serveOpp', 'structure', 'start'];
/** The cases that can be read without knowing how the opponent starts. */
export const CASE_KEYS_OPP_UNKNOWN: readonly CaseKey[] = ['serveOwn', 'start'];

export const CASE_FORM: Record<CaseKey, FixedCase> = {
  matchup: { kind: 'matchup' },
  structure: { kind: 'structure' },
  start: { kind: 'start' },
  serveOwn: { kind: 'serve', side: 'own' },
  serveOpp: { kind: 'serve', side: 'opp' },
};
export const CASE_LABEL = { matchup: 'advisorCaseMatchup', serveOwn: 'advisorCaseServeOwn', serveOpp: 'advisorCaseServeOpp', structure: 'kind.structure', start: 'kind.start' } as const;

/** The case whose form changes a request that is already in the list. */
export const caseOf = (i: Intent): CaseKey => (i.kind === 'serve' ? (i.side === 'own' ? 'serveOwn' : 'serveOpp') : i.kind);
