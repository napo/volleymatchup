// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Phase } from '../core/clash/phases';
import { useApp } from './app-state';
import { RequestsFlow } from './RequestsFlow';
import { StructureCounts } from './StructureCounts';
import { useTacticsEnv } from './tactics-state';

interface Props { phases: readonly Phase[]; selectedPhase: number; onSelectPhase: (index: number) => void }

/**
 * The tactics on the main page: what the coach asked for, in how many of the 12 phases of the wheel it
 * happens and in which ones, and the four structural combinations. The requests are written and changed right here with the same
 * steps as in the Tactics section (`RequestsFlow`), so the wheel and the court beside it change as the coach chooses; tapping a
 * phase in the reading of a request chooses that phase on the wheel.
 */
export function TacticsPanel({ phases, selectedPhase, onSelectPhase }: Props) {
  const { t } = useApp();
  const env = useTacticsEnv();
  return (
    <section className="card" data-view="tactics-panel" aria-labelledby="tactics-panel-title">
      <h2 id="tactics-panel-title">{t('tacticPanelTitle')}</h2>
      {(!env.hasOwnLineup || !env.hasOppLineup) && <p className="muted" data-need-lineup="true">{t('tacticsNeedLineup')}</p>}
      <RequestsFlow onSelectPhase={onSelectPhase} selectedPhase={selectedPhase}
        intro={<p className="muted">{t('tacticPanelIntro')}</p>}
        empty={<p className="muted" data-empty="true">{t('tacticPanelEmpty')}</p>} />
      <StructureCounts phases={phases} selectedPhase={selectedPhase} onSelectPhase={onSelectPhase} />
    </section>
  );
}
