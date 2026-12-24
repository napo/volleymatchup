// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { PLAYING_SYSTEMS } from '../core/team/team';
import type { PlayingSystem } from '../core/team/team';
import { SystemNote } from './SystemNote';
import { useMemo, useState } from 'react';
import { downloadBytes } from '../platform/download';
import { buildBoardScenes, buildInnerPage, buildOuterPage } from '../render/print/board';
import { sceneToSvg } from '../render/svg';
import { frontRowLabel, sliceKindLabel } from '../render/wheel/roles-label';
import { buildWheelScene } from '../render/wheel/scene';
import type { PaletteName } from '../render/wheel/palette';
import { useApp } from './app-state';
import { sequenceOf } from '../core/roles';
import { sidesOf, useRoster } from './roster-state';

const PALETTE_KEYS = { neutral: 'paletteNeutral', classic: 'paletteClassic', mono: 'paletteMono' } as const;

/** "Costruisci la tua lavagna MatchUp": the printable board, built on the spot from the drawing of the wheel. */
export function PrintView() {
  const { settings, update, t } = useApp();
  const roster = useRoster();
  const [bw, setBw] = useState(false);
  const [state, setState] = useState<'idle' | 'working' | 'error'>('idle');
  const { own, opp } = sidesOf(roster, null, 1);
  const sequenceA = sequenceOf(own.lineup);
  const sequenceB = sequenceOf(opp.lineup);
  // Chosen for this print only: the systems of the match until the coach picks another one.
  const [picked, setPicked] = useState<{ own?: PlayingSystem; opp?: PlayingSystem }>({});
  const systemA = picked.own ?? own.lineup?.system ?? own.team?.system ?? '5-1';
  const systemB = picked.opp ?? opp.lineup?.system ?? opp.team?.system ?? '5-1';
  const options = useMemo(() => ({ t, palette: settings.palette, blackAndWhite: bw, sequenceA, sequenceB, systemA, systemB }), [t, settings.palette, bw, sequenceA, sequenceB, systemA, systemB]);
  const pages = useMemo(() => buildBoardScenes(options).map((scene) => sceneToSvg(scene, { physicalSize: false })), [options]);

  const pdf = async () => {
    setState('working');
    try {
      // pdf-lib is loaded only when a PDF is asked for: the first screen stays light.
      const { scenesToPdf } = await import('../pdf/pdf');
      const bytes = await scenesToPdf(buildBoardScenes(options), { title: t('printPdfTitle'), subject: 'MatchUp', keywords: ['volleyball', 'matchup'] });
      downloadBytes(`matchup-board-${settings.language}${bw ? '-bw' : ''}.pdf`, bytes, 'application/pdf');
      setState('idle');
    } catch {
      setState('error');
    }
  };
  const svg = (name: string, content: string) => downloadBytes(`matchup-${name}-${settings.language}.svg`, content, 'image/svg+xml');

  return (
    <>
    <section className="card" aria-labelledby="print-title" data-view="print">
      <h2 id="print-title">{t('printTitle')}</h2>
      <p>{t('printIntro')}</p>
      <div className="controls">
        {([['own', 'printSystemOwn', systemA], ['opp', 'printSystemOpp', systemB]] as const).map(([side, label, value]) => (
          <label key={side}>{t(label)}
            <select value={value} onChange={(e) => setPicked({ ...picked, [side]: e.target.value as PlayingSystem })} data-print-system={side}>
              {PLAYING_SYSTEMS.map((system) => <option key={system} value={system}>{system}</option>)}
            </select>
          </label>
        ))}
        <label>{t('printPalette')}
          <select value={settings.palette} disabled={bw} onChange={(e) => update({ palette: e.target.value as PaletteName })}>
            {(Object.keys(PALETTE_KEYS) as PaletteName[]).map((name) => <option key={name} value={name}>{t(PALETTE_KEYS[name])}</option>)}
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={bw} onChange={(e) => setBw(e.target.checked)} />{t('printBw')}</label>
      </div>
      <p className="muted">{t('printSystemHint')}</p>
      <SystemNote systems={{ own: systemA, opp: systemB }} />
      <div className="buttons">
        <button type="button" className="primary" onClick={() => void pdf()} disabled={state === 'working'} data-download="pdf">{state === 'working' ? t('printWorking') : t('printPdf')}</button>
        <button type="button" onClick={() => svg('outer-hexagon', sceneToSvg(buildOuterPage(options), { standalone: true }))}>{t('printSvgOuter')}</button>
        <button type="button" onClick={() => svg('inner-hexagon', sceneToSvg(buildInnerPage(options), { standalone: true }))}>{t('printSvgInner')}</button>
        <button type="button" onClick={() => svg('wheel', sceneToSvg(buildWheelScene({ start: settings.wheel, systemA, systemB, palette: bw ? 'mono' : settings.palette, structureLabel: (s) => t(s === 'ATT2' ? 'att2' : 'att3'), kindLabel: sliceKindLabel(t), rolesLabel: (pos, team) => frontRowLabel(t, team === 'A' ? sequenceA : sequenceB, team === 'A' ? systemA : systemB)(pos), title: t('wheelTitle'), description: t('wheelDescription') }), { standalone: true }))}>{t('printSvgWheel')}</button>
      </div>
      {state === 'error' && <p role="alert" className="error">{t('printError')}</p>}
      <div className="pages">
        {/* The strings come from our own renderer, which escapes every text it is given. */}
        {pages.map((page, i) => <div key={i} className="page" dangerouslySetInnerHTML={{ __html: page }} />)}
      </div>
    </section>
    </>
  );
}
