import Ajv from 'ajv/dist/2020';

import {
  applyGains, beyondColorSettings, calibrate, createDemoCamera, deltaE76, DEMO_FIXTURES, detectRoi,
  linearRgbToXyz, linearToSrgb, measureRoi, type Rgb, SimulatedCamera, type SimulatedFixture,
  srgbToLinear, WHITE_POINTS, xyzToLinearRgb, xyzToXyY
} from '../src';
import schema from '../src/profile.schema.json';

test('implements the sRGB transfer curve and CIE reference white', () => {
  expect(srgbToLinear(0.5)).toBeCloseTo(0.214041, 6);
  expect(linearToSrgb(0.214041)).toBeCloseTo(0.5, 6);
  const d65 = linearRgbToXyz([1, 1, 1]);
  const [x, y, luminance] = xyzToXyY(d65);
  expect(x).toBeCloseTo(0.3127, 4);
  expect(y).toBeCloseTo(0.329, 4);
  expect(luminance).toBeCloseTo(1, 6);
  expect(xyzToLinearRgb(d65)[2]).toBeCloseTo(1, 6);
  expect(deltaE76(WHITE_POINTS.D65, d65, WHITE_POINTS.D65)).toBeCloseTo(0, 4);
  expect(deltaE76([0, 0, 0], d65, WHITE_POINTS.D65)).toBeCloseTo(100, 4);
});

test('detects an isolated fixture, subtracts ambient, and rejects dark or clipped samples', async () => {
  const rig = createDemoCamera();
  const { id, roi } = DEMO_FIXTURES[1];
  const dark = await rig.capture();
  await rig.show(id, [0, 0.7, 0]);
  const lit = await rig.capture();
  const signal = detectRoi(lit, dark);
  expect(signal.bounds).toEqual(roi);
  const rgb = measureRoi(lit, dark, signal);
  expect(rgb[1]).toBeGreaterThan(0.45);
  expect(rgb[0]).toBeLessThan(0.04);
  expect(() => detectRoi(dark, dark)).toThrow('Insufficient signal');
  lit.pixels[(roi.y * lit.width + roi.x) * 3] = 255;
  expect(() => measureRoi(lit, dark, signal)).toThrow('clipped');
  expect(() => measureRoi(lit, dark, { ...signal, bounds: { ...roi, x: lit.width } })).toThrow('outside');
});

test.each([[283, 'D65'], [1073, 'D65'], [7301, 'D50']] as const)(
  'converges with seeded random imbalances (%i, %s)',
  async (seed, whitePoint) => {
    let state = seed;
    const random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 0x100000000;
    };
    const rgb = (min: number, scale: number): Rgb => [
      min + random() * scale, min + random() * scale, min + random() * scale
    ];
    const fixtures: SimulatedFixture[] = Array.from({ length: 5 }, (_, i) => ({
      id: `laser-${i}`,
      roi: { x: 2 + i * 7, y: 3, width: 5, height: 6 },
      efficiency: rgb(0.35, 0.5),
      gamma: rgb(0.85, 0.5)
    }));
    const camera = new SimulatedCamera({
      width: 40, height: 12, fixtures, ambient: [0.065, 0.055, 0.08], noise: 0.003, seed,
      cameraPrimaries: [[0.92, 0.03, 0.02], [0.06, 0.93, 0.035], [0.03, 0.04, 0.91]]
    });
    const profile = await calibrate(camera, camera, { fixtureIds: fixtures.map(f => f.id), whitePoint });
    expect(profile.converged).toBe(true);
    expect(profile.fixtures.some(f => f.iterations > 1)).toBe(true);
    for (const [i, fixture] of profile.fixtures.entries()) {
      expect(fixture.roi).toEqual(fixtures[i].roi);
      expect(fixture.after.deltaE76).toBeLessThanOrEqual(1);
      expect(fixture.after.deltaE76).toBeLessThan(fixture.before.deltaE76);
      expect(fixture.after.relativeYError).toBeLessThanOrEqual(0.015);
    }
    const scene = await camera.capture();
    expect(() => detectRoi(scene, camera.renderScene(new Map()))).toThrow('Insufficient signal');
  }
);

test('returns non-convergence and exports valid JSON and BEYOND White settings', async () => {
  const rig = createDemoCamera();
  const profile = await calibrate(rig, rig, {
    fixtureIds: DEMO_FIXTURES.map(f => f.id), maxIterations: 1, deltaETolerance: 0.0001
  });
  expect(profile.converged).toBe(false);
  expect(profile.fixtures.every(f => f.iterations === 1)).toBe(true);
  const validate = new Ajv().compile(schema);
  expect(validate(JSON.parse(JSON.stringify(profile)))).toBe(true);
  expect(validate({ ...profile, version: 2 })).toBe(false);
  expect(validate({ ...profile, fixtures: [{ ...profile.fixtures[0], gains: [0, 1, 2] }] })).toBe(false);
  const [fixture] = profile.fixtures;
  const [r, g, b] = fixture.gains;
  expect(applyGains([1, 0.5, 0], fixture.gains)).toEqual([r, g / 2, 0]);
  expect(beyondColorSettings(profile)[0]).toEqual({
    projector: fixture.id,
    trainingColor: 'White',
    scalePercent: { red: r * 100, green: g * 100, blue: b * 100 },
    converged: false
  });
});

test('rejects an unconfirmed live emitter without touching it or the camera', async () => {
  const emitter = { kind: 'live' as const, show: jest.fn(), blank: jest.fn() };
  const camera = { capture: jest.fn() };
  await expect(calibrate(camera, emitter, { fixtureIds: ['laser'] })).rejects.toThrow('operator confirmation');
  expect(emitter.show).not.toHaveBeenCalled();
  expect(emitter.blank).not.toHaveBeenCalled();
  expect(camera.capture).not.toHaveBeenCalled();
});

test('blanks the emitter when a probe frame fails after output has been requested', async () => {
  const camera = createDemoCamera();
  const emitter = { kind: 'simulated' as const, show: jest.fn(), blank: jest.fn() };
  const capture = jest.fn().mockResolvedValueOnce(await camera.capture()).mockRejectedValueOnce(new Error('lost frame'));
  await expect(calibrate({ capture }, emitter, { fixtureIds: ['laser'] })).rejects.toThrow('Fixture laser: lost frame');
  expect(emitter.show).toHaveBeenCalledWith('laser', [0.7, 0, 0]);
  expect(emitter.blank).toHaveBeenCalledTimes(2);
  expect(emitter.blank.mock.invocationCallOrder[1]).toBeGreaterThan(emitter.show.mock.invocationCallOrder[0]);
});
