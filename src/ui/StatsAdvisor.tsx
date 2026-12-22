// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useMemo, useRef, useState } from 'react';
import type { MatchupStart } from '../core/clash/phases';
import { estimateStarts, type EdgeTone } from '../core/stats/profile';
import { teamCard } from '../core/stats/team-card';
import { rotationIndexFromSetterPosition, setterPositionOfRotation } from '../core/rotation/types';
import type { CourtPos, RotationIndex } from '../core/rotation/types';
import { buildWheelScene } from '../render/wheel/scene';
import { alignmentOf, turnInner } from '../render/wheel/geometry';
import { sceneToSvg } from '../render/svg';
import { useApp } from './app-state';
import { useRoster } from './roster-state';
import { StatsFileImport } from './StatsFileImport';
import { HowToRead } from './HowToRead';
import { Switch } from './Switch';
import { TeamDataTable } from './TeamDataTable';
import { sliceKindLabel } from '../render/wheel/roles-label';
import { useDataEdges, wheelEdges } from './use-data-edges';
import { useWheelDrag } from './use-wheel-drag';
import { useInnerTurn } from './use-inner-turn';
import { UncertaintyNote } from './UncertaintyNote';
import { useWeights } from './weights-state';

const POSITIONS: readonly CourtPos[] = [1, 2, 3, 4, 5, 6];

interface Props {
  /** The coach confirms the start: the wheel turns to it. */
  onApply: (start: MatchupStart) => void;
  /** Back to the first question. */
  onBack: () => void;
}

/**
 * Analysis of the rotation performance: load the data, choose my team and the opponent, then the synthesis. The synthesis proposes the
 * start of my team with the best estimated chance of winning the set against the usual start of the opponent, and shows on the wheel
 * where the data estimate an advantage or a disadvantage. Estimates from counts, never a certainty: every number says so.
 */
