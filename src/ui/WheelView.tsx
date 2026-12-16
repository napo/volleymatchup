// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { phasesOf } from '../core/clash/phases';
import type { MatchupStart } from '../core/clash/phases';
import { ROTATION_INDEXES, setterPositionOfRotation } from '../core/rotation/types';
import type { RotationIndex } from '../core/rotation/types';
import { sceneToSvg } from '../render/svg';
import { alignmentOf, turnInner } from '../render/wheel/geometry';
import { INNER_RADIUS, WHEEL_SCENE_SIZE, buildWheelScene } from '../render/wheel/scene';

/** Duration of the turn of the inner hexagon, in ms. */
export const TURN_MS = 380;
import { useApp } from './app-state';
import { PhaseSentence } from './PhaseSentence';
import { PhaseCourt } from './PhaseCourt';
import { frontRowLabel, sliceKindLabel } from '../render/wheel/roles-label';
import { TacticsPanel } from './TacticsPanel';
import { TacticsAdvisor } from './TacticsAdvisor';
import { describeIntent } from './tactics-text';
import { phaseSituations } from '../core/tactics/evaluate';
import { useTactics, useTacticsEnv } from './tactics-state';

const DEFAULT_START: MatchupStart = { ra0: 0, rb0: 0, aServesFirst: true };
/** Below this turn a press on the wheel is a tap, not a drag. */
const DRAG_THRESHOLD = 12;

interface Drag { pointerId: number; startAngle: number; base: MatchupStart; steps: number; moved: boolean }

