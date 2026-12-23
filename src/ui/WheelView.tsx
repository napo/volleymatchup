// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { SystemNote } from './SystemNote';
import { useSideNames } from './roster-state';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { phasesOf } from '../core/clash/phases';
import { systemsOf } from '../core/tactics/evaluate';
import type { MatchupStart } from '../core/clash/phases';
import { ROTATION_INDEXES, setterPositionOfRotation } from '../core/rotation/types';
import type { RotationIndex } from '../core/rotation/types';
import { sceneToSvg } from '../render/svg';
import { alignmentOf, turnInner } from '../render/wheel/geometry';
import { buildWheelScene } from '../render/wheel/scene';

/** Duration of the turn of the inner hexagon, in ms. */
export { TURN_MS } from './use-inner-turn';
import { useApp } from './app-state';
import { PhaseSentence } from './PhaseSentence';
import { PhaseCourt } from './PhaseCourt';
import { frontRowLabel, sliceKindLabel } from '../render/wheel/roles-label';
import { TacticsPanel } from './TacticsPanel';
// The advisor (with the file loader and its parsers) is loaded when it is opened: the first screen stays light.
const TacticsAdvisor = lazy(() => import('./TacticsAdvisor').then((m) => ({ default: m.TacticsAdvisor })));
import { describeIntent } from './tactics-text';
import { phaseSituations } from '../core/tactics/evaluate';
import { useTactics, useTacticsEnv } from './tactics-state';
import { HowToRead } from './HowToRead';
import { ResetAll } from './ResetAll';
import { Switch } from './Switch';
import { useDataEdges, wheelEdges } from './use-data-edges';
import { EDGE_SIGN, rotationReading, type TeamStats } from '../core/stats/profile';
import { useWheelDrag } from './use-wheel-drag';
import { useInnerTurn } from './use-inner-turn';
import { TodayMatchCard } from './TodayMatchCard';
import { useNav } from './nav';
// The tutorial is loaded when it is asked for: the first screen stays light.
const Tutorial = lazy(() => import('./Tutorial').then((m) => ({ default: m.Tutorial })));

const DEFAULT_START: MatchupStart = { ra0: 0, rb0: 0, aServesFirst: true };

