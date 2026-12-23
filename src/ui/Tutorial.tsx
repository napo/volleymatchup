// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useMemo, useRef, useState } from 'react';
import { phasesOf, type MatchupStart } from '../core/clash/phases';
import { setterPositionOfRotation, type RotationIndex } from '../core/rotation/types';
import { EDGE_SIGN, estimateStarts, phaseEdges, teamStatsFromData, type TeamStats } from '../core/stats/profile';
import type { MessageKey } from '../i18n/messages';
import { downloadBytes } from '../platform/download';
import { buildBoardScenes } from '../render/print/board';
import { alignmentOf, turnInner } from '../render/wheel/geometry';
import { sliceKindLabel } from '../render/wheel/roles-label';
import { buildWheelScene } from '../render/wheel/scene';
import { sceneToSvg } from '../render/svg';
import { useApp } from './app-state';
import { buildCourt } from './court-model';
import { Modal } from './Modal';
import { useNav, type Section } from './nav';
import { EXAMPLE_MARKS, TUTORIAL_SLIDES, type TutorialSlide, type WheelMotion } from './tutorial-slides';
import { wheelEdges } from './use-data-edges';
import { useInnerTurn } from './use-inner-turn';

/** The teams of the examples: the fictitious teams of the demo file, my team inside, the opponent outside. */
export const TUTORIAL_OWN = 'Melodic Spikers';
export const TUTORIAL_OPP = 'Hollywood Blockers';

const FIRST_START: MatchupStart = { ra0: 0, rb0: 0, aServesFirst: true };
const STEP_MS: Record<WheelMotion | 'data' | 'court', number> = { none: 0, focus: 2200, turn: 2000, phases: 1300, marks: 0, data: 2600, court: 2400 };
const FIRST_PHASES = phasesOf(FIRST_START.ra0, FIRST_START.rb0, FIRST_START.aServesFirst);
const SECTION_LABEL: Record<Section, MessageKey> = {
  wheel: 'tut.navWheel', teams: 'navTeams', lineups: 'navLineups', tactics: 'navTactics', stats: 'navStats', history: 'navHistory', print: 'navPrint', info: 'navInfo', faq: 'hdr.faq',
};

const reducedMotion = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The two teams of the demo file, read from the file itself when the tutorial needs them: observed data, never invented. */
type DemoData = { state: 'loading' } | { state: 'error' } | { state: 'ready'; own: TeamStats; opp: TeamStats };
let demoCache: Promise<{ own: TeamStats; opp: TeamStats }> | null = null;
function loadDemo(): Promise<{ own: TeamStats; opp: TeamStats }> {
  demoCache ??= (async () => {
    const [{ default: url }, dvw] = await Promise.all([import('../import/datavolley/fixtures/demo-hollywood-blockers-melodic-spikers.dvw?url'), import('../import/datavolley/rotations')]);
    const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
    const file = dvw.readDvw(bytes);
    const side = file.names.home === TUTORIAL_OWN ? 'home' : 'away';
    return { own: teamStatsFromData(dvw.dvwRotations(file, side)), opp: teamStatsFromData(dvw.dvwRotations(file, side === 'home' ? 'away' : 'home')) };
  })();
  demoCache.catch(() => { demoCache = null; });
  return demoCache;
}
function useDemo(active: boolean): DemoData {
  const [data, setData] = useState<DemoData>({ state: 'loading' });
  useEffect(() => {
    if (!active) return;
    let live = true;
    loadDemo().then((d) => { if (live) setData({ state: 'ready', ...d }); }, () => { if (live) setData({ state: 'error' }); });
    return () => { live = false; };
  }, [active]);
  return data;
}

function Teams({ focus }: { focus?: 'inner' | 'outer' | null }) {
  const { t } = useApp();
  return (
    <>
      <span data-focus-label="inner" className={focus === 'inner' ? 'is-lit' : undefined}>{t('tut.inner', { team: TUTORIAL_OWN })}</span>
      <span data-focus-label="outer" className={focus === 'outer' ? 'is-lit' : undefined}>{t('tut.outer', { team: TUTORIAL_OPP })}</span>
    </>
  );
}

