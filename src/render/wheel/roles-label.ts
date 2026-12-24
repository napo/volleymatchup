// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { frontRowRoles } from '../../core/roles';
import type { RoleSequence } from '../../core/roles';
import type { AttackSystem, CourtPos } from '../../core/rotation/types';
import type { SliceKind } from './geometry';
import type { Translate } from '../../i18n/messages';

/** Front-row roles of a rotation as text, from position 4 to position 2 ("O C2 S1"; "P C2 S1" with two setters), in the language of `t`. */
export const frontRowLabel = (t: Translate, sequence: RoleSequence = 'PSC', system: AttackSystem = '5-1') => (setterPosition: CourtPos): string =>
  frontRowRoles(setterPosition, sequence, system).map((role) => t(`role.${role}`)).join(' ');

/** The letter of a slice in the language of `t`: S/R in English, B/R in Italian (battuta, ricezione). The drawing's own code stays S/R. */
export const sliceKindLabel = (t: Translate) => (kind: SliceKind): string => t(kind === 'S' ? 'kindServe' : 'kindReceive');
