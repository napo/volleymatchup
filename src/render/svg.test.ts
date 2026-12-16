// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { sceneToSvg } from './svg';

describe('scene to svg', () => {
  it('escapes every value that lands in an attribute, not only the text', () => {
    const svg = sceneToSvg({
      width: 10,
      height: 10,
      children: [
        { kind: 'rect', x: 0, y: 0, width: 5, height: 5, fill: 'red" onload="x', stroke: '<blue>' },
        { kind: 'path', d: 'M0 0" /><script>x</script>', fill: 'none' },
        { kind: 'text', x: 1, y: 2, size: 3, text: 'a & b', fill: '"green"' },
      ],
    });
    expect(svg).not.toContain('onload="x"');
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('fill="red&quot; onload=&quot;x"');
    expect(svg).toContain('stroke="&lt;blue&gt;"');
    expect(svg).toContain('a &amp; b');
  });
});