export function StatsAdvisor({ onApply, onBack }: Props) {
  const { t, settings, update } = useApp();
  const { k } = useWeights();
  const roster = useRoster();
  const data = useDataEdges();
  const { archive, A, B, ready, ownName, oppName } = data;
  const [step, setStep] = useState<'data' | 'synthesis'>('data');
  const [serveFirst, setServeFirst] = useState(true);
  // The fifth set goes to 15: the estimate is computed for the set the coach is preparing, never silently to 25.
  const [tieBreak, setTieBreak] = useState(false);
  const target = tieBreak ? 15 : 25;
  const [oppPick, setOppPick] = useState<CourtPos | null>(null);
  const ownId = roster.pick.ownTeamId;
  const oppId = roster.pick.oppTeamId;
  const oppChamp = roster.pick.oppChampionships;
  const oppCard = useMemo(() => (oppId ? teamCard(archive.recordsFor(oppId, oppChamp), k) : null), [archive, oppId, oppChamp, k]);
  // When my team serves first the opponent receives first: its usual start is the one of the sets it received first.
  const usual = oppCard ? (serveFirst ? oppCard.startsReceive : oppCard.startsServe)[0] ?? null : null;
  const usualTotal = oppCard ? (serveFirst ? oppCard.setsReceiveFirst : oppCard.setsServeFirst) : 0;
  const oppPos: CourtPos = oppPick ?? (usual?.setterPosition as CourtPos | undefined) ?? 1;
  const rb0 = rotationIndexFromSetterPosition(oppPos) as RotationIndex;
  const rows = useMemo(() => (ready && A && B ? estimateStarts(A, B, rb0, serveFirst, target) : []), [ready, A, B, rb0, serveFirst, target]);
  // my six starts against this start of the opponent, most competitive first
  const ranked = useMemo(() => [...rows].sort((a, b) => b.setWin - a.setWin), [rows]);
  const best = ranked[0] ?? null;
  const worst = ranked[ranked.length - 1] ?? null;
  const pctOf = (x: number): string => (x > 0.99 ? '>99' : x < 0.01 ? '<1' : String(Math.round(x * 100)));
  const posOf = (ra0: RotationIndex): string => t('rotation', { n: setterPositionOfRotation(ra0) });
  // The coach can turn the wheel to see another start of my team: null is the best one.
  const [ownTurn, setOwnTurn] = useState<RotationIndex | null>(null);
  const shown = (ownTurn !== null ? rows.find((r) => r.ra0 === ownTurn) : null) ?? best;
  const chosen = useMemo((): MatchupStart | null => (shown ? { ra0: shown.ra0, rb0, aServesFirst: serveFirst } : null), [shown, rb0, serveFirst]);
  // Dragging the inner hexagon turns my team, as on the main wheel: the estimate follows the finger.
  const stage = useRef<HTMLDivElement>(null);
  const wheelDrag = useWheelDrag(stage, chosen ?? { ra0: 0, rb0, aServesFirst: serveFirst }, (next) => setOwnTurn(next.ra0));
  const start = wheelDrag.live ?? chosen;
  // the hexagon turns, as on the main wheel
  useInnerTurn(stage, start ? alignmentOf(start).offset : null, settings.still);
  // what the wheel shows now (while dragging too)
  const view = (start ? rows.find((r) => r.ra0 === start.ra0) : null) ?? shown;
  const turn = (steps: number) => { if (start) setOwnTurn(turnInner(start, steps).ra0); };
  const edges = useMemo(() => (start ? data.edgesOf(start) : null), [start, data]);
  const svg = useMemo(() => (start && edges ? sceneToSvg(buildWheelScene({
    start, palette: settings.palette, codeOnly: true, phaseNumbers: true, edges: wheelEdges(edges),
    structureLabel: (s) => t(s === 'ATT2' ? 'att2' : 'att3'), kindLabel: sliceKindLabel(t),
    title: t('synthWheelTitle'), description: t('synthWheelDescription'),
  }), { physicalSize: false }) : ''), [start, edges, settings.palette, t]);
  const count = (tone: EdgeTone): number => edges?.filter((e) => e.tone === tone).length ?? 0;

  if (step === 'data') {
    return (
      <div data-stats-advisor="data">
        <p>{t('synthDataIntro')}</p>
        <StatsFileImport onImported={archive.reload} />
        <TeamDataTable teams={roster.teams} championships={archive.championships} recordsFor={archive.recordsFor} statsFor={archive.statsFor} ownId={ownId} oppId={oppId} ownChampionships={roster.pick.ownChampionships} oppChampionships={roster.pick.oppChampionships} onPick={roster.setPick} />
        {archive.loaded && Object.keys(archive.statsByTeam).length === 0 && <p role="note" data-advisor-stats-empty="true">{t('advisorStatsNoArchive')}</p>}
        {!ready && Object.keys(archive.statsByTeam).length > 0 && <p role="note" data-stats-advisor-need="true">{t('synthNeedTwo')}</p>}
        <div className="buttons">
          <button type="button" onClick={onBack} data-stats-advisor-back="true">{t('advisorBack')}</button>
          <button type="button" className="primary" disabled={!ready} onClick={() => setStep('synthesis')} data-stats-advisor-analyse="true">{t('synthAnalyse')}</button>
        </div>
      </div>
    );
  }

  const phase = t(serveFirst ? 'synthOppReceives' : 'synthOppServes');
  const ownPos = best ? setterPositionOfRotation(best.ra0) : null;
  return (
    <div data-stats-advisor="synthesis">
      <div className="synth-layout">
      <div className="synth-side">
      <Switch checked={serveFirst} onChange={(v) => { setServeFirst(v); setOppPick(null); setOwnTurn(null); }} label={t('synthServeLabel')} yes={t('synthServeYes')} no={t('synthServeNo')} />
      <Switch checked={tieBreak} onChange={setTieBreak} label={t('synthSetLength')} yes={t('synthTieBreak')} no={t('synthSet25')} />
      <h4 id="synth-opp-label">{t('synthOppStart', { opp: oppName })}</h4>
      {usual && (
        <p className="synth-usual" data-synth-usual={usual.setterPosition}>
          <strong>{t('synthUsual', { phase, rot: t('rotation', { n: usual.setterPosition }) })}</strong>
          <span>{t('synthUsualCount', { sets: usual.sets, total: usualTotal, pct: usualTotal > 0 ? Math.round((usual.sets / usualTotal) * 100) : 0, all: oppCard ? oppCard.setsServeFirst + oppCard.setsReceiveFirst : usualTotal })}</span>
        </p>
      )}
      <p className="muted" data-synth-usual={usual ? undefined : 'none'}>
        {usual ? null
          : !oppCard || oppCard.withSequence === 0 ? t('synthUsualNoFiles', { opp: oppName })
          : t('synthUsualNoPhase', { phase, total: oppCard.setsServeFirst + oppCard.setsReceiveFirst })}
        {' '}{t('synthOppChange')}
      </p>
      <div className="segmented wrap" role="group" aria-labelledby="synth-opp-label">
        {POSITIONS.map((p) => <button key={p} type="button" aria-pressed={oppPos === p} onClick={() => { setOppPick(p); setOwnTurn(null); }} data-synth-opp={p}>{t('rotation', { n: p })}</button>)}
      </div>
      {best && start && ownPos !== null && (
        <section className="synth-answer" aria-live="polite" data-synth-best={ownPos}>
          <p className="synth-answer-label">{t('synthAnswerLabel', { own: ownName })}</p>
          <p className="synth-answer-pos">{t('rotation', { n: ownPos })}</p>
          <p>{t('synthAnswerVs', { opp: oppName, rot: t('rotation', { n: oppPos }) })}</p>
          {worst && (
            <p data-synth-range="true">
              {best.setWin - worst.setWin < 0.03
                ? t('synthFlat', { opp: oppName, rot: t('rotation', { n: oppPos }), worstPct: pctOf(worst.setWin), bestPct: pctOf(best.setWin) })
                : t('synthRange', { opp: oppName, rot: t('rotation', { n: oppPos }), worst: posOf(worst.ra0), worstPct: pctOf(worst.setWin), best: posOf(best.ra0), bestPct: pctOf(best.setWin) })}
            </p>
          )}
          <ol className="synth-ladder" aria-label={t('synthLadder')} data-synth-ladder="true">
            {ranked.map((r) => (
              <li key={r.ra0} className={start && r.ra0 === start.ra0 ? 'is-shown' : undefined}>
                <button type="button" onClick={() => setOwnTurn(r.ra0)} aria-pressed={start ? r.ra0 === start.ra0 : false} data-synth-ladder-pos={setterPositionOfRotation(r.ra0)}>
                  <strong>{posOf(r.ra0)}</strong> {pctOf(r.setWin)}%
                </button>
              </li>
            ))}
          </ol>
          <p className="muted" data-synth-target={target}>{t('synthEstimateNote')} {t('synthTarget', { target })}</p>
          {best.reliability === 'low' && <p role="note" className="muted" data-synth-low="true">{t('synthLowData', { n: best.minRallies })}</p>}
          {A && B && <UncertaintyNote A={A} B={B} first={(view ?? best).ra0} second={(view ?? best).ra0 === best.ra0 ? ranked[1]?.ra0 ?? null : best.ra0} rb0={rb0} aServesFirst={serveFirst} target={target} />}
        </section>
      )}
      </div>
      {best && start && (
        <div className="synth-board">
          <p className="wheel-who" data-wheel-who="true">{t('wheelWhoInner', { team: ownName })}<br />{t('wheelWhoOuter', { team: oppName })}</p>
          <div
            ref={stage}
            {...wheelDrag.handlers}
            className="synth-wheel" role="group" tabIndex={0} aria-label={`${t('synthWheelTitle')}. ${t('synthTurnHelp')}`}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); turn(1); }
              else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); turn(-1); }
              else if (e.key === 'Home') { e.preventDefault(); setOwnTurn(null); }
            }}
            // The string comes from our own renderer, which escapes every text it is given.
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <div className="buttons">
            <button type="button" onClick={() => turn(-1)} aria-label={t('turnBack')} data-synth-turn="back">{'↺'}<span className="visually-hidden">{t('turnBack')}</span></button>
            <button type="button" onClick={() => turn(1)} aria-label={t('turnForward')} data-synth-turn="forward">{'↻'}<span className="visually-hidden">{t('turnForward')}</span></button>
            <button type="button" disabled={!best || view?.ra0 === best.ra0} onClick={() => setOwnTurn(null)} data-synth-turn="best">{t('synthBackToBest')}</button>
          </div>
          {view && best && view.ra0 !== best.ra0 && (
            <p role="status" data-synth-shown={setterPositionOfRotation(view.ra0)}>
              {t('synthShown', { own: ownName, rot: posOf(view.ra0), rank: ranked.findIndex((r) => r.ra0 === view.ra0) + 1, pct: pctOf(view.setWin), best: posOf(best.ra0), bestPct: pctOf(best.setWin) })}
            </p>
          )}
          <p className="synth-legend" data-synth-counts="true">{t('synthCounts', { sadv: count('strongAdvantage'), adv: count('advantage'), even: count('even'), dis: count('disadvantage'), sdis: count('strongDisadvantage') })}</p>
          <HowToRead text={t('synthLegend', { opp: oppName })} />
        </div>
      )}
      </div>
      <div className="buttons">
        <button type="button" onClick={() => setStep('data')} data-stats-advisor-back="true">{t('advisorBack')}</button>
        <button type="button" className="primary" disabled={!start} onClick={() => { if (start) { update({ dataEdges: false }); onApply(start); } }} data-stats-advisor-apply="true">
          {start ? t('synthOk', { rot: t('rotation', { n: setterPositionOfRotation(start.ra0) }) }) : t('synthAnalyse')}
        </button>
      </div>
    </div>
  );
}
