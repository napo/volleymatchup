// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Types of pdf.js (the module of the scoresheet parser, written here, not copied).
import type { RefertoMatch } from './parser-api';

/** Reads a FIPAV scoresheet PDF. Throws with a readable message when it is not one. */
export function importPdf(
  file: File,
  options?: { onProgress?: (message: string) => void; onNotice?: (message: string) => void },
): Promise<RefertoMatch & { fileName?: string }>;
