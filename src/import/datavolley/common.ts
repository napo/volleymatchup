// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Provenance: the types below are copied from OpenVolleyScout (https://github.com/napo/openvolleyscout, same author
// and licence), commit 9afb5997: src/domain/common/enums.ts (TeamSide, SkillType, SkillEvaluation, CourtPosition) and
// src/features/import/diagnostics/types.ts (ParsedImportWarning). No change.

export type TeamSide = 'home' | 'away';

export type SkillType =
  | 'serve'
  | 'receive'
  | 'set'
  | 'attack'
  | 'block'
  | 'dig'
  | 'freeball'
  | 'cover'
  | 'point'
  | 'substitution'
  | 'timeout';

export type SkillEvaluation = '=' | '/' | '!' | '-' | '+' | '#';

export type CourtPosition = 1 | 2 | 3 | 4 | 5 | 6;

export type ParsedImportSeverity = 'info' | 'warning' | 'error';

export interface ParsedImportWarning {
  line?: number;
  code?: string;
  message: string;
  severity: ParsedImportSeverity;
}
