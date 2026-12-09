// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useMemo, useState } from 'react';
import { phasesOf } from '../core/clash/phases';
import { downloadBytes } from '../platform/download';
import { sceneToSvg } from '../render/svg';
import { useApp } from './app-state';
import { courtPdfScenes, SHEET_FORMATS, type SheetFormat } from './court-sheets-model';
import { sidesOf, useRoster } from './roster-state';

const FORMAT_KEYS = {
  booklet: ['courtsFmtBooklet', 'courtsFmtBookletHelp'],
  portrait: ['courtsFmtPortrait', 'courtsFmtPortraitHelp'],
  landscape: ['courtsFmtLandscape', 'courtsFmtLandscapeHelp'],
  'booklet-reading': ['courtsFmtReading', 'courtsFmtReadingHelp'],
} as const;

/** "I campi delle 12 fasi": the courts of the 12 phases of the wheel as a PDF, in the format the coach prefers. */
export function CourtPdfCard({ compact = false }: { compact?: boolean } = {}) {
  const { settings, t } = useApp();
  const roster = useRoster();
  const [format, setFormat] = useState<SheetFormat>('booklet');
  const [state, setState] = useState<'idle' | 'working' | 'error'>('idle');
  const { own, opp } = sidesOf(roster, null, 1);
  const input = useMemo(() => ({
    phases: phasesOf(settings.wheel.ra0, settings.wheel.rb0, settings.wheel.aServesFirst),
    t,
    format,
    start: settings.wheel,
    ownName: own.team?.name ?? null,
    oppName: opp.team?.name ?? null,
    sidesOf: (a: Parameters<typeof sidesOf>[1], b: Parameters<typeof sidesOf>[2]) => sidesOf(roster, a, b),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [settings.wheel, t, format, roster.teams, roster.lineups, roster.pick]);

  const pdf = async () => {
    setState('working');
    try {
      const { scenesToPdf } = await import('../pdf/pdf');
      const bytes = await scenesToPdf(courtPdfScenes(input), { title: t('courtsTitle'), subject: 'MatchUp', keywords: ['volleyball', 'matchup'] });
      downloadBytes(`matchup-courts-${format}-${settings.language}.pdf`, bytes, 'application/pdf');
      setState('idle');
    } catch {
      setState('error');
    }
  };
  const svgs = () => courtPdfScenes(input).forEach((scene, i) => downloadBytes(`matchup-courts-${format}-${settings.language}-${i + 1}.svg`, sceneToSvg(scene, { standalone: true }), 'image/svg+xml'));

  return (
    <Wrapper compact={compact}>
      {!compact && <h2 id="courts-title">{t('courtsTitle')}</h2>}
      {!compact && <p>{t('courtsIntro')}</p>}
      <fieldset className="formats">
        <legend>{t('courtsFormat')}</legend>
        {SHEET_FORMATS.map((f) => (
          <label key={f} className="check format">
            <input type="radio" name="court-format" value={f} checked={format === f} onChange={() => setFormat(f)} />
            <span><strong>{t(FORMAT_KEYS[f][0])}</strong><br /><span className="muted">{t(FORMAT_KEYS[f][1])}</span></span>
          </label>
        ))}
      </fieldset>
      <p className="muted">{t('courtsStart', { own: own.team?.name ?? t('booklet.noTeam'), opp: opp.team?.name ?? t('booklet.noTeam') })}</p>
      <div className="buttons">
        <button type="button" className="primary" onClick={() => void pdf()} disabled={state === 'working'} data-download="courts-pdf">{state === 'working' ? t('printWorking') : t('courtsPdf')}</button>
        <button type="button" onClick={svgs} data-download="courts-svg">{t('courtsSvg')}</button>
      </div>
      {format === 'booklet' && <p className="muted">{t('courtsBookletHow')}</p>}
      {state === 'error' && <p role="alert" className="error">{t('printError')}</p>}
    </Wrapper>
  );
}

/** The card in the Print section; inside the court panel of the wheel page it is a plain block (the panel is the card). */
function Wrapper({ compact, children }: { compact: boolean; children: React.ReactNode }) {
  return compact
    ? <div data-view="court-pdf">{children}</div>
    : <section className="card" aria-labelledby="courts-title" data-view="court-pdf">{children}</section>;
}
