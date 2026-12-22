// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The order of the rallies of one team in one match, as observed in a file that has the rallies one by one (Data Volley,
// Tiebreak Tech, Italian scoresheet): how each set started, how many service turns the team had, and how many serves in a row
// each server made. Only observed counts: nothing here is an estimate. Not part of the "matchup-rotations" exchange contract.
// Pure TypeScript.

export type SetterPosition = 1 | 2 | 3 | 4 | 5 | 6;

/** One rally seen from one team. */
export interface SequenceRally {
  set: number;
  /** Position of the team's setter (1-6), null when not known. */
  P: number | null;
  /** The team serves this rally. */
  serving: boolean;
  /** Jersey number of the server, when the team serves and the file says who served. */
  server: string | null;
}

/** How a set started for the team. */
export interface SetStart { set: number; setterPosition: SetterPosition | null; serving: boolean }

/** Service turns of one server: a turn starts when the team wins the serve back and ends when it loses the rally. */
export interface ServerCount { number: string; turns: number; serves: number }

export interface MatchSequence {
  version: 1;
  starts: SetStart[];
  /** Service turns of the team in the match: six of them make one full lap of the rotations. */
  serveTurns: number;
  servers: ServerCount[];
}

const isPos = (v: unknown): v is SetterPosition => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 6;
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1_000_000;

/** The sequence of one team from its rallies in playing order. Null when there are no rallies. */
export function matchSequenceOf(rallies: readonly SequenceRally[]): MatchSequence | null {
  if (rallies.length === 0) return null;
  const starts: SetStart[] = [];
  const servers = new Map<string, ServerCount>();
  let serveTurns = 0;
  let prev: SequenceRally | null = null;
  let turnServer: string | null = null;
  // Rotations of the team since the start of the set: a start whose setter is not known on the first rally is found again
  // from the first rally where it is, going back one position per rotation (the setter moves from P1 to P6, P2 to P1...).
  let turned = 0;
  for (const r of rallies) {
    const newSet = prev === null || prev.set !== r.set;
    if (newSet) { starts.push({ set: r.set, setterPosition: isPos(r.P) ? r.P : null, serving: r.serving }); turned = 0; }
    const newTurn = r.serving && (newSet || !prev!.serving);
    if (newTurn && !newSet) turned += 1;
    const current = starts[starts.length - 1]!;
    if (current.setterPosition === null && isPos(r.P)) current.setterPosition = ((((r.P - 1 + turned) % 6) + 6) % 6 + 1) as SetterPosition;
    if (newTurn) {
      serveTurns += 1;
      turnServer = r.server;
      if (turnServer) {
        const c = servers.get(turnServer) ?? { number: turnServer, turns: 0, serves: 0 };
        c.turns += 1;
        servers.set(turnServer, c);
      }
    }
    if (r.serving && turnServer) servers.get(turnServer)!.serves += 1;
    if (!r.serving) turnServer = null;
    prev = r;
  }
  return { version: 1, starts, serveTurns, servers: [...servers.values()].sort((a, b) => Number(a.number) - Number(b.number) || a.number.localeCompare(b.number)) };
}

/** A sequence read back from the store, or undefined when it is missing or not valid. */
export function sanitizeSequence(raw: unknown): MatchSequence | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1 || !Array.isArray(r.starts) || !Array.isArray(r.servers) || !isCount(r.serveTurns)) return undefined;
  const starts: SetStart[] = [];
  for (const s of r.starts as unknown[]) {
    const x = (typeof s === 'object' && s !== null ? s : {}) as Record<string, unknown>;
    if (!isCount(x.set) || typeof x.serving !== 'boolean' || !(x.setterPosition === null || isPos(x.setterPosition))) return undefined;
    starts.push({ set: x.set, setterPosition: x.setterPosition as SetterPosition | null, serving: x.serving });
  }
  const servers: ServerCount[] = [];
  for (const s of r.servers as unknown[]) {
    const x = (typeof s === 'object' && s !== null ? s : {}) as Record<string, unknown>;
    if (typeof x.number !== 'string' || !x.number || x.number.length > 8 || !isCount(x.turns) || !isCount(x.serves) || x.serves < x.turns) return undefined;
    servers.push({ number: x.number, turns: x.turns, serves: x.serves });
  }
  return { version: 1, starts, serveTurns: r.serveTurns, servers };
}
