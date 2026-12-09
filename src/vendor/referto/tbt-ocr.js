// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Written by scripts/sync-referto.mjs, not copied. The OCR of analisirefertogara (scoresheets printed as images)
// needs tesseract.js and its language models, which MatchUp does not carry. Whoever opens such a PDF gets this error.
const unavailable = () => { throw Error('Formato non riconosciuto: referto stampato come immagine, la lettura con OCR non è inclusa in MatchUp.') }
export const importTbt = unavailable
export const sheetPreviews = unavailable
