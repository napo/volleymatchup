// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useMemo, useState } from 'react';
import type { Phase } from '../core/clash/phases';
import { readRequests } from '../core/tactics/evaluate';
import { useApp } from './app-state';
import { Modal } from './Modal';
import { RequestSummary } from './RequestSummary';
import { RequestsEditor } from './RequestsEditor';
import { StructureCounts } from './StructureCounts';
import { useTactics, useTacticsEnv } from './tactics-state';

interface Props { phases: readonly Phase[]; selectedPhase: number; onSelectPhase: (index: number) => void }

/**
 * The tactics on the main page: what the coach asked for, in how many of the 12 phases of the wheel it
 * happens and in which ones, and the four structural combinations. The requests are written and changed in a window.
 */
export function TacticsPanel({ phases, selectedPhase, onSelectPhase }: Props) {
  const { t, settings } = useApp();
  const { state } = useTactics();
  const env = useTacticsEnv();
  const [open, setOpen] = useState(false);
  const readings = useMemo(() => readRequests(state.intents, settings.wheel, env.ctx), [state.intents, settings.wheel, env.ctx]);
  return (
    <section className="card" data-view="tactics-panel" aria-labelledby="tactics-panel-title">
      <h2 id="tactics-panel-title">{t('tacticPanelTitle')}</h2>
      {state.intents.length === 0 ? <p className="muted" data-empty="true">{t('tacticPanelEmpty')}</p> : (
        <>
          <p className="muted">{t('tacticPanelIntro')}</p>
          <ul className="requests">
            {readings.map((reading) => (
              <li key={reading.intent.id}><RequestSummary reading={reading} nameOf={env.nameOf} onSelectPhase={onSelectPhase} selectedPhase={selectedPhase} /></li>
            ))}
          </ul>
        </>
      )}
      <div className="buttons"><button type="button" className="primary" onClick={() => setOpen(true)} data-open-requests="true">{t('tacticEdit')}</button></div>
      <StructureCounts phases={phases} selectedPhase={selectedPhase} onSelectPhase={onSelectPhase} />
      {open && <Modal title={t('tacticModalTitle')} onClose={() => setOpen(false)}><RequestsEditor onSelectPhase={onSelectPhase} selectedPhase={selectedPhase} /></Modal>}
    </section>
  );
}
