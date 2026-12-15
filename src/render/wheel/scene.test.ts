// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { sceneToSvg } from '../svg';
import { buildWheelScene } from './scene';

const base = { start: { ra0: 1, rb0: 1, aServesFirst: true } as never, structureLabel: () => 'ATT2', rolesLabel: () => 'x y' };
const sizes = (svg: string): number[] => [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));

describe('wheel scene, compact', () => {
  it('draws larger labels and no front-row roles line on small screens', () => {
    const normal = sceneToSvg(buildWheelScene(base), { physicalSize: false });
    const compact = sceneToSvg(buildWheelScene({ ...base, compact: true }), { physicalSize: false });
    expect(Math.max(...sizes(compact))).toBeGreaterThan(Math.max(...sizes(normal)));
    expect(normal).toContain('data-front-roles');
    expect(compact).not.toContain('data-front-roles');
  });
});
