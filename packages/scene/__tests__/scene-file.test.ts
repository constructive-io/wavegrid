import example from '../../../examples/two-frames.scene.json';
import { parseSceneFile, type SceneFileV1 } from '../src';

const file: SceneFileV1 = {
  wavegrid: 'scene', version: 1, name: 'Mixed fixtures',
  layout: { kind: 'fixtures', fixtures: [{ x: -1, y: 0 }, { x: 1, y: 0, kind: 'projector' }] },
  fixturePositions: [[2, 1, -5], [3, 2, 7]]
};

describe('Wavegrid scene file format', () => {
  it('resolves logical fixture metadata separately from explicit world positions', () => {
    const scene = parseSceneFile(file);
    expect(scene.layout.fixtures.map(({ index, kind }) => ({ index, kind }))).toEqual([
      { index: 0, kind: 'cannon' }, { index: 1, kind: 'projector' }
    ]);
    expect(scene.fixturePositions).toEqual(file.fixturePositions);
  });

  it('resolves frame placements and bubble bindings without a renderer', () => {
    const scene = parseSceneFile(example);
    expect(scene.fixturePositions).toHaveLength(4);
    expect(scene.fixturePositions?.[2][0]).toBeCloseTo(-3);
    expect(scene.fixturePositions?.[2][1]).toBe(0.75);
    expect(scene.fixturePositions?.[2][2]).toBeCloseTo(0.75);
    expect(scene.siteLayout?.bubbleMachines).toHaveLength(1);
    expect(scene.siteLayout?.bubbleMachines[0]).toMatchObject({ id: 'bubble-a', plugId: 'bubble-a' });
  });

  it('rejects a scene with fixtures that cannot be mounted on its frames', () => {
    const siteLayout = { frames: example.siteLayout.frames.slice(1) };
    expect(() => parseSceneFile({ ...example, siteLayout })).toThrow('Fixture "F1-1" has no matching site frame.');
  });

  it.each<[object, string]>([
    [{ version: 2 }, 'version 1'],
    [{ layout: { preset: 'constructor' } }, 'known preset'],
    [{ fixturePositions: [[0, 0, 0]] }, 'one entry per fixture'],
    [{ fixturePositions: [[0, 0, 0], [1, 0, Infinity]] }, 'fixturePositions[1][2] must be a finite number'],
    [{ siteLayout: {} }, 'not both'],
    [{ camera: [{ name: 'Invalid', position: [1, 2, 3], target: [1, 2, 3] }] }, 'target must differ from position'],
    [{ environment: { groundColor: 0x1000000 } }, '24-bit RGB'],
    [{ nodes: [{ mesh: { color: 0, doubleSided: 'yes', shape: { kind: 'box', size: [1, 1, 1] } } }] }, 'doubleSided must be a boolean'],
    [{ nodes: [{ mesh: { color: 0, shape: { kind: 'ring', innerRadius: 2, outerRadius: 1 } } }] }, 'outerRadius must be greater']
  ])('rejects invalid scene fields (%j)', (change, error) => {
    expect(() => parseSceneFile({ ...file, ...change })).toThrow(error);
  });
});
