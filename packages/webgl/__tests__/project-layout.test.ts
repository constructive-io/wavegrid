import { liveSocketUrl } from '../src/control/MessageReceiver';
import { StateController } from '../src/control/StateController';
import { getBeamFixtures } from '../src/installation/BeamState';
import { LaserArray } from '../src/installation/LaserArray';
import { DEFAULT_PROJECT, resolvePreviewProject } from '../src/installation/ProjectLayout';
import { createSceneModels } from '../src/scene/SceneModels';

const point = (eastM: number, northM: number) => ({ eastM, northM });
const footprint = (eastM: number, northM: number, width: number, depth: number) => ({
  center: point(eastM, northM), width: { m: width }, depth: { m: depth }, depthBearingDegTrue: 0
});

const document = {
  wavegrid: 'project',
  version: 1,
  name: 'site-preview',
  config: {
    layout: {
      kind: 'fixtures',
      fixtures: Array.from({ length: 30 }, (_, i) => {
        const col = i % 5;
        const row = Math.floor(i / 5);
        return { label: `F${col + 1}-${row + 1}`, x: col, y: row, col, row };
      })
    }
  },
  siteLayout: {
    reference: { frameRowBearingDegTrue: 90 },
    frames: [5, 1, 2, 3, 4].map(id => ({ id: `F${id}`, ...footprint((id - 3) * 9, 0, 1.8, 3.6) })),
    generator: { center: point(18, 20), fence: footprint(17, 19, 4, 9) },
    cableRamp: {
      trunkFromFence: { points: [point(17, 15), point(18, 1), point(-18, 1)] },
      drops: [{ points: [point(-18, 1), point(-18, 0)] }]
    },
    tent: footprint(-28, 0, 6, 9),
    barricade: footprint(-2, 0, 60, 12),
    holidayTree: { center: point(-48, 0) },
    photoZone: { labelPosition: point(-38, 0) }
  }
};

describe('3D project preview', () => {
  it('mounts 30 fixtures on measured frames in logical order, independent of frame array order', () => {
    const { config, nodes } = resolvePreviewProject(document);
    const fixtures = getBeamFixtures(config);
    expect(fixtures).toHaveLength(30);
    expect(fixtures[0]).toMatchObject({ label: 'F1-1', row: 0, col: 0, y: 0.75 });
    expect(fixtures[0].x).toBeCloseTo(1.5);
    expect(fixtures[0].z).toBeCloseTo(-18);
    expect(fixtures[4].z).toBeCloseTo(18);
    expect(fixtures[5].label).toBe('F1-2');
    expect(fixtures[29].x).toBeCloseTo(-1.5);
    expect(fixtures[29].z).toBeCloseTo(18);
    const models = createSceneModels(nodes);
    expect(models.children.map(child => child.name)).toEqual([
      'F5', 'F1', 'F2', 'F3', 'F4', 'Generator fence', 'Generator', 'Cable ramp trunk',
      'Cable ramp drop 1', 'Optional tent', 'Install-only barricade', 'Holiday tree', 'Photo zone label position'
    ]);
    expect(models.getObjectByName('Generator')!.position.toArray()).toEqual([20, 0, 18]);
  });

  it('uses the resolved layout without site data and preserves the 7×7 fallback', () => {
    const { config } = resolvePreviewProject({ ...document, config: { layout: { kind: 'ring', count: 6 } }, siteLayout: undefined });
    const ring = getBeamFixtures(config);
    expect(ring).toHaveLength(6);
    expect(new Set(ring.map(({ x, z }) => `${x},${z}`)).size).toBe(6);
    expect(getBeamFixtures(DEFAULT_PROJECT.config)).toHaveLength(49);
  });

  it('applies live state by fixture index and keeps beam dimensions and mount origins', () => {
    const { config } = resolvePreviewProject(document);
    const controller = new StateController(DEFAULT_PROJECT.config);
    controller.setConfig(config);
    const grid = Array.from({ length: 30 }, (_, i) => ({ h: i === 4 ? 120 : 0, s: 100, b: 100 }));
    controller.handleMessage({ type: 'state', grid: grid.slice(1) });
    expect(controller.state.beams[4].color).toEqual([1, 1, 1]);
    controller.handleMessage({ type: 'state', grid });
    expect(controller.state.beams[4]).toMatchObject({ label: 'F5-1', color: [0, 1, 0] });
    const lasers = new LaserArray(config);
    lasers.setBeamHeight(750);
    lasers.setBeamWidth(2);
    lasers.update(controller.state.beams, 1);
    const mesh = lasers.group.children.find(child => child.userData.beamId === 4)!;
    expect(mesh.position.z).toBeCloseTo(18);
    expect(mesh.position.y).toBeCloseTo(0.75 + 750 * 0.3048 / 2);
    expect(mesh.scale.toArray()).toEqual([2, 0.5, 2]);
    lasers.dispose();
  });

  it('rejects malformed site dimensions rather than replacing the loaded preview', () => {
    const siteLayout = { ...document.siteLayout, tent: footprint(-28, 0, -6, 9) };
    expect(() => resolvePreviewProject({ ...document, siteLayout })).toThrow('siteLayout.tent.width.m must be positive');
  });

  it('connects live state over the viewer origin with an encoded session token', () => {
    expect(liveSocketUrl('http://localhost:3004', 'demo')).toBe('ws://localhost:3004/wavegrid-state?token=demo');
    expect(liveSocketUrl('https://preview.example', 'a&b')).toBe('wss://preview.example/wavegrid-state?token=a%26b');
  });
});
