// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The coach's tactical intentions, weights and free notes, in the local settings store.
// What is read back is checked: a damaged record never crashes the app, and a record that is not a
// valid intention is skipped (it can only come from a corrupted or hand-edited archive).

import { emptyTactics, INTENT_KINDS } from '../core/tactics/types';
import type { Intent, Priority, TacticsState, Weights } from '../core/tactics/types';
import { readSetting, writeSetting } from './db';

const KEY = 'tactics';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function sanitizeIntent(raw: unknown): Intent | null {
  if (!isObj(raw) || typeof raw.id !== 'string' || !INTENT_KINDS.includes(raw.kind as never)) return null;
  const priority: Priority = raw.priority === 1 || raw.priority === 2 || raw.priority === 3 ? raw.priority : 2;
  const scope = isObj(raw.scope) && raw.scope.kind === 'first' && typeof raw.scope.phases === 'number'
    ? { kind: 'first' as const, phases: Math.max(1, Math.min(12, Math.floor(raw.scope.phases))) } : { kind: 'all' as const };
  const common = { id: raw.id, preference: raw.preference === 'avoid' ? 'avoid' as const : 'want' as const, priority, mandatory: raw.mandatory === true, scope, ...(raw.coverage === 'always' ? { coverage: 'always' as const } : {}), ...(raw.coverage !== 'always' && typeof raw.atLeast === 'number' && Number.isInteger(raw.atLeast) && raw.atLeast >= 2 && raw.atLeast <= 12 ? { atLeast: raw.atLeast } : {}), note: typeof raw.note === 'string' ? raw.note : '' };
  const str = (v: unknown): string => (typeof v === 'string' ? v : '');
  const positions = (v: unknown): Array<1 | 2 | 3 | 4 | 5 | 6> => (Array.isArray(v) ? v.filter((x): x is 1 | 2 | 3 | 4 | 5 | 6 => [1, 2, 3, 4, 5, 6].includes(x as number)) : []);
  const att = (v: unknown): 'ATT2' | 'ATT3' | null => (v === 'ATT2' || v === 'ATT3' ? v : null);
  switch (raw.kind) {
    case 'matchup': {
      // Older records had a single `theirPlayerId`.
      const many = Array.isArray(raw.theirPlayerIds) ? raw.theirPlayerIds.filter((x): x is string => typeof x === 'string' && x !== '') : [];
      const ids = many.length ? [...new Set(many)] : (str(raw.theirPlayerId) ? [str(raw.theirPlayerId)] : []);
      return { ...common, kind: 'matchup', myPlayerId: str(raw.myPlayerId), theirPlayerIds: ids };
    }
    case 'structure': return { ...common, kind: 'structure', mine: att(raw.mine), theirs: att(raw.theirs) };
    case 'serve': return { ...common, kind: 'serve', side: raw.side === 'opp' ? 'opp' : 'own', playerId: str(raw.playerId), otherRotations: positions(raw.otherRotations) };
    default: return { ...common, kind: 'start', myPositions: positions(raw.myPositions), firstServe: raw.firstServe === 'own' || raw.firstServe === 'opp' ? raw.firstServe : null };
  }
}

export function sanitizeTactics(raw: unknown): TacticsState {
  const base = emptyTactics();
  if (!isObj(raw)) return base;
  const intents = Array.isArray(raw.intents) ? raw.intents.map(sanitizeIntent).filter((i): i is Intent => i !== null) : [];
  const w = isObj(raw.weights) ? raw.weights : {};
  const weight = (v: unknown, d: number): number => (typeof v === 'number' && v >= 0 && v <= 10 ? v : d);
  const weights: Weights = { 1: weight(w[1], base.weights[1]), 2: weight(w[2], base.weights[2]), 3: weight(w[3], base.weights[3]) };
  return { intents, weights, phaseWeighting: raw.phaseWeighting === 'visits' ? 'visits' : 'equal', notes: typeof raw.notes === 'string' ? raw.notes : '' };
}

export async function loadTactics(): Promise<TacticsState> { return sanitizeTactics(await readSetting<unknown>(KEY)); }
export const saveTactics = (state: TacticsState): Promise<boolean> => writeSetting(KEY, state);
