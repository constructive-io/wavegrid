import { compileScene, Heightfield } from '@vim3d/core';

import { type AuthoredBeam, createHeightfieldQuery, createVim3dQuery, evaluateFixtureBeams, evidenceNotice, findingsGeoJson, inspectProjection, issueMarkerCommands, type Vim3dInspectBeam } from '../src';

const beam: AuthoredBeam = {
  id: '/obj/fixture', origin: [0, 5, 1], direction: [2, 0, 0], lengthM: 4,
  envelope: { radiusM: 0, spreadDeg: 0 }
};
const ridge = new Heightfield({
  columns: 3, rows: 2, extent: [0, 0, 4, 2], heights: [0, 8, 0, 0, 8, 0]
});
const terrain = { layer: 'terrain', marginM: 1 } as const;

it('reports a sampled terrain intersection and low clearance, with valid Vim3D markers and geographic hit points', () => {
  const result = inspectProjection(beam, [terrain], createHeightfieldQuery(ridge, '/obj/ridge'));
  expect(result.status).toBe('issue');
  expect(result.notice).toBe(evidenceNotice);
  expect(result.findings).toEqual([
    expect.objectContaining({
      kind: 'intersection',
      location: expect.objectContaining({ objectId: '/obj/ridge', distanceM: 1.25, point: [1.25, 5, 1], endDistanceM: 2.75 })
    }),
    expect.objectContaining({ kind: 'insufficient-clearance', clearanceM: -3 })
  ]);
  const geo = findingsGeoJson([result], { lat: 37, lon: -122, elevation: 0 });
  expect(geo.features[0].geometry.coordinates).toEqual([expect.closeTo(-122, 3), expect.closeTo(37, 3), expect.closeTo(5, 3)]);
  expect(geo.features[0].properties).toMatchObject({ objectId: '/obj/ridge', notice: evidenceNotice });
  const text = issueMarkerCommands([result]).join('\n');
  expect(text).toContain('beam length 1.25');
  expect(compileScene({ path: 'markers.vim3d', text })).toHaveProperty('value');
});

it('keeps contacts on opposite sides when the center trace stays clear', () => {
  const banks = new Heightfield({
    columns: 3, rows: 3, extent: [0, 0, 4, 2], heights: [0, 8, 0, 0, 0, 0, 0, 7, 0]
  });
  const report = inspectProjection({ ...beam, envelope: { radiusM: 1, spreadDeg: 0 } },
    [{ ...terrain, marginM: 0 }, { ...terrain, marginM: 0, window: { fromM: 1.5, toM: 2 } }],
    createHeightfieldQuery(banks, '/obj/banks'));
  expect(report.findings.map(({ location }) => location?.point[2]).sort()).toEqual([0, 2]);
});

it('reports one contact when a wide beam ends flush with flat terrain', () => {
  const field = new Heightfield({ columns: 2, rows: 2, extent: [0, -1, 4, 3], heights: [0, 0, 0, 0] });
  const report = inspectProjection({
    ...beam, origin: [2, 2, 1], direction: [0, -1, 0], lengthM: 2, envelope: { radiusM: 1, spreadDeg: 0 }
  }, [{ ...terrain, marginM: 0 }], createHeightfieldQuery(field, '/obj/flat'));
  expect(report.findings.map(({ location }) => location?.distanceM)).toEqual([2]);
});

it('deduplicates coincident point hits without discarding other hits at the same distance', () => {
  const hit = { distanceM: 2, objectId: '/obj/banks' };
  const report = inspectProjection(beam, [{ ...terrain, marginM: 0 }], () => ({
    terrain: {
      coverage: 'sampled',
      intersections: [
        { ...hit, point: [2, 5, 0] },
        { ...hit, point: [2, 5, 0.0000001] },
        { ...hit, point: [2, 5, 2] }
      ]
    }
  }));
  expect(report.findings.map(({ location }) => location?.point)).toEqual([[2, 5, 0], [2, 5, 2]]);
});

it('places an already-submerged entry at the sampled beam position, not on the surface', () => {
  const report = inspectProjection(beam, [{ ...terrain, window: { fromM: 1.5, toM: 2 } }],
    createHeightfieldQuery(ridge, '/obj/ridge'));
  expect(report.findings[0].location?.point).toEqual([1.5, 5, 1]);
});

