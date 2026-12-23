// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useState } from 'react';
import { emptyTactics } from '../core/tactics/types';
import { defaultSettings } from '../storage/settings';
import { useApp } from './app-state';
import { useRoster } from './roster-state';
import { emptyTacticsUi, useTactics } from './tactics-state';

/**
 * Start again, after a confirmation: no teams chosen, the wheel at its first start, no estimate from the data, no requests.
 * Teams, rosters, lineups, imported matches and the settings of the app stay.
 */
export function ResetAll({ onDone }: { onDone?: () => void }) {
  const { t, update } = useApp();
  const { setPick } = useRoster();
  const { change, ui, setUi } = useTactics();
  const [asking, setAsking] = useState(false);
  const run = () => {
    setPick({ ownTeamId: '', ownLineupId: '', oppTeamId: '', oppLineupId: '' });
    update({ wheel: defaultSettings().wheel, dataEdges: false });
    change(emptyTactics());
    setUi({ ...emptyTacticsUi(), tab: ui.tab });
    setAsking(false);
    onDone?.();
  };
  if (!asking) return <button type="button" className="reset-all" onClick={() => setAsking(true)} data-reset-all="true">{'⟲ '}{t('resetAll')}</button>;
  return (
    <div role="alertdialog" aria-label={t('resetAll')} className="reset-all-ask" data-reset-all-ask="true">
      <p>{t('resetAllAsk')}</p>
      <div className="buttons">
        <button type="button" className="danger" onClick={run} data-reset-all-yes="true">{t('resetAllYes')}</button>
        <button type="button" onClick={() => setAsking(false)}>{t('teamNewCancel')}</button>
      </div>
    </div>
  );
}
