// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The reasons of a start as sentences (shared by the Tactics section and the proposal window of the wheel).

import type { Candidate, Explanation } from '../core/tactics/evaluate';
import type { Intent } from '../core/tactics/types';
import type { Translate } from '../i18n/messages';
import { describeIntent, reasonText } from './tactics-text';

export function explainLines(
  t: Translate, e: Explanation, intents: readonly Intent[], candidates: readonly Candidate[], nameOf: (side: 'own' | 'opp', id: string) => string,
): string[] {
  const label = (id: string): string => { const i = intents.find((x) => x.id === id); return i ? describeIntent(i, t, nameOf) : id; };
  const lines: string[] = [t('explainMet', { n: e.met.length, total: intents.length - e.unresolved.length })];
  if (e.bestFor.length) lines.push(t('explainBestFor', { list: e.bestFor.map(label).join('; ') }));
  for (const w of e.worseFor) lines.push(t('explainWorse', { name: label(w.id), gap: w.gap }));
  if (e.neutral.length) lines.push(t('explainNeutral', { list: e.neutral.map(label).join('; ') }));
  if (e.unresolved.length) lines.push(t('explainUnresolved', { list: e.unresolved.map((id) => `${label(id)} (${reasonText(t, candidates[0]?.evals[0]?.items.find((i) => i.id === id)?.reason ?? null)})`).join('; ') }));
  if (e.violatedMandatory.length) lines.push(t('explainMust', { list: e.violatedMandatory.map(label).join('; ') }));
  lines.push(e.nonDominated ? t('explainPareto') : t('explainDominated'));
  for (const [id, ph] of Object.entries(e.decisivePhases)) lines.push(t('explainPhases', { name: label(id), phases: ph.join(', ') }));
  return lines;
}
