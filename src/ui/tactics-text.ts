// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The words of the tactical section: a request as a sentence, in the coach's language.

import type { Intent } from '../core/tactics/types';
import type { UnresolvedReason } from '../core/tactics/evaluate';
import type { Translate } from '../i18n/messages';

export const reasonText = (t: Translate, reason: UnresolvedReason | null): string => (reason ? t(`reason.${reason}`) : '');

/** "Favor: my #7 in front of #12 (must, first 4 phases)". `nameOf` gives the name of a player of a side. */
export function describeIntent(intent: Intent, t: Translate, nameOf: (side: 'own' | 'opp', id: string) => string): string {
  const rots = (list: readonly number[]): string => list.map((n) => t('rotation', { n })).join(', ');
  let body: string;
  switch (intent.kind) {
    case 'matchup': {
      body = t('bMatchup', { a: nameOf('own', intent.myPlayerId), b: intent.theirPlayerIds.map((id) => nameOf('opp', id)).join(t('listOr')) });
      const c = intent.counts;
      if (c && (c.serve !== null || c.receive !== null)) {
        const parts = [c.receive !== null ? (c.receive === 'max' ? t('countPartReceiveMax') : t('countPartReceive', { n: c.receive })) : '', c.serve !== null ? (c.serve === 'max' ? t('countPartServeMax') : t('countPartServe', { n: c.serve })) : ''].filter(Boolean);
        body = t('bMatchupCounts', { base: body, list: parts.join(', ') });
      }
      break;
    }
    case 'structure': body = t('bStructure', { mine: intent.mine ?? t('fieldAny'), theirs: intent.theirs ?? t('fieldAny') }); break;
    case 'serve': {
      const p = nameOf(intent.side, intent.playerId);
      if (intent.side === 'own') body = intent.otherRotations.length ? t('bServeOwnAgainst', { p, rots: rots(intent.otherRotations) }) : t('bServeOwn', { p });
      else body = intent.otherRotations.length ? t('bServeOppAgainst', { p, rots: rots(intent.otherRotations) }) : t('bServeOpp', { p });
      break;
    }
    case 'start':
      body = (intent.myPositions.length ? t('bStart', { pos: rots(intent.myPositions) }) : t('bStartAny'))
        + (intent.firstServe === 'own' ? t('bStartOwnServes') : intent.firstServe === 'opp' ? t('bStartOppServes') : '');
      break;
  }
  const extras: string[] = [];
  if (intent.mandatory) extras.push(t('mandatoryShort'));
  if (intent.preference === 'want' && intent.coverage === 'always' && intent.kind !== 'serve' && intent.kind !== 'start') extras.push(t('alwaysShort'));
  else if (intent.preference === 'want' && (intent.atLeast ?? 1) > 1 && intent.kind !== 'serve' && intent.kind !== 'start') extras.push(t('atLeastShort', { n: intent.atLeast! }));
  if (intent.scope.kind === 'first') extras.push(t('scopeFirstShort', { n: intent.scope.phases }));
  return `${t(intent.preference === 'want' ? 'prefWant' : 'prefAvoid')}: ${body}${extras.length ? ` (${extras.join(', ')})` : ''}`;
}