it('detects contact on the last covered slope when a grid edge rounds outside', () => {
  const edge = 1 / 37;
  const field = new Heightfield({ columns: 2, rows: 2, extent: [0, -1, edge, 1], heights: [0, 1, 0, 1] });
  const origin = edge * 0.12345;
  const report = inspectProjection({ ...beam, origin: [origin, 0.999, 0], lengthM: 0.06243243243243244 },
    [{ ...terrain, marginM: 0 }], createHeightfieldQuery(field, '/obj/edge'));
  expect(report.findings.map(({ kind }) => kind)).toEqual(['intersection', 'incomplete-coverage']);
  expect(report.findings[0].location?.distanceM).toBeCloseTo(edge * 0.999 - origin, 12);
});

it('samples the rendered envelope and checks only the rule window', () => {
  const query = createHeightfieldQuery(ridge, 'ridge');
  const high = { ...beam, origin: [0, 10, 1] } as const;
  expect(inspectProjection(high, [terrain], query).status).toBe('no-issues-in-sampled-scope');
  const wide = { ...high, envelope: { radiusM: 1.5, spreadDeg: 0 } };
  const result = inspectProjection({ ...wide, origin: [0, 12, 1] },
    [{ ...terrain, window: { fromM: 1.5, toM: 2.5 } }], query);
  expect(result.status).toBe('unknown');
  expect(result.findings).toEqual([
    expect.objectContaining({ kind: 'incomplete-coverage' })
  ]);
  const broadRidge = new Heightfield({
    columns: 3, rows: 2, extent: [0, -3, 4, 5], heights: [0, 8, 0, 0, 8, 0]
  });
  const covered = inspectProjection(wide, [terrain], createHeightfieldQuery(broadRidge, 'ridge'));
  expect(covered.findings).toEqual([expect.objectContaining({ kind: 'insufficient-clearance', clearanceM: 0.5 })]);
});

it('reports each distinct terrain contact once across envelope traces', () => {
  const profile = [0, 8, 0, 8, 0];
  const hills = new Heightfield({
    columns: profile.length, rows: 2, extent: [0, 0, 8, 2], heights: [...profile, ...profile]
  });
  const rules = [
    { ...terrain, marginM: 0, window: { fromM: 2, toM: 8 } },
    { ...terrain, marginM: 0, window: { fromM: 0, toM: 2.5 } }
  ];
  const report = inspectProjection({ ...beam, lengthM: 8, envelope: { radiusM: 0.5, spreadDeg: 0 } },
    rules, createHeightfieldQuery(hills, '/obj/hills'));
  const hits = report.findings.map(({ location }) => location).sort((a, b) => a!.distanceM - b!.distanceM);
  expect(hits.map(hit => [hit?.distanceM, hit?.endDistanceM])).toEqual([[1.125, 2.875], [5.125, 6.875]]);
  expect(findingsGeoJson([report], { lat: 37, lon: -122, elevation: 0 }).features.map(({ properties }) =>
    properties.distanceM).sort((a, b) => a - b)).toEqual([1.125, 5.125]);
});

it('never reports complete coverage when a ray exits the terrain, crosses a no-data hole or a requested layer is unavailable', () => {
  const high = { ...beam, origin: [0, 12, 1] } as const;
  const hole = new Heightfield({
    columns: 3, rows: 3, extent: [0, 0, 4, 2], heights: Array(9).fill(0),
    noData: [false, false, false, false, true, false, false, false, false]
  });
  for (const [fixture, field] of [[high, hole], [{ ...high, lengthM: 10 }, ridge]] as const) {
    const result = inspectProjection(fixture, [terrain], createHeightfieldQuery(field, 'ridge'));
    expect(result.status).toBe('unknown');
    expect(result.findings).toEqual([{ kind: 'incomplete-coverage', layer: 'terrain', marginM: 1 }]);
    expect(result.checks[0].evidence.missingDataRanges?.length).toBeGreaterThan(0);
  }
  const unknown = inspectProjection(high, [{ layer: 'aircraft', marginM: 100 }], () => ({}));
  expect(unknown.status).toBe('unknown');
  expect(findingsGeoJson([unknown], { lat: 0, lon: 0, elevation: 0 }).features).toEqual([]);
});

