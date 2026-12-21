// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { WHEEL_SCENE_SIZE } from '../render/wheel/scene';

/** How long the inner hexagon takes to turn to its new place. */
export const TURN_MS = 380;

/**
 * The inner hexagon (my team) turns to its new place instead of jumping, on every wheel drawn from the same scene: not with
 * "no animations", nor where the browser cannot animate. `offset` is the alignment of the inner hexagon (alignmentOf(start).offset).
 */
export function useInnerTurn(stage: RefObject<HTMLElement | null>, offset: number | null, still: boolean): void {
  const last = useRef<number | null>(null);
  useLayoutEffect(() => {
    const previous = last.current;
    last.current = offset;
    if (previous === null || offset === null || previous === offset || still) return;
    const inner = stage.current?.querySelector<SVGGElement>('[data-wheel-part="inner"]');
    if (!inner || typeof inner.animate !== 'function') return;
    let from = (previous - offset) * 30;
    from = ((((from + 180) % 360) + 360) % 360) - 180;
    inner.style.transformOrigin = `${WHEEL_SCENE_SIZE.width / 2}px ${WHEEL_SCENE_SIZE.height / 2}px`;
    inner.animate([{ transform: `rotate(${from}deg)` }, { transform: 'rotate(0deg)' }], { duration: TURN_MS, easing: 'cubic-bezier(.2,.7,.2,1)' });
  }, [stage, offset, still]);
}
