// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MatchupStart } from '../core/clash/phases';
import type { MessageKey } from '../i18n/messages';
import { alignmentOf, turnInner } from '../render/wheel/geometry';
import { sliceKindLabel } from '../render/wheel/roles-label';
import { buildWheelScene } from '../render/wheel/scene';
import { sceneToSvg } from '../render/svg';
import { useApp } from './app-state';
import { Modal } from './Modal';
import type { Section } from './nav';
import { EXAMPLE_MARKS, TUTORIAL_SLIDES, type TutorialSlide, type WheelMotion } from './tutorial-slides';
import { useInnerTurn } from './use-inner-turn';

/** The teams of the examples: the fictitious teams of the demo file, my team inside, the opponent outside. */
export const TUTORIAL_OWN = 'Melodic Spikers';
export const TUTORIAL_OPP = 'Hollywood Blockers';

const FIRST_START: MatchupStart = { ra0: 0, rb0: 0, aServesFirst: true };
const STEP_MS: Record<WheelMotion, number> = { none: 0, focus: 2200, turn: 2000, phases: 1300, marks: 0 };
const SECTION_LABEL: Record<Section, MessageKey> = {
  wheel: 'tut.navWheel', teams: 'navTeams', lineups: 'navLineups', tactics: 'navTactics', stats: 'navStats', history: 'navHistory', print: 'navPrint', info: 'navInfo', faq: 'hdr.faq',
};

const reducedMotion = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The wheel of a slide, with its motion. Moves on its own only when the user did not ask for stillness; a button steps by hand. */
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
        <span data-focus-label="inner" className={focus === 'inner' ? 'is-lit' : undefined}>{t('tut.inner', { team: TUTORIAL_OWN })}</span>
        <span data-focus-label="outer" className={focus === 'outer' ? 'is-lit' : undefined}>{t('tut.outer', { team: TUTORIAL_OPP })}</span>
        {phase !== null && <span>{t('tut.phaseNow', { n: phase + 1 })}</span>}
        {slide.motion === 'marks' && <span>{t('tut.marksExample')}</span>}
      </figcaption>
    </figure>
  );
}

/** A short guide in slides, opened from the FAQ and from About. Everything drawn is the app's own drawing. */
export function Tutorial({ onClose }: { onClose: () => void }) {
  const { t, settings } = useApp();
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState(0);
  const still = settings.still || reducedMotion();
  const [playing, setPlaying] = useState(!still);
  const slide = TUTORIAL_SLIDES[index]!;
  const motion: WheelMotion = slide.visual.kind === 'wheel' ? slide.visual.motion : 'none';
  const moving = STEP_MS[motion] > 0;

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
  return (
    <Modal title={t('tut.title')} onClose={onClose}>
      <div className="tutorial" data-tutorial-slide={slide.id}>
        <p className="muted" aria-live="polite">{t('tut.stepOf', { n: index + 1, total: TUTORIAL_SLIDES.length })}</p>
        <h3>{t(slide.title)}</h3>
        {slide.visual.kind === 'wheel'
          ? <TutorialWheel slide={slide.visual} step={step} />
          : (
            <ul className="tutorial-sections">
              {slide.visual.sections.map((s) => <li key={s}><span className="tutorial-chip">{t(SECTION_LABEL[s])}</span></li>)}
            </ul>
          )}
        <p className="tutorial-text">{t(slide.text, { own: TUTORIAL_OWN, opp: TUTORIAL_OPP })}</p>
        {moving && (
          <p className="tutorial-motion">
            {!still && <button type="button" aria-pressed={!playing} onClick={() => setPlaying(!playing)}>{t(playing ? 'tut.pause' : 'tut.play')}</button>}
            <button type="button" onClick={() => setStep((s) => s + 1)}>{t('tut.step')}</button>
          </p>
        )}
        <div className="tutorial-nav">
          <button type="button" onClick={() => setIndex(index - 1)} disabled={index === 0}>{t('tut.previous')}</button>
          <span className="tutorial-dots" aria-hidden="true">{TUTORIAL_SLIDES.map((s, i) => <span key={s.id} className={i === index ? 'is-active' : undefined} />)}</span>
          <button type="button" className="primary" onClick={() => (last ? onClose() : setIndex(index + 1))}>{t(last ? 'tut.finish' : 'tut.next')}</button>
        </div>
      </div>
    </Modal>
  );
}
