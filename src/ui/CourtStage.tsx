// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { RotatingRole } from '../core/schemes/schemes';
import { courtSize, courtSpot } from '../render/court/scene';
import type { Orientation, Side } from '../render/court/scene';
import type { Spot } from '../core/schemes/faults';

interface Props {
  svg: string;
  orientation: Orientation;
  label: string;
  /** When true, our players can be dragged. */
  editing?: boolean;
  onToggle: (side: Side, role: RotatingRole) => void;
  onMove?: (role: RotatingRole, spot: Spot) => void;
}

/** The court drawing with tap-to-select and, when editing, drag of our tokens. The drawing is the Scene turned into SVG. */
export function CourtStage({ svg, orientation, label, editing = false, onToggle, onMove }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ role: RotatingRole; side: Side; moved: boolean } | null>(null);
  const size = courtSize(orientation);
  const toScene = (e: ReactPointerEvent): { x: number; y: number } | null => {
    const r = stage.current?.querySelector('svg')?.getBoundingClientRect();
    if (!r || r.width === 0) return null;
    return { x: ((e.clientX - r.left) / r.width) * size.width, y: ((e.clientY - r.top) / r.height) * size.height };
  };
  return (
    <div
      ref={stage} className={`court-stage court-${orientation}${editing ? ' is-editing' : ''}`} data-testid="court"
      onPointerDown={(e) => {
        const g = (e.target as Element).closest('[data-role]');
        if (!g) return;
        drag.current = { role: g.getAttribute('data-role') as RotatingRole, side: g.getAttribute('data-team') as Side, moved: false };
        if (editing && drag.current.side === 'A') e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || !editing || d.side !== 'A' || !onMove) return;
        const p = toScene(e);
        if (!p) return;
        d.moved = true;
        onMove(d.role, courtSpot(orientation, 'A', p));
      }}
      onPointerUp={() => { const d = drag.current; drag.current = null; if (d && !d.moved) onToggle(d.side, d.role); }}
      onPointerCancel={() => { drag.current = null; }}
      role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