/** The wheel of a slide, with its motion. */
function TutorialWheel({ slide, step }: { slide: Extract<TutorialSlide['visual'], { kind: 'wheel' }>; step: number }) {
  const { t, settings } = useApp();
  const still = settings.still || reducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const start = slide.motion === 'turn' ? turnInner(slide.start ?? FIRST_START, step) : slide.start ?? FIRST_START;
  const phase = slide.motion === 'phases' ? step % 12 : null;
  const focus = slide.motion === 'focus' ? (step % 2 === 0 ? 'inner' : 'outer') : null;
  const alignment = useMemo(() => alignmentOf(start), [start]);
  useInnerTurn(stage, alignment.offset, still);
  const svg = useMemo(() => sceneToSvg(buildWheelScene({
    start, selectedPhase: phase, palette: settings.palette,
    structureLabel: (s) => t(s === 'ATT2' ? 'att2' : 'att3'), kindLabel: sliceKindLabel(t),
    ...(slide.codeOnly ? { codeOnly: true } : {}),
    phaseNumbers: true,
    ...(slide.motion === 'marks' ? { marks: EXAMPLE_MARKS } : {}),
    title: t('wheelTitle'), description: t('wheelDescription'),
  }), { physicalSize: false }), [start, phase, settings.palette, slide.codeOnly, slide.motion, t]);
  return (
    <figure className="tutorial-figure">
      <div ref={stage} className="tutorial-wheel" data-focus={focus ?? undefined} data-tutorial-motion={slide.motion} dangerouslySetInnerHTML={{ __html: svg }} />
      <figcaption className="tutorial-teams">
        <Teams focus={focus} />
        {phase !== null && <span>{t('tut.phaseNow', { n: phase + 1 })}</span>}
        {slide.motion === 'marks' && <span>{t('tut.marksExample')}</span>}
      </figcaption>
    </figure>
  );
}

/** The wheel coloured with the demo file: my team turns through its six starts against the same start of the opponent. */
function DataWheel({ demo, step }: { demo: DemoData; step: number }) {
  const { t, settings } = useApp();
  const still = settings.still || reducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const start = turnInner(FIRST_START, step * 2);
  useInnerTurn(stage, alignmentOf(start).offset, still);
  const edges = useMemo(() => (demo.state === 'ready' ? phaseEdges(demo.own, demo.opp, start) : null), [demo, start]);
  const svg = useMemo(() => sceneToSvg(buildWheelScene({
    start, palette: settings.palette, codeOnly: true, phaseNumbers: true, ...(edges ? { edges: wheelEdges(edges) } : {}),
    structureLabel: (s) => t(s === 'ATT2' ? 'att2' : 'att3'), kindLabel: sliceKindLabel(t),
    title: t('synthWheelTitle'), description: t('synthWheelDescription'),
  }), { physicalSize: false }), [start, edges, settings.palette, t]);
  const count = (sign: string) => edges?.filter((e) => EDGE_SIGN[e.tone] === sign).length ?? 0;
  return (
    <figure className="tutorial-figure">
      <div ref={stage} className="tutorial-wheel" data-tutorial-data={demo.state} dangerouslySetInnerHTML={{ __html: svg }} />
      <figcaption className="tutorial-teams">
        <Teams />
        {demo.state === 'ready' && <span>{t('tut.dataNow', { rot: t('rotation', { n: setterPositionOfRotation(start.ra0) }), plus: count('+') + count('++'), even: count('='), minus: count('-') + count('--') })}</span>}
        {demo.state === 'loading' && <span>{t('tut.dataLoading')}</span>}
        {demo.state === 'error' && <span role="note">{t('tut.dataError')}</span>}
        <span>{t('tut.dataSource')}</span>
      </figcaption>
    </figure>
  );
}

