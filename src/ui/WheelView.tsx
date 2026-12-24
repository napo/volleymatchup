// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { SystemNote } from './SystemNote';
import { useSideNames } from './roster-state';
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { phasesOf } from '../core/clash/phases';
import { systemsOf } from '../core/tactics/evaluate';
import type { MatchupStart } from '../core/clash/phases';
import { ROTATION_INDEXES, setterPositionOfRotation } from '../core/rotation/types';
import type { CourtPos, RotationIndex } from '../core/rotation/types';
import { sceneToSvg } from '../render/svg';
import { alignmentOf, turnInner } from '../render/wheel/geometry';
import type { SliceSpec } from '../render/wheel/geometry';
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
import { TodayMatchCard, useTodayMatch } from './TodayMatchCard';
import { setsWon } from '../core/match/today';
import { useNav } from './nav';
// The tutorial is loaded when it is asked for: the first screen stays light.
const Tutorial = lazy(() => import('./Tutorial').then((m) => ({ default: m.Tutorial })));

const DEFAULT_START: MatchupStart = { ra0: 0, rb0: 0, aServesFirst: true };

/**
 * The no-scroll layout of the wheel page (hexagon and side panel in one window) needs at least this window, at the normal text size:
 * below it the controls take two rows and the hexagon would be smaller than on the scrolling page (measured: 250 px at 1000 x 650).
 */
export const FIT_MIN_WIDTH = 1180;
export const FIT_MIN_HEIGHT = 700;
const TEXT_SCALE: Record<string, number> = { large: 19 / 16, xlarge: 22 / 16 };

