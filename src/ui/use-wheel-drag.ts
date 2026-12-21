// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import type { MatchupStart } from '../core/clash/phases';
import { turnInner } from '../render/wheel/geometry';
import { INNER_RADIUS, WHEEL_SCENE_SIZE } from '../render/wheel/scene';

/** Below this turn a press on the wheel is a tap, not a drag. */
const DRAG_THRESHOLD = 12;

interface Drag { pointerId: number; startAngle: number; base: MatchupStart; steps: number; moved: boolean }

/** Angle of a point around the centre, clockwise from the top, in degrees. */
const angleOf = (x: number, y: number): number => (Math.atan2(x, -y) * 180) / Math.PI;

/**
 * Turning the inner hexagon (my team) with a finger or the mouse, one rotation at a time. `live` is the start while the finger moves;
 * `commit` gets the new start when it is let go. A tap (no turn) is not a drag: `wasDrag()` says to ignore the click that follows.
 */
export function useWheelDrag(stage: RefObject<HTMLDivElement | null>, base: MatchupStart, commit: (next: MatchupStart) => void) {
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const [live, setLive] = useState<MatchupStart | null>(null);

  /** Point of the pointer in the coordinates of the drawing, relative to the centre of the wheel. */
  const toWheel = (event: { clientX: number; clientY: number }): { x: number; y: number } => {
    const rect = stage.current!.getBoundingClientRect();
    const scale = WHEEL_SCENE_SIZE.width / rect.width;
    return { x: (event.clientX - rect.left) * scale - WHEEL_SCENE_SIZE.width / 2, y: (event.clientY - rect.top) * scale - WHEEL_SCENE_SIZE.height / 2 };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const point = toWheel(event);
    if (Math.hypot(point.x, point.y) > INNER_RADIUS) return; // only the inner hexagon is turned
    drag.current = { pointerId: event.pointerId, startAngle: angleOf(point.x, point.y), base, steps: 0, moved: false };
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
  const end = (keep: boolean) => {
    const current = drag.current;
    drag.current = null;
    if (!current) return;
    if (current.moved) {
      suppressClick.current = true;
      window.setTimeout(() => { suppressClick.current = false; }, 0);
      if (keep && current.steps !== 0) commit(turnInner(current.base, current.steps));
    }
    setLive(null);
  };
  return {
    live,
    wasDrag: () => suppressClick.current,
    handlers: { onPointerDown, onPointerMove, onPointerUp: () => end(true), onPointerCancel: () => end(false) },
  };
}