/** The six starts of my team against the first start of the opponent, ranked by the estimate from the demo file. */
function DataLadder({ demo }: { demo: DemoData }) {
  const { t } = useApp();
  const rows = useMemo(() => (demo.state === 'ready' ? [...estimateStarts(demo.own, demo.opp, 0 as RotationIndex, true)].sort((a, b) => b.setWin - a.setWin) : []), [demo]);
  const pos = (r: RotationIndex) => t('rotation', { n: setterPositionOfRotation(r) });
  return (
    <figure className="tutorial-figure tutorial-ladder" data-tutorial-ladder={rows.length}>
      {rows.length > 0 ? (
        <ol>
          {rows.map((r, i) => (
            <li key={r.ra0} className={i === 0 ? 'is-best' : undefined}>
              <strong>{pos(r.ra0)}</strong>
              <span className="tutorial-bar" style={{ width: `${Math.round(r.setWin * 100)}%` }} aria-hidden="true" />
              <span>{t('tut.ladderPct', { pct: Math.round(r.setWin * 100) })}{r.reliability === 'low' ? ` ${t('tut.ladderLow')}` : ''}</span>
            </li>
          ))}
        </ol>
      ) : <p>{t(demo.state === 'error' ? 'tut.dataError' : 'tut.dataLoading')}</p>}
      <figcaption className="tutorial-teams"><span>{t('tut.ladderVs', { own: TUTORIAL_OWN, opp: TUTORIAL_OPP })}</span><span>{t('tut.dataSource')}</span></figcaption>
    </figure>
  );
}

/** The court of the phase, the one next to the wheel (below it on a phone): the standard schemes, phase after phase. */
function PhaseCourtDemo({ step }: { step: number }) {
  const { t } = useApp();
  const n = step % FIRST_PHASES.length;
  const phase = FIRST_PHASES[n]!;
  const svg = useMemo(() => sceneToSvg(buildCourt({
    moment: 'start', aServes: phase.aServes, orientation: 'horizontal', liberoOn: true, captions: true, pairsOn: true, selection: null,
    own: { team: null, lineup: null, setterPosition: phase.A.setterPosition },
    opp: { team: null, lineup: null, setterPosition: phase.B.setterPosition },
    labels: {
      ownName: TUTORIAL_OWN, oppName: TUTORIAL_OPP, tag: (r) => t('inRotation', { n: r }), roleCode: (r) => t(`role.${r}`),
      action: (c) => (c.view === 'reception' ? t('action.reception') : c.view === 'defense' ? t(c.context === 'afterReception' ? 'action.defense' : 'action.serveDefense') : ''),
      title: t('phaseCourtTitle'), description: t('courtDescription'),
    },
  }).scene, { physicalSize: false }), [phase, t]);
  return (
    <figure className="tutorial-figure">
      <div className="tutorial-wheel" data-tutorial-court={n + 1} dangerouslySetInnerHTML={{ __html: svg }} />
      <figcaption className="tutorial-teams">
        <span>{t('tut.phaseNow', { n: n + 1 })}</span>
        <span>{t('tut.courtStandard')}</span>
      </figcaption>
    </figure>
  );
}

/** The printable board, as "Build it" makes it, with the download of the PDF. */
function Board() {
  const { t, settings } = useApp();
  const [state, setState] = useState<'idle' | 'working' | 'error'>('idle');
  const options = useMemo(() => ({ t, palette: settings.palette, blackAndWhite: false, sequenceA: 'PSC' as const, sequenceB: 'PSC' as const, systemA: '5-1' as const, systemB: '5-1' as const }), [t, settings.palette]);
  // The whole PDF at a glance: its two pages side by side, drawn by the same function that makes the file.
  const pages = useMemo(() => buildBoardScenes(options).map((scene) => sceneToSvg(scene, { physicalSize: false })), [options]);
  const pdf = async () => {
    setState('working');
    try {
      const { scenesToPdf } = await import('../pdf/pdf');
      const bytes = await scenesToPdf(buildBoardScenes(options), { title: t('printPdfTitle'), subject: 'MatchUp', keywords: ['volleyball', 'matchup'] });
      downloadBytes(`matchup-board-${settings.language}.pdf`, bytes, 'application/pdf');
      setState('idle');
    } catch { setState('error'); }
  };
  return (
    <figure className="tutorial-figure">
      <div className="tutorial-board" data-tutorial-board="true" role="img" aria-label={t('tut.diy.pages')}>
        {pages.map((svg, i) => <div key={i} className="tutorial-page" data-tutorial-page={i + 1} dangerouslySetInnerHTML={{ __html: svg }} />)}
      </div>
      <figcaption className="tutorial-teams">
        <button type="button" className="primary" onClick={() => void pdf()} disabled={state === 'working'} data-tutorial-download="board">{state === 'working' ? t('printWorking') : t('printPdf')}</button>
        {state === 'error' && <span role="alert">{t('printError')}</span>}
      </figcaption>
    </figure>
  );
}

