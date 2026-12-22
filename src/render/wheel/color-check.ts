// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Measures for the colours of the wheel: WCAG 2 contrast ratio, colour-vision-deficiency simulation (Machado, Oliveira and
// Fernandes 2009, severity 1.0, applied in linear RGB) and the CIE76 distance in CIELAB. Used by the tests that keep the palettes
// readable and by `npm run check:colors`, whose table is recorded in docs/colors.md.

export type Vision = 'normal' | 'protanopia' | 'deuteranopia' | 'tritanopia';
export const VISIONS: readonly Vision[] = ['normal', 'protanopia', 'deuteranopia', 'tritanopia'];

type Rgb = [number, number, number];

const MACHADO: Record<Exclude<Vision, 'normal'>, readonly [Rgb, Rgb, Rgb]> = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};

export function hexToRgb(hex: string): Rgb {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255) as Rgb;
}

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const clamp = (c: number): number => Math.min(1, Math.max(0, c));

/** The colour as seen with a deficiency (sRGB 0..1). */
export function simulate(hex: string, vision: Vision): Rgb {
  const rgb = hexToRgb(hex);
  if (vision === 'normal') return rgb;
  const lin = rgb.map(toLinear) as Rgb;
  return MACHADO[vision].map((row) => clamp(toGamma(clamp(row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2])))) as Rgb;
}

/** Relative luminance (WCAG 2). */
export function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map(toLinear) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio, 1..21. */
export function contrast(a: string, b: string): number {
  const la = luminance(hexToRgb(a)), lb = luminance(hexToRgb(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function lab(rgb: Rgb): Rgb {
  const [r, g, b] = rgb.map(toLinear) as Rgb;
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number): number => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** CIE76 distance of two colours as seen with a given vision: about 2 is barely visible, above 10 clearly different. */
export function deltaE(a: string, b: string, vision: Vision = 'normal'): number {
  const p = lab(simulate(a, vision)), q = lab(simulate(b, vision));
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** The smallest distance between any two colours of a list, for each vision. */
export function closestPair(colors: readonly string[], vision: Vision): { a: string; b: string; d: number } {
  let best = { a: '', b: '', d: Infinity };
  for (let i = 0; i < colors.length; i += 1) for (let j = i + 1; j < colors.length; j += 1) {
    const d = deltaE(colors[i]!, colors[j]!, vision);
    if (d < best.d) best = { a: colors[i]!, b: colors[j]!, d };
  }
  return best;
}

/** `top` painted with opacity `alpha` over `under`, as the SVG does for the tint of a phase. */
export function over(top: string, under: string, alpha: number): string {
  const a = hexToRgb(top), b = hexToRgb(under);
  return `#${a.map((c, i) => Math.round((alpha * c + (1 - alpha) * b[i]!) * 255).toString(16).padStart(2, '0')).join('')}`;
}