/** True on a phone-sized screen: the wheel is then drawn with larger labels. */
function useCompactScreen(): boolean {
  const query = '(max-width: 600px)';
  const [compact, setCompact] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(query);
    const on = () => setCompact(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return compact;
}

export function WheelView() {
  const { settings, update, t } = useApp();
  const [selectedPhase, setSelectedPhase] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  // Phase panel: the state of the rotation, or the data behind the estimate (one at a time, so the screen does not grow).
  const [phaseView, setPhaseView] = useState<'state' | 'data'>('state');
  const [advisorOpen, setAdvisorOpen] = useState(false);
  const [notice, setNotice] = useState<MatchupStart | null>(null);
  // Who set the start of the notice: the advisor, or "prepare" of today's match (the wheel is then below the card, out of sight).
  const [noticeFrom, setNoticeFrom] = useState<'advisor' | 'today'>('advisor');
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const goTo = useNav();
  const closeAdvisor = useCallback(() => setAdvisorOpen(false), []);
  const stage = useRef<HTMLDivElement>(null);

  const setStartRef = useRef<(next: MatchupStart) => void>(() => {});
  const wheelDrag = useWheelDrag(stage, settings.wheel, (next) => setStartRef.current(next));
  const start = wheelDrag.live ?? settings.wheel;
  const env = useTacticsEnv();
  const phases = useMemo(() => phasesOf(start.ra0, start.rb0, start.aServesFirst, systemsOf(env.ctx)), [start.ra0, start.rb0, start.aServesFirst, env.ctx]);
  const alignment = useMemo(() => alignmentOf(start), [start]);
  const phase = phases[selectedPhase] ?? phases[0]!;

  // The requests of the coach, read on the 12 phases of this start: the wheel marks where each one happens.
  const { state: tactics } = useTactics();
  const situations = useMemo(() => phaseSituations(tactics.intents, start, env.ctx), [tactics.intents, start, env.ctx]);
  const marks = useMemo(() => situations.map((s) => ({ want: s.want.length, avoid: s.avoid.length })), [situations]);
  const anyMarks = marks.some((m) => m.want > 0 || m.avoid > 0);

  // The data estimate of the two teams picked, read again on every start: MatchUp shows, the coach turns and decides.
  const data = useDataEdges();
  const names = useSideNames({ own: t('courtOwnName'), opp: t('courtOppName') });
  const reloadArchive = data.archive.reload;
  // biome-ignore lint/correctness/useExhaustiveDependencies: read the archive again when the advisor closes (it may have imported files)
  useEffect(() => { if (!advisorOpen) reloadArchive(); }, [advisorOpen]);
  const edges = useMemo(() => (settings.dataEdges ? data.edgesOf(start) : null), [settings.dataEdges, data, start]);
  // The reasons of the phase (observed data of the two rotations), shown whenever both teams have data, also with the natural colours.
  const reasonEdge = useMemo(() => (data.ready ? data.edgesOf(start)?.[selectedPhase] ?? null : null), [data, start, selectedPhase]);

  const compact = useCompactScreen();
  const svg = useMemo(() => sceneToSvg(buildWheelScene({
    start, compact,
    selectedPhase,
    palette: settings.palette,
    structureLabel: (structure) => t(structure === 'ATT2' ? 'att2' : 'att3'),
    ...(env.ctx.ownSystem ? { systemA: env.ctx.ownSystem } : {}), ...(env.ctx.oppSystem ? { systemB: env.ctx.oppSystem } : {}),
    kindLabel: sliceKindLabel(t), lineLabel: (slice, team) => frontRowLabel(t, team === 'A' ? env.ctx.ownSequence : env.ctx.oppSequence)(slice.setterPosition),
    title: t('wheelTitle'),
    description: t('wheelDescription'),
    phaseNumbers: true,
    marks,
    ...(edges ? { edges: wheelEdges(edges) } : {}),
  }), { physicalSize: false }), [start, compact, selectedPhase, settings.palette, t, marks, env.ctx.ownSequence, env.ctx.oppSequence, env.ctx.ownSystem, env.ctx.oppSystem, edges]);

  useInnerTurn(stage, alignment.offset, settings.still);

  const setStart = (next: MatchupStart) => { update({ wheel: next }); setSelectedPhase(0); };
  const turn = (steps: number) => setStart(turnInner(settings.wheel, steps));
  const reset = () => setStart(DEFAULT_START);
  setStartRef.current = setStart;


  const onClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (wheelDrag.wasDrag()) return;
    const group = (event.target as Element).closest?.('[data-slot]');
    const slot = group ? Number(group.getAttribute('data-slot')) : NaN;
    const index = alignment.phaseSlots.indexOf(slot);
    if (index >= 0) setSelectedPhase(index);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case 'ArrowRight': case 'ArrowUp': event.preventDefault(); turn(1); break;
      case 'ArrowLeft': case 'ArrowDown': event.preventDefault(); turn(-1); break;
      case 'Home': event.preventDefault(); reset(); break;
      case 'PageDown': event.preventDefault(); setSelectedPhase((selectedPhase + 1) % 12); break;
      case 'PageUp': event.preventDefault(); setSelectedPhase((selectedPhase + 11) % 12); break;
      default:
    }
  };

  const [side, setSide] = useState<'court' | 'tactics'>('court');
  const rotationOptions = (team: 'ra0' | 'rb0') => ROTATION_INDEXES.map((r) => <option key={`${team}${r}`} value={r}>{t('rotation', { n: setterPositionOfRotation(r) })}</option>);
  /** Slides to an element; the motion is skipped when the user asked for none. */
  const slideTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView?.({ behavior: settings.still ? 'auto' : 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
  };
  const go = (event: { preventDefault: () => void }, which: 'court' | 'tactics') => { event.preventDefault(); setSide(which); setTimeout(() => slideTo('wheel-side'), 0); };
  const backToWheel = (event: { preventDefault: () => void }) => { event.preventDefault(); slideTo('wheel-main'); };

  return (
    <div className="wheel-view">
      <section className="card" id="wheel-main" aria-labelledby="wheel-title" data-view="wheel">
        <div className="title-row">
          <h2 id="wheel-title">{t('wheelTitle')}</h2>
          <button type="button" className="advisor-open" title={t('advisorHint')} aria-label={t('advisorHint')} aria-haspopup="dialog" onClick={() => { setNotice(null); setAdvisorOpen(true); }} data-open-advisor="true">
            <span aria-hidden="true">{'⚙ '}</span>{t('advisorButton')}
          </button>
        </div>
        {!names.ownPicked && !names.oppPicked && (
          <p className="first-steps" data-first-steps="true">
            <span>{t('wheelFirstHint')}</span>
            <button type="button" onClick={() => goTo('teams')} data-first-steps-teams="true">{t('goTeams')}</button>
            <button type="button" onClick={() => setTutorialOpen(true)} data-open-tutorial="true">{t('tut.open')}</button>
          </p>
        )}
        {tutorialOpen && <Suspense fallback={null}><Tutorial onClose={() => setTutorialOpen(false)} /></Suspense>}
        <TodayMatchCard start={settings.wheel} onStart={(next) => { setStart(next); setNoticeFrom('today'); setNotice(next); setTimeout(() => slideTo('wheel-notice'), 0); }} data={data} />
        {advisorOpen && <Suspense fallback={null}><TacticsAdvisor onApply={(next) => { setStart(next); setNoticeFrom('advisor'); setNotice(next); setTimeout(() => slideTo('wheel-notice'), 0); }} onClose={closeAdvisor} /></Suspense>}
        {/* right above the starts and the wheel: what was set is read where it shows */}
        {notice && (
          <p className="notice" role="status" id="wheel-notice" tabIndex={-1} data-advisor-notice={noticeFrom}>
            {t(noticeFrom === 'today' ? 'today.prepared' : 'advisorDone', { a: setterPositionOfRotation(notice.ra0), b: setterPositionOfRotation(notice.rb0), who: notice.aServesFirst ? t('firstOwn') : t('firstOpp') })}
            {' '}<button type="button" onClick={() => setNotice(null)}>{t('advisorDoneClose')}</button>
          </p>
        )}
        <div className="controls">
          <label>{names.ownPicked ? t('startOwnNamed', { team: names.own }) : t('startOwn')}
            <select value={settings.wheel.ra0} onChange={(e) => setStart({ ...settings.wheel, ra0: Number(e.target.value) as RotationIndex })} data-start-select="A">{rotationOptions('ra0')}</select>
          </label>
          <label>{names.oppPicked ? t('startOppNamed', { team: names.opp }) : t('startOpponent')}
            <select value={settings.wheel.rb0} onChange={(e) => setStart({ ...settings.wheel, rb0: Number(e.target.value) as RotationIndex })} data-start-select="B">{rotationOptions('rb0')}</select>
          </label>
          <div className="field-group">
            <span id="first-serve-label">{names.ownPicked ? t('firstServeNamed', { team: names.own }) : t('firstServe')}</span>
          <div role="group" aria-labelledby="first-serve-label" className="segmented">
            <button type="button" aria-pressed={settings.wheel.aServesFirst} onClick={() => setStart({ ...settings.wheel, aServesFirst: true })} data-first-serve="A">{t('firstServeOwn')}</button>
            <button type="button" aria-pressed={!settings.wheel.aServesFirst} onClick={() => setStart({ ...settings.wheel, aServesFirst: false })} data-first-serve="B">{t('firstServeOpponent')}</button>
          </div>
          </div>
        </div>

        {data.ready && (
          <div className="data-edges-toggle" data-edges-toggle="true">
            <Switch checked={settings.dataEdges} onChange={(v) => update({ dataEdges: v })} label={t('wheelEdgesLabel')} yes={t('wheelEdgesOn')} no={t('wheelEdgesOff')} />
            {edges && <HowToRead text={t('wheelEdgesLegend', { own: data.ownName, opp: data.oppName })} />}
          </div>
        )}
        {data.ownName && data.oppName && <p className="wheel-who" data-wheel-who="true">{t('wheelWhoInner', { team: data.ownName })}<br />{t('wheelWhoOuter', { team: data.oppName })}</p>}
        <div
          className="wheel-stage"
          ref={stage}
          tabIndex={0}
          role="group"
          aria-label={`${t('wheelTitle')}. ${t('wheelHelp')}`}
          {...wheelDrag.handlers}
          onClick={onClick}
          onKeyDown={onKeyDown}
          // The string comes from our own renderer, which escapes every text it is given.
          dangerouslySetInnerHTML={{ __html: svg }}
        />

        <div className="buttons">
          <button type="button" onClick={() => turn(-1)} data-turn="back" aria-label={t('turnBack')}>{'↺'}<span className="visually-hidden">{t('turnBack')}</span></button>
          <button type="button" onClick={() => turn(1)} data-turn="forward" aria-label={t('turnForward')}>{'↻'}<span className="visually-hidden">{t('turnForward')}</span></button>
          <button type="button" onClick={reset} data-reset="true">{t('reset')}</button>
          <button type="button" className="help-toggle" onClick={() => setHelpOpen(!helpOpen)} aria-expanded={helpOpen} aria-controls="wheel-help" aria-label={t('wheelHelpToggle')} title={t('wheelHelpToggle')} data-help-toggle="true">?</button>
        </div>
        {helpOpen && <p id="wheel-help" className="muted" role="note">{t('wheelHelp')}</p>}
        {/* only when there is something to remove: with no team and no request the button above already puts the wheel back */}
        {(names.ownPicked || names.oppPicked || tactics.intents.length > 0) && <div className="reset-all-row"><ResetAll onDone={() => { setSelectedPhase(0); setPhaseView('state'); }} /></div>}

        <div className="phase-nav">
          <button type="button" onClick={() => setSelectedPhase((selectedPhase + 11) % 12)} aria-label={t('phasePrev')} data-phase-nav="previous">{'←'}</button>
          <div aria-live="polite" data-phase-summary="true">
            <p><strong>{t('phaseCounter', { n: selectedPhase + 1, total: 12 })}</strong></p>
            {phaseView === 'data' && reasonEdge && data.A && data.B ? (
              <>
                <PhaseReasons own={data.A} opp={data.B} ownName={data.ownName} oppName={data.oppName} ownRotation={phase.A.rotation} oppRotation={phase.B.rotation} ownServes={phase.aServes} />
                <p data-phase-edge={reasonEdge.tone}>
                  {t('wheelEdgePhase', { sign: EDGE_SIGN[reasonEdge.tone], tone: t(`wheelEdgeTone.${reasonEdge.tone}`), own: data.ownName, opp: data.oppName, a: Math.round(reasonEdge.pA * 100), b: 100 - Math.round(reasonEdge.pA * 100) })}
                  {reasonEdge.lowData && <> {t('wheelEdgeLow', { n: reasonEdge.minRallies })}</>}
                </p>
                <p className="phase-switch"><button type="button" className="link" onClick={() => setPhaseView('state')} data-phase-view="state">{t('phaseShowState')}</button></p>
              </>
            ) : (
              <>
                <p><PhaseSentence ownServes={phase.aServes} ownSetter={phase.A.setterPosition} oppSetter={phase.B.setterPosition} /></p>
                <p data-structures={`${phase.A.structure}-${phase.B.structure}`}>{t('clashPlain', { a: phase.A.structure === 'ATT3' ? 3 : 2, b: phase.B.structure === 'ATT3' ? 3 : 2 })}</p>
                <SystemNote />
                {reasonEdge && <p className="phase-switch"><button type="button" className="link" onClick={() => setPhaseView('data')} data-phase-view="data">{t('phaseShowData')}</button></p>}
              </>
            )}
          </div>
          <button type="button" onClick={() => setSelectedPhase((selectedPhase + 1) % 12)} aria-label={t('phaseNext')} data-phase-nav="next">{'→'}</button>
        </div>
        {/* Stacked layout only (phone, narrow tablet): the court and the table are below, these links slide there. */}
        {anyMarks && <p className="muted" data-marks-legend="true">{t('wheelMarksLegend')}</p>}
        <nav className="jump-links" aria-label={t('jumpLabel')} data-jump="down">
          <a href="#wheel-side" onClick={(e) => go(e, 'court')} data-jump-to="court">{t('jumpCourt')}</a>
          <a href="#wheel-side" onClick={(e) => go(e, 'tactics')} data-jump-to="tactics">{t('jumpTactic')}</a>
        </nav>
      </section>

      <div className="wheel-side" id="wheel-side" tabIndex={-1}>
        <p className="back-to-wheel"><a href="#wheel-main" onClick={backToWheel} data-jump-to="wheel">{'↑ '}{t('jumpWheel')}</a></p>
        <div role="tablist" aria-label={t('wheelSideTabs')} className="subtabs">
          <button type="button" role="tab" id="ws-court" aria-selected={side === 'court'} aria-pressed={side === 'court'} aria-controls="ws-court-panel" data-tab="court" onClick={() => setSide('court')}>{t('phaseCourtTitle')}</button>
          <button type="button" role="tab" id="ws-tactics" aria-selected={side === 'tactics'} aria-pressed={side === 'tactics'} aria-controls="ws-tactics-panel" data-tab="tactics" onClick={() => setSide('tactics')}>{t('tacticPanelTitle')}</button>
        </div>
        <div role="tabpanel" id="ws-court-panel" aria-labelledby="ws-court" hidden={side !== 'court'}>
          <PhaseCourt
            ownSetter={phase.A.setterPosition}
            oppSetter={phase.B.setterPosition}
            ownServes={phase.aServes}
            phase={selectedPhase}
            onPrevious={() => setSelectedPhase((selectedPhase + 11) % 12)}
            onNext={() => setSelectedPhase((selectedPhase + 1) % 12)}
          />
          {tactics.intents.length > 0 && (
            <section className="card" data-view="phase-requests" aria-label={t('tacticPhaseTitle')}>
              <h3>{t('tacticPhaseTitle')}</h3>
              <ul className="phase-requests">
                {tactics.intents.filter((i) => i.kind !== 'start').map((i) => {
                  const here = situations[selectedPhase]!;
                  const on = here.want.includes(i.id) || here.avoid.includes(i.id);
                  return on ? <li key={i.id} data-on={i.preference}><span aria-hidden="true">{i.preference === 'want' ? '\u2713' : '!'} </span>{describeIntent(i, t, env.nameOf)} <span className="muted">({t(i.preference === 'want' ? 'stateWant' : 'stateAvoid')})</span></li> : null;
                })}
              </ul>
              {situations[selectedPhase]!.want.length + situations[selectedPhase]!.avoid.length === 0 && <p className="muted">{t('tacticPhaseNone')}</p>}
            </section>
          )}
        </div>
        <div role="tabpanel" id="ws-tactics-panel" aria-labelledby="ws-tactics" hidden={side !== 'tactics'}>
          <TacticsPanel phases={phases} selectedPhase={selectedPhase} onSelectPhase={setSelectedPhase} />
        </div>
      </div>
    </div>
  );
}

