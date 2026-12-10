import {
  type CalibrationEmitter,
  type CameraFrame,
  type CameraSource,
  detectRoi,
  measureRoi,
  type Roi,
  validateFrame
} from './camera';
import {
  clamp, deltaE76, linearRgbToXyz, type Rgb, WHITE_POINTS, type WhitePoint, type Xyz, xyzToLinearRgb, xyzToXyY
} from './color';
import type { CalibrationProfile, FixtureCalibration, WhiteMeasurement } from './profile';

export interface CalibrationOptions {
  fixtureIds: readonly string[];
  whitePoint?: WhitePoint;
  maxIterations?: number;
  deltaETolerance?: number;
  relativeYTolerance?: number;
  detectionThreshold?: number;
  /** Must be explicitly set by a host after on-site operator confirmation. */
  operatorConfirmed?: boolean;
}

const PROBE = 0.7;
export const REFERENCE_DRIVE: Rgb = [PROBE, PROBE, PROBE];
const HEADROOM = 0.8;
const mapRgb = (rgb: Rgb, f: (v: number, i: number) => number): Rgb => [f(rgb[0], 0), f(rgb[1], 1), f(rgb[2], 2)];
const subtract = (a: Rgb, b: Rgb): Rgb => mapRgb(a, (v, i) => v - b[i]);
const dot = (a: Rgb, b: Rgb): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Rgb, b: Rgb): Rgb => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];

function responseSolver([red, green, blue]: Rgb[]): (rgb: Rgb) => Rgb {
  const inverse = [cross(green, blue), cross(blue, red), cross(red, green)] as const;
  const determinant = dot(red, inverse[0]);
  const scale = Math.hypot(...red) * Math.hypot(...green) * Math.hypot(...blue);
  if (!scale || Math.abs(determinant) / scale < 0.02) {
    throw new Error('Camera cannot distinguish three independent fixture primaries');
  }
  return rgb => [dot(rgb, inverse[0]) / determinant, dot(rgb, inverse[1]) / determinant, dot(rgb, inverse[2]) / determinant];
}

function enclose(rois: Roi[]): Roi {
  const x = Math.min(...rois.map(r => r.x));
  const y = Math.min(...rois.map(r => r.y));
  return {
    x, y,
    width: Math.max(...rois.map(r => r.x + r.width)) - x,
    height: Math.max(...rois.map(r => r.y + r.height)) - y
  };
}

function describeWhite(rgb: Rgb, target: Xyz): WhiteMeasurement {
  const xyz = linearRgbToXyz(rgb);
  return {
    xyY: xyzToXyY(xyz),
    deltaE76: deltaE76(xyz, target, target),
    relativeYError: Math.abs(xyz[1] / target[1] - 1)
  };
}

export async function calibrate(
  camera: CameraSource,
  emitter: CalibrationEmitter,
  options: CalibrationOptions
): Promise<CalibrationProfile> {
  if (emitter.kind !== 'simulated' && (emitter.kind !== 'live' || options.operatorConfirmed !== true)) {
    throw new Error('Live calibration requires explicit on-site operator confirmation');
  }
  const { fixtureIds, whitePoint = 'D65', maxIterations = 18, deltaETolerance = 1,
    relativeYTolerance = 0.015, detectionThreshold = 0.018 } = options;
  const white = WHITE_POINTS[whitePoint];
  if (!fixtureIds.length || fixtureIds.some(id => !id.trim()) || new Set(fixtureIds).size !== fixtureIds.length ||
      !Object.hasOwn(WHITE_POINTS, whitePoint) || !Number.isInteger(maxIterations) || maxIterations < 1 ||
      ![deltaETolerance, relativeYTolerance, detectionThreshold].every(v => Number.isFinite(v) && v > 0)) {
    throw new Error('Invalid calibration options; supply unique fixture IDs and positive tolerances');
  }

  const targetDirection = xyzToLinearRgb(white);
  let failure: { cause: unknown } | undefined;
  try {
    await emitter.blank();
    const dark = await snapshot(camera);
    const responses = [];
    for (const id of fixtureIds) {
      try {
        const frames: CameraFrame[] = [];
        for (const c of [0, 1, 2]) {
          await emitter.show(id, mapRgb([0, 0, 0], (_, i) => i === c ? PROBE : 0));
          frames.push(await snapshot(camera));
        }
        const roi = enclose(frames.map(frame => detectRoi(frame, dark, detectionThreshold)));
        const solve = responseSolver(frames.map(frame => mapRgb(measureRoi(frame, dark, roi), v => v / PROBE)));
        const unitDrive = solve(targetDirection);
        if (unitDrive.some(v => v < 0)) {
          throw new Error(`${whitePoint} white is outside the measured fixture gamut`);
        }
        responses.push({ id, roi, solve, unitDrive });
      } catch (error) {
        throw new Error(`Fixture ${id}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
      }
    }

    const level = HEADROOM * PROBE / Math.max(...responses.map(r => Math.max(...r.unitDrive)));
    const targetRgb = mapRgb(targetDirection, v => v * level);
    const targetXyz = linearRgbToXyz(targetRgb);
    const fixtures: FixtureCalibration[] = [];
    for (const { id, roi, solve, unitDrive } of responses) {
      const read = async (rgb: Rgb) => {
        await emitter.show(id, rgb);
        return measureRoi(await camera.capture(), dark, roi);
      };
      const before = describeWhite(await read(REFERENCE_DRIVE), targetXyz);
      let gains = mapRgb(unitDrive, v => clamp(v * level));
      for (let iterations = 1; ; iterations++) {
        const measured = await read(gains);
        const after = describeWhite(measured, targetXyz);
        const converged = after.deltaE76 <= deltaETolerance && after.relativeYError <= relativeYTolerance;
        if (converged || iterations === maxIterations) {
          fixtures.push({ id, roi, gains, before, after, iterations, converged });
          break;
        }
        const correction = solve(subtract(targetRgb, measured));
        gains = mapRgb(gains, (v, i) => clamp(v + 0.7 * correction[i]));
      }
    }
    return {
      version: 1,
      camera: { width: dark.width, height: dark.height },
      target: { whitePoint, xyY: xyzToXyY(targetXyz), deltaETolerance, relativeYTolerance },
      fixtures,
      converged: fixtures.every(f => f.converged)
    };
  } catch (error) {
    failure = { cause: error };
    throw error;
  } finally {
    await blankAfterRun(emitter, failure);
  }
}

async function blankAfterRun(emitter: CalibrationEmitter, failure: { cause: unknown } | undefined): Promise<void> {
  try {
    await emitter.blank();
  } catch (error) {
    if (failure) {
      throw new AggregateError([failure.cause, error], 'Calibration failed and the emitter did not confirm blanking');
    }
    throw error;
  }
}

async function snapshot(camera: CameraSource): Promise<CameraFrame> {
  const frame = await camera.capture();
  validateFrame(frame);
  return { ...frame, pixels: new Uint8Array(frame.pixels) };
}