/** True while the window matches the media query (false where the browser cannot tell). */
function useMedia(query: string): boolean {
  const read = () => typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  const [matches, setMatches] = useState(read);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(query);
    const on = () => setMatches(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return matches;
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

  // True on a phone-sized screen: the slices then have the code and the number of front-row attackers, both large; the roles would be too
  // small to read there, so the ones of the chosen phase are in the strip right under the wheel.
  const compact = useMedia('(max-width: 600px)');
  // A tablet: a window up to 1179 px, or a larger one used with the fingers. Held upright its wheel has the size of the phone's, so it has
  // the same two lines; otherwise there is room in the slices for the attackers and the roles too, and the strip goes beside the wheel.
  const upToTablet = useMedia('(max-width: 1179px)');
  const coarse = useMedia('(pointer: coarse)');
  const upright = useMedia('(max-width: 899px)');
  const twoColumns = useMedia('(min-width: 760px)');
  const strip = compact || upToTablet || coarse;
  const short = compact || (upright && twoColumns);
  const stripBeside = strip && !upright;
  // Wide and high enough: the page takes the window exactly, the hexagon takes the height left and the side panel scrolls inside itself.
  const scale = TEXT_SCALE[settings.textSize] ?? 1;
  const fit = useMedia(`(min-width: ${Math.round(FIT_MIN_WIDTH * scale)}px) and (min-height: ${Math.round(FIT_MIN_HEIGHT * scale)}px)`);
  useLayoutEffect(() => {
    if (!fit) return;
    document.documentElement.dataset.fit = 'wheel';
    return () => { delete document.documentElement.dataset.fit; };
  }, [fit]);
  const today = useTodayMatch();
  const svg = useMemo(() => sceneToSvg(buildWheelScene({
    start, compact: short, shortLine: short, threeLines: strip && !short,
    selectedPhase,
    palette: settings.palette,
    structureLabel: (structure) => (strip ? t('attShort', { n: structure === 'ATT3' ? 3 : 2 }) : t(structure === 'ATT2' ? 'att2' : 'att3')),
    ...(env.ctx.ownSystem ? { systemA: env.ctx.ownSystem } : {}), ...(env.ctx.oppSystem ? { systemB: env.ctx.oppSystem } : {}),
    kindLabel: sliceKindLabel(t), ...(strip
      ? short ? { lineLabel: (slice: SliceSpec) => t('attShort', { n: slice.structure === 'ATT3' ? 3 : 2 }) } : { rolesLabel: (setter: CourtPos, team: 'A' | 'B') => frontRowLabel(t, team === 'A' ? env.ctx.ownSequence : env.ctx.oppSequence, team === 'A' ? env.ctx.ownSystem : env.ctx.oppSystem)(setter) }
      : { lineLabel: (slice: SliceSpec, team: 'A' | 'B') => frontRowLabel(t, team === 'A' ? env.ctx.ownSequence : env.ctx.oppSequence, team === 'A' ? env.ctx.ownSystem : env.ctx.oppSystem)(slice.setterPosition) }),
    title: t('wheelTitle'),
    description: t('wheelDescription'),
    phaseNumbers: true,
    marks,
    ...(edges ? { edges: wheelEdges(edges) } : {}),
  }), { physicalSize: false }), [start, short, strip, selectedPhase, settings.palette, t, marks, env.ctx.ownSequence, env.ctx.oppSequence, env.ctx.ownSystem, env.ctx.oppSystem, edges]);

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

  const [side, setSide] = useState<'court' | 'tactics' | 'today'>('court');
  const rotationOptions = (team: 'ra0' | 'rb0') => ROTATION_INDEXES.map((r) => <option key={`${team}${r}`} value={r}>{t('rotation', { n: setterPositionOfRotation(r) })}</option>);
  /** Slides to an element; the motion is skipped when the user asked for none. */
  const slideTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView?.({ behavior: settings.still ? 'auto' : 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
  };
  /** Shows what was set on the wheel: beside it in the one-window layout, above it (and in sight) in the scrolling one. */
  const announce = (next: MatchupStart, from: 'advisor' | 'today') => { setStart(next); setNoticeFrom(from); setNotice(next); setTimeout(() => slideTo('wheel-notice'), 0); };
  const backToWheel = (event: { preventDefault: () => void }) => { event.preventDefault(); slideTo('wheel-main'); };
  /** Today's match lives in the side panel: the button starts it (once) and opens it, so the hexagon never moves. */
  const openToday = () => {
    today.begin();
    setSide('today');
    if (!fit) setTimeout(() => slideTo('wheel-side'), 0);
  };
  const won = today.match && today.match.sets.length > 0 ? setsWon(today.match) : null;

  const noticeEl = notice && (
    <p className="notice" role="status" id="wheel-notice" tabIndex={-1} data-advisor-notice={noticeFrom}>
      {t(noticeFrom === 'today' ? 'today.prepared' : 'advisorDone', { a: setterPositionOfRotation(notice.ra0), b: setterPositionOfRotation(notice.rb0), who: notice.aServesFirst ? t('firstOwn') : t('firstOpp') })}
      {' '}<button type="button" onClick={() => setNotice(null)}>{t('advisorDoneClose')}</button>
    </p>
  );
  const firstEl = !names.ownPicked && !names.oppPicked && (
    <p className="first-steps" role="note" data-first-steps="true">
      <span>{t(compact ? 'wheelFirstHintShort' : 'wheelFirstHint')}</span>
      <button type="button" className="primary" onClick={() => goTo('teams')} data-first-steps-teams="true">{t('goTeams')}</button>
      <button type="button" onClick={() => setTutorialOpen(true)} data-open-tutorial="true">{t('tut.open')}</button>
    </p>
  );
  const edgesEl = data.ready && (
    <div className="data-edges-toggle" data-edges-toggle="true">
      <Switch checked={settings.dataEdges} onChange={(v) => update({ dataEdges: v })} label={t('wheelEdgesLabel')} yes={t('wheelEdgesOn')} no={t('wheelEdgesOff')} />
      {edges && <HowToRead text={t('wheelEdgesLegend', { own: data.ownName, opp: data.oppName })} />}
    </div>
  );
  const ownLabel = names.ownPicked ? t('startOwnNamed', { team: names.own }) : t('startOwn');
  const oppLabel = names.oppPicked ? t('startOppNamed', { team: names.opp }) : t('startOpponent');
  const serveLabel = names.ownPicked ? t('firstServeNamed', { team: names.own }) : t('firstServe');
  const whoShown = !!(data.ownName && data.oppName);

  // On the phone and on an upright tablet it is a strip right under the wheel, on a tablet on its side it opens the column beside the
  // wheel (in sight without scrolling); on the desktop it stays with the buttons.
  const phaseNavEl = (
          <div className="phase-nav" data-strip={strip ? 'true' : undefined}>
            <button type="button" onClick={() => setSelectedPhase((selectedPhase + 11) % 12)} aria-label={t('phasePrev')} data-phase-nav="previous">{'←'}</button>
            {/* a region that scrolls inside itself when the data of the phase are read: it never pushes the hexagon */}
            <div aria-live="polite" role="region" aria-label={t('phaseSummaryLabel')} tabIndex={0} className="phase-summary" data-phase-summary="true">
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
                  {strip ? (
                    <table className="phase-strip" data-phase-strip="true">
                      <thead><tr><td /><th scope="col">{t('stripFrontRow')}</th><th scope="col">{t('stripAttackers')}</th></tr></thead>
                      <tbody>
                        {([['own', phase.A, phase.aServes], ['opp', phase.B, !phase.aServes]] as const).map(([side, team, serves]) => (
                          <tr key={side} data-strip-side={side}>
                            <th scope="row"><span>{names[side]}</span> <small>{t(serves ? 'sentence.kServe' : 'sentence.kReceive')} {t('rotation', { n: team.setterPosition })}</small></th>
                            <td data-strip-roles="true">{frontRowLabel(t, side === 'own' ? env.ctx.ownSequence : env.ctx.oppSequence, side === 'own' ? env.ctx.ownSystem : env.ctx.oppSystem)(team.setterPosition)}</td>
                            <td data-strip-attackers="true">{team.structure === 'ATT3' ? 3 : 2}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <>
                    <p><PhaseSentence ownServes={phase.aServes} ownSetter={phase.A.setterPosition} oppSetter={phase.B.setterPosition} /></p>
                    <p data-structures={`${phase.A.structure}-${phase.B.structure}`}>{t('clashPlain', { a: phase.A.structure === 'ATT3' ? 3 : 2, b: phase.B.structure === 'ATT3' ? 3 : 2 })}</p>
                    </>
                  )}
                  <SystemNote />
                  {reasonEdge && <p className="phase-switch"><button type="button" className="link" onClick={() => setPhaseView('data')} data-phase-view="data">{t('phaseShowData')}</button></p>}
                </>
              )}
            </div>
            <button type="button" onClick={() => setSelectedPhase((selectedPhase + 1) % 12)} aria-label={t('phaseNext')} data-phase-nav="next">{'→'}</button>
          </div>
  );

  return (
    <div className="wheel-view" data-fit={fit ? 'true' : 'false'}>
      <section className="card" id="wheel-main" aria-labelledby="wheel-title" data-view="wheel" tabIndex={-1}>
        <h2 id="wheel-title" className="visually-hidden">{t('wheelTitle')}</h2>
        {tutorialOpen && <Suspense fallback={null}><Tutorial onClose={() => setTutorialOpen(false)} /></Suspense>}
        {advisorOpen && <Suspense fallback={null}><TacticsAdvisor onApply={(next) => announce(next, 'advisor')} onClose={closeAdvisor} /></Suspense>}
        {/* Scrolling layout: what to do first and what was just set are read right above the starts. In the one-window layout they are beside the wheel. */}
        {!fit && firstEl}
        {!fit && noticeEl}
        <div className="controls wheel-controls">
          <label title={ownLabel}><span className="ctl-label">{ownLabel}</span>
            <select value={settings.wheel.ra0} onChange={(e) => setStart({ ...settings.wheel, ra0: Number(e.target.value) as RotationIndex })} data-start-select="A">{rotationOptions('ra0')}</select>
          </label>
          <label title={oppLabel}><span className="ctl-label">{oppLabel}</span>
            <select value={settings.wheel.rb0} onChange={(e) => setStart({ ...settings.wheel, rb0: Number(e.target.value) as RotationIndex })} data-start-select="B">{rotationOptions('rb0')}</select>
          </label>
          <div className="field-group">
            <span id="first-serve-label" className="ctl-label" title={serveLabel}>{serveLabel}</span>
            <div role="group" aria-labelledby="first-serve-label" className="segmented">
              <button type="button" aria-pressed={settings.wheel.aServesFirst} onClick={() => setStart({ ...settings.wheel, aServesFirst: true })} data-first-serve="A">{t('firstServeOwn')}</button>
              <button type="button" aria-pressed={!settings.wheel.aServesFirst} onClick={() => setStart({ ...settings.wheel, aServesFirst: false })} data-first-serve="B">{t('firstServeOpponent')}</button>
            </div>
          </div>
          <div className="wheel-actions">
            <button type="button" className="advisor-open" title={t('advisorHint')} aria-label={t('advisorHint')} aria-haspopup="dialog" onClick={() => { setNotice(null); setAdvisorOpen(true); }} data-open-advisor="true">
              {t('advisorButton')}
            </button>
            <button type="button" className="today-open" aria-controls="ws-today-panel" onClick={openToday} data-today-open="true">
              {t('today.start')}{won && <> <span data-today-open-sets={`${won.own}-${won.opp}`}>{won.own}-{won.opp}</span></>}
            </button>
          </div>
        </div>

        <div className="wheel-area">
          <div className="wheel-fit">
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
          </div>
          {/* Who is on which hexagon and what the marks mean: short words in the empty corners of the drawing (or one line under it), the whole sentence for who cannot see them. */}
          {(whoShown || anyMarks) && (
            <p className="wheel-caption">
              {whoShown && <span className="cap-inner" data-wheel-who="inner" title={t('wheelWhoInner', { team: data.ownName })}><span aria-hidden="true">{t('wheelWhoInnerShort', { team: data.ownName })}</span><span className="visually-hidden">{t('wheelWhoInner', { team: data.ownName })}. </span></span>}
              {whoShown && <span className="cap-outer" data-wheel-who="outer" title={t('wheelWhoOuter', { team: data.oppName })}><span aria-hidden="true">{t('wheelWhoOuterShort', { team: data.oppName })}</span><span className="visually-hidden">{t('wheelWhoOuter', { team: data.oppName })}. </span></span>}
              {anyMarks && <span className="cap-marks" data-marks-legend="true" title={t('wheelMarksLegend')}><span aria-hidden="true">{t('wheelMarksShort')}</span><span className="visually-hidden">{t('wheelMarksLegend')}</span></span>}
            </p>
          )}
        </div>

        {strip && !stripBeside && phaseNavEl}
        <div className="wheel-foot">
          <div className="buttons wheel-turns">
            <button type="button" onClick={() => turn(-1)} data-turn="back" aria-label={t('turnBack')}>{'↺'}<span className="visually-hidden">{t('turnBack')}</span></button>
            <button type="button" onClick={() => turn(1)} data-turn="forward" aria-label={t('turnForward')}>{'↻'}<span className="visually-hidden">{t('turnForward')}</span></button>
          </div>
          <div className="buttons wheel-tools">
            <button type="button" onClick={reset} data-reset="true">{t('reset')}</button>
            <button type="button" className="help-toggle" onClick={() => setHelpOpen(!helpOpen)} aria-expanded={helpOpen} aria-controls="wheel-help" aria-label={t('wheelHelpToggle')} title={t('wheelHelpToggle')} data-help-toggle="true">?</button>
            {!fit && edgesEl}
          </div>
          {helpOpen && <p id="wheel-help" className="muted" role="note">{t('wheelHelp')}</p>}

          {!strip && phaseNavEl}
        </div>
      </section>

      <div className="wheel-side" id="wheel-side" tabIndex={-1}>
        {/* One-window layout: what does not belong to the drawing is read beside it, so the hexagon keeps its height. */}
        {stripBeside && phaseNavEl}
        {fit && (firstEl || noticeEl || edgesEl) && <div className="side-top" data-side-top="true">{firstEl}{noticeEl}{edgesEl}</div>}
        <div role="tablist" aria-label={t('wheelSideTabs')} className="subtabs">
          <button type="button" role="tab" id="ws-court" aria-selected={side === 'court'} aria-pressed={side === 'court'} aria-controls="ws-court-panel" data-tab="court" onClick={() => setSide('court')}>{t('phaseCourtTitle')}</button>
          <button type="button" role="tab" id="ws-tactics" aria-selected={side === 'tactics'} aria-pressed={side === 'tactics'} aria-controls="ws-tactics-panel" data-tab="tactics" onClick={() => setSide('tactics')}>{t('tacticPanelTitle')}</button>
          <button type="button" role="tab" id="ws-today" aria-selected={side === 'today'} aria-pressed={side === 'today'} aria-controls="ws-today-panel" data-tab="today" onClick={() => setSide('today')}>{t('today.start')}</button>
        </div>
        {/* each panel is a region that scrolls inside itself in the one-window layout: reachable with the keyboard, named by its tab */}
        <div role="tabpanel" className="side-panel" id="ws-court-panel" aria-labelledby="ws-court" tabIndex={0} hidden={side !== 'court'}>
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
        <div role="tabpanel" className="side-panel" id="ws-tactics-panel" aria-labelledby="ws-tactics" tabIndex={0} hidden={side !== 'tactics'}>
          <TacticsPanel phases={phases} selectedPhase={selectedPhase} onSelectPhase={setSelectedPhase} />
        </div>
        <div role="tabpanel" className="side-panel" id="ws-today-panel" aria-labelledby="ws-today" tabIndex={0} hidden={side !== 'today'}>
          <TodayMatchCard start={settings.wheel} onStart={(next) => announce(next, 'today')} data={data} today={today} />
        </div>
        <div className="side-foot">
          {/* Scrolling layout only: after a long panel, the way back to the hexagon. */}
          <p className="back-to-wheel"><a href="#wheel-main" onClick={backToWheel} data-jump-to="wheel">{'↑ '}{t('jumpWheel')}</a></p>
          {/* only when there is something to remove: with no team and no request the button under the wheel already puts it back */}
          {(names.ownPicked || names.oppPicked || tactics.intents.length > 0) && <div className="reset-all-row"><ResetAll onDone={() => { setSelectedPhase(0); setPhaseView('state'); }} /></div>}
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
