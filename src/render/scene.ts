// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The single drawing format of MatchUp. Everything that is drawn (the interactive wheel, the SVG
// export, the printable hexagons, the assembly instructions, the PDF) is first built as a Scene
// of vector primitives, in millimetres, y pointing down. Two back ends turn a Scene into SVG
// (svg.ts) or PDF (pdf/pdf.ts). Nothing here is rasterized.

export interface Style {
  fill?: string;
  stroke?: string;
  /** Stroke width in mm. */
  strokeWidth?: number;
  /** Dash pattern in mm: [on, off]. */
  dash?: readonly [number, number];
  /** 0..1, applied to the fill only. */
  fillOpacity?: number;
}

export interface Poly extends Style { kind: 'poly'; points: ReadonlyArray<readonly [number, number]>; closed?: boolean; attrs?: Attrs }
export interface Line extends Style { kind: 'line'; x1: number; y1: number; x2: number; y2: number; attrs?: Attrs }
export interface Circle extends Style { kind: 'circle'; cx: number; cy: number; r: number; attrs?: Attrs }
export interface Rect extends Style { kind: 'rect'; x: number; y: number; width: number; height: number; radius?: number; attrs?: Attrs }
export interface Text {
  kind: 'text';
  x: number;
  y: number;
  text: string;
  /** Font size in mm. */
  size: number;
  anchor?: 'start' | 'middle' | 'end';
  bold?: boolean;
  fill?: string;
  attrs?: Attrs;
}
export interface Group {
  kind: 'group';
  /** Name of the group: written as id/label so Inkscape shows it in the layers and objects panels. */
  name: string;
  children: Node[];
  attrs?: Attrs;
}

/** Extra data-* / aria attributes. Only the SVG back end uses them. */
export type Attrs = Readonly<Record<string, string | number>>;

export type Node = Poly | Line | Circle | Rect | Text | Group;

export interface Scene {
  /** Size in mm. */
  width: number;
  height: number;
  children: Node[];
  /** Accessible title and description of the drawing. */
  title?: string;
  description?: string;
}

export const group = (name: string, children: Node[], attrs?: Attrs): Group => ({ kind: 'group', name, children, ...(attrs ? { attrs } : {}) });

/** Regular hexagon with flat top, as the paper board: vertices at 0, 60, ... degrees from the +x axis, y down. */
export function hexagonPoints(cx: number, cy: number, radius: number): Array<[number, number]> {
  return [0, 60, 120, 180, 240, 300].map((degrees) => {
    const radians = (degrees * Math.PI) / 180;
    return [cx + radius * Math.cos(radians), cy + radius * Math.sin(radians)] as [number, number];
  });
}

/** Point at `degrees` clockwise from the top (12 o'clock), distance `radius` from the centre. */
export function polar(cx: number, cy: number, radius: number, degreesFromTop: number): [number, number] {
  const radians = (degreesFromTop * Math.PI) / 180;
  return [cx + radius * Math.sin(radians), cy - radius * Math.cos(radians)];
}

/** Round to 3 decimals (micrometres): stable output for tests and diffs. */
export const round = (value: number): number => Math.round(value * 1000) / 1000;
