import type { Roi } from './camera';
import { clamp, type Rgb, type WhitePoint, type XyY } from './color';

export interface WhiteMeasurement {
  xyY: XyY;
  deltaE76: number;
  /** Absolute luminance error relative to the common target Y. */
  relativeYError: number;
}

export interface FixtureCalibration {
  id: string;
  roi: Roi;
  gains: Rgb;
  before: WhiteMeasurement;
  after: WhiteMeasurement;
  iterations: number;
  converged: boolean;
}

export interface CalibrationProfile {
  version: 1;
  camera: { width: number; height: number };
  target: { whitePoint: WhitePoint; xyY: XyY; deltaETolerance: number; relativeYTolerance: number };
  fixtures: FixtureCalibration[];
  converged: boolean;
}

/** Scale normalized RGB drive values before quantizing for an output adapter. */
export function applyGains(rgb: Rgb, gains: Rgb): Rgb {
  return [clamp(rgb[0]) * gains[0], clamp(rgb[1]) * gains[1], clamp(rgb[2]) * gains[2]];
}

/** RGB Color Magnitude Slider percentages for the White training color. */
export function beyondColorSettings(profile: CalibrationProfile) {
  return profile.fixtures.map(({ id, gains: [r, g, b], converged }) => ({
    projector: id,
    trainingColor: 'White' as const,
    scalePercent: { red: r * 100, green: g * 100, blue: b * 100 },
    converged
  }));
}