it('passes compiled world-space beam geometry to an injected scene query, preserving an object hit despite partial data', () => {
  const result = compileScene({ path: 'fixture.vim3d', text: [
    'add geo', 'name rig', 'position 1 2 4',
    'add beam', 'name fixture', 'position 0 3 0', 'parent /obj/fixture /obj/rig',
    'beam aim 1 0 0', 'beam width 0.4', 'beam spread 0.2', 'beam length 20',
    'add beam', 'name idle-fixture', 'expr /obj/idle-fixture/length "0"',
    'add beam', 'name halo'
  ].join('\n') });
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  const beams = evaluateFixtureBeams(result.value, 0, id => id.endsWith('fixture'));
  expect(beams).toHaveLength(1);
  const query = jest.fn(() => ({
    building: {
      coverage: 'partial' as const,
      intersections: [{ point: [21, 5, 4] as const, distanceM: 20, objectId: '/obj/home' }]
    }
  }));
  const report = inspectProjection(beams[0], [{ layer: 'building', marginM: 0 }], query);
  expect(query).toHaveBeenCalledWith({
    id: '/obj/fixture', origin: [1, 5, 4], direction: [1, expect.closeTo(0), expect.closeTo(0)],
    lengthM: 20, envelope: { radiusM: 0.2, spreadDeg: 0.2 }
  }, { fromM: 0, toM: 20 });
  expect(report.status).toBe('issue');
  expect(report.findings.map(({ kind }) => kind)).toEqual(['intersection', 'incomplete-coverage']);
});

it('adapts the Vim3D inspectBeam signature without counting terrain as building clearance', () => {
  const run: Vim3dInspectBeam = ({ origin, lengthM, envelope, objects, height }) => {
    expect(origin).toEqual([1, 5, 1]);
    expect(lengthM).toBe(2);
    expect(envelope?.radiusM).toBeCloseTo(1 + Math.tan(Math.PI / 180));
    expect(envelope?.spreadDeg).toBe(1);
    const location = { distanceM: 1, point: [2, 5, 1] as const };
    if (objects) {
      expect(height(1, 1)).toBeNull();
      return {
        intersections: [{ ...location, kind: 'object', objectId: '/obj/home' }],
        minClearanceM: NaN, minClearanceAt: location, missingDataRanges: [[0, 2]]
      };
    }
    expect(height(1, 1)).toBe(4);
    return {
      intersections: [], minClearanceM: NaN, minClearanceAt: location, missingDataRanges: [[1.5, 2]]
    };
  };
  const query = createVim3dQuery(run, ridge, {
    terrainObjectId: '/obj/ridge', buildings: [{ objectId: '/obj/home', rings: [], minY: 0, maxY: 9 }]
  });
  const window = { fromM: 1, toM: 3 };
  const report = inspectProjection({ ...beam, envelope: { radiusM: 1, spreadDeg: 1 } }, [
    { layer: 'terrain', marginM: 1, window }, { layer: 'building', marginM: 1, window }
  ], query);
  expect(report.checks[0].evidence).toEqual({ coverage: 'partial', intersections: [], missingDataRanges: [[2.5, 3]] });
  expect(report.findings).toEqual([
    { kind: 'incomplete-coverage', layer: 'terrain', marginM: 1 },
    { kind: 'intersection', layer: 'building', marginM: 1, location: { objectId: '/obj/home', distanceM: 2, point: [2, 5, 1] } },
    { kind: 'incomplete-coverage', layer: 'building', marginM: 1 }
  ]);
});

it('reports a low covered sample even when Vim3D withholds the overall minimum', () => {
  const run: Vim3dInspectBeam = ({ includeSamples }) => ({
    intersections: [],
    minClearanceM: NaN,
    minClearanceAt: { distanceM: 1, point: [2, 5, 1] },
    missingDataRanges: [[1.5, 2]],
    ...(includeSamples && { samples: [
      { distanceM: 0, point: [1, 5, 1], clearanceM: 2 },
      { distanceM: 1, point: [2, 5, 1], clearanceM: 0.25 },
      { distanceM: 2, point: [3, 5, 1], clearanceM: NaN }
    ] })
  });
  const report = inspectProjection(beam, [{ ...terrain, window: { fromM: 1, toM: 3 } }],
    createVim3dQuery(run, ridge, { terrainObjectId: '/obj/ridge' }));
  expect(report.findings).toEqual([
    expect.objectContaining({ kind: 'insufficient-clearance', clearanceM: 0.25,
      location: expect.objectContaining({ distanceM: 2 }) }),
    { kind: 'incomplete-coverage', layer: 'terrain', marginM: 1 }
  ]);
});
