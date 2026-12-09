// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { ReactNode } from 'react';
import type { CourtPos } from '../core/rotation/types';
import { useApp } from './app-state';

/** Fills the {name} holes of a translated sentence with nodes (so that some words can be highlighted). */
export function rich(template: string, holes: Record<string, ReactNode>): ReactNode[] {
  return template.split(/(\{\w+\})/).map((part, i) => {
    const hole = /^\{(\w+)\}$/.exec(part);
    return hole && hole[1]! in holes ? <span key={i}>{holes[hole[1]!]}</span> : part;
  });
}

interface Props { ownServes: boolean; ownSetter: CourtPos; oppSetter: CourtPos }

/**
 * The phase in words: "we receiving in P6 - opponents serving in P5". The action and the rotation are
 * highlighted with weight and a tint (never colour alone).
 */
export function PhaseSentence({ ownServes, ownSetter, oppSetter }: Props) {
  const { t } = useApp();
  const mark = (text: string) => <strong className="hl">{text}</strong>;
  const side = (who: 'own' | 'opp', serves: boolean, setter: CourtPos) =>
    rich(t(`sentence.${who}.${serves ? 'serve' : 'receive'}`), { k: mark(t(serves ? 'sentence.kServe' : 'sentence.kReceive')), p: mark(t('rotation', { n: setter })) });
  return (
    <span className="phase-sentence" data-phase-sentence={`${ownServes ? 'S' : 'R'}${ownSetter}-${ownServes ? 'R' : 'S'}${oppSetter}`}>
      <span>{side('own', ownServes, ownSetter)}</span>
      <span aria-hidden="true"> - </span>
      <span>{side('opp', !ownServes, oppSetter)}</span>
    </span>
  );
}