/** Why the estimate of a phase is what it is: how each of the two rotations did in this situation in the matches loaded (observed data). */
function PhaseReasons({ own, opp, ownName, oppName, ownRotation, oppRotation, ownServes }: { own: TeamStats; opp: TeamStats; ownName: string; oppName: string; ownRotation: RotationIndex; oppRotation: RotationIndex; ownServes: boolean }) {
  const { t } = useApp();
  const line = (team: TeamStats, name: string, rotation: RotationIndex, serving: boolean) => {
    const r = rotationReading(team, rotation, serving);
    const what = t(serving ? 'reasonServe' : 'reasonReceive');
    const rot = t('rotation', { n: setterPositionOfRotation(rotation) });
    if (r.rate === null) return <li data-reason="none">{t('reasonNone', { team: name, rot, what })}</li>;
    return (
      <li data-reason={r.level ?? 'none'}>
        {t('reasonLine', { team: name, rot, what, level: t(`reasonLevel.${r.level ?? 'average'}`), pct: Math.round(r.rate * 100), won: Math.round(r.rate * r.rallies), n: r.rallies, avg: r.average === null ? '-' : Math.round(r.average * 100) })}
        {r.lowData && <> {t('reasonLow')}</>}
      </li>
    );
  };
  return (
    <div className="phase-reasons" data-phase-reasons="true">
      <p className="muted">{t('reasonTitle')}</p>
      <ul>
        {line(own, ownName, ownRotation, ownServes)}
        {line(opp, oppName, oppRotation, !ownServes)}
      </ul>
    </div>
  );
}
