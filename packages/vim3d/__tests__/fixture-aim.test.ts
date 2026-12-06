import { type AimForClearanceInput, type AimForClearanceResult, resolveFixtureAim, type ResolveFixtureAimOptions } from '../src';

const marketStreet: ResolveFixtureAimOptions = {
  aim: { mode: 'terrain-clearance', target: { x: 0, z: -6600 } },
  origin: [0, 6, 0],
  height: (_x, z) => 281 * z / -6600
};

test('Market Street preview aims about 3.7° to pass 500 ft above Twin Peaks and checks the corridor', () => {
  const result = resolveFixtureAim(marketStreet);
  expect(result?.elevationDeg).toBeCloseTo(3.7, 1);
  expect(result?.bearingDeg).toBe(0);
  expect(result?.achievedClearanceM).toBeCloseTo(152.4);
  expect(result?.corridorChecked).toBe(true);
  expect(Math.hypot(...result!.direction)).toBeCloseTo(1);
  expect(result).toMatchObject({ minCorridorClearanceM: 6, missingDataRanges: [] });
  expect(result && result.corridorChecked && result.profile).toHaveLength(661);
});

test('a missing sampler uses flat ground and leaves the corridor unchecked', () => {
  const obstacle = jest.fn();
  const result = resolveFixtureAim({ ...marketStreet, height: undefined, obstacle });
  expect(result?.corridorChecked).toBe(false);
  expect(result).not.toHaveProperty('minCorridorClearanceM');
  expect(result?.achievedClearanceM).toBeCloseTo(152.4);
  expect(obstacle).not.toHaveBeenCalled();
});

test('a DEM gap and a modeled roof are reported without changing the direction', () => {
  const result = resolveFixtureAim({
    ...marketStreet,
    height: (_x, z) => z === -20 ? null : marketStreet.height!(0, z),
    obstacle: (_x, z) => z === -10 ? 20 : null
  });
  expect(result?.direction).toEqual(resolveFixtureAim(marketStreet)?.direction);
  expect(result).toMatchObject({
    corridorChecked: true, minCorridorClearanceM: NaN, missingDataRanges: [[20, 20]],
    obstruction: { x: 0, z: -10, distanceM: 10, heightM: 20 }
  });
});

test('projects geographic targets and preserves upstream obstruction and coverage diagnostics', () => {
  const target = { longitude: -122.4477, latitude: 37.7544 };
  const projectTarget = jest.fn(() => ({ x: -4500, z: 4600 }));
  const obstacle = jest.fn();
  const evidence: AimForClearanceResult = {
    direction: [-0.7, 0.02, 0.71], elevationDeg: 1, bearingDeg: 225, achievedClearanceM: 50,
    minCorridorClearanceM: -2, obstruction: { x: -10, z: 10, distanceM: 14, heightM: 9 },
    missingDataRanges: [[100, 120]], profile: [{ distanceM: 14, groundM: 2, beamM: 7 }]
  };
  const solver = jest.fn((_input: AimForClearanceInput) => evidence);
  const height = jest.fn(marketStreet.height);
  const result = resolveFixtureAim({
    ...marketStreet, aim: { mode: 'terrain-clearance', target, targetClearanceM: 50 },
    projectTarget, solver, height, obstacle, stepM: 10
  });
  expect(projectTarget).toHaveBeenCalledWith(target);
  expect(solver).toHaveBeenCalledWith({
    target: { x: -4500, z: 4600 }, targetClearanceM: 50, origin: marketStreet.origin, height, obstacle, stepM: 10
  });
  expect(height).not.toHaveBeenCalled();
  expect(result).toEqual({ ...evidence, corridorChecked: true });
});

test('reports missing endpoint height and requires a projection for geographic targets', () => {
  expect(resolveFixtureAim({ ...marketStreet, height: () => null })).toBeNull();
  expect(() => resolveFixtureAim({
    ...marketStreet, aim: { mode: 'terrain-clearance', target: { longitude: 0, latitude: 0 } }
  })).toThrow('needs a scene target projection');
});
