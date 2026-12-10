export type Rgb = readonly [red: number, green: number, blue: number];
export type Xyz = readonly [x: number, y: number, z: number];
export type XyY = readonly [x: number, y: number, luminance: number];

export const WHITE_POINTS = {
  D65: [0.95047, 1, 1.08883],
  D50: [0.96422, 1, 0.82521]
} as const satisfies Record<string, Xyz>;
export type WhitePoint = keyof typeof WHITE_POINTS;

export function srgbToLinear(value: number): number {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function linearToSrgb(value: number): number {
  return value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
}

export function linearRgbToXyz([r, g, b]: Rgb): Xyz {
  return [
    0.4124564 * r + 0.3575761 * g + 0.1804375 * b,
    0.2126729 * r + 0.7151522 * g + 0.0721750 * b,
    0.0193339 * r + 0.1191920 * g + 0.9503041 * b
  ];
}

export function xyzToLinearRgb([x, y, z]: Xyz): Rgb {
  return [
    3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
    -0.9692660 * x + 1.8760108 * y + 0.0415560 * z,
    0.0556434 * x - 0.2040259 * y + 1.0572252 * z
  ];
}

export function xyzToXyY([x, y, z]: Xyz): XyY {
  const sum = x + y + z;
  return sum > 0 ? [x / sum, y / sum, y] : [0, 0, 0];
}

export function xyzToLab([x, y, z]: Xyz, [xn, yn, zn]: Xyz): readonly [number, number, number] {
  const delta = 6 / 29;
  const f = (t: number) => t > delta ** 3 ? Math.cbrt(t) : t / (3 * delta ** 2) + 4 / 29;
  return [116 * f(y / yn) - 16, 500 * (f(x / xn) - f(y / yn)), 200 * (f(y / yn) - f(z / zn))];
}

/** CIE 1976 ΔE using the supplied reference white for both colors. */
export function deltaE76(a: Xyz, b: Xyz, white: Xyz): number {
  const labA = xyzToLab(a, white);
  const labB = xyzToLab(b, white);
  return Math.hypot(labA[0] - labB[0], labA[1] - labB[1], labA[2] - labB[2]);
}

export const clamp = (v: number): number => Math.min(1, Math.max(0, v));