/** Angle of a point around the centre, clockwise from the top, in degrees. */
const angleOf = (x: number, y: number): number => (Math.atan2(x, -y) * 180) / Math.PI;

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
  const [live, setLive] = useState<MatchupStart | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [advisorOpen, setAdvisorOpen] = useState(false);
  const [notice, setNotice] = useState<MatchupStart | null>(null);
  const closeAdvisor = useCallback(() => setAdvisorOpen(false), []);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const stage = useRef<HTMLDivElement>(null);

  const start = live ?? settings.wheel;
  const phases = useMemo(() => phasesOf(start.ra0, start.rb0, start.aServesFirst), [start.ra0, start.rb0, start.aServesFirst]);
  const alignment = useMemo(() => alignmentOf(start), [start]);
  const phase = phases[selectedPhase] ?? phases[0]!;

  // The requests of the coach, read on the 12 phases of this start: the wheel marks where each one happens.
  const { state: tactics } = useTactics();
  const env = useTacticsEnv();
  const situations = useMemo(() => phaseSituations(tactics.intents, start, env.ctx), [tactics.intents, start, env.ctx]);
  const marks = useMemo(() => situations.map((s) => ({ want: s.want.length, avoid: s.avoid.length })), [situations]);
  const anyMarks = marks.some((m) => m.want > 0 || m.avoid > 0);

  const compact = useCompactScreen();
  const svg = useMemo(() => sceneToSvg(buildWheelScene({
    start, compact,
    selectedPhase,
    palette: settings.palette,
    structureLabel: (structure) => t(structure === 'ATT2' ? 'att2' : 'att3'),
    kindLabel: sliceKindLabel(t), lineLabel: (slice, team) => frontRowLabel(t, team === 'A' ? env.ctx.ownSequence : env.ctx.oppSequence)(slice.setterPosition),
    title: t('wheelTitle'),
    description: t('wheelDescription'),
    phaseNumbers: true,
    marks,
  }), { physicalSize: false }), [start, compact, selectedPhase, settings.palette, t, marks, env.ctx.ownSequence, env.ctx.oppSequence]);

  // The inner hexagon turns to its new place instead of jumping (not with "no animations", nor where the browser cannot animate).
  const lastOffset = useRef<number | null>(null);
  useLayoutEffect(() => {
    const previous = lastOffset.current;
    lastOffset.current = alignment.offset;
    if (previous === null || previous === alignment.offset || settings.still) return;
    const inner = stage.current?.querySelector<SVGGElement>('[data-wheel-part="inner"]');
    if (!inner || typeof inner.animate !== 'function') return;
    let from = (previous - alignment.offset) * 30;
    from = ((((from + 180) % 360) + 360) % 360) - 180;
    inner.style.transformOrigin = `${WHEEL_SCENE_SIZE.width / 2}px ${WHEEL_SCENE_SIZE.height / 2}px`;
    inner.animate([{ transform: `rotate(${from}deg)` }, { transform: 'rotate(0deg)' }], { duration: TURN_MS, easing: 'cubic-bezier(.2,.7,.2,1)' });
  }, [alignment.offset, settings.still]);

  const setStart = (next: MatchupStart) => { update({ wheel: next }); setSelectedPhase(0); };
  const turn = (steps: number) => setStart(turnInner(settings.wheel, steps));
  const reset = () => setStart(DEFAULT_START);

  /** Point of the pointer in the coordinates of the drawing, relative to the centre of the wheel. */
  const toWheel = (event: { clientX: number; clientY: number }): { x: number; y: number } => {
    const rect = stage.current!.getBoundingClientRect();
    const scale = WHEEL_SCENE_SIZE.width / rect.width;
    return { x: (event.clientX - rect.left) * scale - WHEEL_SCENE_SIZE.width / 2, y: (event.clientY - rect.top) * scale - WHEEL_SCENE_SIZE.height / 2 };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const point = toWheel(event);
    if (Math.hypot(point.x, point.y) > INNER_RADIUS) return; // only the inner hexagon is turned
    drag.current = { pointerId: event.pointerId, startAngle: angleOf(point.x, point.y), base: settings.wheel, steps: 0, moved: false };
    stage.current!.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const point = toWheel(event);
    let delta = angleOf(point.x, point.y) - current.startAngle;
    delta = ((((delta + 180) % 360) + 360) % 360) - 180;
    if (Math.abs(delta) > DRAG_THRESHOLD) current.moved = true;
    const steps = Math.round(delta / 60);
    if (current.moved && steps !== current.steps) {
      current.steps = steps;
      setLive(turnInner(current.base, steps)); // follows the finger one step at a time
    }
  };
  const endDrag = (commit: boolean) => {
    const current = drag.current;
    drag.current = null;
    if (!current) return;
    if (current.moved) {
      suppressClick.current = true;
      window.setTimeout(() => { suppressClick.current = false; }, 0);
      if (commit && current.steps !== 0) setStart(turnInner(current.base, current.steps));
    }
    setLive(null);
  };

  const onClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClick.current) return;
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
  const kindText = phase.aServes ? t('phaseOwnServes') : t('phaseOwnReceives');

  return (
    <div className="wheel-view">
      <section className="card" id="wheel-main" aria-labelledby="wheel-title" data-view="wheel">
        <div className="title-row">
          <h2 id="wheel-title">{t('wheelTitle')}</h2>
          <button type="button" className="advisor-open" title={t('advisorHint')} aria-label={t('advisorHint')} aria-haspopup="dialog" onClick={() => { setNotice(null); setAdvisorOpen(true); }} data-open-advisor="true">
            <span aria-hidden="true">{'⚙ '}</span>{t('advisorButton')}
          </button>
        </div>
        {notice && (
          <p className="notice" role="status" data-advisor-notice="true">
            {t('advisorDone', { a: setterPositionOfRotation(notice.ra0), b: setterPositionOfRotation(notice.rb0), who: notice.aServesFirst ? t('firstOwn') : t('firstOpp') })}
            {' '}<button type="button" onClick={() => setNotice(null)}>{t('advisorDoneClose')}</button>
          </p>
        )}
        {advisorOpen && <TacticsAdvisor onApply={(next) => { setStart(next); setNotice(next); }} onClose={closeAdvisor} />}
        <div className="controls">
          <label>{t('startOwn')}
            <select value={settings.wheel.ra0} onChange={(e) => setStart({ ...settings.wheel, ra0: Number(e.target.value) as RotationIndex })} data-start-select="A">{rotationOptions('ra0')}</select>
          </label>
          <label>{t('startOpponent')}
            <select value={settings.wheel.rb0} onChange={(e) => setStart({ ...settings.wheel, rb0: Number(e.target.value) as RotationIndex })} data-start-select="B">{rotationOptions('rb0')}</select>
          </label>
          <div className="field-group">
            <span id="first-serve-label">{t('firstServe')}</span>
          <div role="group" aria-labelledby="first-serve-label" className="segmented">
            <button type="button" aria-pressed={settings.wheel.aServesFirst} onClick={() => setStart({ ...settings.wheel, aServesFirst: true })} data-first-serve="A">{t('firstServeOwn')}</button>
            <button type="button" aria-pressed={!settings.wheel.aServesFirst} onClick={() => setStart({ ...settings.wheel, aServesFirst: false })} data-first-serve="B">{t('firstServeOpponent')}</button>
          </div>
          </div>
        </div>

        <div
          className="wheel-stage"
          ref={stage}
          tabIndex={0}
          role="group"
          aria-label={`${t('wheelTitle')}. ${t('wheelHelp')}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => endDrag(true)}
          onPointerCancel={() => endDrag(false)}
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

        <div className="phase-nav">
          <button type="button" onClick={() => setSelectedPhase((selectedPhase + 11) % 12)} aria-label={t('phasePrev')} data-phase-nav="previous">{'←'}</button>
          <div aria-live="polite" data-phase-summary="true">
            <p><strong>{t('phaseCounter', { n: selectedPhase + 1, total: 12 })}</strong></p>
            <p><PhaseSentence ownServes={phase.aServes} ownSetter={phase.A.setterPosition} oppSetter={phase.B.setterPosition} /></p>
            <p>{kindText}</p>
            <p data-structures={`${phase.A.structure}-${phase.B.structure}`}>{t('clashPlain', { a: phase.A.structure === 'ATT3' ? 3 : 2, b: phase.B.structure === 'ATT3' ? 3 : 2 })}</p>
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