/** A short guide in slides, opened from the FAQ and from About. Everything drawn is the app's own drawing. */
export function Tutorial({ onClose }: { onClose: () => void }) {
  const { t, settings } = useApp();
  const goTo = useNav();
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(0);
  const still = settings.still || reducedMotion();
  const [playing, setPlaying] = useState(!still);
  const slide = TUTORIAL_SLIDES[index]!;
  const kind = slide.visual.kind;
  const motion: WheelMotion | 'data' | 'court' = slide.visual.kind === 'wheel' ? slide.visual.motion : kind === 'dataWheel' ? 'data' : kind === 'court' ? 'court' : 'none';
  const moving = STEP_MS[motion] > 0;
  const demo = useDemo(kind === 'dataWheel' || kind === 'dataLadder');

  // biome-ignore lint/correctness/useExhaustiveDependencies: every new slide starts from its first step
  useEffect(() => { setStep(0); }, [index]);
  useEffect(() => {
    if (!moving || !playing || still) return;
    const id = window.setInterval(() => setStep((s) => s + 1), STEP_MS[motion]);
    return () => window.clearInterval(id);
  }, [moving, playing, still, motion]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(TUTORIAL_SLIDES.length - 1, i + 1));
      else if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);

  const last = index === TUTORIAL_SLIDES.length - 1;
  const visual = slide.visual;
  return (
    <Modal title={t('tut.title')} onClose={onClose}>
      <div className="tutorial" data-tutorial-slide={slide.id}>
        <div className="tutorial-body">
          <div className="tutorial-visual">
            {visual.kind === 'wheel' && <TutorialWheel slide={visual} step={step} />}
            {visual.kind === 'dataWheel' && <DataWheel demo={demo} step={step} />}
            {visual.kind === 'dataLadder' && <DataLadder demo={demo} />}
            {visual.kind === 'court' && <PhaseCourtDemo step={step} />}
            {visual.kind === 'board' && <Board />}
            {visual.kind === 'sections' && (
              <ul className="tutorial-sections">
                {visual.sections.map((s) => <li key={s}><button type="button" className="tutorial-chip" data-tutorial-go={s} onClick={() => { onClose(); goTo(s); }}>{t('tut.goTo', { section: t(SECTION_LABEL[s]) })}</button></li>)}
              </ul>
            )}
          </div>
          <div className="tutorial-words">
            <p className="muted" aria-live="polite">{t('tut.stepOf', { n: index + 1, total: TUTORIAL_SLIDES.length })}</p>
            <h3>{t(slide.title)}</h3>
            <p className="tutorial-text">{t(slide.text, { own: TUTORIAL_OWN, opp: TUTORIAL_OPP })}</p>
            {moving && (
              <p className="tutorial-motion">
                {!still && <button type="button" aria-pressed={!playing} onClick={() => setPlaying(!playing)}>{t(playing ? 'tut.pause' : 'tut.play')}</button>}
                <button type="button" onClick={() => setStep((s) => s + 1)}>{t('tut.step')}</button>
              </p>
            )}
          </div>
        </div>
        <div className="tutorial-nav">
          <button type="button" onClick={() => setIndex(index - 1)} disabled={index === 0}>{t('tut.previous')}</button>
          <span className="tutorial-dots" aria-hidden="true">{TUTORIAL_SLIDES.map((s, i) => <span key={s.id} className={i === index ? 'is-active' : undefined} />)}</span>
          <button type="button" className="primary" onClick={() => (last ? onClose() : setIndex(index + 1))}>{t(last ? 'tut.finish' : 'tut.next')}</button>
        </div>
      </div>
    </Modal>
  );
}
